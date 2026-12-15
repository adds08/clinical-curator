import type { AuditEvent } from '@medplum/fhirtypes';
import { StyleSheet, Text, View } from 'react-native';

import { useFhirList } from '@/fhir/use-list';
import { Tk, TkText } from '@/theme/tokens';
import { Card, EmptyState, ErrorState, LoadingState, StatusPill } from '@/ui/kit';

/** A4 audit log: read-only AuditEvent feed (admin decisions and server events). */
export function AuditPanel() {
  const events = useFhirList('AuditEvent', { _sort: '-date', _count: '50' }, 'AuditEvent');

  if (events.loading) return <LoadingState label="Loading audit log…" />;
  if (events.error) return <ErrorState message={events.error} onRetry={events.reload} />;
  if (events.items.length === 0) {
    return <EmptyState icon="list-outline" title="No audit events" body="Approvals and rejections in the queue write AuditEvents." />;
  }

  return (
    <View style={{ gap: Tk.s12 }}>
      {events.items.map((e) => (
        <AuditRow key={e.id} event={e} />
      ))}
    </View>
  );
}

function AuditRow({ event }: { event: AuditEvent }) {
  const purpose = event.purposeOfEvent?.[0]?.text ?? event.type?.display ?? event.type?.code ?? 'event';
  const agent = event.agent?.[0]?.who?.reference;
  const entities = (event.entity ?? []).map((x) => x.what?.reference).filter(Boolean).slice(0, 3);
  return (
    <Card style={{ gap: Tk.s4 }}>
      <View style={styles.row}>
        <Text style={[TkText.bodyMedium, { flex: 1 }]} numberOfLines={2}>
          {purpose}
        </Text>
        <StatusPill label={event.outcome === '0' ? 'ok' : event.outcome ?? '—'} tone={event.outcome === '0' ? 'success' : 'critical'} />
      </View>
      <Text style={TkText.meta}>
        {event.recorded?.slice(0, 16).replace('T', ' ') ?? '—'} · action {event.action ?? '—'}
        {agent ? ` · ${agent}` : ''}
      </Text>
      {entities.length > 0 && <Text style={TkText.meta}>{entities.join(', ')}</Text>}
    </Card>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: Tk.s12 },
});
