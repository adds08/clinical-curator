import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, use, useEffect, useState, type ReactNode } from 'react';

import { mockUsers, type MockUser } from '@/fhir/mock-data';

/** Signed-in user, without the password. */
export type SessionUser = Omit<MockUser, 'password'>;

type AuthValue = {
  user: SessionUser | null;
  /** True until the stored session has been read. */
  restoring: boolean;
  /** Returns an error message, or null on success. */
  signIn: (email: string, password: string) => Promise<string | null>;
  signOut: () => Promise<void>;
};

const KEY = 'cc.session.email';
const AuthContext = createContext<AuthValue | null>(null);

const toSession = ({ password: _pw, ...u }: MockUser): SessionUser => u;

/** Mock-only auth: checks the seeded demo accounts, no server. */
export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<SessionUser | null>(null);
  const [restoring, setRestoring] = useState(true);

  useEffect(() => {
    AsyncStorage.getItem(KEY)
      .then((email) => {
        const u = mockUsers.find((m) => m.email === email);
        if (u) setUser(toSession(u));
      })
      .catch((e) => console.warn('[auth] restore failed', e))
      .finally(() => setRestoring(false));
  }, []);

  const signIn = async (email: string, password: string) => {
    const u = mockUsers.find((m) => m.email === email.trim().toLowerCase());
    if (!u || u.password !== password) return 'Invalid email or password.';
    await AsyncStorage.setItem(KEY, u.email);
    setUser(toSession(u));
    return null;
  };

  const signOut = async () => {
    await AsyncStorage.removeItem(KEY);
    setUser(null);
  };

  return <AuthContext value={{ user, restoring, signIn, signOut }}>{children}</AuthContext>;
}

export function useAuth(): AuthValue {
  const v = use(AuthContext);
  if (!v) throw new Error('useAuth must be used inside <AuthProvider>');
  return v;
}
