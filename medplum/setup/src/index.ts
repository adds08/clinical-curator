import { MedplumClient } from '@medplum/core';
import type { LoginAuthenticationResponse } from '@medplum/core';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';

import { ensureBotSubscriptions, ensureBots, generateInitialSlots } from './bots';
import { ensureNpCoreConformance } from './conformance';
import { loadEnv, type Env } from './env';
import { checkNpCoreSeeds } from './np-core-check';
import { fail, log } from './log';
import {
  ensureIntegrationSecrets,
  ensureProject,
  ensureProjectFeatures,
  ensureWebClient,
} from './project';
import { ensureAccessPolicies } from './policies';
import { loadSeedData } from './seed';
import { inviteAdminUser, inviteDemoUsers } from './users';
import { waitForServer } from './wait';

/** Shared with the `web` container: Caddy serves this as /config.json (runtime clientId fallback). */
const CONFIG_DIR = '/config';

const ADMIN_EMAIL = 'admin@example.com';

async function loginAsProjectAdmin(project: MedplumClient, env: Env, webClientId: string): Promise<void> {
  let response = await project.startLogin({
    email: ADMIN_EMAIL,
    password: env.demoPassword,
    clientId: webClientId,
  });
  let guard = 0;
  while (!response.code && guard < 3) {
    guard += 1;
    if (response.memberships && response.memberships.length > 0) {
      response = (await project.post('auth/profile', {
        login: response.login,
        profile: response.memberships[0].id,
      })) as LoginAuthenticationResponse;
    } else {
      fail(`unexpected login response for ${ADMIN_EMAIL}: ${JSON.stringify(response)}`);
    }
  }
  if (!response.code) fail(`login for ${ADMIN_EMAIL} produced no code`);
  await project.processCode(response.code, { clientId: webClientId });
}

function writeRuntimeConfig(env: Env, webClientId: string, projectId: string): void {
  const config = { medplumUrl: env.appMedplumUrl, clientId: webClientId, projectId };
  try {
    if (!existsSync(CONFIG_DIR)) mkdirSync(CONFIG_DIR, { recursive: true });
    writeFileSync(path.join(CONFIG_DIR, 'config.json'), `${JSON.stringify(config, null, 2)}\n`);
    log(`wrote ${CONFIG_DIR}/config.json`);
  } catch (error) {
    log(`could not write runtime config (expected outside Docker): ${String(error)}`);
  }
}

async function main(): Promise<void> {
  const env = loadEnv();
  await waitForServer(env.serverUrl);

  // 1. Super admin (OAuth2 client credentials; the server creates this client
  //    from MEDPLUM_DEFAULT_SUPER_ADMIN_CLIENT_ID/SECRET on first start).
  const admin = new MedplumClient({ baseUrl: env.serverUrl });
  await admin.startClientLogin(env.superAdminClientId, env.superAdminClientSecret);
  log('authenticated as super admin');

  // 2. Project (also creates default access policies + default client).
  const projectId = await ensureProject(admin);
  log(`project: ${projectId}`);

  // 3. Web ClientApplication (super admin endpoints).
  const webClientId = await ensureWebClient(admin, projectId, env);
  log(`web client: ${webClientId}`);

  // 4. Admin demo user — the only identity that exists before the project token.
  await inviteAdminUser(admin, projectId, env);

  // 5. Project token: embedded login (PKCE) as the admin user, through the web client.
  const project = new MedplumClient({ baseUrl: env.serverUrl, clientId: webClientId });
  await loginAsProjectAdmin(project, env, webClientId);
  log('authenticated as project admin');

  // 6-10. Everything project-scoped, from here on.
  await ensureProjectFeatures(project, projectId, ['bots', 'cron']);
  await ensureIntegrationSecrets(project, projectId, env);
  const npCoreResult = await ensureNpCoreConformance(project);
  const seedCheck = checkNpCoreSeeds();
  if (seedCheck.errors.length > 0) throw new Error(`NP Core seed check failed: ${seedCheck.errors.join('; ')}`);
  log(`NP Core seed check passed (${seedCheck.checked} resources, ${seedCheck.profiled} profile claims)`);
  try {
    if (!existsSync(CONFIG_DIR)) mkdirSync(CONFIG_DIR, { recursive: true });
    writeFileSync(
      path.join(CONFIG_DIR, 'np-core-conformance.json'),
      `${JSON.stringify(
        {
          generatedAt: new Date().toISOString(),
          guide: 'Nepal Core FHIR Implementation Guide (NP Core IG)',
          version: '1.0.0',
          canonical: 'http://fhir.digitalhealth.gov.np/core',
          package: 'np.core#1.0.0',
          actorClaims: ['Server', 'Creator', 'Consumer (platform capabilities)'],
          validation: 'Medplum R4 + NP Core StructureDefinitions on write; offline np-core-check',
          artifacts: npCoreResult.byType,
          seedCheck: { checked: seedCheck.checked, profiled: seedCheck.profiled, errors: seedCheck.errors.length },
          notes: [
            'Official NP Core IG v1.0.0 artifacts imported from package.r4.tgz',
            'Structured slice patterns normalized in memory for Medplum validation',
            'SNOMED CT, ICD-11 and LOINC licensing to be confirmed with MoHFS/Nepal',
          ],
        },
        null,
        2,
      )}\n`,
    );
  } catch (error) {
    log(`could not write NP Core conformance report: ${String(error)}`);
  }
  const policyIds = await ensureAccessPolicies(project);
  await loadSeedData(project);
  await inviteDemoUsers(project, projectId, env, {
    patient: policyIds['Clinical Curator Patient'],
    practitioner: policyIds['Clinical Curator Practitioner'],
  });
  await ensureBots(project);
  await ensureBotSubscriptions(project);
  await generateInitialSlots(project);

  // 11. Runtime config for the web container, then done.
  writeRuntimeConfig(env, webClientId, projectId);
  try {
    writeFileSync('/tmp/setup-status', 'ok\n');
  } catch {
    // /tmp may be read-only in exotic setups; the exit code is the real signal.
  }
  log(`demo logins: arjun@example.com (patient), arpan@example.com (practitioner), ${ADMIN_EMAIL} (admin) — password from DEMO_PASSWORD`);
  log('setup complete');
}

main().catch((error: unknown) => fail('setup failed', error));