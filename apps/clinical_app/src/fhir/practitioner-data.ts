import { normalizeErrorString } from '@medplum/core';
import type { Appointment, Composition, Encounter, Patient } from '@medplum/fhirtypes';
import { useMedplum, useSubscription } from '@medplum/react-hooks';
import { useCallback, useEffect, useState } from 'react';

/** Medplum returns 20 results by default (max 1000); overview searches ask for a full page. */
const PAGE_SIZE = 200;

/** Statuses that still represent work the practitioner owes today. */
const OPEN_APPT_STATUSES: Appointment['status'][] = [
  'proposed',
  'pending',
  'booked',
  'arrived',
  'checked-in',
  'waitlist',
];

export type EncounterDay = { key: string; label: string; count: number };

export type PractitionerOverview = {
  /** Appointments for this practitioner that start today (not cancelled). */
  todayAppointments: Appointment[];
  /** Patient id -> Patient, for the patients behind today's appointments. */
  patientsById: Record<string, Patient>;
  /** Encounter counts for the last 7 days, oldest first, for the trend chart. */
  encounterSeries: EncounterDay[];
  /** Total minutesDuration booked across the current Mon–Sun week. */
  scheduledMinutesThisWeek: number;
  /** Compositions authored by this practitioner that are not yet signed (status !== final). */
  notesAwaitingSignature: Composition[];
  loading: boolean;
  error?: string;
  reload: () => void;
};

function startOfToday(): number {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

/** Monday 00:00 of the current local week (JS getDay: Sun=0 → shift back 6). */
function startOfWeek(): number {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  const dow = (d.getDay() + 6) % 7;
  d.setDate(d.getDate() - dow);
  return d.getTime();
}

/** Build 7 day buckets (Mon..Sun of the trailing week) labelled by weekday short. */
function buildEncounterSeries(encounters: Encounter[]): EncounterDay[] {
  const todayStart = startOfToday();
  const dayMs = 86_400_000;
  const series: EncounterDay[] = [];
  for (let i = 6; i >= 0; i -= 1) {
    const from = todayStart - i * dayMs;
    const d = new Date(from);
    series.push({
      key: from.toString(),
      label: d.toLocaleDateString(undefined, { weekday: 'short' }).slice(0, 2),
      count: 0,
    });
  }
  for (const enc of encounters) {
    const start = enc.period?.start;
    if (!start) continue;
    const t = new Date(start).getTime();
    const bucket = series.find((b) => t >= Number(b.key) && t < Number(b.key) + dayMs);
    if (bucket) bucket.count += 1;
  }
  return series;
}

/**
 * Live C1 Overview data for the signed-in Practitioner. The practitioner
 * AccessPolicy is read-only project-wide, so every search is scoped explicitly
 * to the practitioner via the actor / participant / author search parameters.
 */
export function usePractitionerOverview(practitionerRef?: string): PractitionerOverview {
  const medplum = useMedplum();
  const [todayAppointments, setTodayAppointments] = useState<Appointment[]>([]);
  const [patientsById, setPatientsById] = useState<Record<string, Patient>>({});
  const [encounterSeries, setEncounterSeries] = useState<EncounterDay[]>([]);
  const [scheduledMinutesThisWeek, setScheduledMinutesThisWeek] = useState(0);
  const [notesAwaitingSignature, setNotesAwaitingSignature] = useState<Composition[]>([]);
  const [loading, setLoading] = useState(() => !!practitionerRef);
  const [error, setError] = useState<string>();
  const [version, setVersion] = useState(0);
  const reload = useCallback(() => setVersion((v) => v + 1), []);

  useEffect(() => {
    if (!practitionerRef) return;
    let cancelled = false;
    (async () => {
      setLoading(true);
      try {
        const [appointments, encounters, compositions] = await Promise.all([
          medplum.searchResources('Appointment', { actor: practitionerRef, _count: PAGE_SIZE }),
          medplum.searchResources('Encounter', { participant: practitionerRef, _count: PAGE_SIZE }),
          medplum.searchResources('Composition', { author: practitionerRef, _count: PAGE_SIZE }),
        ]);
        if (cancelled) return;

        const from = startOfToday();
        const to = from + 86_400_000;
        const today = appointments
          .filter(
            (a) =>
              a.start &&
              a.status !== 'cancelled' &&
              a.status !== 'entered-in-error' &&
              new Date(a.start).getTime() >= from &&
              new Date(a.start).getTime() < to,
          )
          .sort((a, b) => (a.start ?? '').localeCompare(b.start ?? ''));

        const patientIds = [
          ...new Set(
            today
              .flatMap((a) => a.participant.map((p) => p.actor?.reference))
              .filter((r): r is string => !!r && r.startsWith('Patient/'))
              .map((r) => r.slice('Patient/'.length)),
          ),
        ];
        const patients = patientIds.length
          ? await medplum.searchResources('Patient', { _id: patientIds.join(','), _count: PAGE_SIZE })
          : [];
        if (cancelled) return;

        const patientMap: Record<string, Patient> = {};
        for (const p of patients) if (p.id) patientMap[p.id] = p;

        const weekFrom = startOfWeek();
        const weekMinutes = appointments
          .filter(
            (a) =>
              a.start &&
              OPEN_APPT_STATUSES.includes(a.status) &&
              new Date(a.start).getTime() >= weekFrom,
          )
          .reduce((sum, a) => sum + (a.minutesDuration ?? 0), 0);

        setTodayAppointments(today);
        setPatientsById(patientMap);
        setEncounterSeries(buildEncounterSeries(encounters));
        setScheduledMinutesThisWeek(weekMinutes);
        setNotesAwaitingSignature(compositions.filter((c) => c.status !== 'final'));
        setError(undefined);
      } catch (e) {
        if (!cancelled) setError(normalizeErrorString(e));
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [medplum, practitionerRef, version]);

  // Live updates: any appointment or encounter event over the websocket refreshes the board.
  useSubscription('Appointment', reload);
  useSubscription('Encounter', reload);

  return {
    todayAppointments,
    patientsById,
    encounterSeries,
    scheduledMinutesThisWeek,
    notesAwaitingSignature,
    loading,
    error,
    reload,
  };
}
