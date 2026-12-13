import type { Appointment, Practitioner, PractitionerRole } from '@medplum/fhirtypes';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useAppointments } from '@/fhir/appointments';
import { appointmentTone, formatDate, formatName, formatTime, refId, specialtyOf } from '@/fhir/format';
import { Tk, TkText } from '@/theme/tokens';
import { useLayout } from '@/theme/use-layout';
import { Card, EmptyState, ErrorState, LoadingState, PillButton, ResourceTag, Screen, StatusPill } from '@/ui/kit';
import { go } from '@/ui/nav';
import { Tabs } from '@/ui/tabs';

/** P2 Appointments: Upcoming / Past / Cancelled lists over live FHIR Appointments. */
export default function AppointmentsScreen() {
  const { buckets, practitioners, practitionerRoles, loading, error, reload } = useAppointments();
  const { compact } = useLayout();
  const [tab, setTab] = useState('upcoming');

  if (loading) {
    return (
      <Screen>
        <LoadingState label="Loading Appointments…" />
      </Screen>
    );
  }
  if (error) {
    return (
      <Screen>
        <ErrorState message={error} onRetry={reload} />
      </Screen>
    );
  }

  const list = buckets[tab as keyof typeof buckets] ?? [];

  return (
    <Screen>
      <View style={{ gap: Tk.s4 }}>
        <Text style={compact ? TkText.displayCompact : TkText.display}>Appointments</Text>
        <ResourceTag name="Appointment" />
      </View>
      <PillButton label="Book an Appointment" icon="add" tone="accent" onPress={() => go('/book')} />
      <Tabs
        tabs={[
          { key: 'upcoming', label: 'Upcoming', count: buckets.upcoming.length },
          { key: 'past', label: 'Past', count: buckets.past.length },
          { key: 'cancelled', label: 'Cancelled', count: buckets.cancelled.length },
        ]}
        active={tab}
        onChange={setTab}
      />
      {list.length === 0 ? (
        <EmptyState
          icon="calendar-outline"
          title={tab === 'upcoming' ? 'No upcoming Appointments' : `No ${tab} Appointments`}
          body={tab === 'upcoming' ? 'Use “Book an Appointment” above.' : undefined}
        />
      ) : (
        <View style={styles.list}>
          {list.map((a) => (
            <AppointmentCard
              key={a.id}
              appointment={a}
              practitioners={practitioners}
              roles={practitionerRoles}
            />
          ))}
        </View>
      )}
    </Screen>
  );
}

function AppointmentCard({
  appointment,
  practitioners,
  roles,
}: {
  appointment: Appointment;
  practitioners: Record<string, Practitioner>;
  roles: PractitionerRole[];
}) {
  const { compact } = useLayout();
  const practitioner = practitioners[refId(appointment.participant.find((p) => p.actor?.reference?.startsWith('Practitioner/'))?.actor) ?? ''];
  const specialty = specialtyOf(practitioner?.id, roles);

  return (
    <Pressable onPress={() => router.push(`/appointments/${appointment.id}`)} accessibilityRole="button">
      <Card style={styles.card}>
        <View style={styles.top}>
          <View style={styles.when}>
            <Text style={compact ? TkText.title : TkText.subtitle}>
              {formatDate(appointment.start)} · {formatTime(appointment.start)}
            </Text>
            <Text style={TkText.meta}>
              {[formatName(practitioner?.name), specialty, appointment.serviceType?.[0]?.text]
                .filter(Boolean)
                .join(' · ')}
            </Text>
          </View>
          <StatusPill label={appointment.status} tone={appointmentTone(appointment.status)} />
        </View>
        {appointment.comment && (
          <Text style={[TkText.meta, styles.comment]} numberOfLines={2}>
            {appointment.comment}
          </Text>
        )}
      </Card>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  list: { gap: Tk.s12 },
  card: { gap: Tk.s8 },
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: Tk.s12 },
  when: { flex: 1, gap: Tk.s4 },
  comment: { marginTop: Tk.s4 },
});