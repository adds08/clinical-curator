import type { Appointment, OperationOutcome, Practitioner, Reference } from '@medplum/fhirtypes';
import { useLocalSearchParams, router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';

import { useMedplum } from '@medplum/react-hooks';
import { appointmentTone, formatDate, formatName, formatTime } from '@/fhir/format';
import { Tk, TkText } from '@/theme/tokens';
import { useLayout } from '@/theme/use-layout';
import { Card, ErrorState, LoadingState, PillButton, ResourceTag, Screen, SectionHeader, StatusPill } from '@/ui/kit';

/** R4 statuses a patient may still cancel (README §8 P2). */
const CANCELLABLE: Appointment['status'][] = ['proposed', 'pending', 'booked'];

/** P2 Appointment detail: full record + cancel + reschedule entry point. */
export default function AppointmentDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const medplum = useMedplum();
  const [appointment, setAppointment] = useState<Appointment>();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string>();
  const [version, setVersion] = useState(0);
  const reload = useCallback(() => setVersion((v) => v + 1), []);

  useEffect(() => {
    if (!id) return;
    let cancelled = false;
    (async () => {
      setLoading(true);
      try {
        const appt = await medplum.readResource('Appointment', id);
        if (!cancelled) {
          setAppointment(appt);
          setError(undefined);
        }
      } catch (e) {
        if (!cancelled) {
          const outcome = e as OperationOutcome;
          setError(outcome.issue?.[0]?.diagnostics ?? outcome.issue?.[0]?.details?.text ?? String(e));
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [medplum, id, version]);

  if (loading) {
    return (
      <Screen>
        <LoadingState label="Loading Appointment…" />
      </Screen>
    );
  }
  if (error || !appointment) {
    return (
      <Screen>
        <ErrorState message={error ?? 'Appointment not found.'} onRetry={reload} />
      </Screen>
    );
  }

  return (
    <Screen>
      <DetailBody appointment={appointment} />
    </Screen>
  );
}

function DetailBody({ appointment }: { appointment: Appointment }) {
  const medplum = useMedplum();
  const { compact } = useLayout();
  const info = usePractitionerInfo(appointment);
  const [cancelling, setCancelling] = useState(false);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string>();

  const canCancel = CANCELLABLE.includes(appointment.status);

  const cancel = async () => {
    setBusy(true);
    setActionError(undefined);
    try {
      await medplum.updateResource({
        ...appointment,
        status: 'cancelled',
        cancelationReason: reason.trim() ? { text: reason.trim() } : undefined,
      });
      router.back();
    } catch (e) {
      const outcome = e as OperationOutcome;
      setActionError(outcome.issue?.[0]?.diagnostics ?? outcome.issue?.[0]?.details?.text ?? String(e));
      setBusy(false);
    }
  };

  return (
    <>
      <View style={{ gap: Tk.s4 }}>
        <Text style={compact ? TkText.displayCompact : TkText.display}>
          {formatDate(appointment.start)}
        </Text>
        <Text style={TkText.meta}>
          {formatTime(appointment.start)}–{formatTime(appointment.end)} · {appointment.minutesDuration ?? '—'} min
        </Text>
        <StatusPill label={appointment.status} tone={appointmentTone(appointment.status)} />
      </View>

      <Card style={styles.card}>
        <SectionHeader title="Practitioner" />
        <ResourceTag name="Practitioner" />
        <View style={styles.rows}>
          <Row label="Name" value={formatName(info?.practitioner?.name)} />
          <Row label="Specialty" value={info?.specialty ?? '—'} />
          <Row
            label="Service type"
            value={appointment.serviceType?.[0]?.text ?? appointment.appointmentType?.text ?? '—'}
          />
          <Row label="Slot" value={appointment.slot?.[0]?.reference ?? '—'} />
          <Row label="Created" value={formatDate(appointment.created)} />
        </View>
        {appointment.comment && (
          <View style={styles.note}>
            <Text style={TkText.label}>Comment</Text>
            <Text style={TkText.body}>{appointment.comment}</Text>
          </View>
        )}
      </Card>

      {appointment.cancelationReason?.text && (
        <Card style={styles.card}>
          <Text style={TkText.label}>Cancellation reason</Text>
          <Text style={TkText.body}>{appointment.cancelationReason.text}</Text>
        </Card>
      )}

      {canCancel && !cancelling && (
        <PillButton
          label="Cancel Appointment"
          tone="light"
          icon="close-circle-outline"
          block
          onPress={() => setCancelling(true)}
        />
      )}
      {canCancel && cancelling && (
        <Card style={styles.card}>
          <SectionHeader title="Cancel this Appointment?" />
          <TextInput
            style={styles.input}
            value={reason}
            onChangeText={setReason}
            placeholder="Reason (optional)"
            placeholderTextColor={Tk.muted}
            multiline
          />
          {actionError && <Text style={[TkText.meta, { color: Tk.critical }]}>{actionError}</Text>}
          <View style={styles.actions}>
            <PillButton label="Keep it" tone="light" onPress={() => setCancelling(false)} />
            <PillButton label="Confirm cancel" loading={busy} onPress={cancel} />
          </View>
        </Card>
      )}
      {canCancel && (
        <PillButton
          label="Reschedule"
          icon="refresh"
          block
          onPress={() => router.push(`/book?reschedule=${appointment.id}`)}
        />
      )}
    </>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.row}>
      <Text style={[TkText.meta, styles.rowLabel]}>{label}</Text>
      <Text style={[TkText.bodyMedium, styles.rowValue]}>{value}</Text>
    </View>
  );
}

/** The appointment's practitioner + their specialty (labels match the list). */
function usePractitionerInfo(appointment: Appointment):
    | { practitioner?: Practitioner; specialty?: string }
    | undefined {
  const medplum = useMedplum();
  const [info, setInfo] = useState<{ practitioner?: Practitioner; specialty?: string }>();
  const practitionerRef = appointment.participant.find((p) =>
    p.actor?.reference?.startsWith('Practitioner/'),
  )?.actor?.reference;
  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!practitionerRef) return;
      try {
        const practitioner = await medplum.readReference<Practitioner>(
          practitionerRef as Reference<Practitioner>,
        );
        const roles = await medplum.searchResources('PractitionerRole', { practitioner: practitionerRef });
        if (cancelled) return;
        const specialty = roles[0]?.specialty?.[0];
        setInfo({
          practitioner,
          specialty: specialty?.coding?.[0]?.display ?? specialty?.text,
        });
      } catch {
        // Labels fall back to "—".
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [medplum, practitionerRef]);
  return info;
}

const styles = StyleSheet.create({
  card: { gap: Tk.s12 },
  rows: { gap: Tk.s8 },
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: Tk.s12 },
  rowLabel: { flex: 1 },
  rowValue: { flex: 2, textAlign: 'right' },
  note: { gap: Tk.s4, marginTop: Tk.s8 },
  input: {
    ...TkText.body,
    backgroundColor: Tk.chip,
    borderRadius: Tk.r16,
    padding: Tk.s12,
    minHeight: 72,
    textAlignVertical: 'top',
  },
  actions: { flexDirection: 'row', gap: Tk.s8, flexWrap: 'wrap' },
});