import Ionicons from '@expo/vector-icons/Ionicons';
import type { Appointment, Observation, Practitioner, PractitionerRole } from '@medplum/fhirtypes';
import { router } from 'expo-router';
import { go } from '@/ui/nav';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { allowedRolesLabel, isRoleAllowed, surfaceLabel } from '@/app-surface';
import { useAuth } from '@/auth/auth-context';
import { AdminHome } from '@/features/admin/admin-home';
import { PractitionerHome } from '@/features/practitioner/practitioner-home';
import {
  formatDate,
  formatTime,
  formatName,
  observationValue,
  practitionerOf,
  specialtyOf,
} from '@/fhir/format';
import { usePatientData } from '@/fhir/patient-data';
import { Tk, TkText } from '@/theme/tokens';
import { useLayout } from '@/theme/use-layout';
import {
  Card,
  EmptyState,
  ErrorState,
  LoadingState,
  PillButton,
  ResourceTag,
  ResponsiveRow,
  Screen,
  SectionHeader,
  StatusPill,
  type IconName,
} from '@/ui/kit';

/** Root of the signed-in area: shows the home screen that matches the session role. */
export default function Home() {
  const { user, signOut } = useAuth();
  if (!isRoleAllowed(user?.role)) {
    return (
      <Screen>
        <EmptyState
          icon="lock-closed-outline"
          title={`${surfaceLabel()} is for ${allowedRolesLabel()} accounts`}
          body="This build is a separate product app. Sign in with an account for this app, or use the matching app."
        />
        <PillButton label="Sign out" tone="light" onPress={() => void signOut()} />
      </Screen>
    );
  }
  if (user?.role === 'admin') return <AdminHome />;
  if (user?.role === 'practitioner') return <PractitionerHome />;
  return <PatientHome />;
}

/** Patient home: next Appointment, vital-sign Observations, MedicationRequests, AllergyIntolerances. */
export function PatientHome() {
  // Remounting the body refetches everything (retry after an error).
  const [reloadKey, setReloadKey] = useState(0);
  return <PatientHomeBody key={reloadKey} onRetry={() => setReloadKey((k) => k + 1)} />;
}

function PatientHomeBody({ onRetry }: { onRetry: () => void }) {
  const { user } = useAuth();
  const data = usePatientData();
  const { compact } = useLayout();
  const first = user?.displayName.split(' ')[0] ?? '';

  if (data.loading) {
    return (
      <Screen>
        <LoadingState label="Loading your record…" />
      </Screen>
    );
  }
  if (data.error) {
    return (
      <Screen>
        <ErrorState message={data.error} onRetry={onRetry} />
      </Screen>
    );
  }

  return (
    <Screen>
      <View style={{ gap: Tk.s4 }}>
        <Text style={TkText.meta}>{formatDate(new Date().toISOString())}</Text>
        <Text style={compact ? TkText.displayCompact : TkText.display}>Hello, {first}</Text>
      </View>

      <ResponsiveRow>
        <View style={compact ? undefined : styles.main}>
          <NextAppointment
            appointment={data.nextAppointment}
            practitioners={data.practitioners}
            roles={data.practitionerRoles}
          />
        </View>
        <View style={[styles.side, compact && styles.sideCompact]}>
          <Shortcuts />
        </View>
      </ResponsiveRow>

      <View style={{ gap: Tk.s12 }}>
        <SectionHeader title="Vital signs" />
        <Vitals observations={data.observations} />
      </View>

      <ResponsiveRow>
        <Card style={styles.flex}>
          <SectionHeader title="Medications" />
          <ResourceTag name="MedicationRequest" />
          <View style={styles.list}>
            {data.medicationRequests.length === 0 && <Text style={TkText.meta}>No active medications.</Text>}
            {data.medicationRequests.map((m) => (
              <View key={m.id} style={styles.listRow}>
                <View style={styles.flex}>
                  <Text style={TkText.bodyMedium}>{m.medicationCodeableConcept?.text}</Text>
                  <Text style={TkText.meta}>{m.dosageInstruction?.[0]?.text}</Text>
                </View>
                <StatusPill label={m.status} tone={m.status === 'active' ? 'success' : 'neutral'} />
              </View>
            ))}
          </View>
        </Card>
        <Card style={styles.flex}>
          <SectionHeader title="Allergies" />
          <ResourceTag name="AllergyIntolerance" />
          <View style={[styles.list, styles.wrap]}>
            {data.allergyIntolerances.length === 0 && <Text style={TkText.meta}>No known allergies recorded.</Text>}
            {data.allergyIntolerances.map((a) => (
              <StatusPill
                key={a.id}
                label={`${a.code?.text} · ${a.criticality ?? 'unknown'}`}
                tone={a.criticality === 'high' ? 'critical' : 'warning'}
              />
            ))}
          </View>
        </Card>
      </ResponsiveRow>
    </Screen>
  );
}

function NextAppointment({
  appointment,
  practitioners,
  roles,
}: {
  appointment?: Appointment;
  practitioners: Record<string, Practitioner>;
  roles: PractitionerRole[];
}) {
  if (!appointment) {
    return <EmptyState icon="calendar-outline" title="No upcoming Appointment" body="Book one with a Practitioner." />;
  }
  const doc = practitionerOf(appointment, practitioners);
  return (
    <Card tone="accent" style={styles.hero} onPress={() => router.push('/appointments')}>
      <View style={styles.heroTop}>
        <ResourceTag name="Next Appointment" onDark />
        <StatusPill label={appointment.status} tone="accent" />
      </View>
      <View style={{ gap: Tk.s4 }}>
        <Text style={[TkText.numberL, { color: Tk.onAccent }]}>{formatTime(appointment.start)}</Text>
        <Text style={[TkText.subtitle, { color: Tk.onAccent }]}>{formatDate(appointment.start)}</Text>
      </View>
      <View style={{ gap: 2 }}>
        <Text style={[TkText.bodyMedium, { color: Tk.onAccent }]}>{formatName(doc?.name)}</Text>
        <Text style={[TkText.meta, { color: Tk.onAccent, opacity: 0.85 }]}>
          {[specialtyOf(doc?.id, roles), appointment.serviceType?.[0]?.text, `${appointment.minutesDuration} min`]
            .filter(Boolean)
            .join(' · ')}
        </Text>
      </View>
    </Card>
  );
}

const vitalIcons: Record<string, IconName> = {
  '8867-4': 'heart-outline',
  '85354-9': 'speedometer-outline',
  '8310-5': 'thermometer-outline',
  '2708-6': 'water-outline',
};

function Vitals({ observations }: { observations: Observation[] }) {
  const { compact } = useLayout();
  if (observations.length === 0) {
    return <EmptyState icon="pulse-outline" title="No Observations yet" />;
  }
  return (
    <View style={styles.grid}>
      {observations.map((o) => {
        const code = o.code.coding?.[0]?.code ?? '';
        const { value, unit } = observationValue(o);
        return (
          <Card key={o.id} style={[styles.tile, { flexBasis: compact ? '45%' : '22%' }]}>
            <View style={styles.tileTop}>
              <Ionicons name={vitalIcons[code] ?? 'pulse-outline'} size={18} color={Tk.ink2} />
              <ResourceTag name="Observation" />
            </View>
            <Text style={TkText.meta}>{o.code.text}</Text>
            <Text style={compact ? TkText.title : TkText.numberL}>
              {value} <Text style={TkText.meta}>{unit}</Text>
            </Text>
          </Card>
        );
      })}
    </View>
  );
}

function Shortcuts() {
  return (
    <Card style={{ gap: Tk.s12, flex: 1 }}>
      <Text style={TkText.subtitle}>Quick actions</Text>
      <PillButton label="Book an Appointment" icon="add" onPress={() => go('/book')} block />
      <PillButton label="View Records" tone="light" icon="folder-open-outline" onPress={() => router.push('/records')} block />
    </Card>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  main: { flex: 2 },
  side: { flex: 1 },
  sideCompact: { flex: 0 },
  hero: { gap: Tk.s24, minHeight: 220, justifyContent: 'space-between' },
  heroTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: Tk.s12 },
  tile: { flexGrow: 1, gap: Tk.s8, padding: Tk.s16 },
  tileTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  list: { gap: Tk.s12, marginTop: Tk.s12 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: Tk.s8 },
  listRow: { flexDirection: 'row', alignItems: 'center', gap: Tk.s12 },
});
