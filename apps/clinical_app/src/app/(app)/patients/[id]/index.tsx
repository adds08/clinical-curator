import type { ImagingStudy, MedicationRequest, Observation } from '@medplum/fhirtypes';
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { formatName, observationValue } from '@/fhir/format';
import { conceptText, summarize } from '@/fhir/records';
import { useFhirList } from '@/fhir/use-list';
import { Tk, TkText } from '@/theme/tokens';
import { PageHeader, Row } from '@/ui/form';
import { Card, EmptyState, ErrorState, LoadingState, PillButton, Screen, StatusPill, type StatusTone } from '@/ui/kit';
import { go } from '@/ui/nav';

type Tab = 'overview' | 'encounters' | 'vitals' | 'labs' | 'meds' | 'immunizations' | 'imaging';
const TABS: { key: Tab; label: string }[] = [
  { key: 'overview', label: 'Overview' },
  { key: 'encounters', label: 'Encounters' },
  { key: 'vitals', label: 'Vitals' },
  { key: 'labs', label: 'Labs' },
  { key: 'meds', label: 'Meds' },
  { key: 'immunizations', label: 'Immunizations' },
  { key: 'imaging', label: 'Imaging' },
];

/** C3 Patient chart: tabbed clinical view, all scoped to subject=Patient/<id>. */
export default function PatientChart() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [tab, setTab] = useState<Tab>('overview');
  const patient = useFhirList('Patient', id ? { _id: id } : { _id: 'none' });
  const p = patient.items[0];

  if (!id) return <Screen><PageHeader title="Patient" back /><ErrorState message="No patient selected." /></Screen>;
  if (patient.loading) return <Screen><LoadingState /></Screen>;
  if (patient.error) return <Screen><PageHeader title="Patient" back /><ErrorState message={patient.error} onRetry={patient.reload} /></Screen>;

  return (
    <Screen>
      <PageHeader title={p ? formatName(p.name) : 'Patient'} resource="Patient" back />
      <View style={styles.tabs}>
        {TABS.map((t) => (
          <Text
            key={t.key}
            onPress={() => setTab(t.key)}
            style={[styles.tab, tab === t.key && styles.tabActive, { color: tab === t.key ? Tk.onDark : Tk.ink2 }]}>
            {t.label}
          </Text>
        ))}
      </View>
      {tab === 'overview' && <Overview id={id} />}
      {tab === 'encounters' && <EncountersTab id={id} />}
      {tab === 'vitals' && <VitalsTab id={id} />}
      {tab === 'labs' && <LabsTab id={id} />}
      {tab === 'meds' && <MedsTab id={id} />}
      {tab === 'immunizations' && <ImmunizationsTab id={id} />}
      {tab === 'imaging' && <ImagingTab id={id} />}
    </Screen>
  );
}

function Overview({ id }: { id: string }) {
  const conditions = useFhirList('Condition', { subject: `Patient/${id}` }, 'Condition');
  const meds = useFhirList('MedicationRequest', { subject: `Patient/${id}`, status: 'active' });
  const allergies = useFhirList('AllergyIntolerance', { patient: `Patient/${id}` });
  return (
    <View style={{ gap: Tk.s16 }}>
      <Card style={{ gap: Tk.s12 }}>
        <Row label="Active conditions" value={String(conditions.items.length)} />
        <Row label="Active medications" value={String(meds.items.length)} />
        <Row label="Allergies" value={String(allergies.items.length)} />
      </Card>
      <View style={styles.actions}>
        <PillButton label="Pre-visit brief" tone="light" icon="document-text-outline" onPress={() => go(`/patients/${id}/brief`)} />
        <PillButton label="Record vitals" tone="light" icon="pulse-outline" onPress={() => go(`/patients/${id}/vitals`)} />
        <PillButton label="Add problem" tone="light" icon="add" onPress={() => go(`/patients/${id}/problem`)} />
        <PillButton label="Immunize" tone="light" icon="shield-checkmark-outline" onPress={() => go(`/patients/${id}/immunization`)} />
        <PillButton label="New order" tone="light" icon="add" onPress={() => go(`/orders/new?patientId=${id}`)} />
        <PillButton label="Start encounter" tone="accent" icon="medkit-outline" onPress={() => go(`/encounters/new?patientId=${id}`)} />
      </View>
      {allergies.items.length > 0 && (
        <Card style={{ gap: Tk.s8 }}>
          <Text style={TkText.subtitle}>Allergies</Text>
          {allergies.items.map((a) => (
            <StatusPill key={a.id} label={`${conceptText(a.code)} · ${a.criticality ?? 'unknown'}`} tone={a.criticality === 'high' ? 'critical' : 'warning'} />
          ))}
        </Card>
      )}
    </View>
  );
}

function GenericList({ id, type, empty, onOpen }: { id: string; type: 'Encounter' | 'DiagnosticReport' | 'Immunization'; empty: string; onOpen?: (id: string) => void }) {
  const list = useFhirList(type, { subject: `Patient/${id}`, _sort: '-date' });
  return <ResourceCards list={list} empty={empty} onOpen={onOpen} />;
}

function EncountersTab({ id }: { id: string }) {
  return <GenericList id={id} type="Encounter" empty="No encounters." onOpen={(encId) => go(`/encounters/${encId}`)} />;
}
function LabsTab({ id }: { id: string }) {
  return <GenericList id={id} type="DiagnosticReport" empty="No lab reports." />;
}
function ImmunizationsTab({ id }: { id: string }) {
  return <GenericList id={id} type="Immunization" empty="No immunizations." />;
}

function ResourceCards({ list, empty, onOpen }: { list: ReturnType<typeof useFhirList>; empty: string; onOpen?: (id: string) => void }) {
  if (list.loading) return <LoadingState />;
  if (list.error) return <ErrorState message={list.error} onRetry={list.reload} />;
  if (list.items.length === 0) return <EmptyState icon="document-text-outline" title={empty} />;
  return (
    <View style={{ gap: Tk.s12 }}>
      {list.items.map((r) => {
        const s = summarize(r);
        return (
          <Card
            key={r.id}
            style={{ gap: Tk.s4 }}
            onPress={onOpen && r.id ? () => onOpen(r.id as string) : undefined}>
            <View style={styles.rowBetween}>
              <Text style={TkText.bodyMedium}>{s.title}</Text>
              {s.status && <StatusPill label={s.status} tone="neutral" />}
            </View>
            {!!s.subtitle && <Text style={TkText.meta}>{s.subtitle}</Text>}
            {s.date && <Text style={TkText.meta}>{s.date.slice(0, 10)}</Text>}
          </Card>
        );
      })}
    </View>
  );
}

function VitalsTab({ id }: { id: string }) {
  const obs = useFhirList('Observation', {
    subject: `Patient/${id}`,
    category: 'vital-signs',
    _sort: '-date',
  });
  if (obs.loading) return <LoadingState />;
  if (obs.error) return <ErrorState message={obs.error} onRetry={obs.reload} />;
  if (obs.items.length === 0) return <EmptyState icon="pulse-outline" title="No vitals recorded" />;
  const latest: Record<string, Observation> = {};
  for (const o of obs.items) {
    const code = o.code.coding?.[0]?.code ?? o.code.text ?? 'obs';
    if (!latest[code]) latest[code] = o;
  }
  return (
    <View style={styles.grid}>
      {Object.values(latest).map((o) => {
        const v = observationValue(o);
        return (
          <Card key={o.id} style={styles.tile}>
            <Text style={TkText.meta}>{o.code.text ?? conceptText(o.code)}</Text>
            <Text style={TkText.title}>{v.value} <Text style={TkText.meta}>{v.unit}</Text></Text>
          </Card>
        );
      })}
    </View>
  );
}

function MedsTab({ id }: { id: string }) {
  const meds = useFhirList('MedicationRequest', { subject: `Patient/${id}`, _sort: '-authoredon' });
  if (meds.loading) return <LoadingState />;
  if (meds.error) return <ErrorState message={meds.error} onRetry={meds.reload} />;
  if (meds.items.length === 0) return <EmptyState icon="medkit-outline" title="No medications" />;
  return (
    <View style={{ gap: Tk.s12 }}>
      {meds.items.map((m: MedicationRequest) => (
        <Card key={m.id} style={styles.rowBetween}>
          <View style={{ flex: 1 }}>
            <Text style={TkText.bodyMedium}>{conceptText(m.medicationCodeableConcept)}</Text>
            <Text style={TkText.meta}>{m.dosageInstruction?.[0]?.text ?? '—'}</Text>
          </View>
          <StatusPill label={m.status} tone={statusTone(m.status)} />
        </Card>
      ))}
    </View>
  );
}

function ImagingTab({ id }: { id: string }) {
  const studies = useFhirList('ImagingStudy', { subject: `Patient/${id}` });
  if (studies.loading) return <LoadingState />;
  if (studies.error) return <ErrorState message={studies.error} onRetry={studies.reload} />;
  if (studies.items.length === 0) return <EmptyState icon="images-outline" title="No imaging studies" />;
  return (
    <View style={{ gap: Tk.s12 }}>
      {studies.items.map((s: ImagingStudy) => (
        <Card key={s.id} style={{ gap: Tk.s4 }}>
          <Text style={TkText.bodyMedium}>{s.series?.[0]?.modality?.display ?? 'Imaging study'}</Text>
          <Text style={TkText.meta}>{`${s.numberOfSeries ?? 0} series · ${s.numberOfInstances ?? 0} instances`}</Text>
        </Card>
      ))}
    </View>
  );
}

function statusTone(status: string): StatusTone {
  return status === 'active' ? 'success' : status === 'stopped' || status === 'cancelled' ? 'critical' : 'neutral';
}

const styles = StyleSheet.create({
  tabs: { flexDirection: 'row', flexWrap: 'wrap', gap: Tk.s8 },
  tab: { paddingHorizontal: Tk.s12, paddingVertical: Tk.s8, borderRadius: Tk.rPill, backgroundColor: Tk.card },
  tabActive: { backgroundColor: Tk.ink },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: Tk.s8 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', gap: Tk.s12 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: Tk.s12 },
  tile: { flexGrow: 1, minWidth: 140, gap: Tk.s4 },
});
