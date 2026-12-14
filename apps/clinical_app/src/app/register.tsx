import { useState } from 'react';
import { Text } from 'react-native';

import { Config, resolveProjectId } from '@/config';
import { Tk, TkText } from '@/theme/tokens';
import { Field, PageHeader } from '@/ui/form';
import { Card, PillButton, Screen, SectionHeader } from '@/ui/kit';
import { go } from '@/ui/nav';

/**
 * C10 practitioner self-registration. Creates the account via Medplum
 * `/auth/register` with a Practitioner profile. After sign-in the practitioner
 * submits their NMC licence for admin verification (see /verify).
 */
export default function RegisterScreen() {
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [nmc, setNmc] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; ok: boolean }>();

  const submit = async () => {
    setBusy(true);
    setMessage(undefined);
    try {
      const projectId = await resolveProjectId();
      if (!projectId) {
        setMessage({ text: 'Registration is disabled: the project id is not available (EXPO_PUBLIC_PROJECT_ID or the runtime /config.json). Ask an admin to invite you.', ok: false });
        return;
      }
      const res = await fetch(`${Config.medplumUrl.replace(/\/$/, '')}/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          firstName: firstName.trim(),
          lastName: lastName.trim(),
          email: email.trim().toLowerCase(),
          password,
          projectId,
          resourceType: 'Practitioner',
          externalId: nmc.trim() || undefined,
        }),
      });
      if (res.ok) {
        setMessage({ text: 'Account created. Sign in, then submit your NMC licence for verification.', ok: true });
        setTimeout(() => go('/login'), 1200);
      } else if (res.status === 404 || res.status === 405) {
        // Medplum 5.2.19 OSS does not expose /auth/register (verified 404); accounts
        // come from admin invites (A3, Phase 4). Keep the screen honest about it.
        setMessage({ text: 'This server does not allow self sign-up (Medplum OSS has no /auth/register). Ask an admin to invite you; after signing in you can submit your NMC licence for verification.', ok: false });
      } else {
        const body = await res.json().catch(() => ({}));
        setMessage({ text: (body as { issue?: { details?: { text?: string } }[] }).issue?.[0]?.details?.text ?? `Registration failed (${res.status}).`, ok: false });
      }
    } catch (e) {
      setMessage({ text: e instanceof Error ? e.message : 'Registration failed.', ok: false });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen>
      <PageHeader title="Practitioner sign up" resource="Practitioner" />
      <Card style={{ gap: Tk.s16 }}>
        <SectionHeader title="Account" />
        <Field label="First name" value={firstName} onChangeText={setFirstName} />
        <Field label="Last name" value={lastName} onChangeText={setLastName} />
        <Field label="Email" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" />
        <Field label="Password" value={password} onChangeText={setPassword} secureTextEntry />
        <SectionHeader title="Nepal Medical Council" />
        <Field label="NMC number" value={nmc} onChangeText={setNmc} placeholder="NMC-12345" keyboardType="numbers-and-punctuation" />
        <Text style={TkText.meta}>Accounts are created only when the server allows self sign-up (Medplum OSS has no /auth/register; accounts come from admin invites). After signing in, submit the NMC licence for verification.</Text>
        {message && <Text style={[TkText.meta, { color: message.ok ? Tk.success : Tk.critical }]}>{message.text}</Text>}
        <PillButton label="Create account" tone="accent" loading={busy} onPress={submit} block />
        <PillButton label="Back to sign in" tone="light" onPress={() => go('/login')} block />
      </Card>
    </Screen>
  );
}
