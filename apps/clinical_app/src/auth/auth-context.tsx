import { getDisplayString } from '@medplum/core';
import type { LoginAuthenticationResponse, MedplumClient, ProfileResource } from '@medplum/core';
import { useMedplum, useMedplumContext, useMedplumProfile } from '@medplum/react-hooks';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, use, useEffect, useRef, useState, type ReactNode } from 'react';

export type UserRole = 'patient' | 'practitioner' | 'admin';

/** Signed-in user: the FHIR profile behind the session plus the derived role. */
export type SessionUser = {
  email: string;
  displayName: string;
  role: UserRole;
  /** `Patient/<id>` or `Practitioner/<id>` — the profile behind the session. */
  fhirRef: string;
  profile: ProfileResource;
};

type AuthValue = {
  user: SessionUser | null;
  /** True until the stored session (and its role) has been resolved. */
  restoring: boolean;
  /** Returns an error message, or null on success. */
  signIn: (email: string, password: string) => Promise<string | null>;
  signOut: () => Promise<void>;
};

/** Remembers the signed-in email across restarts (profiles carry no email). */
const EMAIL_KEY = 'cc.session.email';
const AuthContext = createContext<AuthValue | null>(null);

/**
 * Role from the profile: Patient → patient, Practitioner → practitioner.
 * Admin comes from the membership's `admin` flag — only project admins can
 * read ProjectMembership, so a Forbidden here simply means "not admin".
 */
async function resolveRole(medplum: MedplumClient, profile: ProfileResource): Promise<UserRole> {
  if (profile.resourceType === 'Patient') return 'patient';
  if (profile.resourceType === 'Practitioner') {
    try {
      const memberships = await medplum.searchResources('ProjectMembership', {
        profile: `Practitioner/${profile.id}`,
      });
      if (memberships.some((m) => m.admin)) return 'admin';
    } catch {
      // Forbidden for non-admin members — expected.
    }
    return 'practitioner';
  }
  return 'patient';
}

function friendlySignInError(e: unknown): string {
  const msg = e instanceof Error ? e.message : String(e);
  if (/invalid|credentials/i.test(msg)) return 'Invalid email or password.';
  if (/client application|client_id/i.test(msg)) {
    return 'App is not configured: no ClientApplication id. See README section 4.';
  }
  return `Sign-in failed: ${msg}`;
}

/** Medplum-backed auth. Must be used inside <MedplumProvider>. */
export function AuthProvider({ children }: { children: ReactNode }) {
  const medplum = useMedplum();
  const profile = useMedplumProfile();
  const { loading } = useMedplumContext();
  const [user, setUser] = useState<SessionUser | null>(null);
  const emailRef = useRef<string | null>(null);

  useEffect(() => {
    if (loading) return;
    let cancelled = false;
    (async () => {
      if (!profile) {
        setUser(null);
        emailRef.current = null;
        return;
      }
      let role: UserRole;
      try {
        role = await resolveRole(medplum, profile);
      } catch (e) {
        console.warn('[auth] role resolution failed', e);
        role = profile.resourceType === 'Practitioner' ? 'practitioner' : 'patient';
      }
      if (cancelled) return;
      let email = emailRef.current ?? '';
      if (!email) {
        try {
          email = (await AsyncStorage.getItem(EMAIL_KEY)) ?? '';
        } catch {
          // Storage read failure is not fatal.
        }
      }
      if (cancelled) return;
      setUser({
        email,
        displayName: getDisplayString(profile),
        role,
        fhirRef: `${profile.resourceType}/${profile.id}`,
        profile,
      });
    })();
    return () => {
      cancelled = true;
    };
  }, [medplum, profile, loading]);

  const signIn = async (emailInput: string, password: string) => {
    const email = emailInput.trim();
    try {
      let response: LoginAuthenticationResponse = await medplum.startLogin({ email, password });
      let guard = 0;
      while (!response.code && guard < 3) {
        guard += 1;
        if (response.memberships && response.memberships.length > 0) {
          response = await medplum.post('auth/profile', {
            login: response.login,
            profile: response.memberships[0].id,
          });
        } else {
          return 'Sign-in did not complete. Please try again.';
        }
      }
      if (!response.code) return 'Sign-in did not complete. Please try again.';
      await medplum.processCode(response.code);
      emailRef.current = email;
      try {
        await AsyncStorage.setItem(EMAIL_KEY, email);
      } catch {
        // Storage write failure is not fatal.
      }
      return null;
    } catch (e) {
      return friendlySignInError(e);
    }
  };

  const signOut = async () => {
    await medplum.signOut();
    setUser(null);
    emailRef.current = null;
    try {
      await AsyncStorage.removeItem(EMAIL_KEY);
    } catch {
      // Storage cleanup failure is not fatal.
    }
  };

  const restoring = loading || (!!profile && !user);

  return <AuthContext value={{ user, restoring, signIn, signOut }}>{children}</AuthContext>;
}

export function useAuth(): AuthValue {
  const v = use(AuthContext);
  if (!v) throw new Error('useAuth must be used inside <AuthProvider>');
  return v;
}