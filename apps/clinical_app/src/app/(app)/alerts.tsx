import { normalizeErrorString } from '@medplum/core';
import type { Communication } from '@medplum/fhirtypes';
import { useMedplum } from '@medplum/react-hooks';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { isUnread, useNotifications } from '@/fhir/alerts';
import { Tk, TkText } from '@/theme/tokens';
import { PageHeader } from '@/ui/form';
import { Card, EmptyState, ErrorState, LoadingState, PillButton, Screen, StatusPill } from '@/ui/kit';

/** P9 Alerts & messages: Communication addressed to the Patient; tapping marks it read (received). */
export default function AlertsScreen() {
  const medplum = useMedplum();
  const { items, loading, error, reload, unread } = useNotifications();
  const [failure, setFailure] = useState<string>();

  if (loading && items.length === 0) return <Screen><LoadingState label="Loading alerts…" /></Screen>;
  if (error) return <Screen><ErrorState message={error} onRetry={reload} /></Screen>;

  const markRead = async (list: Communication[]) => {
    setFailure(undefined);
    try {
      const now = new Date().toISOString();
      await Promise.all(list.map((c) => medplum.updateResource<Communication>({ ...c, received: now })));
      reload();
    } catch (e) {
      setFailure(normalizeErrorString(e));
    }
  };

  return (
    <Screen>
      <PageHeader title="Alerts" resource="Communication" />
      {unread > 0 && <PillButton label={`Mark all read (${unread})`} tone="light" onPress={() => markRead(items.filter(isUnread))} />}
      {failure && <Text style={[TkText.meta, { color: Tk.critical }]}>{failure}</Text>}
      {items.length === 0 ? (
        <EmptyState icon="notifications-outline" title="No alerts" body="Appointment updates and messages appear here." />
      ) : (
        <View style={styles.list}>
          {items.map((c) => (
            <Pressable key={c.id} accessibilityRole="button" onPress={() => isUnread(c) && markRead([c])}>
              <Card style={styles.row}>
                <View style={styles.grow}>
                  <Text style={isUnread(c) ? TkText.subtitle : TkText.body}>{c.payload?.[0]?.contentString ?? 'Notification'}</Text>
                  <Text style={TkText.meta}>{[c.category?.[0]?.text, (c.sent ?? '').replace('T', ' ').slice(0, 16)].filter(Boolean).join(' · ')}</Text>
                </View>
                {isUnread(c) && <StatusPill label="new" tone="accent" />}
              </Card>
            </Pressable>
          ))}
        </View>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  list: { gap: Tk.s12 },
  row: { flexDirection: 'row', alignItems: 'center', gap: Tk.s12 },
  grow: { flex: 1, gap: Tk.s4 },
});
