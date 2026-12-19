import { normalizeErrorString } from '@medplum/core';
import type { Condition } from '@medplum/fhirtypes';
import { useMedplum } from '@medplum/react-hooks';
import { useLocalSearchParams, router } from 'expo-router';
import { useState } from 'react';
import { Text, View } from 'react-native';

import { useAuth } from '@/auth/auth-context';
import { NP_CORE_SYSTEM, npMeta } from '@/fhir/np-core';
import { Tk, TkText } from '@/theme/tokens';
import { Chips, Field, PageHeader } from '@/ui/form';
import { Card, PillButton, Screen } from '@/ui/kit';

const COMMON_ICD11 = [
  { key: 'BA00', label: 'Essential hypertension', display: 'Essential hypertension' },
  { key: '5A11', label: 'Type 2 diabetes', display: 'Type 2 diabetes mellitus' },
  { key: 'CA22', label: 'COPD', display: 'Chronic obstructive pulmonary disease' },
  { key: 'ME84', label: 'Low back pain', display: 'Low back pain' },
  { key: '6A70', label: 'Depressive disorder', display: 'Single episode depressive disorder' },
  { key: 'CA06', label: 'Acute URI', display: 'Acute upper respiratory infection, unspecified' },
  { key: '5C80', label: 'Lipid disorder', display: 'Disorder of lipoprotein metabolism' },
  { key: 'custom', label: 'Other ICD-11', display: '' },
] as const;
type IcdChoice = (typeof COMMON_ICD11)[number]['key'];

/** Add an ICD-11 problem/diagnosis to a patient as NPCoreCondition. */
export default function NewProblemScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const medplum = useMedplum();
  const { user } = useAuth();
  const [choice, setChoice] = useState<IcdChoice>('BA00');
  const [customCode, setCustomCode] = useState('');
  const [customDisplay, setCustomDisplay] = useState('');
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string>();

  const save = async () => {
    if (!id || !user?.fhirRef.startsWith('Practitioner/')) {
      setFailure('A practitioner session and patient are required.');
      return;
    }
    const selected = COMMON_ICD11.find((c) => c.key === choice);
    const code = choice === 'custom' ? customCode.trim() : (selected?.key ?? '');
    const display = choice === 'custom' ? customDisplay.trim() : (selected?.display ?? '');
    if (!code || !display) {
      setFailure('ICD-11 code and display are required.');
      return;
    }
    setBusy(true);
    setFailure(undefined);
    try {
      await medplum.createResource<Condition>({
        resourceType: 'Condition',
        meta: npMeta('condition'),
        clinicalStatus: { coding: [{ system: 'http://terminology.hl7.org/CodeSystem/condition-clinical', code: 'active' }] },
        verificationStatus: { coding: [{ system: 'http://terminology.hl7.org/CodeSystem/condition-ver-status', code: 'confirmed' }] },
        code: { coding: [{ system: NP_CORE_SYSTEM.icd11, code, display }], text: display },
        subject: { reference: `Patient/${id}` },
        recordedDate: new Date().toISOString(),
        recorder: { reference: user.fhirRef },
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
      <PageHeader title="Add problem" resource="Condition · ICD-11" back />
      <Card style={{ gap: Tk.s12 }}>
        <Text style={TkText.meta}>All diagnoses are coded with ICD-11 (NP Core required binding).</Text>
        <Chips options={COMMON_ICD11.map((c) => ({ key: c.key, label: c.label }))} value={choice} onChange={setChoice} />
        {choice === 'custom' && (
          <View style={{ gap: Tk.s8 }}>
            <Field label="ICD-11 code" value={customCode} onChangeText={setCustomCode} placeholder="e.g. BA00" autoCapitalize="characters" />
            <Field label="Display" value={customDisplay} onChangeText={setCustomDisplay} placeholder="Diagnosis display" />
          </View>
        )}
        {failure && <Text style={[TkText.meta, { color: Tk.critical }]}>{failure}</Text>}
        <PillButton label="Save diagnosis" tone="accent" loading={busy} onPress={save} />
      </Card>
    </Screen>
  );
}
