import { normalizeErrorString } from '@medplum/core';
import type { Patient } from '@medplum/fhirtypes';
import { useMedplum, useMedplumProfile } from '@medplum/react-hooks';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';
import { Switch, Text, View } from 'react-native';

import { useAuth } from '@/auth/auth-context';
import { formatName } from '@/fhir/format';
import { findHealthId, healthIdIdentifier, NP_CORE_PROFILE, NP_CORE_SYSTEM } from '@/fhir/np-core';
import { Tk, TkText } from '@/theme/tokens';
import { Chips, Field, PageHeader, Row } from '@/ui/form';
import { Card, LoadingState, PillButton, Screen, SectionHeader } from '@/ui/kit';

const BCP47 = 'urn:ietf:bcp:47';
const LANGUAGES = [
  { key: 'en', label: 'English' },
  { key: 'ne', label: 'नेपाली' },
] as const;
type Lang = (typeof LANGUAGES)[number]['key'];

/** Notification preferences are app settings, kept on the device (README §8.5). */
const PREF_KEYS = { push: 'cc.prefs.push', email: 'cc.prefs.email' } as const;

/** P11 Profile & settings: edit Patient demographics + language, device notification preferences, sign out. */
export default function ProfileScreen() {
  const profile = useMedplumProfile();
  if (!profile) return <Screen><LoadingState /></Screen>;
  return <ProfileBody profile={profile} />;
}

function ProfileBody({ profile }: { profile: NonNullable<ReturnType<typeof useMedplumProfile>> }) {
  const medplum = useMedplum();
  const { user, signOut } = useAuth();
  const patient = profile.resourceType === 'Patient' ? (profile as Patient) : undefined;
  // Initial values come from the Patient; the form is mounted only once the profile exists.
  const [phone, setPhone] = useState(patient?.telecom?.find((t) => t.system === 'phone')?.value ?? '');
  const [healthId, setHealthId] = useState(findHealthId(patient?.identifier) ?? '');
  const [line, setLine] = useState(patient?.address?.[0]?.line?.[0] ?? '');
  const [city, setCity] = useState(patient?.address?.[0]?.city ?? '');
  const [language, setLanguage] = useState<Lang>(
    patient?.communication?.find((c) => c.preferred)?.language?.coding?.[0]?.code === 'ne' ? 'ne' : 'en',
  );
  const [push, setPush] = useState(true);
  const [email, setEmail] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; ok: boolean }>();

  useEffect(() => {
    AsyncStorage.multiGet([PREF_KEYS.push, PREF_KEYS.email]).then(([p, e]) => {
      setPush(p[1] !== 'off');
      setEmail(e[1] !== 'off');
    });
  }, []);

  const setPref = (key: keyof typeof PREF_KEYS, on: boolean) => {
    (key === 'push' ? setPush : setEmail)(on);
    AsyncStorage.setItem(PREF_KEYS[key], on ? 'on' : 'off');
  };

  const save = async () => {
    if (!patient) return;
    if (!healthId.trim()) {
      setMessage({ text: 'Nepal Health ID is required for an NP Core Patient.', ok: false });
      return;
    }
    setBusy(true);
    setMessage(undefined);
    try {
      const otherTelecom = (patient.telecom ?? []).filter((t) => t.system !== 'phone');
      const telecom = phone.trim() ? [...otherTelecom, { system: 'phone' as const, value: phone.trim() }] : otherTelecom;
      const baseAddress = patient.address?.[0] ?? {};
      const address =
        line.trim() || city.trim() || baseAddress.country
          ? [{ ...baseAddress, country: 'NP' as const, line: line.trim() ? [line.trim()] : undefined, city: city.trim() || undefined }]
          : patient.address;
      const otherIdentifiers = (patient.identifier ?? []).filter((i) => i.system !== NP_CORE_SYSTEM.healthId);
      const existingProfile = patient.meta?.profile ?? [];
      const profile = existingProfile.includes(NP_CORE_PROFILE.patient)
        ? existingProfile
        : [...existingProfile, NP_CORE_PROFILE.patient];
      await medplum.updateResource<Patient>({
        ...patient,
        meta: { ...patient.meta, profile },
        identifier: [...otherIdentifiers, healthIdIdentifier(healthId.trim())],
        telecom,
        address,
        communication: [{ language: { coding: [{ system: BCP47, code: language }] }, preferred: true }],
      });
      setMessage({ text: 'Saved.', ok: true });
    } catch (e) {
      setMessage({ text: normalizeErrorString(e), ok: false });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen>
      <PageHeader title="Profile" resource={profile.resourceType} back />
      <Card style={{ gap: Tk.s12 }}>
          <Row label="Name" value={patient ? formatName(patient.name) : (user?.displayName ?? '—')} />
          <Row label="Email" value={user?.email ?? '—'} />
          {patient && <Row label="Date of birth" value={patient.birthDate ?? '—'} />}
          {patient && <Field label="Nepal Health ID" value={healthId} onChangeText={setHealthId} keyboardType="number-pad" />}
        </Card>
      {patient && (
        <Card style={{ gap: Tk.s12 }}>
          <SectionHeader title="Contact" />
          <Field label="Phone" value={phone} onChangeText={setPhone} keyboardType="phone-pad" />
          <Field label="Address" value={line} onChangeText={setLine} />
          <Field label="City" value={city} onChangeText={setCity} />
          <Text style={TkText.label}>Preferred language</Text>
          <Chips options={LANGUAGES.map((l) => ({ key: l.key, label: l.label }))} value={language} onChange={setLanguage} />
          {message && <Text style={[TkText.meta, { color: message.ok ? Tk.success : Tk.critical }]}>{message.text}</Text>}
          <PillButton label="Save changes" tone="accent" loading={busy} onPress={save} />
        </Card>
      )}
      <Card style={{ gap: Tk.s12 }}>
        <SectionHeader title="Notifications" />
        <Text style={TkText.meta}>Stored on this device.</Text>
        <View style={{ gap: Tk.s12 }}>
          <Row label="Push notifications" value={<Switch value={push} onValueChange={(v) => setPref('push', v)} />} />
          <Row label="Email updates" value={<Switch value={email} onValueChange={(v) => setPref('email', v)} />} />
        </View>
      </Card>
      <PillButton label="Sign out" tone="light" icon="log-out-outline" block onPress={signOut} />
    </Screen>
  );
}
