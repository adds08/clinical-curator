import type { MedplumClient } from '@medplum/core';
import type { AuditEvent, PractitionerRole, Task } from '@medplum/fhirtypes';

/**
 * A1 queue operations. Approving completes the verification Task and (re)activates
 * the practitioner's PractitionerRole; rejecting marks it rejected and deactivates
 * the role. Every decision writes an AuditEvent so A4 has real content.
 */

async function upsertPractitionerRole(
  medplum: MedplumClient,
  practitionerRef: string,
  active: boolean,
): Promise<void> {
  const existing = await medplum.searchResources('PractitionerRole', { practitioner: practitionerRef });
  const found = existing.find((r) => r.practitioner?.reference === practitionerRef);
  if (found?.id) {
    if (found.active !== active) await medplum.updateResource<PractitionerRole>({ ...found, active });
    return;
  }
  await medplum.createResource<PractitionerRole>({
    resourceType: 'PractitionerRole',
    active,
    practitioner: { reference: practitionerRef },
  });
}

async function writeAudit(
  medplum: MedplumClient,
  agentRef: string,
  action: 'approve' | 'reject',
  entityRefs: string[],
): Promise<void> {
  const audit: AuditEvent = {
    resourceType: 'AuditEvent',
    type: { system: 'http://terminology.hl7.org/CodeSystem/audit-event-type', code: 'rest', display: 'RESTful Operation' },
    subtype: [{ system: 'http://hl7.org/fhir/restful-interaction', code: 'update' }],
    action: 'U',
    recorded: new Date().toISOString(),
    outcome: '0',
    purposeOfEvent: [{ coding: [{ system: 'urn:clinical-curator:audit', code: `nmc-verification-${action}` }], text: `NMC verification ${action}` }],
    agent: [{ who: { reference: agentRef }, requestor: true }],
    source: { observer: { reference: agentRef }, site: 'Clinical Curator admin console' },
    entity: entityRefs.map((reference) => ({ what: { reference } })),
  };
  await medplum.createResource(audit);
}

export async function decideVerification(
  medplum: MedplumClient,
  task: Task,
  adminRef: string,
  approve: boolean,
): Promise<void> {
  const practitionerRef = task.for?.reference;
  await medplum.updateResource<Task>({
    ...task,
    status: approve ? 'completed' : 'rejected',
    statusReason: approve ? undefined : { text: 'NMC licence could not be verified' },
    lastModified: new Date().toISOString(),
    output: [{ type: { text: 'Admin decision' }, valueString: approve ? 'approved' : 'rejected' }],
  });
  if (practitionerRef?.startsWith('Practitioner/')) {
    await upsertPractitionerRole(medplum, practitionerRef, approve);
  }
  await writeAudit(medplum, adminRef, approve ? 'approve' : 'reject', [
    `Task/${task.id}`,
    ...(task.focus?.reference ? [task.focus.reference] : []),
    ...(practitionerRef ? [practitionerRef] : []),
  ]);
}

/** Read a Binary's text (used to show the submitted NMC licence). */
export async function readBinaryText(medplum: MedplumClient, binaryId: string): Promise<string> {
  const token = medplum.getAccessToken();
  const response = await fetch(medplum.fhirUrl('Binary', binaryId).toString(), {
    headers: token ? { Authorization: `Bearer ${token}` } : undefined,
  });
  if (!response.ok) throw new Error(`Could not read the licence attachment (${response.status}).`);
  return response.text();
}
