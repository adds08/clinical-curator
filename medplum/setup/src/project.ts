import { MedplumClient } from '@medplum/core';
import type { ClientApplication, Project, ProjectSetting } from '@medplum/fhirtypes';

import type { Env } from './env';
import { log } from './log';

export const PROJECT_NAME = 'Clinical Curator';
export const WEB_CLIENT_NAME = 'Clinical Curator Web';

/** Find the Clinical Curator project by name (super admin can search all projects). */
export async function findProject(admin: MedplumClient): Promise<Project | undefined> {
  const found = await admin.searchResources('Project', { name: PROJECT_NAME });
  return found.find((p) => p.name === PROJECT_NAME);
}

/** Create the project if missing. $init also creates default access policies and a default client. */
export async function ensureProject(admin: MedplumClient): Promise<string> {
  const existing = await findProject(admin);
  if (existing?.id) return existing.id;

  log(`creating project "${PROJECT_NAME}"`);
  await admin.post(admin.fhirUrl('Project', '$init').toString(), {
    resourceType: 'Parameters',
    parameter: [{ name: 'name', valueString: PROJECT_NAME }],
  });
  const created = await findProject(admin);
  if (!created?.id) throw new Error('project $init did not produce a project');
  return created.id;
}

/**
 * The web ClientApplication (PKCE public client for embedded login). Super admin
 * can search ClientApplication across projects, so re-runs reuse the existing id.
 */
export async function ensureWebClient(admin: MedplumClient, projectId: string, env: Env): Promise<string> {
  const existing = (await admin.searchResources('ClientApplication', { name: WEB_CLIENT_NAME })).find(
    (c) => c.name === WEB_CLIENT_NAME,
  );
  if (existing?.id) return existing.id;

  log('creating web ClientApplication');
  const client = (await admin.post(`admin/projects/${projectId}/client`, {
    name: WEB_CLIENT_NAME,
    description: 'Clinical Curator Expo app (web)',
    redirectUris: [env.appWebUrl, env.appDevWebUrl],
  })) as ClientApplication;
  return client.id as string;
}

/**
 * Enable project features (bots, cron) if missing. Runs with the project token:
 * a project admin can update its own Project resource (same as the Medplum app).
 */
export async function ensureProjectFeatures(
  project: MedplumClient,
  projectId: string,
  wanted: NonNullable<Project['features']>,
): Promise<void> {
  const current = await project.readResource('Project', projectId);
  const missing = wanted.filter((f) => !(current.features ?? []).includes(f));
  if (missing.length === 0) return;
  await project.updateResource<Project>({
    ...current,
    features: [...(current.features ?? []), ...missing],
  });
  log(`enabled project features: ${missing.join(', ')}`);
}

/**
 * Bot + integration secrets on the Clinical Curator project (bots read them via
 * event.secrets). Runs with the project token. Empty values are skipped so the
 * feature stays "not configured" in the app.
 */
export async function ensureIntegrationSecrets(
  project: MedplumClient,
  projectId: string,
  env: Env,
): Promise<void> {
  const wanted: Array<[string, string]> = [
    ['AI_API_KEY', env.aiApiKey],
    ['KHALTI_SECRET_KEY', env.khaltiSecretKey],
    ['ESEWA_SECRET_KEY', env.esewaSecretKey],
  ];
  const present = wanted.filter(([, value]) => value.length > 0);
  if (present.length === 0) return;

  const current = await project.readResource('Project', projectId);
  const others = (current.secret ?? []).filter((s) => !present.some(([name]) => s.name === name));
  const next: ProjectSetting[] = [...others, ...present.map(([name, value]) => ({ name, valueString: value }))];
  await project.updateResource<Project>({ ...current, secret: next });
  log(`integration secrets set: ${present.map(([name]) => name).join(', ')}`);
}