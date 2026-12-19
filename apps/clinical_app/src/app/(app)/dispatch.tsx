import { normalizeErrorString } from '@medplum/core';
import type { Patient, ServiceRequest, Task } from '@medplum/fhirtypes';
import { useMedplum } from '@medplum/react-hooks';
import { useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { refId } from '@/fhir/format';
import { useFhirList } from '@/fhir/use-list';
import { Tk, TkText } from '@/theme/tokens';
import { PageHeader } from '@/ui/form';
import { Card, EmptyState, ErrorState, LoadingState, PillButton, Screen, StatusPill, type StatusTone } from '@/ui/kit';

const AMBULANCE_SYSTEM = 'urn:clinical-curator:service';
const NEXT: Partial<Record<Task['status'], Task['status']>> = {
  requested: 'accepted',
  accepted: 'in-progress',
  'in-progress': 'completed',
};
const LABEL: Partial<Record<Task['status'], string>> = {
  requested: 'Requested',
  accepted: 'Accepted',
  'in-progress': 'On the way',
  completed: 'Completed',
};
const TONE: Partial<Record<Task['status'], StatusTone>> = {
  requested: 'warning',
  accepted: 'info',
  'in-progress': 'accent',
  completed: 'success',
  cancelled: 'critical',
  rejected: 'critical',
};

/** Hospital emergency dispatch board: ambulance ServiceRequests + live Task progression. */
export default function DispatchScreen() {
  const medplum = useMedplum();
  const requests = useFhirList('ServiceRequest', { _sort: '-authored', _count: 200 }, 'ServiceRequest');
  const tasks = useFhirList('Task', { _sort: '-authored-on', _count: 300 }, 'Task');
  const patients = useFhirList('Patient', { _count: 500 });
  const [busyId, setBusyId] = useState<string>();
  const [failure, setFailure] = useState<string>();

  const patientMap = useMemo(() => {
    const map: Record<string, Patient> = {};
    for (const p of patients.items) if (p.id) map[p.id] = p;
    return map;
  }, [patients.items]);

  const dispatchRequests = requests.items.filter((r: ServiceRequest) =>
    r.code?.coding?.some((c) => c.system === AMBULANCE_SYSTEM && c.code === 'ambulance'),
  );
  const taskFor = (r: ServiceRequest) => tasks.items.find((t) => refId(t.focus) === r.id);

  const advance = async (task: Task) => {
    const next = NEXT[task.status];
    if (!task.id || !next) return;
    setBusyId(task.id);
    setFailure(undefined);
    try {
      await medplum.updateResource<Task>({
        ...task,
        status: next,
        lastModified: new Date().toISOString(),
      });
      tasks.reload();
    } catch (e) {
      setFailure(normalizeErrorString(e));
    } finally {
      setBusyId(undefined);
    }
  };

  if (requests.loading || tasks.loading || patients.loading) return <Screen><LoadingState label="Loading dispatch board…" /></Screen>;
  const error = requests.error ?? tasks.error;
  if (error) return <Screen><ErrorState message={error} onRetry={requests.reload} /></Screen>;

  return (
    <Screen>
      <PageHeader title="Emergency dispatch" resource="ServiceRequest · Task" back />
      {failure && <Text style={[TkText.meta, { color: Tk.critical }]}>{failure}</Text>}
      {dispatchRequests.length === 0 ? (
        <EmptyState icon="car-outline" title="No ambulance requests" body="New SOS requests from the PHR appear here in real time." />
      ) : (
        <View style={{ gap: Tk.s12 }}>
          {dispatchRequests.map((req) => {
            const task = taskFor(req);
            const status = task?.status ?? 'requested';
            const pid = req.subject?.reference?.split('/')[1];
            const patient = pid ? patientMap[pid] : undefined;
            const patientName = patient?.name?.[0]?.text ?? [patient?.name?.[0]?.given?.join(' '), patient?.name?.[0]?.family].filter(Boolean).join(' ') ?? 'Patient';
            const next = task ? NEXT[task.status] : undefined;
            return (
              <Card key={req.id} style={styles.card}>
                <View style={styles.top}>
                  <View style={{ flex: 1 }}>
                    <Text style={TkText.title}>{patientName}</Text>
                    <Text style={TkText.meta}>{req.note?.[0]?.text ?? 'No pickup note'}</Text>
                  </View>
                  <StatusPill label={LABEL[status] ?? status} tone={TONE[status] ?? 'neutral'} />
                </View>
                <Text style={TkText.meta}>Requested {(req.authoredOn ?? '').replace('T', ' ').slice(0, 16)}</Text>
                {task && next && (
                  <PillButton
                    label={`Mark ${LABEL[next] ?? next}`}
                    tone="accent"
                    loading={busyId === task.id}
                    onPress={() => advance(task)}
                  />
                )}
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
});
