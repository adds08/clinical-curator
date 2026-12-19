import { normalizeErrorString } from '@medplum/core';
import type { Communication, DiagnosticReport, Patient } from '@medplum/fhirtypes';
import { useMedplum } from '@medplum/react-hooks';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { useAuth } from '@/auth/auth-context';
import { conceptText } from '@/fhir/records';
import { useFhirList } from '@/fhir/use-list';
import { Tk, TkText } from '@/theme/tokens';
import { PageHeader, Row } from '@/ui/form';
import { Card, EmptyState, ErrorState, LoadingState, PillButton, Screen, StatusPill } from '@/ui/kit';

const RELEASE_TAG = 'urn:clinical-curator:report-release';
const RELEASE_CODE = 'released-to-patient';

function isReleased(report: DiagnosticReport): boolean {
  return (report.meta?.tag ?? []).some((t) => t.system === RELEASE_TAG && t.code === RELEASE_CODE);
}

/** EMR results inbox: diagnostic reports with review/release-to-patient action. */
export default function ResultsScreen() {
  const medplum = useMedplum();
  const { user } = useAuth();
  const reports = useFhirList('DiagnosticReport', { _sort: '-issued', _count: 200 }, 'DiagnosticReport');
  const patients = useFhirList('Patient', { _count: 500 });
  const [busyId, setBusyId] = useState<string>();
  const [failure, setFailure] = useState<string>();
  const [ok, setOk] = useState<string>();

  const patientMap = useMemo(() => {
    const map: Record<string, Patient> = {};
    for (const p of patients.items) if (p.id) map[p.id] = p;
    return map;
  }, [patients.items]);

  const release = async (report: DiagnosticReport) => {
    if (!report.id || !user) return;
    const subjectRef = report.subject?.reference;
    if (!subjectRef?.startsWith('Patient/')) {
      setFailure('Report has no Patient subject.');
      return;
    }
    setBusyId(report.id);
    setFailure(undefined);
    setOk(undefined);
    try {
      const now = new Date().toISOString();
      const title = conceptText(report.code) ?? 'Report';
      await medplum.createResource<Communication>({
        resourceType: 'Communication',
        status: 'completed',
        category: [{ text: 'Notification' }],
        recipient: [{ reference: subjectRef }],
        sender: { reference: user.fhirRef },
        sent: now,
        about: [{ reference: `DiagnosticReport/${report.id}` }],
        payload: [{ contentString: `Your ${title} report is ready. Open Records to view the results.` }],
      });
      await medplum.updateResource<DiagnosticReport>({
        ...report,
        meta: {
          ...report.meta,
          tag: [...(report.meta?.tag ?? []), { system: RELEASE_TAG, code: RELEASE_CODE, display: 'Released to patient' }],
        },
      });
      setOk(`${title} released to patient.`);
      reports.reload();
    } catch (e) {
      setFailure(normalizeErrorString(e));
    } finally {
      setBusyId(undefined);
    }
  };

  if (reports.loading || patients.loading) return <Screen><LoadingState label="Loading results…" /></Screen>;
  if (reports.error) return <Screen><ErrorState message={reports.error} onRetry={reports.reload} /></Screen>;

  return (
    <Screen>
      <PageHeader title="Results inbox" resource="DiagnosticReport" back />
      {failure && <Text style={[TkText.meta, { color: Tk.critical }]}>{failure}</Text>}
      {ok && <Text style={[TkText.meta, { color: Tk.success }]}>{ok}</Text>}
      {reports.items.length === 0 ? (
        <EmptyState icon="flask-outline" title="No diagnostic reports" />
      ) : (
        <View style={{ gap: Tk.s12 }}>
          {reports.items.map((report) => {
            const patientId = report.subject?.reference?.split('/')[1];
            const patient = patientId ? patientMap[patientId] : undefined;
            const category = report.category?.[0]?.coding?.[0]?.code ?? 'report';
            const released = isReleased(report);
            const busy = busyId === report.id;
            return (
              <Card key={report.id} style={styles.card}>
                <View style={styles.top}>
                  <View style={{ flex: 1 }}>
                    <Text style={TkText.title}>{conceptText(report.code) ?? 'Diagnostic report'}</Text>
                    <Text style={TkText.meta}>
                      {[patient ? `${patient.name?.[0]?.given?.join(' ') ?? ''} ${patient.name?.[0]?.family ?? ''}`.trim() : 'Unknown patient', report.issued?.slice(0, 10), category]
                        .filter(Boolean)
                        .join(' · ')}
                    </Text>
                  </View>
                  <StatusPill label={released ? 'released' : report.status} tone={released ? 'success' : report.status === 'final' ? 'info' : 'warning'} />
                </View>
                <Row label="Result entries" value={String(report.result?.length ?? 0)} />
                {report.conclusion && <Text style={TkText.body}>{report.conclusion}</Text>}
                <View style={styles.actions}>
                  {patientId && (
                    <PillButton label="Open chart" tone="light" onPress={() => router.push(`/patients/${patientId}` as never)} />
                  )}
                  {!released && (
                    <PillButton label="Release to patient" tone="accent" loading={busy} onPress={() => release(report)} />
                  )}
                </View>
              </Card>
            );
          })}
        </View>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: { gap: Tk.s8 },
  top: { flexDirection: 'row', alignItems: 'center', gap: Tk.s12 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: Tk.s8 },
});
