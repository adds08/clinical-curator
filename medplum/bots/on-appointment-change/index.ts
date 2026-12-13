import { MedplumClient } from '@medplum/core';
import type { BotEvent } from '@medplum/core';
import type { Appointment, Communication, Slot } from '@medplum/fhirtypes';

/**
 * on-appointment-change — triggered by the Appointment subscription
 * (channel.endpoint = Bot/<this bot>). event.input is the changed Appointment
 * (or { deletedResource } for deletes).
 *
 * - Cancelled/entered-in-error: free any referenced busy Slot.
 * - Otherwise: record a Communication notification for the patient, deduped
 *   by identifier so repeated events never double-notify.
 *
 * Seeded demo appointments (identifier system urn:clinical-curator:seed) are
 * skipped for notifications — they are pre-existing history, not new events.
 */

const SEED_ID_SYSTEM = 'urn:clinical-curator:seed';
const NOTIFICATION_ID_SYSTEM = 'urn:clinical-curator:notifications';

type Input = Appointment | { deletedResource: Appointment };

function changedAppointment(input: Input): Appointment | undefined {
  if (input && 'deletedResource' in input) return input.deletedResource;
  if (input && (input as Appointment).resourceType === 'Appointment') return input as Appointment;
  return undefined;
}

function isSeeded(appt: Appointment): boolean {
  return (appt.identifier ?? []).some((i) => i.system === SEED_ID_SYSTEM);
}

function participantRef(appt: Appointment, prefix: string): string | undefined {
  return appt.participant?.find((p) => p.actor?.reference?.startsWith(prefix))?.actor?.reference;
}

export async function handler(medplum: MedplumClient, event: BotEvent<Input>): Promise<unknown> {
  const appt = changedAppointment(event.input);
  if (!appt?.id) return { skipped: 'not-an-appointment' };

  const cancelled = appt.status === 'cancelled' || appt.status === 'entered-in-error';

  // Free the slot of a cancelled appointment so it can be booked again.
  if (cancelled) {
    for (const slotRef of appt.slot ?? []) {
      try {
        const slot = await medplum.readReference<Slot>(slotRef);
        if (slot.status === 'busy') {
          await medplum.updateResource<Slot>({ ...slot, status: 'free' });
        }
      } catch {
        // The slot may no longer exist; nothing to free.
      }
    }
  }

  if (isSeeded(appt)) return { skipped: 'seeded' };

  const patientRef = participantRef(appt, 'Patient/');
  if (!patientRef) return { skipped: 'no-patient' };

  const status = cancelled ? 'cancelled' : 'booked';
  const notificationId = `appt-${appt.id}-${status}`;
  const existing = await medplum.searchResources('Communication', {
    identifier: `${NOTIFICATION_ID_SYSTEM}|${notificationId}`,
  });
  if (existing.length > 0) return { skipped: 'duplicate' };

  const practitionerRef = participantRef(appt, 'Practitioner/');
  const when = appt.start
    ? new Date(appt.start).toLocaleString('en-US', {
        timeZone: 'Asia/Kathmandu',
        dateStyle: 'medium',
        timeStyle: 'short',
      })
    : 'scheduled';
  const communication: Communication = {
    resourceType: 'Communication',
    identifier: [{ system: NOTIFICATION_ID_SYSTEM, value: notificationId }],
    status: 'completed',
    basedOn: [{ reference: `Appointment/${appt.id}` }],
    recipient: [{ reference: patientRef }],
    sent: new Date().toISOString(),
    payload: [
      {
        contentString: cancelled
          ? `Your Appointment on ${when} was cancelled.`
          : `Your Appointment on ${when} is booked.`,
      },
    ],
  };
  // R4 Communication.sender does not include Bot; use the practitioner when known.
  if (practitionerRef) communication.sender = { reference: practitionerRef };

  await medplum.createResource(communication);
  return { notified: notificationId };
}