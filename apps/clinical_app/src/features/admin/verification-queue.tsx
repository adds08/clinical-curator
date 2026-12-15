import { normalizeErrorString } from '@medplum/core';
import type { Task } from '@medplum/fhirtypes';
import { useMedplum } from '@medplum/react-hooks';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { useAuth } from '@/auth/auth-context';
import { decideVerification, readBinaryText } from '@/fhir/admin-ops';
import { useFhirList } from '@/fhir/use-list';
import { Tk, TkText } from '@/theme/tokens';
import { Row } from '@/ui/form';
import { Card, EmptyState, ErrorState, LoadingState, PillButton, SectionHeader, StatusPill } from '@/ui/kit';

/** A1 verification queue: approve/reject practitioner NMC requests (Task + DocumentReference). */
export function VerificationQueue() {
  // `-authored-on` is the supported Task sort key on this server (verified; plain
  // `-authored` and `-lastModified` return 400).
  const pending = useFhirList('Task', { status: 'requested', intent: 'order', _sort: '-authored-on' }, 'Task');
  const decided = useFhirList('Task', { status: 'completed,rejected', intent: 'order', _sort: '-authored-on', _count: '10' });

  if (pending.loading) return <LoadingState label="Loading queue…" />;
  if (pending.error) return <ErrorState message={pending.error} onRetry={pending.reload} />;

  return (
    <View style={{ gap: Tk.s12 }}>
      <SectionHeader title="Awaiting review" />
      {pending.items.length === 0 ? (
        <EmptyState icon="shield-checkmark-outline" title="Queue empty" body="Submitted NMC verifications appear here." />
      ) : (
        pending.items.map((t) => <TaskCard key={t.id} task={t} onDecided={pending.reload} />)
      )}

      <SectionHeader title="Recent decisions" />
      {decided.loading ? (
        <LoadingState />
      ) : decided.error ? (
        <Text style={[TkText.meta, { color: Tk.critical }]}>{decided.error}</Text>
      ) : decided.items.length === 0 ? (
        <Text style={TkText.meta}>Nothing decided yet.</Text>
      ) : (
        decided.items.map((t) => (
          <Card key={t.id} style={styles.row}>
            <View style={{ flex: 1 }}>
              <Text style={TkText.bodyMedium}>{t.description ?? 'Verification request'}</Text>
              <Text style={TkText.meta}>{t.lastModified?.slice(0, 10) ?? t.authoredOn?.slice(0, 10) ?? '—'}</Text>
            </View>
            <StatusPill label={t.status} tone={t.status === 'completed' ? 'success' : 'critical'} />
          </Card>
        ))
      )}
    </View>
  );
}

function TaskCard({ task, onDecided }: { task: Task; onDecided: () => void }) {
  const medplum = useMedplum();
  const { user } = useAuth();
  const [licence, setLicence] = useState<string>();
  const [failure, setFailure] = useState<string>();
  const [busy, setBusy] = useState<'approve' | 'reject' | undefined>();

  const docRefId = task.focus?.reference?.split('/')[1];
  const doc = useFhirList('DocumentReference', docRefId ? { _id: docRefId } : { _id: 'none' });

  const showLicence = async () => {
    setFailure(undefined);
    try {
      const url = doc.items[0]?.content?.[0]?.attachment?.url;
      const id = url?.startsWith('Binary/') ? url.slice('Binary/'.length) : undefined;
      if (!id) {
        setLicence('No licence attachment on this request.');
        return;
      }
      setLicence(await readBinaryText(medplum, id));
    } catch (e) {
      setFailure(normalizeErrorString(e));
    }
  };

  const decide = async (approve: boolean) => {
    setBusy(approve ? 'approve' : 'reject');
    setFailure(undefined);
    try {
      await decideVerification(medplum, task, user?.fhirRef ?? 'Practitioner/unknown', approve);
      onDecided();
    } catch (e) {
      setFailure(normalizeErrorString(e));
    } finally {
      setBusy(undefined);
    }
  };

  return (
    <Card style={{ gap: Tk.s12 }}>
      <View style={styles.row}>
        <Text style={[TkText.bodyMedium, { flex: 1 }]} numberOfLines={2}>
          {task.description ?? 'Verification request'}
        </Text>
        <StatusPill label={task.status} tone="warning" />
      </View>
      <Row label="For" value={task.for?.reference ?? '—'} />
      {task.authoredOn && <Row label="Submitted" value={task.authoredOn.slice(0, 16).replace('T', ' ')} />}
      <PillButton label={licence ? 'Hide licence' : 'View licence'} tone="light" icon="document-text-outline" onPress={showLicence} />
      {licence !== undefined && (
        <Text style={[TkText.meta, styles.licence]} selectable>
          {licence}
        </Text>
      )}
      {failure && <Text style={[TkText.meta, { color: Tk.critical }]}>{failure}</Text>}
      <View style={styles.row}>
        <PillButton label="Approve" tone="accent" icon="checkmark" loading={busy === 'approve'} onPress={() => decide(true)} />
        <PillButton label="Reject" tone="light" icon="close" loading={busy === 'reject'} onPress={() => decide(false)} />
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: Tk.s12 },
  licence: { backgroundColor: Tk.chip, borderRadius: Tk.r10, padding: Tk.s12 },
});
