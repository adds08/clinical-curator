import type { Communication } from '@medplum/fhirtypes';

import { useAuth } from '@/auth/auth-context';

import { useFhirList } from './use-list';

/** A Communication is unread until `received` is set. */
export const isUnread = (c: Communication) => !c.received;

/**
 * Notifications addressed to the signed-in Patient (live over the Communication
 * subscription). The search is scoped to `recipient` and only enabled for the
 * patient role — the practitioner AccessPolicy is '*' read-only, so an unscoped
 * Communication search would leak the whole project's messages.
 */
export function useNotifications() {
  const { user } = useAuth();
  const patientRef = user?.role === 'patient' ? user.fhirRef : undefined;
  const list = useFhirList(
    'Communication',
    patientRef ? { recipient: patientRef, _sort: '-sent' } : { _id: 'none' },
    'Communication',
  );
  return { ...list, unread: list.items.filter(isUnread).length };
}
