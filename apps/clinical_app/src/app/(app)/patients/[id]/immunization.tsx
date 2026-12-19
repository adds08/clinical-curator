import { normalizeErrorString } from '@medplum/core';
import type { Immunization } from '@medplum/fhirtypes';
import { useMedplum } from '@medplum/react-hooks';
import { useLocalSearchParams, router } from 'expo-router';
import { useState } from 'react';
import { Text } from 'react-native';

import { useAuth } from '@/auth/auth-context';
import { npMeta } from '@/fhir/np-core';
import { Tk, TkText } from '@/theme/tokens';
import { Chips, Field, PageHeader } from '@/ui/form';
import { Card, PillButton, Screen } from '@/ui/kit';

const SNOMED = 'http://snomed.info/sct';
const VACCINES = [
  { key: '1181000221105', label: 'Influenza', display: 'Influenza virus antigen only vaccine product' },
  { key: '28531000087107', label: 'COVID-19', display: 'COVID-19 vaccine' },
  { key: '1861000221106', label: 'BCG', display: 'Bacillus Calmette-Guerin antigen only vaccine product' },
  { key: '871875004', label: 'DTP', display: 'Diphtheria, tetanus and pertussis vaccine' },
  { key: '871822003', label: 'Hepatitis B', display: 'Hepatitis B virus antigen only vaccine product' },
] as const;
type VaccineKey = (typeof VACCINES)[number]['key'];

/** Record an immunization as NPCoreImmunization (SNOMED vaccine binding). */
export default function NewImmunizationScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const medplum = useMedplum();
  const { user } = useAuth();
  const [vaccine, setVaccine] = useState<VaccineKey>('1181000221105');
  const [dose, setDose] = useState('1');
  const [lot, setLot] = useState('');
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string>();

  const save = async () => {
    if (!id || !user?.fhirRef.startsWith('Practitioner/')) {
      setFailure('A practitioner session and patient are required.');
      return;
    }
    const picked = VACCINES.find((v) => v.key === vaccine) ?? VACCINES[0];
    const doseNumber = Number(dose);
    setBusy(true);
    setFailure(undefined);
    try {
      const now = new Date().toISOString();
      await medplum.createResource<Immunization>({
        resourceType: 'Immunization',
        meta: npMeta('immunization'),
        status: 'completed',
        vaccineCode: { coding: [{ system: SNOMED, code: picked.key, display: picked.display }], text: picked.display },
        patient: { reference: `Patient/${id}` },
        occurrenceDateTime: now,
        recorded: now,
        primarySource: true,
        lotNumber: lot.trim() || undefined,
        protocolApplied: [
          {
            series: 'EPI Schedule',
            doseNumberPositiveInt: Number.isFinite(doseNumber) && doseNumber > 0 ? Math.round(doseNumber) : 1,
          },
        ],
        performer: [{ actor: { reference: user.fhirRef } }],
      });
      router.back();
    } catch (e) {
      setFailure(normalizeErrorString(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen>
      <PageHeader title="Record immunization" resource="Immunization · SNOMED CT" back />
      <Card style={{ gap: Tk.s12 }}>
        <Chips options={VACCINES.map((v) => ({ key: v.key, label: v.label }))} value={vaccine} onChange={setVaccine} />
        <Field label="Dose number" value={dose} onChangeText={setDose} keyboardType="number-pad" />
        <Field label="Lot number" value={lot} onChangeText={setLot} placeholder="Lot / batch" />
        {failure && <Text style={[TkText.meta, { color: Tk.critical }]}>{failure}</Text>}
        <PillButton label="Save immunization" tone="accent" loading={busy} onPress={save} />
      </Card>
    </Screen>
  );
}
