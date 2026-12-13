import type { Communication } from '@medplum/fhirtypes';

import { useFhirList } from './use-list';

/** A Communication is unread until `received` is set. */
export const isUnread = (c: Communication) => !c.received;

/** Notifications addressed to the signed-in Patient (live over the Communication subscription). */
export function useNotifications() {
  const list = useFhirList('Communication', { _sort: '-sent' }, 'Communication');
  const inbox = list.items.filter((c) => c.recipient?.some((r) => r.reference?.startsWith('Patient/')));
  return { ...list, items: inbox, unread: inbox.filter(isUnread).length };
}
