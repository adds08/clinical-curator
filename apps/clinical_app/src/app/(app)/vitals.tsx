import { normalizeErrorString } from '@medplum/core';
import { useMedplum, useMedplumProfile } from '@medplum/react-hooks';
import { useState } from 'react';
import { Text, View } from 'react-native';

import { observationValue } from '@/fhir/format';
import { useFhirList } from '@/fhir/use-list';
import { buildVital, RANGES, VITALS, type VitalKey } from '@/fhir/vitals';
import { Tk, TkText } from '@/theme/tokens';
import { Chips, Field, PageHeader, Row } from '@/ui/form';
import { Card, EmptyState, ErrorState, LoadingState, PillButton, Screen, SectionHeader } from '@/ui/kit';

/** P7 Self-reported vitals → Observation (category vital-signs, performer = Patient). */
export default function VitalsScreen() {
  const medplum = useMedplum();
  const profile = useMedplumProfile();
  const history = useFhirList('Observation', { code: VITALS.map((v) => v.loinc).join(','), _sort: '-date' }, 'Observation');
  const [key, setKey] = useState<VitalKey>('bp');
  const [value, setValue] = useState('');
  const [diastolic, setDiastolic] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; ok: boolean }>();
  const def = VITALS.find((v) => v.key === key) ?? VITALS[0];

  const save = async () => {
    if (profile?.resourceType !== 'Patient') return;
    const primary = Number(value);
    const second = Number(diastolic);
    const [min, max] = RANGES[key];
    const bad = (n: number) => !Number.isFinite(n) || n < min || n > max;
    if (bad(primary) || (key === 'bp' && bad(second))) {
      setMessage({ text: `Enter a value between ${min} and ${max} ${def.unit}.`, ok: false });
      return;
    }
    setBusy(true);
    setMessage(undefined);
    try {
      await medplum.createResource(
        buildVital(def, { reference: `Patient/${profile.id}` }, key === 'bp' ? { systolic: primary, diastolic: second } : { value: primary }),
      );
      setValue('');
      setDiastolic('');
      setMessage({ text: 'Saved.', ok: true });
      history.reload();
    } catch (e) {
      setMessage({ text: normalizeErrorString(e), ok: false });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen>
      <PageHeader title="Vitals" resource="Observation" back />
      <Card style={{ gap: Tk.s12 }}>
        <SectionHeader title="Add a reading" />
        <Chips options={VITALS.map((v) => ({ key: v.key, label: v.label }))} value={key} onChange={setKey} />
        <Field label={key === 'bp' ? `Systolic (${def.unit})` : `${def.label} (${def.unit})`} value={value} onChangeText={setValue} keyboardType="decimal-pad" />
        {key === 'bp' && <Field label={`Diastolic (${def.unit})`} value={diastolic} onChangeText={setDiastolic} keyboardType="decimal-pad" />}
        {message && <Text style={[TkText.meta, { color: message.ok ? Tk.success : Tk.critical }]}>{message.text}</Text>}
        <PillButton label="Save reading" tone="accent" loading={busy} onPress={save} />
      </Card>
      <View style={{ gap: Tk.s12 }}>
        <SectionHeader title="History" />
        {history.loading ? <LoadingState /> : history.error ? <ErrorState message={history.error} onRetry={history.reload} /> : history.items.length === 0 ? (
          <EmptyState icon="pulse-outline" title="No readings yet" />
        ) : (
          <Card style={{ gap: Tk.s12 }}>
            {history.items.map((o) => {
              const v = observationValue(o);
              return <Row key={o.id} label={`${o.code?.text ?? o.code?.coding?.[0]?.display ?? 'Vital'} · ${(o.effectiveDateTime ?? '').slice(0, 10)}`} value={`${v.value} ${v.unit}`.trim()} />;
            })}
          </Card>
        )}
      </View>
    </Screen>
  );
}
