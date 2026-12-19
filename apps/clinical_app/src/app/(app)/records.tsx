import type { Resource } from '@medplum/fhirtypes';
import { useMedplumProfile } from '@medplum/react-hooks';
import * as Print from 'expo-print';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { formatName } from '@/fhir/format';
import { RECORD_TABS, isRecordKind, recordsHtml, summarize, type RecordKind } from '@/fhir/records';
import { useFhirList } from '@/fhir/use-list';
import { Tk, TkText } from '@/theme/tokens';
import { go } from '@/ui/nav';
import { PageHeader } from '@/ui/form';
import { Card, EmptyState, ErrorState, LoadingState, PillButton, Screen, StatusPill } from '@/ui/kit';
import { Tabs } from '@/ui/tabs';

/** P4 Records: all PHR clinical record kinds (live) + PDF export. */
export default function RecordsScreen() {
  const profile = useMedplumProfile();
  const [tab, setTab] = useState<RecordKind>('Condition');
  const conditions = useFhirList('Condition');
  const encounters = useFhirList('Encounter');
  const reports = useFhirList('DiagnosticReport');
  const observations = useFhirList('Observation', { _sort: '-date', _count: 200 });
  const medications = useFhirList('MedicationRequest', { _sort: '-authoredon', _count: 200 });
  const allergies = useFhirList('AllergyIntolerance');
  const immunizations = useFhirList('Immunization');
  const documents = useFhirList('DocumentReference', { _sort: '-date', _count: 200 });
  const plans = useFhirList('CarePlan');
  const lists: Record<RecordKind, { items: Resource[]; loading: boolean; error?: string; reload: () => void }> = {
    Condition: conditions,
    Encounter: encounters,
    DiagnosticReport: reports,
    Observation: observations,
    MedicationRequest: medications,
    AllergyIntolerance: allergies,
    Immunization: immunizations,
    DocumentReference: documents,
    CarePlan: plans,
  };
  const current = lists[tab];
  const [exporting, setExporting] = useState(false);

  const exportPdf = async () => {
    setExporting(true);
    try {
      const name = profile?.resourceType === 'Patient' ? formatName(profile.name) : 'Patient';
      await Print.printAsync({ html: recordsHtml(name, RECORD_TABS.map((t) => ({ label: t.label, items: lists[t.key].items }))) });
    } catch (e) {
      console.warn('[records] PDF export failed', e);
    } finally {
      setExporting(false);
    }
  };

  return (
    <Screen>
      <PageHeader title="Records" resource="Condition · Encounter · DiagnosticReport · Observation · MedicationRequest · DocumentReference" />
      <Tabs
        tabs={RECORD_TABS.map((t) => ({ key: t.key, label: t.label, count: lists[t.key].loading ? undefined : lists[t.key].items.length }))}
        active={tab}
        onChange={(k) => isRecordKind(k) && setTab(k)}
      />
      {current.loading ? (
        <LoadingState label="Loading records…" />
      ) : current.error ? (
        <ErrorState message={current.error} onRetry={current.reload} />
      ) : current.items.length === 0 ? (
        <EmptyState icon="folder-open-outline" title={`No ${tab} records`} />
      ) : (
        <View style={styles.list}>
          {current.items.map((r) => {
            const s = summarize(r);
            return (
              <Pressable key={r.id} accessibilityRole="button" onPress={() => go(`/records/${tab}/${r.id}`)}>
                <Card style={styles.row}>
                  <View style={styles.grow}>
                    <Text style={TkText.subtitle}>{s.title}</Text>
                    {!!s.subtitle && <Text style={TkText.meta} numberOfLines={2}>{s.subtitle}</Text>}
                    {s.date && <Text style={TkText.meta}>{s.date.slice(0, 10)}</Text>}
                  </View>
                  {s.status && <StatusPill label={s.status} tone="neutral" />}
                </Card>
              </Pressable>
            );
          })}
        </View>
      )}
      <PillButton label="Export PDF" icon="document-outline" tone="light" loading={exporting} onPress={exportPdf} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  list: { gap: Tk.s12 },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: Tk.s12 },
  grow: { flex: 1, gap: Tk.s4 },
});
