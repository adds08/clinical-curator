import { normalizeErrorString } from '@medplum/core';
import type { Appointment, Encounter, Patient, Reference } from '@medplum/fhirtypes';
import { useMedplum } from '@medplum/react-hooks';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { useAuth } from '@/auth/auth-context';
import { buildEncounter } from '@/fhir/encounters';
import { formatName, formatTime } from '@/fhir/format';
import { useFhirList } from '@/fhir/use-list';
import { Tk, TkText } from '@/theme/tokens';
import { Chips, PageHeader, Row } from '@/ui/form';
import { Card, EmptyState, ErrorState, LoadingState, PillButton, Screen, SectionHeader, StatusPill } from '@/ui/kit';

type QueueFilter = 'today' | 'upcoming' | 'all';

function startOfToday(): number {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

/** EMR OPD/IPD queue: appointments for today with check-in and start-encounter actions. */
export default function QueueScreen() {
  const medplum = useMedplum();
  const { user } = useAuth();
  const appts = useFhirList('Appointment', { _sort: 'start', _count: 500 }, 'Appointment');
  const patients = useFhirList('Patient', { _count: 500 });
  const [filter, setFilter] = useState<QueueFilter>('today');
  const [busyId, setBusyId] = useState<string>();
  const [failure, setFailure] = useState<string>();

  const patientMap = useMemo(() => {
    const map: Record<string, Patient> = {};
    for (const p of patients.items) if (p.id) map[p.id] = p;
    return map;
  }, [patients.items]);

  const dayStart = startOfToday();
  const dayEnd = dayStart + 86_400_000;
  const rows = useMemo(() => {
    const list = appts.items.filter((a) => {
      const t = a.start ? Date.parse(a.start) : NaN;
      if (Number.isNaN(t)) return filter === 'all';
      if (filter === 'today') return t >= dayStart && t < dayEnd;
      if (filter === 'upcoming') return t >= dayEnd;
      return true;
    });
    return list.sort((a, b) => (a.start ?? '').localeCompare(b.start ?? ''));
  }, [appts.items, filter, dayStart, dayEnd]);

  const setStatus = async (appt: Appointment, status: Appointment['status']) => {
    if (!appt.id) return;
    setBusyId(appt.id);
    setFailure(undefined);
    try {
      await medplum.updateResource<Appointment>({ ...appt, status });
      appts.reload();
    } catch (e) {
      setFailure(normalizeErrorString(e));
    } finally {
      setBusyId(undefined);
    }
  };

  const startEncounter = async (appt: Appointment) => {
    if (!appt.id || !user?.fhirRef.startsWith('Practitioner/')) return;
    const patientRef = appt.participant.find((p) => p.actor?.reference?.startsWith('Patient/'))?.actor;
    if (!patientRef?.reference) {
      setFailure('Appointment has no Patient participant.');
      return;
    }
    setBusyId(appt.id);
    setFailure(undefined);
    try {
      const encounter = await medplum.createResource<Encounter>(
        buildEncounter(patientRef as Reference<Patient>, { reference: user.fhirRef }),
      );
      await medplum.updateResource<Appointment>({ ...appt, status: 'fulfilled' });
      appts.reload();
      router.push(`/encounters/${encounter.id}` as never);
    } catch (e) {
      setFailure(normalizeErrorString(e));
    } finally {
      setBusyId(undefined);
    }
  };

  const loading = appts.loading || patients.loading;
  const error = appts.error ?? patients.error;

  return (
    <Screen>
      <PageHeader title="Front desk queue" resource="Appointment · Encounter" back />
      <Chips
        options={[
          { key: 'today', label: 'Today' },
          { key: 'upcoming', label: 'Upcoming' },
          { key: 'all', label: 'All' },
        ]}
        value={filter}
        onChange={setFilter}
      />
      {failure && <Text style={[TkText.meta, { color: Tk.critical }]}>{failure}</Text>}
      {loading ? (
        <LoadingState label="Loading queue…" />
      ) : error ? (
        <ErrorState message={error} onRetry={appts.reload} />
      ) : rows.length === 0 ? (
        <EmptyState icon="list-outline" title="Queue is clear" body="No appointments match this filter." />
      ) : (
        <View style={{ gap: Tk.s12 }}>
          {rows.map((appt) => {
            const patientRef = appt.participant.find((p) => p.actor?.reference?.startsWith('Patient/'))?.actor;
            const patientId = patientRef?.reference?.split('/')[1];
            const patient = patientId ? patientMap[patientId] : undefined;
            const busy = busyId === appt.id;
            return (
              <Card key={appt.id} style={styles.card}>
                <View style={styles.topRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={TkText.title}>{formatName(patient?.name)}</Text>
                    <Text style={TkText.meta}>
                      {formatTime(appt.start)} · {appt.serviceType?.[0]?.text ?? 'Consultation'} · {appt.minutesDuration ?? 15} min
                    </Text>
                  </View>
                  <StatusPill
                    label={appt.status}
                    tone={appt.status === 'fulfilled' ? 'success' : appt.status === 'arrived' ? 'warning' : 'info'}
                  />
                </View>
                <Row label="Date" value={(appt.start ?? '').slice(0, 10)} />
                <View style={styles.actions}>
                  {patientId && (
                    <PillButton label="Chart" tone="light" onPress={() => router.push(`/patients/${patientId}` as never)} />
                  )}
                  {appt.status === 'booked' && (
                    <PillButton label="Check in" tone="light" loading={busy} onPress={() => setStatus(appt, 'arrived')} />
                  )}
                  {(appt.status === 'arrived' || appt.status === 'booked' || appt.status === 'checked-in') && (
                    <PillButton label="Start encounter" tone="accent" loading={busy} onPress={() => startEncounter(appt)} />
                  )}
                </View>
              </Card>
            );
          })}
        </View>
      )}
      <Card style={{ gap: Tk.s8 }}>
        <SectionHeader title="New visit" />
        <Text style={TkText.meta}>Walk-ins can be registered directly:</Text>
        <View style={styles.actions}>
          <PillButton label="Start encounter" tone="light" onPress={() => router.push('/encounters/new' as never)} />
          <PillButton label="Add patient" tone="light" onPress={() => router.push('/patients/new' as never)} />
        </View>
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: { gap: Tk.s8 },
  topRow: { flexDirection: 'row', alignItems: 'center', gap: Tk.s12 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: Tk.s8 },
});
