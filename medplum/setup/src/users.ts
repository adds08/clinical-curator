import { MedplumClient } from '@medplum/core';
import type { ProjectMembership } from '@medplum/fhirtypes';

import type { Env } from './env';
import { SEED_IDENTIFIER_SYSTEM } from './seed';
import { log } from './log';

interface InviteBody {
  resourceType: 'Patient' | 'Practitioner';
  firstName: string;
  lastName: string;
  email: string;
  password: string;
  scope: 'project';
  sendEmail: false;
  upsert: true;
  membership: Record<string, unknown>;
}

async function invite(client: MedplumClient, projectId: string, body: InviteBody): Promise<void> {
  const result = (await client.post(`admin/projects/${projectId}/invite`, body)) as ProjectMembership;
  log(`invited ${body.email} -> ${result.profile?.reference ?? 'auto-created profile'}`);
}

function base(env: Env, email: string, firstName: string, lastName: string): InviteBody {
  return {
    resourceType: 'Practitioner',
    firstName,
    lastName,
    email,
    password: env.demoPassword,
    scope: 'project',
    sendEmail: false,
    upsert: true,
    membership: {},
  };
}

/**
 * Step 1: the admin user, invited with the super admin token. No profileRef
 * (the profile is auto-created) and no explicit policy (the project's default
 * Admin access policy applies). This user then provides the project token for
 * every project-scoped step. Idempotent via upsert.
 */
export async function inviteAdminUser(client: MedplumClient, projectId: string, env: Env): Promise<void> {
  const body = base(env, 'admin@example.com', 'Clinical', 'Admin');
  body.membership.admin = true;
  await invite(client, projectId, body);
}

/**
 * Seed resources get server-generated UUID ids, so profile references are
 * resolved by their seed identifier before inviting.
 */
async function findSeedProfileId(
  client: MedplumClient,
  resourceType: 'Patient' | 'Practitioner',
  seedName: string,
): Promise<string> {
  const found = await client.searchResources(resourceType, {
    identifier: `${SEED_IDENTIFIER_SYSTEM}|${seedName}`,
  });
  const id = found[0]?.id;
  if (!id) throw new Error(`seed ${resourceType} "${seedName}" not found — run seed load first`);
  return id;
}

/**
 * Step 2: demo patient + practitioner, invited with the project token once the
 * seed profiles and custom AccessPolicies exist.
 */
export async function inviteDemoUsers(
  client: MedplumClient,
  projectId: string,
  env: Env,
  policies: { patient: string; practitioner: string },
): Promise<void> {
  const patientProfile = `Patient/${await findSeedProfileId(client, 'Patient', 'patient-arjun')}`;
  const patient = base(env, 'arjun@example.com', 'Arjun', 'Maharjan');
  patient.resourceType = 'Patient';
  patient.membership.profile = { reference: patientProfile };
  patient.membership.accessPolicy = { reference: `AccessPolicy/${policies.patient}` };
  await invite(client, projectId, patient);

  const practitionerProfile = `Practitioner/${await findSeedProfileId(client, 'Practitioner', 'practitioner-arpan')}`;
  const practitioner = base(env, 'arpan@example.com', 'Arpan', 'Sharma');
  practitioner.membership.profile = { reference: practitionerProfile };
  practitioner.membership.accessPolicy = { reference: `AccessPolicy/${policies.practitioner}` };
  await invite(client, projectId, practitioner);
}