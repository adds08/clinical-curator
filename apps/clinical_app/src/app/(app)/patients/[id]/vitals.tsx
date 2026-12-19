import { normalizeErrorString } from '@medplum/core';
import type { Observation } from '@medplum/fhirtypes';
import { useMedplum } from '@medplum/react-hooks';
import { useLocalSearchParams, router } from 'expo-router';
import { useState } from 'react';
import { Text, View } from 'react-native';

import { useAuth } from '@/auth/auth-context';
import { NP_CORE_SYSTEM, npMeta } from '@/fhir/np-core';
import { VITALS, type VitalKey } from '@/fhir/vitals';
import { Tk, TkText } from '@/theme/tokens';
import { Chips, Field, PageHeader } from '@/ui/form';
import { Card, PillButton, Screen } from '@/ui/kit';

const LOINC = 'http://loinc.org';

/** Practitioner vitals entry for a patient; writes NP Core-profiled Observation(s). */
export default function PatientVitalsScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const medplum = useMedplum();
  const { user } = useAuth();
  const [key, setKey] = useState<VitalKey>('bp');
  const [value, setValue] = useState('');
  const [diastolic, setDiastolic] = useState('');
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string>();
  const def = VITALS.find((v) => v.key === key) ?? VITALS[0];

  const save = async () => {
    if (!id || !user?.fhirRef.startsWith('Practitioner/')) {
      setFailure('A practitioner session and patient are required.');
      return;
    }
    const numeric = Number(value);
    if (!Number.isFinite(numeric)) {
      setFailure('Enter a numeric value.');
      return;
    }
    let observation: Observation;
    if (key === 'bp') {
      const dia = Number(diastolic);
      if (!Number.isFinite(dia)) {
        setFailure('Enter both systolic and diastolic values.');
        return;
      }
      observation = {
        resourceType: 'Observation',
        meta: npMeta('bloodPressure'),
        status: 'final',
        category: [{ coding: [{ system: NP_CORE_SYSTEM.observationCategory, code: 'vital-signs', display: 'Vital Signs' }] }],
        code: { coding: [{ system: LOINC, code: def.loinc, display: def.display }], text: 'Blood pressure' },
        subject: { reference: `Patient/${id}` },
        performer: [{ reference: user.fhirRef }],
        effectiveDateTime: new Date().toISOString(),
        component: [
          {
            code: { coding: [{ system: LOINC, code: '8480-6', display: 'Systolic blood pressure' }] },
            valueQuantity: { value: numeric, unit: 'mmHg', system: 'http://unitsofmeasure.org', code: 'mm[Hg]' },
          },
          {
            code: { coding: [{ system: LOINC, code: '8462-4', display: 'Diastolic blood pressure' }] },
            valueQuantity: { value: dia, unit: 'mmHg', system: 'http://unitsofmeasure.org', code: 'mm[Hg]' },
          },
        ],
      };
    } else {
      observation = {
        resourceType: 'Observation',
        meta: npMeta(def.profile),
        status: 'final',
        category: [
          {
            coding: [
              {
                system: NP_CORE_SYSTEM.observationCategory,
                code: def.category,
                display: def.category === 'laboratory' ? 'Laboratory' : 'Vital Signs',
              },
            ],
          },
        ],
        code: { coding: [{ system: LOINC, code: def.loinc, display: def.display }], text: def.label },
        subject: { reference: `Patient/${id}` },
        performer: [{ reference: user.fhirRef }],
        effectiveDateTime: new Date().toISOString(),
        valueQuantity: { value: numeric, unit: def.unit, system: 'http://unitsofmeasure.org', code: def.ucum },
      };
    }
    setBusy(true);
    setFailure(undefined);
    try {
      await medplum.createResource(observation);
      router.back();
    } catch (e) {
      setFailure(normalizeErrorString(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen>
      <PageHeader title="Record vitals" resource="Observation · NP Core" back />
      <Card style={{ gap: Tk.s12 }}>
        <Chips options={VITALS.map((v) => ({ key: v.key, label: v.label }))} value={key} onChange={setKey} />
        <Field
          label={key === 'bp' ? 'Systolic (mmHg)' : `${def.label} (${def.unit})`}
          value={value}
          onChangeText={setValue}
          keyboardType="decimal-pad"
          placeholder={key === 'bp' ? '120' : 'Enter value'}
        />
        {key === 'bp' && (
          <View>
            <Field label="Diastolic (mmHg)" value={diastolic} onChangeText={setDiastolic} keyboardType="decimal-pad" placeholder="80" />
          </View>
        )}
        {failure && <Text style={[TkText.meta, { color: Tk.critical }]}>{failure}</Text>}
        <Text style={TkText.meta}>Saves {NP_CORE_SYSTEM.observationCategory} NP Core profile observation with LOINC/UCUM.</Text>
        <PillButton label="Save observation" tone="accent" loading={busy} onPress={save} />
      </Card>
    </Screen>
  );
}
