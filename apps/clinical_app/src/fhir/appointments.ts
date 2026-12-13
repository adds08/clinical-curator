import { useMedplum, useSubscription } from '@medplum/react-hooks';
import { normalizeErrorString } from '@medplum/core';
import type { Appointment, Practitioner, PractitionerRole } from '@medplum/fhirtypes';
import { useCallback, useEffect, useState } from 'react';

export type AppointmentBuckets = {
  upcoming: Appointment[];
  past: Appointment[];
  cancelled: Appointment[];
};

/** Page size for searches (Medplum's default is 20; its maximum is 1000). */
const PAGE_SIZE = 200;

/** Statuses that count as "still ahead" in R4. */
const OPEN_STATUSES: Appointment['status'][] = [
  'proposed',
  'pending',
  'booked',
  'arrived',
  'checked-in',
  'waitlist',
];

export function bucketAppointments(appointments: Appointment[], now = new Date()): AppointmentBuckets {
  const nowIso = now.toISOString();
  const upcoming: Appointment[] = [];
  const past: Appointment[] = [];
  const cancelled: Appointment[] = [];
  for (const a of appointments) {
    if (a.status === 'cancelled' || a.status === 'entered-in-error') {
      cancelled.push(a);
    } else if (!OPEN_STATUSES.includes(a.status) || (a.start ?? '') < nowIso) {
      past.push(a);
    } else {
      upcoming.push(a);
    }
  }
  const byStart = (a: Appointment, b: Appointment) => (a.start ?? '').localeCompare(b.start ?? '');
  upcoming.sort(byStart);
  past.sort((a, b) => byStart(b, a));
  cancelled.sort((a, b) => byStart(b, a));
  return { upcoming, past, cancelled };
}

/**
 * Live appointments for the signed-in user (AccessPolicy scopes the search),
 * plus the Practitioners/PractitionerRoles needed to label them. Re-fetches on
 * any Appointment event over the subscription websocket.
 */
export function useAppointments() {
  const medplum = useMedplum();
  const [appointments, setAppointments] = useState<Appointment[]>();
  const [practitioners, setPractitioners] = useState<Practitioner[]>();
  const [roles, setRoles] = useState<PractitionerRole[]>();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string>();
  const [version, setVersion] = useState(0);

  const reload = useCallback(() => setVersion((v) => v + 1), []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      try {
        // Medplum returns 20 results by default; ask for a full page, then
        // load only the practitioners these appointments actually reference.
        const appts = await medplum.searchResources('Appointment', { _count: PAGE_SIZE, _sort: '-date' });
        const practitionerIds = [
          ...new Set(
            appts.flatMap((a) =>
              a.participant
                .map((p) => p.actor?.reference)
                .filter((r): r is string => !!r && r.startsWith('Practitioner/'))
                .map((r) => r.slice('Practitioner/'.length)),
            ),
          ),
        ];
        const [practitioners_, roles_] = practitionerIds.length
          ? await Promise.all([
              medplum.searchResources('Practitioner', { _id: practitionerIds.join(','), _count: PAGE_SIZE }),
              medplum.searchResources('PractitionerRole', {
                practitioner: practitionerIds.map((id) => `Practitioner/${id}`).join(','),
                _count: PAGE_SIZE,
              }),
            ])
          : [[], []];
        if (cancelled) return;
        setAppointments(appts);
        setPractitioners(practitioners_);
        setRoles(roles_);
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
  }, [medplum, version]);

  // Live updates: any Appointment event (this user's compartment) triggers a reload.
  useSubscription('Appointment', reload);

  const practitionerMap: Record<string, Practitioner> = {};
  for (const p of practitioners ?? []) {
    if (p.id) practitionerMap[p.id] = p;
  }

  return {
    appointments: appointments ?? [],
    buckets: bucketAppointments(appointments ?? []),
    practitioners: practitionerMap,
    practitionerRoles: roles ?? [],
    loading,
    error,
    reload,
  };
}