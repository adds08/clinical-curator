import { MedplumClient, OperationOutcomeError, badRequest, conflict } from '@medplum/core';
import type { BotEvent } from '@medplum/core';
import type { Appointment, Schedule, Slot } from '@medplum/fhirtypes';

/**
 * book-slot — atomically books a free Slot into a booked Appointment.
 *
 * Input (JSON): { slotId, patientId, serviceType?, appointmentType?, comment? }
 *
 * Concurrency: the Slot is claimed first with an optimistic-concurrency update
 * (updateResource sends If-Match with the resource version). A concurrent
 * booking loses the race and gets a 409 OperationOutcome. If the Appointment
 * creation then fails, the Slot claim is rolled back (best effort) before the
 * error is rethrown.
 */

interface BookSlotInput {
  slotId?: string;
  patientId?: string;
  serviceType?: string;
  appointmentType?: string;
  comment?: string;
}

export async function handler(medplum: MedplumClient, event: BotEvent): Promise<unknown> {
  const input = (event.input ?? {}) as BookSlotInput;
  if (!input.slotId) throw new OperationOutcomeError(badRequest('slotId is required'));
  if (!input.patientId) throw new OperationOutcomeError(badRequest('patientId is required'));

  const slot = await medplum.readResource('Slot', input.slotId);
  if (slot.status !== 'free') {
    throw new OperationOutcomeError(conflict(`Slot ${slot.id} is not free (status: ${slot.status})`));
  }
  if (!slot.start || !slot.end) {
    throw new OperationOutcomeError(badRequest(`Slot ${slot.id} has no start/end`));
  }

  // Claim the slot first; If-Match makes a double-booking fail for the loser.
  let claimed: Slot;
  try {
    claimed = await medplum.updateResource({ ...slot, status: 'busy' });
  } catch {
    throw new OperationOutcomeError(conflict(`Slot ${slot.id} was just booked by someone else`));
  }

  let practitionerRef: Schedule['actor'][number] | undefined;
  if (slot.schedule) {
    const schedule = await medplum.readReference(slot.schedule);
    practitionerRef = schedule.actor?.[0];
  }

  try {
    const durationMinutes =
      Math.round((Date.parse(slot.end) - Date.parse(slot.start)) / 60000) || 30;
    const appointment = await medplum.createResource({
      resourceType: 'Appointment',
      status: 'booked',
      serviceType: input.serviceType ? [{ text: input.serviceType }] : slot.serviceType,
      appointmentType: input.appointmentType ? { text: input.appointmentType } : undefined,
      start: slot.start,
      end: slot.end,
      minutesDuration: durationMinutes,
      comment: input.comment,
      slot: [{ reference: `Slot/${slot.id}` }],
      participant: [
        { actor: { reference: `Patient/${input.patientId}` }, status: 'accepted' as const },
        ...(practitionerRef ? [{ actor: practitionerRef, status: 'accepted' as const }] : []),
      ],
    });
    return appointment;
  } catch (error) {
    // Roll back the slot claim so the slot is not lost.
    try {
      await medplum.updateResource({ ...claimed, status: 'free' });
    } catch {
      // Best effort; the slot may stay busy until generate-slots runs.
    }
    throw error;
  }
}