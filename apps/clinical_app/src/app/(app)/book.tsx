import { normalizeErrorString } from '@medplum/core';
import type { Appointment, Slot } from '@medplum/fhirtypes';
import { useMedplum } from '@medplum/react-hooks';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';

import { useBook, useBookablePractitioners, useFreeSlots, type Bookable } from '@/fhir/booking';
import { formatDate, formatName, formatTime } from '@/fhir/format';
import { Tk, TkText } from '@/theme/tokens';
import { PractitionerPicker, SlotPicker } from '@/ui/booking';
import { Chips, Field, PageHeader } from '@/ui/form';
import { Card, ErrorState, LoadingState, PillButton, Screen, SectionHeader, StatusPill } from '@/ui/kit';

const TYPES = [
  { key: 'Consultation', label: 'Consultation' },
  { key: 'Follow-up', label: 'Follow-up' },
  { key: 'Check-up', label: 'Check-up' },
] as const;

/** P3 booking: Practitioner → day and Slot → confirm (type, reason) → success. Also reschedules (?reschedule=<Appointment id>). */
export default function BookScreen() {
  const { reschedule } = useLocalSearchParams<{ reschedule?: string }>();
  const medplum = useMedplum();
  const book = useBook();
  const { bookable, loading, error, reload } = useBookablePractitioners();
  const [picked, setPicked] = useState<Bookable>();
  const slots = useFreeSlots(picked?.schedule.id);
  const [day, setDay] = useState<string>();
  const [slot, setSlot] = useState<Slot>();
  const [type, setType] = useState<(typeof TYPES)[number]['key']>('Consultation');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string>();
  const [done, setDone] = useState<Appointment>();
  const [old, setOld] = useState<Appointment>();

  useEffect(() => {
    if (!reschedule) return;
    medplum.readResource('Appointment', reschedule).then(setOld, () => setOld(undefined));
  }, [medplum, reschedule]);

  if (loading) return <Screen><LoadingState label="Loading Practitioners…" /></Screen>;
  if (error) return <Screen><ErrorState message={error} onRetry={reload} /></Screen>;

  if (done) {
    return (
      <Screen>
        <PageHeader title="Booked" resource="Appointment" />
        <Card tone="accent" style={{ gap: Tk.s8 }}>
          <StatusPill label={done.status} tone="accent" />
          <Text style={[TkText.title, { color: Tk.onAccent }]}>
            {formatDate(done.start)} · {formatTime(done.start)}
          </Text>
          <Text style={[TkText.body, { color: Tk.onAccent }]}>
            with {picked ? formatName(picked.practitioner.name) : 'your Practitioner'}
            {reschedule ? ' — the previous Appointment was cancelled.' : ''}
          </Text>
        </Card>
        <PillButton label="View Appointments" arrow onPress={() => router.replace('/appointments')} />
      </Screen>
    );
  }

  const confirm = async () => {
    if (!slot?.id) return;
    setBusy(true);
    setFailure(undefined);
    try {
      setDone(
        await book({
          slotId: slot.id,
          serviceType: picked?.specialty,
          appointmentType: type,
          comment: reason.trim() || undefined,
          replaces: old,
        }),
      );
    } catch (e) {
      setFailure(normalizeErrorString(e));
      slots.reload(); // the Slot may have been taken; refresh the free list.
      setSlot(undefined);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen>
      <PageHeader title={reschedule ? 'Reschedule' : 'Book an Appointment'} resource="PractitionerRole · Slot · Appointment" back />
      {old && (
        <Card style={{ gap: Tk.s4 }}>
          <Text style={TkText.label}>Replacing</Text>
          <Text style={TkText.bodyMedium}>
            {formatDate(old.start)} · {formatTime(old.start)}
          </Text>
        </Card>
      )}

      <View style={{ gap: Tk.s12 }}>
        <SectionHeader title="1. Practitioner" />
        <PractitionerPicker
          bookable={bookable}
          selectedId={picked?.practitioner.id}
          onSelect={(b) => {
            setPicked(b);
            setDay(undefined);
            setSlot(undefined);
          }}
        />
      </View>

      {picked && (
        <View style={{ gap: Tk.s12 }}>
          <SectionHeader title="2. Day and time" />
          {slots.loading ? (
            <LoadingState label="Loading free Slots…" />
          ) : slots.error ? (
            <ErrorState message={slots.error} onRetry={slots.reload} />
          ) : (
            <SlotPicker byDay={slots.byDay} day={day} onDay={(d) => { setDay(d); setSlot(undefined); }} slotId={slot?.id} onSlot={setSlot} />
          )}
        </View>
      )}

      {slot && (
        <Card style={{ gap: Tk.s12 }}>
          <SectionHeader title="3. Confirm" />
          <Chips options={[...TYPES]} value={type} onChange={setType} />
          <Field label="Reason for visit" value={reason} onChangeText={setReason} placeholder="Optional" multiline />
          {failure && <Text style={[TkText.meta, { color: Tk.critical }]}>{failure}</Text>}
          <PillButton label={`Book ${formatDate(slot.start)} · ${formatTime(slot.start)}`} tone="accent" block loading={busy} onPress={confirm} />
        </Card>
      )}
      {failure && !slot && <Text style={[TkText.meta, { color: Tk.critical }]}>{failure} Pick another time.</Text>}
    </Screen>
  );
}
