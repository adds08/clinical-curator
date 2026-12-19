import { normalizeErrorString } from '@medplum/core';
import type { Patient } from '@medplum/fhirtypes';
import { useMedplum } from '@medplum/react-hooks';
import { useState } from 'react';
import { Text } from 'react-native';

import { healthIdIdentifier, nepalAddress, npMeta } from '@/fhir/np-core';
import { Tk, TkText } from '@/theme/tokens';
import { Chips, Field, PageHeader } from '@/ui/form';
import { Card, PillButton, Screen, SectionHeader } from '@/ui/kit';
import { router } from 'expo-router';

const GENDERS = [
  { key: 'male', label: 'Male' },
  { key: 'female', label: 'Female' },
  { key: 'other', label: 'Other' },
  { key: 'unknown', label: 'Unknown' },
] as const;
type Gender = (typeof GENDERS)[number]['key'];

/** C2 add Patient. Every clinical write is a FHIR Patient resource via Medplum. */
export default function NewPatientScreen() {
  const medplum = useMedplum();
  const [family, setFamily] = useState('');
  const [given, setGiven] = useState('');
  const [healthId, setHealthId] = useState('');
  const [birthDate, setBirthDate] = useState('');
  const [gender, setGender] = useState<Gender>('unknown');
  const [phone, setPhone] = useState('');
  const [city, setCity] = useState('');
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string>();

  const save = async () => {
    if (!family.trim() && !given.trim()) {
      setFailure('Family name or given name is required.');
      return;
    }
    if (!healthId.trim()) {
      setFailure('Nepal Health ID is required for an NP Core Patient.');
      return;
    }
    setBusy(true);
    setFailure(undefined);
    try {
      const patient: Patient = {
        resourceType: 'Patient',
        meta: npMeta('patient'),
        identifier: [healthIdIdentifier(healthId.trim())],
        name: [{ use: 'official', family: family.trim() || undefined, given: given.trim() ? [given.trim()] : undefined }],
        gender,
        birthDate: /^\d{4}-\d{2}-\d{2}$/.test(birthDate) ? birthDate : undefined,
        telecom: phone.trim() ? [{ system: 'phone', value: phone.trim() }] : undefined,
        address: city.trim() ? [nepalAddress({ city: city.trim() })] : undefined,
      };
      await medplum.createResource(patient);
      router.back();
    } catch (e) {
      setFailure(normalizeErrorString(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen>
      <PageHeader title="Add Patient" resource="Patient" back />
      <Card style={{ gap: Tk.s16 }}>
        <SectionHeader title="Identity" />
        <Field label="Family name" value={family} onChangeText={setFamily} placeholder="Sharma" />
        <Field label="Given name" value={given} onChangeText={setGiven} placeholder="Anjali" />
        <Field label="Nepal Health ID" value={healthId} onChangeText={setHealthId} placeholder="10000000001" keyboardType="number-pad" />
        <Text style={TkText.label}>Gender</Text>
        <Chips options={GENDERS.map((g) => ({ key: g.key, label: g.label }))} value={gender} onChange={setGender} />
        <Field label="Date of birth" value={birthDate} onChangeText={setBirthDate} placeholder="YYYY-MM-DD" keyboardType="numbers-and-punctuation" />
      </Card>
      <Card style={{ gap: Tk.s16 }}>
        <SectionHeader title="Contact" />
        <Field label="Phone" value={phone} onChangeText={setPhone} keyboardType="phone-pad" placeholder="98XXXXXXXX" />
        <Field label="City" value={city} onChangeText={setCity} placeholder="Kathmandu" />
      </Card>
      {failure && <Text style={[TkText.meta, { color: Tk.critical }]}>{failure}</Text>}
      <PillButton label="Create Patient" tone="accent" loading={busy} onPress={save} block />
    </Screen>
  );
}
