import { MedplumClient } from '@medplum/core';
import type { BotEvent } from '@medplum/core';
import type { ServiceRequest, Task } from '@medplum/fhirtypes';

/**
 * ambulance-dispatch — triggered by the ServiceRequest subscription
 * (ServiceRequest?code=urn:clinical-curator:service|ambulance); event.input is
 * the ServiceRequest.
 *
 * - New active request: create ONE Task (status requested) focused on it. Re-runs
 *   find the existing Task, so events never create duplicates.
 * - Revoked request: cancel its Task.
 *
 * This records the request for the facility's dispatcher; it does not dispatch a
 * vehicle. Dispatchers move the Task through accepted → in-progress → completed.
 */

const AMBULANCE_SYSTEM = 'urn:clinical-curator:service';

function isAmbulance(sr: ServiceRequest): boolean {
  return (sr.code?.coding ?? []).some((c) => c.system === AMBULANCE_SYSTEM && c.code === 'ambulance');
}

export async function handler(medplum: MedplumClient, event: BotEvent<ServiceRequest>): Promise<unknown> {
  const sr = event.input;
  if (!sr || sr.resourceType !== 'ServiceRequest' || !sr.id) return { skipped: 'not-a-service-request' };
  if (!isAmbulance(sr)) return { skipped: 'not-ambulance' };

  const focus = `ServiceRequest/${sr.id}`;
  const existing = (await medplum.searchResources('Task', { focus, _count: 10 }))[0];

  if (sr.status === 'revoked' || sr.status === 'entered-in-error') {
    if (existing && existing.status !== 'cancelled' && existing.status !== 'completed') {
      await medplum.updateResource<Task>({ ...existing, status: 'cancelled' });
      return { cancelled: existing.id };
    }
    return { skipped: 'nothing-to-cancel' };
  }
  if (sr.status !== 'active') return { skipped: `status-${sr.status}` };
  if (existing) return { skipped: 'task-exists', task: existing.id };

  const task = await medplum.createResource<Task>({
    resourceType: 'Task',
    status: 'requested',
    intent: 'order',
    priority: 'stat',
    code: { text: 'Dispatch ambulance' },
    description: sr.note?.[0]?.text,
    focus: { reference: focus },
    for: sr.subject,
    requester: sr.requester as Task['requester'],
    authoredOn: new Date().toISOString(),
  });
  return { created: task.id };
}
