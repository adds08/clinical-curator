import { useMedplum, useSubscription } from '@medplum/react-hooks';
import type { Appointment, OperationOutcome, Practitioner, PractitionerRole } from '@medplum/fhirtypes';
import { useCallback, useEffect, useState } from 'react';

export type AppointmentBuckets = {
  upcoming: Appointment[];
  past: Appointment[];
  cancelled: Appointment[];
};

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

function outcomeMessage(o: OperationOutcome | undefined): string | undefined {
  if (!o) return undefined;
  const issue = o.issue?.find((i) => i.severity === 'error');
  return issue?.diagnostics ?? issue?.details?.text ?? 'Request failed.';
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
        const [appts, practitioners_, roles_] = await Promise.all([
          medplum.searchResources('Appointment', {}),
          medplum.searchResources('Practitioner', {}),
          medplum.searchResources('PractitionerRole', {}),
        ]);
        if (cancelled) return;
        setAppointments(appts);
        setPractitioners(practitioners_);
        setRoles(roles_);
        setError(undefined);
      } catch (e) {
        if (!cancelled) setError(outcomeMessage(e as OperationOutcome) ?? String(e));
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