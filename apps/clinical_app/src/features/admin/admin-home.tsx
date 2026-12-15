import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useFhirList } from '@/fhir/use-list';
import { Tk, TkText } from '@/theme/tokens';
import { go } from '@/ui/nav';
import { Card, ErrorState, ResourceTag, Screen, SectionHeader, StatusPill, type IconName } from '@/ui/kit';

/** A-console home: pending work, project counts, and entry points to A1–A5. */
export function AdminHome() {
  const pending = useFhirList('Task', { status: 'requested', intent: 'order' }, 'Task');
  const practitioners = useFhirList('Practitioner', { active: 'true' });
  const orgs = useFhirList('Organization', { active: 'true' });
  const memberships = useFhirList('ProjectMembership', { active: 'true' });

  const loading = pending.loading || practitioners.loading || orgs.loading || memberships.loading;
  const failures = [pending.error, practitioners.error, orgs.error, memberships.error].filter(Boolean);
  const retryAll = () => {
    pending.reload();
    practitioners.reload();
    orgs.reload();
    memberships.reload();
  };

  return (
    <Screen>
      <View style={{ gap: Tk.s4 }}>
        <Text style={TkText.meta}>Admin console</Text>
        <Text style={TkText.display}>Operations</Text>
      </View>

      <View style={styles.stats}>
        <StatTile label="Verifications pending" value={pending.error ? '—' : String(pending.items.length)} loading={loading} />
        <StatTile label="Active practitioners" value={practitioners.error ? '—' : String(practitioners.items.length)} loading={loading} />
        <StatTile label="Active organisations" value={orgs.error ? '—' : String(orgs.items.length)} loading={loading} />
        <StatTile label="Active memberships" value={memberships.error ? '—' : String(memberships.items.length)} loading={loading} />
      </View>

      <Card style={{ gap: Tk.s12 }}>
        <View style={styles.verificationTop}>
          <ResourceTag name="Task" />
          <StatusPill label={`${pending.items.length} awaiting review`} tone={pending.items.length > 0 ? 'warning' : 'success'} />
        </View>
        {failures.length > 0 ? (
          <ErrorState message={`${failures.length} list(s) failed to load`} onRetry={retryAll} />
        ) : (
          <Text style={TkText.meta}>Practitioner NMC verification requests from /verify land in the queue.</Text>
        )}
      </Card>

      <Card style={{ gap: Tk.s12 }}>
        <SectionHeader title="Console" />
        <View style={styles.quickRow}>
          <QuickAction icon="shield-checkmark-outline" label="Verification queue" href="/admin/verification" />
          <QuickAction icon="business-outline" label="Facilities" href="/admin/facilities" />
          <QuickAction icon="people-outline" label="Users & roles" href="/admin/users" />
        </View>
        <View style={styles.quickRow}>
          <QuickAction icon="list-outline" label="Audit log" href="/admin/audit" />
          <QuickAction icon="bar-chart-outline" label="Analytics" href="/admin/analytics" />
        </View>
      </Card>
    </Screen>
  );
}

function StatTile({ label, value, loading }: { label: string; value: string; loading?: boolean }) {
  return (
    <Card style={styles.tile}>
      <Text style={TkText.numberL}>{loading ? '…' : value}</Text>
      <Text style={TkText.meta}>{label}</Text>
    </Card>
  );
}

function QuickAction({ icon, label, href }: { icon: IconName; label: string; href: string }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={() => go(href)}
      style={({ pressed }) => [styles.quickItem, pressed && { opacity: 0.7 }]}
    >
      <Ionicons name={icon} size={20} color={Tk.accent} />
      <Text style={[TkText.label, { color: Tk.ink }]} numberOfLines={2}>
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  stats: { flexDirection: 'row', gap: Tk.s12, flexWrap: 'wrap' },
  tile: { flex: 1, minWidth: 140, gap: Tk.s8 },
  verificationTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  quickRow: { flexDirection: 'row', gap: Tk.s12, flexWrap: 'wrap' },
  quickItem: {
    flex: 1,
    minWidth: 120,
    alignItems: 'center',
    gap: Tk.s8,
    paddingVertical: Tk.s16,
    borderRadius: Tk.r10,
    borderWidth: 1,
    borderColor: Tk.hairline,
    backgroundColor: Tk.canvas,
  },
});
