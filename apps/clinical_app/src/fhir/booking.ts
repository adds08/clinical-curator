import { normalizeErrorString } from '@medplum/core';
import type { Appointment, Practitioner, PractitionerRole, Schedule, Slot } from '@medplum/fhirtypes';
import { useMedplum } from '@medplum/react-hooks';
import { useCallback, useEffect, useMemo, useState } from 'react';

import { executeBot } from './bots';
import { formatName, refId, specialtyOf } from './format';
import { PAGE_SIZE, useFhirList } from './use-list';

/** How many days ahead a patient can book. */
export const BOOKING_DAYS = 14;

export type Bookable = {
  practitioner: Practitioner;
  specialty?: string;
  schedule: Schedule;
};

/** Practitioners that have an active Schedule (i.e. can be booked), with their specialty. */
export function useBookablePractitioners() {
  const practitioners = useFhirList('Practitioner', { active: 'true' });
  const roles = useFhirList('PractitionerRole', {});
  const schedules = useFhirList('Schedule', { active: 'true' });

  const bookable = useMemo<Bookable[]>(() => {
    const out: Bookable[] = [];
    for (const p of practitioners.items) {
      const schedule = schedules.items.find((s) => s.actor?.some((a) => refId(a) === p.id));
      if (!p.id || !schedule) continue;
      out.push({ practitioner: p, specialty: specialtyOf(p.id, roles.items as PractitionerRole[]), schedule });
    }
    return out.sort((a, b) => formatName(a.practitioner.name).localeCompare(formatName(b.practitioner.name)));
  }, [practitioners.items, roles.items, schedules.items]);

  return {
    bookable,
    loading: practitioners.loading || roles.loading || schedules.loading,
    error: practitioners.error ?? roles.error ?? schedules.error,
    reload: () => {
      practitioners.reload();
      roles.reload();
      schedules.reload();
    },
  };
}

/** Local calendar day key, e.g. 2026-12-13. */
export function dayKey(iso: string): string {
  const d = new Date(iso);
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${month}-${day}`;
}

/** Free Slots of one Schedule for the next BOOKING_DAYS days, grouped by local day. */
export function useFreeSlots(scheduleId?: string) {
  const medplum = useMedplum();
  const [slots, setSlots] = useState<Slot[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string>();
  const [version, setVersion] = useState(0);
  const reload = useCallback(() => setVersion((v) => v + 1), []);

  useEffect(() => {
    if (!scheduleId) return;
    let cancelled = false;
    (async () => {
      setLoading(true);
      try {
        const from = new Date().toISOString();
        const to = new Date(Date.now() + BOOKING_DAYS * 86_400_000).toISOString();
        const found = await medplum.searchResources(
          'Slot',
          `schedule=Schedule/${scheduleId}&status=free&start=ge${from}&start=lt${to}&_sort=start&_count=${PAGE_SIZE * 5}`,
        );
        if (cancelled) return;
        setSlots(found);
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
  }, [medplum, scheduleId, version]);

  const byDay = useMemo(() => {
    const map = new Map<string, Slot[]>();
    for (const s of slots) {
      if (!s.start) continue;
      const key = dayKey(s.start);
      map.set(key, [...(map.get(key) ?? []), s]);
    }
    return map;
  }, [slots]);

  return { byDay, loading, error, reload };
}

export type BookingRequest = {
  slotId: string;
  serviceType?: string;
  appointmentType: string;
  comment?: string;
  /** Appointment to cancel after the new one is booked (reschedule). */
  replaces?: Appointment;
};

/**
 * Book through the `book-slot` Bot (atomic; 409 if the Slot was just taken). For a
 * reschedule the old Appointment is cancelled only after the new one exists.
 */
export function useBook() {
  const medplum = useMedplum();
  return useCallback(
    async (req: BookingRequest): Promise<Appointment> => {
      const created = await executeBot<Appointment>(medplum, 'book-slot', {
        slotId: req.slotId,
        serviceType: req.serviceType,
        appointmentType: req.appointmentType,
        comment: req.comment,
      });
      if (req.replaces) {
        await medplum.updateResource<Appointment>({
          ...req.replaces,
          status: 'cancelled',
          cancelationReason: { text: 'Rescheduled' },
        });
      }
      return created;
    },
    [medplum],
  );
}
