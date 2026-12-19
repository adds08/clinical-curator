// F04 live Medplum 5.2.19 auth/project capability probe against an isolated,
// disposable minimal stack (unique Compose project; existing local stack is
// never touched). Exercises two synthetic hospital projects + one PHR project,
// project/client/membership setup, managed sign-in, preauthorize + patient token
// redemption, SMART discovery/scopes, effective membership and patient profile
// ownership. Report is sanitized (no tokens, codes or passwords).
// Usage: node tooling/f04-auth-matrix.mjs
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  ROOT,
  cleanup,
  composeArgs,
  createRunSpec,
  freePorts,
  sanitize,
  writeRunSpec,
} from './test-stack.mjs';

const REPORT_PATH = resolve(ROOT, 'designs/f04-auth-matrix.json');
const requireFromSetup = createRequire(resolve(ROOT, 'medplum/setup/package.json'));
const { MedplumClient } = requireFromSetup('@medplum/core');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const report = {
  schemaVersion: 1,
  kind: 'medplum-capability-matrix',
  generatedAt: new Date().toISOString(),
  medplumVersion: '5.2.19',
  environment: 'isolated synthetic Compose stack (unique project; minimal postgres+redis+medplum-server)',
  operations: [],
  assertions: [],
  gapsForF07: [],
  cleanup: null,
  ok: false,
};
const sections = {};
let allOk = true;

function record(section, data) {
  sections[section] = data;
  report[section] = data;
}
function assertion(name, ok, detail) {
  report.assertions.push({ name, ok: !!ok, detail });
  console.log(`[f04] ${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ` — ${detail}` : ''}`);
  if (!ok) allOk = false;
}
function op(operation, actor, policyRequirements, result) {
  report.operations.push({ operation, actor, policyRequirements, result });
}

async function request(baseUrl, method, path, { token, headers = {}, json, form } = {}) {
  const finalHeaders = { ...headers };
  let body;
  if (token) finalHeaders.authorization = `Bearer ${token}`;
  if (json !== undefined) {
    finalHeaders['content-type'] = 'application/json';
    body = JSON.stringify(json);
  } else if (form !== undefined) {
    finalHeaders['content-type'] = 'application/x-www-form-urlencoded';
    body = new URLSearchParams(form).toString();
  }
  const res = await fetch(`${baseUrl}${path}`, { method, headers: finalHeaders, body });
  const text = await res.text();
  let parsed;
  try {
    parsed = text ? JSON.parse(text) : undefined;
  } catch {
    parsed = undefined;
  }
  return { status: res.status, ok: res.ok, body: parsed, text };
}

async function waitForHealth(baseUrl, timeoutMs = 240_000) {
  const started = Date.now();
  let last = 'not ready';
  while (Date.now() - started < timeoutMs) {
    try {
      const res = await request(baseUrl, 'GET', '/healthcheck');
      if (res.ok && res.body?.ok) return { health: res.body, ms: Date.now() - started };
      last = `HTTP ${res.status}`;
    } catch (error) {
      last = error instanceof Error ? error.message : String(error);
    }
    await sleep(2000);
  }
  throw new Error(`Medplum healthcheck timed out: ${last}`);
}

async function createProject(baseUrl, superToken, name) {
  const init = await request(baseUrl, 'POST', '/fhir/R4/Project/$init', {
    token: superToken,
    json: { resourceType: 'Parameters', parameter: [{ name: 'name', valueString: name }] },
  });
  if (!init.ok) throw new Error(`Project $init failed (${init.status}): ${init.text.slice(0, 300)}`);
  const found = await request(baseUrl, 'GET', `/fhir/R4/Project?name=${encodeURIComponent(name)}`, { token: superToken });
  const project = found.body?.entry?.map((e) => e.resource).find((p) => p?.name === name);
  if (!project?.id) throw new Error(`Project ${name} not found after $init`);
  const client = await request(baseUrl, 'POST', `/admin/projects/${project.id}/client`, {
    token: superToken,
    json: { name: `${name} Web`, description: 'Synthetic F04 public PKCE client', redirectUris: ['http://localhost:59999/callback'] },
  });
  if (!client.ok) throw new Error(`Client creation failed (${client.status}): ${client.text.slice(0, 300)}`);
  return { id: project.id, name, clientId: client.body.id };
}

async function invite(baseUrl, token, projectId, body) {
  const res = await request(baseUrl, 'POST', `/admin/projects/${projectId}/invite`, { token, json: body });
  if (!res.ok) throw new Error(`Invite failed (${res.status}): ${res.text.slice(0, 400)}`);
  return res.body;
}

async function managedSignIn(baseUrl, clientId, email, password) {
  const client = new MedplumClient({ baseUrl, clientId, fetch: globalThis.fetch });
  let response;
  let memberships = 0;
  try {
    response = await client.startLogin({ email, password, clientId });
    memberships = response.memberships?.length ?? 0;
    let guard = 0;
    while (!response.code && guard < 3) {
      guard += 1;
      if (!response.memberships?.length) break;
      response = await client.post('auth/profile', { login: response.login, profile: response.memberships[0].id });
    }
    if (!response.code) throw new Error('Login produced no authorization code');
    await client.processCode(response.code, { clientId });
    const profile = await client.getProfile();
    return { ok: true, memberships, profile, client, accessToken: client.getAccessToken() };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error), memberships };
  }
}

function decodeJwtClaims(token) {
  try {
    const part = String(token ?? '').split('.')[1];
    if (!part) return undefined;
    const json = Buffer.from(part.replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8');
    return JSON.parse(json);
  } catch {
    return undefined;
  }
}

async function main() {
  const ports = await freePorts(6);
  const [web, medplumPort, medplumApp, postgres, redis, platform] = ports;
  const spec = createRunSpec({ ports: { web, medplum: medplumPort, medplumApp, postgres, redis, platform } });
  writeRunSpec(spec);
  const baseUrl = `http://127.0.0.1:${medplumPort}`;
  const env = spec.env;
  const runStarted = Date.now();

  // Start minimal stack (images are pinned/cached; no web/setup/platform build).
  const up = spawnSync('docker', composeArgs(spec, ['up', '-d', 'postgres', 'redis', 'medplum-server']), {
    cwd: ROOT,
    encoding: 'utf8',
    timeout: 300_000,
    maxBuffer: 10 * 1024 * 1024,
  });
  if (up.status !== 0) {
    const logs = spawnSync('docker', composeArgs(spec, ['logs', '--tail=80', 'medplum-server']), { cwd: ROOT, encoding: 'utf8' });
    throw new Error(`minimal stack up failed (${up.status}): ${sanitize(`${up.stderr}\n${logs.stdout}${logs.stderr}`, spec.secrets).slice(-3000)}`);
  }

  try {
    const health = await waitForHealth(baseUrl);
    record('server', {
      version: '5.2.19',
      healthcheckOk: health.health?.ok === true,
      healthcheckFields: Object.keys(health.health ?? {}).sort(),
      readyMs: Date.now() - runStarted,
      responseTimeMs: health.ms,
    });
    assertion('pinned Medplum 5.2.19 server ready', health.health?.ok === true);

    // 0. Super admin client credentials (bootstrap only).
    const superTokenRes = await request(baseUrl, 'POST', '/oauth2/token', {
      form: {
        grant_type: 'client_credentials',
        client_id: env.MEDPLUM_SUPER_ADMIN_CLIENT_ID,
        client_secret: env.MEDPLUM_SUPER_ADMIN_CLIENT_SECRET,
      },
    });
    const superToken = superTokenRes.body?.access_token;
    assertion('super admin client_credentials token issued', superTokenRes.ok && !!superToken, `HTTP ${superTokenRes.status}`);
    op('client_credentials token (super admin bootstrap)', 'super admin client pair from environment', 'MEDPLUM_DEFAULT_SUPER_ADMIN_CLIENT_ID/SECRET; bootstrap only, never used for clinical FHIR access', { httpStatus: superTokenRes.status, tokenType: superTokenRes.body?.token_type, expiresIn: superTokenRes.body?.expires_in });

    // 1. Two synthetic hospitals + PHR project.
    const hospitals = [
      await createProject(baseUrl, superToken, 'F04 Synthetic Hospital A'),
      await createProject(baseUrl, superToken, 'F04 Synthetic Hospital B'),
    ];
    const phrProject = await createProject(baseUrl, superToken, 'F04 Synthetic PHR');
    record('projects', {
      hospitals: hospitals.map((p) => ({ name: p.name, created: true, clientCreated: !!p.clientId })),
      phr: { name: phrProject.name, created: true, clientCreated: !!phrProject.clientId },
    });
    assertion('two synthetic hospital projects created with clients', hospitals.every((p) => p.id && p.clientId));
    assertion('synthetic PHR project created with client', !!phrProject.id && !!phrProject.clientId);
    op('project creation ($init) + public ClientApplication', 'super admin access token', 'super admin project; project admin default policies/client created by $init', { projectsCreated: 3, clientsCreated: 3 });

    const password = `Synthetic-F04-${env.DEMO_PASSWORD.slice(-8)}!`;
    const adminInvites = {};
    for (const p of [...hospitals, phrProject]) {
      const label = p === phrProject ? 'phr' : p.name.endsWith('A') ? 'hospitalA' : 'hospitalB';
      const email = `f04-admin-${label}@synthetic.invalid`;
      const membership = await invite(baseUrl, superToken, p.id, {
        resourceType: 'Practitioner',
        firstName: 'Synthetic',
        lastName: `Admin ${label}`,
        email,
        password,
        scope: 'project',
        sendEmail: false,
        upsert: true,
        membership: { admin: true },
      });
      adminInvites[label] = { ...p, email, membershipId: membership?.id, profileRef: membership?.profile?.reference };
    }
    assertion('admin memberships invited in all three projects', Object.values(adminInvites).every((p) => p.membershipId || p.profileRef), 'invite response returned membership/profile');

    // 2. Managed sign-in (authorization_code + PKCE via MedplumClient) and active membership.
    const signIns = {};
    for (const label of ['hospitalA', 'hospitalB', 'phr']) {
      const info = adminInvites[label];
      const signIn = await managedSignIn(baseUrl, info.clientId, info.email, password);
      signIns[label] = signIn;
      assertion(`managed sign-in works for ${label} admin`, signIn.ok, signIn.ok ? `memberships=${signIn.memberships}, profile=${signIn.profile?.resourceType}` : 'failed');
      if (signIn.ok) {
        assertion(`${label} admin profile is Practitioner belonging to project`, signIn.profile?.resourceType === 'Practitioner');
      }
    }
    const badSignIn = await managedSignIn(baseUrl, adminInvites.phr.clientId, adminInvites.phr.email, 'wrong-password-f04');
    assertion('managed sign-in rejects wrong password', badSignIn.ok === false);
    op('managed sign-in (email/password + PKCE)', 'project client + invited user membership', 'ProjectMembership active; client belongs to project; password matches user', {
      successProjects: Object.values(signIns).filter((s) => s.ok).length,
      wrongPasswordRejected: badSignIn.ok === false,
    });

    const phrAdmin = signIns.phr;
    const phrAdminToken = phrAdmin.accessToken;
    if (!phrAdmin.ok) throw new Error('PHR admin sign-in failed; cannot continue');

    // Effective admin membership (project admin can read ProjectMembership).
    const adminMemberships = await request(baseUrl, 'GET', `/fhir/R4/ProjectMembership?profile=${encodeURIComponent(phrAdmin.profile.resourceType + '/' + phrAdmin.profile.id)}`, { token: phrAdminToken });
    const adminMembership = adminMemberships.body?.entry?.map((e) => e.resource).find((m) => m.project?.reference === `Project/${phrProject.id}`);
    record('effectiveMembership', {
      admin: adminMembership
        ? {
            adminFlag: adminMembership.admin === true,
            profile: adminMembership.profile?.reference,
            projectMatches: adminMembership.project?.reference === `Project/${phrProject.id}`,
            active: !adminMembership.inactive,
            accessPolicyReferencePresent: !!adminMembership.accessPolicy?.reference,
          }
        : null,
    });
    assertion('effective project admin membership is admin and scoped to PHR project', adminMembership?.admin === true && adminMembership.project?.reference === `Project/${phrProject.id}` && !adminMembership.inactive);

    // 3. Create two synthetic patients in PHR + a patient-scoped AccessPolicy + memberships.
    const patientA = await request(baseUrl, 'POST', '/fhir/R4/Patient', {
      token: phrAdminToken,
      json: { resourceType: 'Patient', identifier: [{ system: 'urn:f04:synthetic', value: 'patient-asha' }], name: [{ family: 'Synthetic', given: ['Asha'] }, { text: 'Asha Synthetic' }], gender: 'female' },
    });
    const patientB = await request(baseUrl, 'POST', '/fhir/R4/Patient', {
      token: phrAdminToken,
      json: { resourceType: 'Patient', identifier: [{ system: 'urn:f04:synthetic', value: 'patient-bina' }], name: [{ family: 'Synthetic', given: ['Bina'] }, { text: 'Bina Synthetic' }], gender: 'female' },
    });
    assertion('two synthetic PHR patients created', patientA.ok && patientB.ok, `HTTP ${patientA.status}/${patientB.status}`);
    const accessPolicy = await request(baseUrl, 'POST', '/fhir/R4/AccessPolicy', {
      token: phrAdminToken,
      json: {
        resourceType: 'AccessPolicy',
        name: 'F04 Synthetic Patient Read Policy',
        resource: [
          { resourceType: 'Patient', interaction: ['read', 'search'] },
          { resourceType: 'Observation', interaction: ['read', 'search'] },
        ],
      },
    });
    if (!accessPolicy.ok) throw new Error(`AccessPolicy create failed (${accessPolicy.status}): ${accessPolicy.text.slice(0, 300)}`);
    const patientPassword = `Synthetic-Patient-${env.DEMO_PASSWORD.slice(-8)}!`;
    const patientEmail = 'f04-patient-asha@synthetic.invalid';
    const patientInvite = await invite(baseUrl, phrAdminToken, phrProject.id, {
      resourceType: 'Patient',
      firstName: 'Asha',
      lastName: 'Synthetic',
      email: patientEmail,
      password: patientPassword,
      scope: 'project',
      sendEmail: false,
      upsert: true,
      membership: {
        profile: { reference: `Patient/${patientA.body.id}` },
        accessPolicy: { reference: `AccessPolicy/${accessPolicy.body.id}` },
      },
    });
    const patientMembershipSearch = await request(baseUrl, 'GET', `/fhir/R4/ProjectMembership?profile=Patient/${patientA.body.id}`, { token: phrAdminToken });
    const patientMembership = patientInvite?.id
      ? patientInvite
      : patientMembershipSearch.body?.entry?.map((e) => e.resource).find((m) => m.project?.reference === `Project/${phrProject.id}`);
    assertion('patient membership created with intended Patient profile and access policy', !!patientMembership?.id && patientMembership.profile?.reference === `Patient/${patientA.body.id}` && patientMembership.accessPolicy?.reference === `AccessPolicy/${accessPolicy.body.id}`);
    record('patientMembership', {
      idPresent: !!patientMembership?.id,
      profileMatchesIntendedPatient: patientMembership?.profile?.reference === `Patient/${patientA.body.id}`,
      accessPolicyReferenceMatches: patientMembership?.accessPolicy?.reference === `AccessPolicy/${accessPolicy.body.id}`,
      projectMatches: patientMembership?.project?.reference === `Project/${phrProject.id}`,
      inactive: patientMembership?.inactive === true,
      adminFlag: patientMembership?.admin === true,
    });

    // 4. SMART discovery.
    const smartRes = await request(baseUrl, 'GET', '/fhir/R4/.well-known/smart-configuration');
    const smart = smartRes.body ?? {};
    const smartRecord = {
      endpoint: '/fhir/R4/.well-known/smart-configuration',
      httpStatus: smartRes.status,
      issuerPresent: !!smart.issuer,
      authorizationEndpointPresent: !!smart.authorization_endpoint,
      tokenEndpointPresent: !!smart.token_endpoint,
      scopesSupported: smart.scopes_supported ?? [],
      grantTypesSupported: smart.grant_types_supported ?? [],
      capabilities: smart.capabilities ?? [],
      requiredScopesPresent: ['openid', 'fhirUser', 'launch/patient', 'patient/*.rs'].filter((s) => (smart.scopes_supported ?? []).includes(s)),
      requiredScopesMissing: ['openid', 'fhirUser', 'launch/patient', 'patient/*.rs'].filter((s) => !(smart.scopes_supported ?? []).includes(s)),
      preAuthorizedGrantAdvertised: (smart.grant_types_supported ?? []).includes('urn:ietf:params:oauth:grant-type:pre-authorized_code'),
    };
    record('smartDiscovery', smartRecord);
    assertion('SMART discovery reachable and advertises required scopes', smartRes.ok && smartRecord.scopesSupported.length >= 5 && smartRecord.requiredScopesMissing.length === 0, (smart.scopes_supported ?? []).join(' '));
    assertion('SMART discovery advertises standalone/EHR patient capabilities', (smart.capabilities ?? []).includes('launch-standalone') && (smart.capabilities ?? []).includes('context-ehr-patient'));

    // 5. Preauthorize (admin caller + on-behalf-of patient membership) with advertised scope.
    const requestedScope = 'openid fhirUser launch/patient patient/*.rs';
    const preauthRes = await request(baseUrl, 'POST', '/auth/preauthorize', {
      token: phrAdminToken,
      headers: { 'X-Medplum-On-Behalf-Of': `ProjectMembership/${patientMembership.id}` },
      json: { clientId: phrProject.clientId, scope: requestedScope, expiresIn: 300 },
    });
    const preAuthorizedCode = preauthRes.body?.preAuthorizedCode;
    assertion('preauthorize issues pre-authorized code for intended patient membership', preauthRes.ok && !!preAuthorizedCode, `HTTP ${preauthRes.status}`);
    record('preauthorize', {
      endpoint: '/auth/preauthorize',
      httpStatus: preauthRes.status,
      codeIssued: !!preAuthorizedCode,
      expiresAtPresent: !!preauthRes.body?.expiresAt,
      requestedScope,
      headersUsed: ['X-Medplum-On-Behalf-Of: ProjectMembership/<patient membership id>'],
      notes: 'Requires admin caller membership (or super admin project) and target ProjectMembership with Patient profile; client must belong to same project.',
    });
    if (!preAuthorizedCode) throw new Error(`Preauthorize failed: HTTP ${preauthRes.status}`);

    // 6. Patient token redemption (pre-authorized_code grant, public client).
    const tokenRes = await request(baseUrl, 'POST', '/oauth2/token', {
      form: {
        grant_type: 'urn:ietf:params:oauth:grant-type:pre-authorized_code',
        'pre-authorized_code': preAuthorizedCode,
        client_id: phrProject.clientId,
      },
    });
    const patientToken = tokenRes.body?.access_token;
    const idToken = tokenRes.body?.id_token;
    const idClaims = decodeJwtClaims(idToken);
    const idTokenProfileRef = idClaims?.profile ?? idClaims?.fhirUser;
    record('patientTokenRedemption', {
      endpoint: '/oauth2/token',
      grantType: 'urn:ietf:params:oauth:grant-type:pre-authorized_code',
      httpStatus: tokenRes.status,
      accessTokenIssued: !!patientToken,
      tokenType: tokenRes.body?.token_type,
      expiresIn: tokenRes.body?.expires_in,
      grantedScope: tokenRes.body?.scope,
      idTokenIssued: !!idToken,
      idTokenProfileMatchesIntendedPatient: idTokenProfileRef === `Patient/${patientA.body.id}`,
      idTokenSubjectPresent: !!idClaims?.sub,
    });
    assertion('pre-authorized code redeems to patient access token', tokenRes.ok && !!patientToken, `HTTP ${tokenRes.status}`);
    assertion('token scope includes patient/*.rs or patient/*.read', /patient\/\*\.(rs|read)/.test(tokenRes.body?.scope ?? ''), tokenRes.body?.scope ?? 'none');

    // 7. Prove obtained profile belongs to intended patient.
    const readA = await request(baseUrl, 'GET', `/fhir/R4/Patient/${patientA.body.id}`, { token: patientToken });
    const readB = await request(baseUrl, 'GET', `/fhir/R4/Patient/${patientB.body.id}`, { token: patientToken });
    const searchAll = await request(baseUrl, 'GET', '/fhir/R4/Patient', { token: patientToken });
    const searchByName = await request(baseUrl, 'GET', '/fhir/R4/Patient?name=Synthetic', { token: patientToken });
    const returnedIds = (searchAll.body?.entry ?? []).map((e) => e.resource?.id);
    const returnedName = readA.body?.name?.[1]?.text ?? readA.body?.name?.[0]?.family ?? '';
    const returnedIdentifier = readA.body?.identifier?.[0]?.value;
    const effectiveRead = await request(baseUrl, 'GET', `/fhir/R4/ProjectMembership/${patientMembership.id}`, { token: patientToken });
    record('patientProfileProof', {
      intendedPatientIdPresent: !!patientA.body?.id,
      readIntendedStatus: readA.status,
      returnedResourceType: readA.body?.resourceType,
      returnedName: returnedName || null,
      returnedIdentifier: returnedIdentifier || null,
      identifierMatchesIntended: returnedIdentifier === 'patient-asha',
      readOtherPatientStatus: readB.status,
      otherPatientBlocked: readB.status === 403 || readB.status === 404,
      searchAllTotal: searchAll.body?.total,
      searchAllReturnedIdsCount: returnedIds.length,
      searchOnlyIntendedPatient: returnedIds.length === 1 && returnedIds[0] === patientA.body.id,
      searchByNameTotal: searchByName.body?.total,
      idTokenProfileMatchesIntendedPatient: idTokenProfileRef === `Patient/${patientA.body.id}`,
      tokenCanReadMembership: effectiveRead.ok,
    });
    assertion('patient token id_token profile claim matches intended patient', idTokenProfileRef === `Patient/${patientA.body.id}`);
    assertion('patient token reads the intended patient profile', readA.ok && readA.body?.resourceType === 'Patient' && returnedIdentifier === 'patient-asha');
    assertion('patient token cannot read the other synthetic patient', readB.status === 403 || readB.status === 404, `HTTP ${readB.status}`);
    assertion('patient token search returns only intended patient', returnedIds.length === 1 && returnedIds[0] === patientA.body.id, `returned=${returnedIds.length}, total=${searchAll.body?.total}`);
    assertion('patient token cannot read arbitrary ProjectMembership', effectiveRead.ok === false, `HTTP ${effectiveRead.status}`);

    // Retry must fail and revokes the granted login (do this last after token use).
    const reuse = await request(baseUrl, 'POST', '/oauth2/token', {
      form: {
        grant_type: 'urn:ietf:params:oauth:grant-type:pre-authorized_code',
        'pre-authorized_code': preAuthorizedCode,
        client_id: phrProject.clientId,
      },
    });
    assertion('pre-authorized code is single-use', reuse.ok === false, `HTTP ${reuse.status}`);

    // 8. Hospital A vs Hospital B project isolation and effective admin membership.
    const hospA = adminInvites.hospitalA;
    const hospB = adminInvites.hospitalB;
    const hospAClinical = signIns.hospitalA;
    const hospBClinical = signIns.hospitalB;
    const hospitalPatient = await request(baseUrl, 'POST', '/fhir/R4/Patient', {
      token: hospAClinical.accessToken,
      json: { resourceType: 'Patient', name: [{ text: 'Hospital A Synthetic Patient' }], identifier: [{ system: 'urn:f04:synthetic', value: 'hospital-a-patient' }] },
    });
    assertion('hospital A admin can create a synthetic patient in its own project', hospitalPatient.ok, `HTTP ${hospitalPatient.status}`);
    const crossRead = await request(baseUrl, 'GET', `/fhir/R4/Patient/${hospitalPatient.body.id}`, { token: hospBClinical.accessToken });
    const crossSearch = await request(baseUrl, 'GET', '/fhir/R4/Patient?identifier=urn:f04:synthetic|hospital-a-patient', { token: hospBClinical.accessToken });
    record('hospitalProjectIsolation', {
      projectAName: hospA.name,
      projectBName: hospB.name,
      patientCreatedInA: hospitalPatient.ok,
      crossProjectReadStatus: crossRead.status,
      crossProjectReadBlocked: crossRead.status === 403 || crossRead.status === 404,
      crossProjectSearchTotal: crossSearch.body?.total ?? null,
      crossProjectSearchEmpty: (crossSearch.body?.total ?? 0) === 0 || (crossSearch.body?.entry ?? []).length === 0,
    });
    assertion('hospital projects are isolated (Hospital B cannot read Hospital A patient)', (crossRead.status === 403 || crossRead.status === 404) && (crossSearch.body?.total ?? 0) === 0);

    // 9. Effective membership via admin token (for the verification record).
    const patientMembershipRead = await request(baseUrl, 'GET', `/fhir/R4/ProjectMembership/${patientMembership.id}`, { token: phrAdminToken });
    const effectivePatientMembership = patientMembershipRead.body;
    record('effectivePatientMembership', {
      readableByProjectAdmin: patientMembershipRead.ok,
      profileMatchesIntendedPatient: effectivePatientMembership?.profile?.reference === `Patient/${patientA.body.id}`,
      accessPolicyMatches: effectivePatientMembership?.accessPolicy?.reference === `AccessPolicy/${accessPolicy.body.id}`,
      projectMatches: effectivePatientMembership?.project?.reference === `Project/${phrProject.id}`,
      inactive: effectivePatientMembership?.inactive === true,
      adminFlag: effectivePatientMembership?.admin === true,
    });
    assertion('effective patient membership inspected by project admin', patientMembershipRead.ok && effectivePatientMembership?.profile?.reference === `Patient/${patientA.body.id}` && effectivePatientMembership?.accessPolicy?.reference === `AccessPolicy/${accessPolicy.body.id}`);

    // Gaps to resolve in F07 before relying on them.
    if (!sections.smartDiscovery.preAuthorizedGrantAdvertised) {
      report.gapsForF07.push({
        id: 'smart-discovery-preauthorized-grant-not-advertised',
        severity: 'medium',
        detail: 'Medplum 5.2.19 /oauth2/token accepts urn:ietf:params:oauth:grant-type:pre-authorized_code, but SMART discovery grant_types_supported omits it. Clients must not derive the grant type from discovery alone.',
        resolutionNeededBefore: 'Production patient preauthorization flow (F07 probe on upgrade or explicit product dependency record)',
      });
    }
    if (!(smart.scopes_supported ?? []).some((s) => String(s).includes('.read'))) {
      report.gapsForF07.push({
        id: 'smart-scopes-use-rs-shorthand',
        severity: 'low',
        detail: 'SMART discovery advertises patient/*.rs (Medplum v2 shorthand) rather than patient/*.read. Server parser accepts read/write aliases, but clients should use advertised scopes or F07 must verify compatibility.',
        resolutionNeededBefore: 'SMART app client configuration (X02/F07)',
      });
    }
    report.gapsForF07.push({
      id: 'preauthorize-requires-admin-on-behalf-header',
      severity: 'info',
      detail: 'Preauthorization is an admin/back-office operation requiring X-Medplum-On-Behalf-Of: ProjectMembership/<id>; patient-initiated token issuance must go through authorize+PKCE or a governed staff workflow, never an LLM action.',
      resolutionNeededBefore: 'I02/I06 design must choose authorization-code+PKCE for patient self-sign-in; preauthorize only for staff-mediated enrollment.',
    });

    op('preauthorize for patient membership', 'project admin access token + X-Medplum-On-Behalf-Of header', 'caller must be project admin (or super admin project); target ProjectMembership must be in same project with Patient profile; ClientApplication must belong to project; scope subset rules', {
      httpStatus: preauthRes.status,
      codeIssued: !!preAuthorizedCode,
    });
    op('patient access token redemption (pre-authorized_code)', 'public PKCE client_id + single-use pre-authorized_code', 'Login authMethod pre-authorized, granted=false, not expired/revoked; client matches login.client', {
      httpStatus: tokenRes.status,
      tokenIssued: !!patientToken,
      reuseRejected: reuse.ok === false,
    });
    op('read intended patient with patient token', 'patient access token (SMART patient/*.rs + AccessPolicy intersection)', 'patient context from membership.profile; AccessPolicy allows Patient read; SMART scope intersects policy', {
      intendedStatus: readA.status,
      otherStatus: readB.status,
      searchTotal: searchAll.body?.total ?? null,
    });
    op('SMART discovery', 'anonymous', 'public well-known endpoint', {
      httpStatus: smartRes.status,
      scopesCount: (smart.scopes_supported ?? []).length,
      capabilitiesCount: (smart.capabilities ?? []).length,
    });
  } finally {
    try {
      report.cleanup = await cleanup(spec);
    } catch (error) {
      report.cleanup = { ok: false, error: sanitize(error instanceof Error ? error.message : String(error), spec.secrets) };
      allOk = false;
    }
    try {
      rmSync(spec.dir, { recursive: true, force: true });
    } catch {
      // ignore
    }
  }
  report.durationMs = Date.now() - runStarted;
  report.ok = allOk && report.cleanup?.ok !== false;
  mkdirSync(resolve(ROOT, 'designs'), { recursive: true });
  writeFileSync(REPORT_PATH, `${JSON.stringify(report, null, 2)}\n`, 'utf8');
  console.log(`[f04] ${report.ok ? 'PASS' : 'FAIL'} ${report.assertions.filter((a) => a.ok).length}/${report.assertions.length} assertions, ${report.gapsForF07.length} gap note(s), cleanup=${report.cleanup?.ok}`);
  if (!report.ok) process.exit(1);
}

main().catch((error) => {
  report.ok = false;
  report.error = sanitize(error instanceof Error ? error.message : String(error), []);
  try {
    mkdirSync(resolve(ROOT, 'designs'), { recursive: true });
    writeFileSync(REPORT_PATH, `${JSON.stringify(report, null, 2)}\n`, 'utf8');
  } catch {
    // ignore
  }
  console.error(`[f04] ${report.error}`);
  process.exit(1);
});

void fileURLToPath;
void join;
