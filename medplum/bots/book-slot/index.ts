import { MedplumClient, OperationOutcomeError, badRequest, conflict, forbidden, getStatus } from '@medplum/core';
import type { BotEvent } from '@medplum/core';
import type { Appointment, Reference, Schedule, Slot } from '@medplum/fhirtypes';

/**
 * book-slot — atomically books a free Slot into a booked Appointment.
 *
 * Input (JSON): { slotId, patientId?, serviceType?, appointmentType?, comment? }
 *
 * Who may book (from event.requester, set by Medplum from the caller's token —
 * never from the input):
 *  - Patient: books for themselves. Any patientId in the input is ignored.
 *  - Practitioner / Bot: books for input.patientId (required).
 *  - anyone else: 403.
 *
 * Concurrency: the Slot is claimed with a conditional update that sends
 * `If-Match: W/"<versionId>"`. If another booking changed the Slot after we
 * read it, the server answers 412 and we return a 409 conflict. Only 412/409
 * mean "taken"; any other failure (network, 5xx) is rethrown as-is. Everything
 * after the claim runs inside the rollback, so a failure never leaves the Slot
 * stuck busy (the rollback itself is best effort).
 */

interface BookSlotInput {
  slotId?: string;
  patientId?: string;
  serviceType?: string;
  appointmentType?: string;
  comment?: string;
}

function resolvePatientId(event: BotEvent, input: BookSlotInput): string {
  const requester = event.requester?.reference;
  if (requester?.startsWith('Patient/')) return requester.slice('Patient/'.length);
  if (requester?.startsWith('Practitioner/') || requester?.startsWith('Bot/')) {
    if (!input.patientId) throw new OperationOutcomeError(badRequest('patientId is required'));
    return input.patientId;
  }
  throw new OperationOutcomeError(forbidden);
}

function isConflictError(error: unknown): boolean {
  if (!(error instanceof OperationOutcomeError)) return false;
  const status = getStatus(error.outcome);
  return status === 412 || status === 409;
}

export async function handler(medplum: MedplumClient, event: BotEvent): Promise<unknown> {
  const input = (event.input ?? {}) as BookSlotInput;
  if (!input.slotId) throw new OperationOutcomeError(badRequest('slotId is required'));
  const patientId = resolvePatientId(event, input);

  const slot = await medplum.readResource('Slot', input.slotId);
  if (slot.status !== 'free') {
    throw new OperationOutcomeError(conflict(`Slot ${slot.id} is not free (status: ${slot.status})`));
  }
  if (!slot.start || !slot.end) {
    throw new OperationOutcomeError(badRequest(`Slot ${slot.id} has no start/end`));
  }
  if (Date.parse(slot.start) < Date.now()) {
    throw new OperationOutcomeError(badRequest(`Slot ${slot.id} is in the past`));
  }
  const versionId = slot.meta?.versionId;
  if (!versionId) throw new Error(`Slot ${slot.id} has no meta.versionId; cannot claim it safely`);

  // Resolve the practitioner before claiming, so a failure here cannot strand the Slot.
  let practitionerRef: Schedule['actor'][number] | undefined;
  if (slot.schedule) {
    const schedule = await medplum.readReference(slot.schedule as Reference<Schedule>);
    practitionerRef = schedule.actor?.[0];
  }

  // Claim: a concurrent booking changes the Slot version, so the loser gets 412.
  let claimed: Slot;
  try {
    claimed = await medplum.updateResource<Slot>(
      { ...slot, status: 'busy' },
      { headers: { 'If-Match': `W/"${versionId}"` } }
    );
  } catch (error) {
    if (isConflictError(error)) {
      throw new OperationOutcomeError(conflict(`Slot ${slot.id} was just booked by someone else`));
    }
    throw error;
  }

  try {
    const durationMinutes = Math.round((Date.parse(slot.end) - Date.parse(slot.start)) / 60000) || 30;
    const appointment: Appointment = await medplum.createResource({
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
        { actor: { reference: `Patient/${patientId}` }, status: 'accepted' as const },
        ...(practitionerRef ? [{ actor: practitionerRef, status: 'accepted' as const }] : []),
      ],
    });
    return appointment;
  } catch (error) {
    // Roll back the claim so the Slot is bookable again.
    try {
      await medplum.updateResource<Slot>({ ...claimed, status: 'free' });
    } catch {
      // Best effort; a Slot left busy can be freed by hand or by cancelling its Appointment.
    }
    throw error;
  }
}
