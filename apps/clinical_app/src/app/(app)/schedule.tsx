import { useMedplum } from '@medplum/react-hooks';
import type { Slot } from '@medplum/fhirtypes';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { useAuth } from '@/auth/auth-context';
import { executeBot } from '@/fhir/bots';
import { formatTime } from '@/fhir/format';
import { useFhirList } from '@/fhir/use-list';
import { Tk, TkText } from '@/theme/tokens';
import { useLayout } from '@/theme/use-layout';
import { Field, PageHeader } from '@/ui/form';
import { Card, EmptyState, ErrorState, LoadingState, PillButton, Screen, SectionHeader, StatusPill } from '@/ui/kit';

const DAY_MS = 86_400_000;

/** C8 Schedule: a 7-day slot board for the signed-in practitioner + availability regeneration. */
export default function ScheduleScreen() {
  const { user } = useAuth();
  const { compact } = useLayout();
  const practitionerRef = user?.fhirRef ?? '';
  const [weekOffset, setWeekOffset] = useState(0);
  const [startHour, setStartHour] = useState('9');
  const [endHour, setEndHour] = useState('17');
  const [generating, setGenerating] = useState(false);
  const [genMsg, setGenMsg] = useState<string>();
  const medplum = useMedplum();

  const schedules = useFhirList('Schedule', practitionerRef ? { actor: practitionerRef } : { _id: 'none' }, 'Schedule');
  const scheduleIds = (schedules.items ?? []).map((s) => s.id).filter(Boolean).map((id) => `Schedule/${id}`);

  const weekStart = startOfThisWeek() + weekOffset * 7 * DAY_MS;
  const weekEnd = weekStart + 7 * DAY_MS;
  const slots = useFhirList(
    'Slot',
    scheduleIds.length ? { schedule: scheduleIds.join(','), start: `ge${new Date(weekStart).toISOString()}`, _sort: 'start', _count: 500 } : { _id: 'none' },
    'Slot',
  );

  const generate = async () => {
    if (scheduleIds.length === 0) {
      setGenMsg('No Schedule found for this practitioner.');
      return;
    }
    setGenerating(true);
    setGenMsg(undefined);
    try {
      const res = await executeBot<{ created?: number }>(medplum, 'generate-slots', {
        scheduleId: scheduleIds[0].slice('Schedule/'.length),
        days: 14,
        startHour: Number(startHour) || 9,
        endHour: Number(endHour) || 17,
      });
      setGenMsg(`Generated ${res?.created ?? 0} new slot(s).`);
      slots.reload();
    } catch (e) {
      setGenMsg(e instanceof Error ? e.message : 'Generation failed');
    } finally {
      setGenerating(false);
    }
  };

  const days = Array.from({ length: 7 }, (_, i) => weekStart + i * DAY_MS);

  return (
    <Screen>
      <PageHeader title="Schedule" resource="Slot" />
      <View style={styles.weekNav}>
        <PillButton label="← Prev" tone="light" onPress={() => setWeekOffset((w) => w - 1)} />
        <Text style={[TkText.subtitle, styles.weekLabel]}>{formatDate(weekStart)} – {formatDate(weekEnd - DAY_MS)}</Text>
        <PillButton label="Next →" tone="light" onPress={() => setWeekOffset((w) => w + 1)} />
      </View>

      {schedules.loading ? (
        <LoadingState />
      ) : schedules.error ? (
        <ErrorState message={schedules.error} onRetry={schedules.reload} />
      ) : scheduleIds.length === 0 ? (
        <EmptyState icon="calendar-outline" title="No Schedule" body="This practitioner has no availability Schedule." />
      ) : slots.loading ? (
        <LoadingState label="Loading slots…" />
      ) : slots.error ? (
        <ErrorState message={slots.error} onRetry={slots.reload} />
      ) : (
        <View style={styles.week}>
          {days.map((day) => (
            <DayColumn
              key={day}
              label={formatDayLabel(day)}
              slots={(slots.items ?? []).filter((s) => s.start && Date.parse(s.start) >= day && Date.parse(s.start) < day + DAY_MS)}
              compact={compact}
            />
          ))}
        </View>
      )}

      <Card style={{ gap: Tk.s16 }}>
        <SectionHeader title="Availability" />
        <Text style={TkText.meta}>Generate Slots from Monday for the next 14 days (Saturdays skipped).</Text>
        <View style={styles.hours}>
          <View style={{ flex: 1 }}>
            <Field label="Start hour" value={startHour} onChangeText={setStartHour} keyboardType="numbers-and-punctuation" />
          </View>
          <View style={{ flex: 1 }}>
            <Field label="End hour" value={endHour} onChangeText={setEndHour} keyboardType="numbers-and-punctuation" />
          </View>
        </View>
        {genMsg && <Text style={TkText.meta}>{genMsg}</Text>}
        <PillButton label="Regenerate slots" tone="accent" icon="refresh" loading={generating} onPress={generate} />
      </Card>
    </Screen>
  );
}

function DayColumn({ label, slots, compact }: { label: string; slots: Slot[]; compact: boolean }) {
  return (
    <Card style={[styles.day, { minWidth: compact ? '100%' : 150 }]}>
      <Text style={TkText.label}>{label}</Text>
      {slots.length === 0 ? (
        <Text style={TkText.meta}>No slots</Text>
      ) : (
        slots.map((s) => (
          <View key={s.id} style={styles.slot}>
            <Text style={TkText.bodyMedium}>{formatTime(s.start)}</Text>
            <StatusPill label={s.status} tone={s.status === 'free' ? 'success' : 'neutral'} />
          </View>
        ))
      )}
    </Card>
  );
}

function startOfThisWeek(): number {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  const dow = (d.getDay() + 6) % 7; // Monday 0
  d.setDate(d.getDate() - dow);
  return d.getTime();
}

function formatDayLabel(ms: number): string {
  return new Date(ms).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
}
function formatDate(ms: number): string {
  return new Date(ms).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
}

const styles = StyleSheet.create({
  weekNav: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: Tk.s8 },
  weekLabel: { flex: 1, textAlign: 'center' },
  week: { flexDirection: 'row', flexWrap: 'wrap', gap: Tk.s12 },
  day: { flexGrow: 1, gap: Tk.s8, minWidth: 150 },
  slot: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: Tk.s8 },
  hours: { flexDirection: 'row', gap: Tk.s12 },
});
