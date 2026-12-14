import type { CarePlan } from '@medplum/fhirtypes';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { formatName } from '@/fhir/format';
import { conceptText } from '@/fhir/records';
import { useFhirList } from '@/fhir/use-list';
import { Tk, TkText } from '@/theme/tokens';
import { PageHeader, Row } from '@/ui/form';
import { Card, EmptyState, ErrorState, LoadingState, Screen, SectionHeader, StatusPill } from '@/ui/kit';

/** C9 NCD tracking: active CarePlans with their Goals and recent vital-sign trends. */
export default function NcdScreen() {
  const carePlans = useFhirList('CarePlan', { status: 'active', _sort: '-date' }, 'CarePlan');
  const [selectedId, setSelectedId] = useState<string>();

  if (carePlans.loading) return <Screen><LoadingState label="Loading care plans…" /></Screen>;
  if (carePlans.error) return <Screen><PageHeader title="NCD tracking" resource="CarePlan" /><ErrorState message={carePlans.error} onRetry={carePlans.reload} /></Screen>;

  return (
    <Screen>
      <PageHeader title="NCD tracking" resource="CarePlan" />
      {carePlans.items.length === 0 ? (
        <EmptyState icon="pulse-outline" title="No active care plans" body="Chronic-disease care plans appear here." />
      ) : (
        <Card style={{ gap: Tk.s8 }}>
          {carePlans.items.map((c) => (
            <Text key={c.id} onPress={() => setSelectedId(c.id)} style={[TkText.bodyMedium, styles.item, selectedId === c.id && styles.itemActive]}>
              {c.title ?? c.description ?? 'Care plan'}
            </Text>
          ))}
        </Card>
      )}
      {selectedId && <CarePlanDetail plan={carePlans.items.find((c) => c.id === selectedId)} />}
    </Screen>
  );
}

function CarePlanDetail({ plan }: { plan?: CarePlan }) {
  const patientRef = plan?.subject?.reference ?? '';
  const patientId = patientRef.split('/')[1];
  const patient = useFhirList('Patient', patientId ? { _id: patientId } : { _id: 'none' });
  const goals = useFhirList('Goal', patientRef ? { subject: patientRef } : { _id: 'none' }, 'Goal');
  const obs = useFhirList('Observation', patientRef ? { subject: patientRef, category: 'vital-signs', _sort: '-date' } : { _id: 'none' });
  if (!plan || !patientRef) return null;
  const p = patient.items[0];

  return (
    <View style={{ gap: Tk.s16 }}>
      <Card style={{ gap: Tk.s8 }}>
        <SectionHeader title={plan.title ?? 'Care plan'} />
        <Row label="Patient" value={p ? formatName(p.name) : patientRef} />
        {plan.period?.start && <Row label="Started" value={plan.period.start.slice(0, 10)} />}
        {plan.description && <Text style={TkText.meta}>{plan.description}</Text>}
      </Card>

      <Card style={{ gap: Tk.s12 }}>
        <SectionHeader title="Goals" />
        {goals.loading ? <LoadingState /> : goals.error ? <Text style={[TkText.meta, { color: Tk.critical }]}>{goals.error}</Text> : goals.items.length === 0 ? <Text style={TkText.meta}>No active goals.</Text> : goals.items.map((g) => (
          <View key={g.id} style={styles.goal}>
            <View style={{ flex: 1 }}>
              <Text style={TkText.bodyMedium}>{conceptText(g.target?.[0]?.measure) }</Text>
              <Text style={TkText.meta}>
                Target: {g.target?.[0]?.detailString ?? g.target?.[0]?.detailQuantity?.value ?? '—'}
                {g.target?.[0]?.dueDate ? ` · by ${String(g.target[0].dueDate).slice(0, 10)}` : ''}
              </Text>
            </View>
            <StatusPill label={g.lifecycleStatus} tone={g.lifecycleStatus === 'completed' ? 'success' : 'info'} />
          </View>
        ))}
      </Card>

      <Card style={{ gap: Tk.s12 }}>
        <SectionHeader title="Vital-sign trends" />
        {obs.loading ? <LoadingState /> : obs.error ? <Text style={[TkText.meta, { color: Tk.critical }]}>{obs.error}</Text> : <Trends items={obs.items} />}
      </Card>
    </View>
  );
}

function Trends({ items }: { items: { id?: string; code: { text?: string; coding?: { display?: string; code?: string }[] }; valueQuantity?: { value?: number }; effectiveDateTime?: string }[] }) {
  // Group numeric observations by code, newest first, then plot the last 8 chronologically.
  const byCode: Record<string, number[]> = {};
  for (const o of items) {
    if (o.valueQuantity?.value === undefined) continue;
    const code = o.code.coding?.[0]?.code ?? o.code.text ?? 'obs';
    (byCode[code] ??= []).push(o.valueQuantity.value);
  }
  const series = Object.entries(byCode).map(([code, values]) => ({ code, label: items.find((o) => (o.code.coding?.[0]?.code ?? o.code.text) === code)?.code.text ?? code, values: values.slice(0, 8).reverse() }));

  if (series.length === 0) return <Text style={TkText.meta}>No numeric vitals to chart.</Text>;
  return (
    <View style={{ gap: Tk.s16 }}>
      {series.map((s) => {
        const max = Math.max(...s.values, 1);
        const last = s.values[s.values.length - 1];
        return (
          <View key={s.code} style={{ gap: Tk.s4 }}>
            <Text style={TkText.meta}>{s.label} · {last}</Text>
            <View style={styles.spark}>
              {s.values.map((v, i) => (
                <View key={i} style={[styles.bar, { height: Math.max(4, Math.round((v / max) * 40)) }]} />
              ))}
            </View>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  item: { paddingVertical: Tk.s8, borderBottomWidth: 1, borderBottomColor: Tk.hairline },
  itemActive: { color: Tk.accent },
  goal: { flexDirection: 'row', alignItems: 'center', gap: Tk.s12 },
  spark: { flexDirection: 'row', alignItems: 'flex-end', gap: Tk.s4, height: 40 },
  bar: { width: 10, backgroundColor: Tk.accent, borderRadius: Tk.r10 },
});
