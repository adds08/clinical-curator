import type { MedicationRequest } from '@medplum/fhirtypes';
import { useLocalSearchParams } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

import { AskAiPanel } from '@/features/practitioner/ask-ai';
import { computeConflictFlags } from '@/fhir/conflicts';
import { conceptText } from '@/fhir/records';
import { formatName } from '@/fhir/format';
import { useFhirList } from '@/fhir/use-list';
import { Tk, TkText } from '@/theme/tokens';
import { PageHeader } from '@/ui/form';
import { Card, EmptyState, ErrorState, LoadingState, Screen, SectionHeader, StatusPill } from '@/ui/kit';

/** C4 Pre-visit brief: reason, history, current meds, allergies, conflict flags, Ask-AI. */
export default function PreVisitBrief() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const patient = useFhirList('Patient', id ? { _id: id } : { _id: 'none' });
  const encounters = useFhirList('Encounter', id ? { subject: `Patient/${id}`, _sort: '-date' } : { _id: 'none' });
  const conditions = useFhirList('Condition', id ? { subject: `Patient/${id}` } : { _id: 'none' });
  const meds = useFhirList('MedicationRequest', id ? { subject: `Patient/${id}`, status: 'active' } : { _id: 'none' });
  const allergies = useFhirList('AllergyIntolerance', id ? { patient: `Patient/${id}` } : { _id: 'none' });

  const p = patient.items[0];
  if (patient.loading || meds.loading || allergies.loading || encounters.loading || conditions.loading) return <Screen><LoadingState /></Screen>;
  const failed = [patient.error, encounters.error, conditions.error, meds.error, allergies.error].find(Boolean);
  if (failed) return <Screen><PageHeader title="Pre-visit brief" resource="Encounter" back /><ErrorState message={failed} /></Screen>;

  const name = p ? formatName(p.name) : 'Patient';
  const lastEnc = encounters.items[0];
  const reason =
    lastEnc?.reasonCode?.[0] ? conceptText(lastEnc.reasonCode[0]) : lastEnc?.type?.[0] ? conceptText(lastEnc.type[0]) : undefined;
  const conflicts = computeConflictFlags(meds.items as MedicationRequest[], allergies.items);

  const context = [
    `Patient: ${name}`,
    reason ? `Reason for visit: ${reason}` : '',
    `Conditions: ${conditions.items.map((c) => conceptText(c.code)).join(', ') || 'none'}`,
    `Active medications: ${meds.items.map((m) => conceptText(m.medicationCodeableConcept)).join(', ') || 'none'}`,
    `Allergies: ${allergies.items.map((a) => conceptText(a.code)).join(', ') || 'none'}`,
  ]
    .filter(Boolean)
    .join('\n');

  return (
    <Screen>
      <PageHeader title={`Pre-visit brief · ${name}`} resource="Encounter" back />

      <Card style={{ gap: Tk.s8 }}>
        <SectionHeader title="Reason" />
        <Text style={TkText.bodyMedium}>{reason ?? 'No recorded reason yet.'}</Text>
        <Text style={TkText.meta}>
          {[p && `DOB ${p.birthDate ?? '—'}`, p && `Age ${p.birthDate ? ageFrom(p.birthDate) : '—'}`].filter(Boolean).join(' · ')}
        </Text>
      </Card>

      {conflicts.length > 0 && (
        <Card style={{ gap: Tk.s8 }}>
          <SectionHeader title="Conflict flags" />
          <Text style={TkText.meta}>Heuristic substance-group match — review, not an authoritative interaction check.</Text>
          {conflicts.map((f, i) => (
            <View key={i} style={styles.conflict}>
              <StatusPill label={f.level} tone={f.level === 'critical' ? 'critical' : 'warning'} />
              <Text style={TkText.body}>{f.message}</Text>
            </View>
          ))}
        </Card>
      )}

      <Card style={{ gap: Tk.s8 }}>
        <SectionHeader title="Active medications" />
        {meds.items.length === 0 && <Text style={TkText.meta}>None active.</Text>}
        {meds.items.map((m) => (
          <Text key={m.id} style={TkText.body}>• {conceptText(m.medicationCodeableConcept)} — {m.dosageInstruction?.[0]?.text ?? '—'}</Text>
        ))}
      </Card>

      <Card style={{ gap: Tk.s8 }}>
        <SectionHeader title="Allergies" />
        {allergies.items.length === 0 && <Text style={TkText.meta}>No known allergies.</Text>}
        {allergies.items.map((a) => (
          <StatusPill key={a.id} label={`${conceptText(a.code)} · ${a.criticality ?? 'unknown'}`} tone={a.criticality === 'high' ? 'critical' : 'warning'} />
        ))}
      </Card>

      <Card style={{ gap: Tk.s8 }}>
        <SectionHeader title="History" />
        {conditions.items.length === 0 && <EmptyState icon="pulse-outline" title="No active conditions" />}
        {conditions.items.map((c) => (
          <Text key={c.id} style={TkText.body}>• {conceptText(c.code)}</Text>
        ))}
      </Card>

      <AskAiPanel context={context} />
    </Screen>
  );
}

function ageFrom(birthDate: string): number {
  const now = new Date();
  const b = new Date(birthDate);
  let age = now.getFullYear() - b.getFullYear();
  const m = now.getMonth() - b.getMonth();
  if (m < 0 || (m === 0 && now.getDate() < b.getDate())) age -= 1;
  return age;
}

const styles = StyleSheet.create({
  conflict: { flexDirection: 'row', alignItems: 'center', gap: Tk.s8, flexWrap: 'wrap' },
});
