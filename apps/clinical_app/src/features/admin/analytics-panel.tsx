import { normalizeErrorString } from '@medplum/core';
import { useMedplum } from '@medplum/react-hooks';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { executeBot } from '@/fhir/bots';
import { useFhirList } from '@/fhir/use-list';
import { Tk, TkText } from '@/theme/tokens';
import { Card, EmptyState, ErrorState, LoadingState, PillButton, ResourceTag, SectionHeader } from '@/ui/kit';

/** A5 analytics: run the `analytics` bot and chart the latest MeasureReport. */
export function AnalyticsPanel() {
  const medplum = useMedplum();
  const reports = useFhirList('MeasureReport', { _sort: '-date', _count: '5' }, 'MeasureReport');
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string>();

  const run = async () => {
    setBusy(true);
    setFailure(undefined);
    try {
      await executeBot(medplum, 'analytics', {});
      reports.reload();
    } catch (e) {
      setFailure(normalizeErrorString(e));
    } finally {
      setBusy(false);
    }
  };

  const latest = reports.items[0];
  const groups = (latest?.group ?? []).map((g) => ({
    label: g.code?.text ?? g.code?.coding?.[0]?.code ?? 'metric',
    value: (g.extension?.[0] as { valueInteger?: number } | undefined)?.valueInteger ?? 0,
  }));
  const max = Math.max(1, ...groups.map((g) => g.value));

  return (
    <View style={{ gap: Tk.s16 }}>
      <Card style={{ gap: Tk.s12 }}>
        <SectionHeader title="Activity report" />
        <Text style={TkText.meta}>
          The analytics bot aggregates Encounters, Appointments, orders, prescriptions, verifications and
          vitals into a MeasureReport. This stack has no cron container, so run it manually.
        </Text>
        {failure && <Text style={[TkText.meta, { color: Tk.critical }]}>{failure}</Text>}
        <PillButton label="Run analytics" tone="accent" icon="bar-chart-outline" loading={busy} onPress={run} />
      </Card>

      {reports.loading ? (
        <LoadingState label="Loading reports…" />
      ) : reports.error ? (
        <ErrorState message={reports.error} onRetry={reports.reload} />
      ) : !latest ? (
        <EmptyState icon="bar-chart-outline" title="No MeasureReport yet" body="Run analytics to create the first report." />
      ) : (
        <Card style={{ gap: Tk.s12 }}>
          <View style={styles.reportTop}>
            <ResourceTag name="MeasureReport" />
            <Text style={TkText.meta}>{latest.date?.slice(0, 16).replace('T', ' ')}</Text>
          </View>
          {groups.map((g) => (
            <View key={g.label} style={{ gap: Tk.s4 }}>
              <Text style={TkText.meta}>
                {g.label} · {g.value}
              </Text>
              <View style={styles.track}>
                <View style={[styles.fill, { width: `${Math.round((g.value / max) * 100)}%` }]} />
              </View>
            </View>
          ))}
        </Card>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  reportTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  track: { height: 8, borderRadius: Tk.rPill, backgroundColor: Tk.chip, overflow: 'hidden' },
  fill: { height: 8, borderRadius: Tk.rPill, backgroundColor: Tk.accent },
});
