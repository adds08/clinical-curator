import { createHash, randomBytes } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import type { IncomingMessage } from 'node:http';
import type { Pool } from 'pg';
import Fastify, { type FastifyInstance, type FastifyReply, type FastifyRequest } from 'fastify';

import { ensureTrailingSlash, type PlatformConfig } from './config';
import { mapExternalObservation } from './interop';
import {
  createConnection,
  enqueueJob,
  getTenant,
  getTenantByHost,
  listConnections,
  listDirectory,
  listTenants,
  migrate,
  recordAudit,
  upsertDirectoryEntry,
  upsertTenant,
  type TenantRow,
} from './db';
import {
  consentGrantsActor,
  decidePatientAccess,
  extractAccessiblePatientIds,
  filterPatientBundle,
  parseFhirTarget,
  type GatewayActor,
} from './authorization';
import { operationOutcome, tenantFromHost, validateDeviceBundle } from './validation';

const HOP_BY_HOP = new Set(['connection', 'keep-alive', 'proxy-authenticate', 'proxy-authorization', 'te', 'trailers', 'transfer-encoding', 'upgrade', 'host', 'content-length', 'content-encoding']);

function rawBody(req: FastifyRequest): Buffer {
  const body = req.body;
  if (Buffer.isBuffer(body)) return body;
  if (typeof body === 'string') return Buffer.from(body);
  if (body === undefined || body === null) return Buffer.alloc(0);
  return Buffer.from(JSON.stringify(body));
}

function jsonBody<T = Record<string, any>>(req: FastifyRequest): T {
  const raw = rawBody(req);
  if (raw.length === 0) return {} as T;
  try {
    return JSON.parse(raw.toString('utf8')) as T;
  } catch {
    throw new Error('Invalid JSON body');
  }
}

function safeHeaders(headers: IncomingMessage['headers'], forward: string[]): Record<string, string> {
  const out: Record<string, string> = {};
  for (const name of forward) {
    const value = headers[name];
    if (typeof value === 'string') out[name] = value;
  }
  return out;
}

function sendProxyHeaders(reply: FastifyReply, headers: Headers): FastifyReply {
  headers.forEach((value, key) => {
    if (!HOP_BY_HOP.has(key.toLowerCase()) && key.toLowerCase() !== 'set-cookie') {
      reply.header(key, value);
    }
  });
  return reply;
}

async function fetchMedplumLogin(
  medplumBaseUrl: string,
  authorization: string,
): Promise<{ profile?: Record<string, any>; membership?: Record<string, any> } | undefined> {
  const base = ensureTrailingSlash(medplumBaseUrl);
  try {
    const response = await fetch(`${base}auth/me`, { headers: { authorization, accept: 'application/json' } });
    if (!response.ok) return undefined;
    const data = (await response.json()) as Record<string, any>;
    const profile = (data.profile ?? (data.resourceType ? data : undefined)) as Record<string, any> | undefined;
    return { profile, membership: data.membership as Record<string, any> | undefined };
  } catch {
    return undefined;
  }
}

async function fetchMedplumProfile(medplumBaseUrl: string, authorization: string): Promise<Record<string, any> | undefined> {
  return (await fetchMedplumLogin(medplumBaseUrl, authorization))?.profile;
}

function readBootstrapProjectId(configPath: string): string | undefined {
  try {
    if (!existsSync(configPath)) return undefined;
    const config = JSON.parse(readFileSync(configPath, 'utf8')) as { projectId?: string };
    return config.projectId;
  } catch {
    return undefined;
  }
}

export interface PlatformDeps {
  config: PlatformConfig;
  pool: Pool;
}

export async function buildServer({ config, pool }: PlatformDeps): Promise<FastifyInstance> {
  const app = Fastify({ logger: { level: process.env.LOG_LEVEL ?? 'info' }, bodyLimit: 50 * 1024 * 1024 });
  app.removeAllContentTypeParsers();
  app.addContentTypeParser('*', { parseAs: 'buffer' }, (_req, body, done) => done(null, body));

  app.addHook('onRequest', async (req, reply) => {
    reply.header('Access-Control-Allow-Origin', req.headers.origin ?? '*');
    reply.header('Access-Control-Allow-Headers', 'Authorization, Content-Type, X-Platform-Key, X-Tenant, X-Device-Id, X-Access-Purpose, X-Break-Glass-Reason, Accept, Prefer');
    reply.header('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
    if (req.method === 'OPTIONS') {
      return reply.status(204).send();
    }
  });

  interface CachedActor {
    actor?: GatewayActor;
    accessible?: Set<string>;
    expires: number;
  }
  const actorCache = new Map<string, CachedActor>();

  async function fetchBundleResources(url: string, authorization: string): Promise<Record<string, any>[]> {
    try {
      const res = await fetch(url, { headers: { authorization, accept: 'application/fhir+json' } });
      if (!res.ok) return [];
      const bundle = (await res.json()) as { entry?: Array<{ resource: Record<string, any> }> };
      return (bundle.entry ?? []).map((e) => e.resource).filter(Boolean);
    } catch {
      return [];
    }
  }

  async function loadActorContext(tenant: TenantRow, authorization: string): Promise<CachedActor> {
    const cacheKey = `${tenant.slug}:${createHash('sha256').update(authorization).digest('hex')}`;
    const cached = actorCache.get(cacheKey);
    if (cached && cached.expires > Date.now()) return cached;
    const base = ensureTrailingSlash(tenant.medplum_base_url);
    const login = await fetchMedplumLogin(tenant.medplum_base_url, authorization);
    const profile = login?.profile;
    let actor: GatewayActor | undefined;
    let accessible: Set<string> | undefined;
    if (profile?.resourceType && profile.id) {
      const profileRef = `${profile.resourceType}/${profile.id}`;
      let isAdmin = login?.membership?.admin === true;
      if (profile.resourceType === 'Practitioner') {
        if (!isAdmin) {
          const [encounters, appointments, careTeams, consents] = await Promise.all([
            fetchBundleResources(`${base}fhir/R4/Encounter?participant=${encodeURIComponent(profileRef)}&_count=200`, authorization),
            fetchBundleResources(`${base}fhir/R4/Appointment?actor=${encodeURIComponent(profileRef)}&_count=200`, authorization),
            fetchBundleResources(`${base}fhir/R4/CareTeam?participant=${encodeURIComponent(profileRef)}&_count=200`, authorization),
            fetchBundleResources(`${base}fhir/R4/Consent?status=active&_count=200`, authorization),
          ]);
          accessible = extractAccessiblePatientIds([...encounters, ...appointments, ...careTeams]);
          for (const consent of consents) {
            if (consentGrantsActor(consent, profileRef)) {
              const pid = consent.patient?.reference?.replace(/^Patient\//, '');
              if (pid) accessible.add(pid);
            }
          }
        }
      }
      actor = { profileRef, resourceType: profile.resourceType, isAdmin };
    }
    const entry: CachedActor = { actor, accessible, expires: Date.now() + 30_000 };
    actorCache.set(cacheKey, entry);
    return entry;
  }

  const requireAdmin = (req: FastifyRequest, reply: FastifyReply): boolean => {
    const key = req.headers['x-platform-key'];
    if (typeof key !== 'string' || key !== config.platformAdminKey) {
      reply.status(401).send(operationOutcome(['Platform admin key required (X-Platform-Key)']));
      return false;
    }
    return true;
  };

  /** Allows either platform admin key or a Medplum project-admin bearer token. */
  const authorizeAdmin = async (req: FastifyRequest, reply: FastifyReply): Promise<boolean> => {
    const key = req.headers['x-platform-key'];
    if (typeof key === 'string' && key === config.platformAdminKey) return true;
    const authorization = req.headers.authorization;
    if (authorization) {
      const tenant = await resolveTenant(req);
      if (tenant) {
        const ctx = await loadActorContext(tenant, authorization);
        if (ctx.actor?.isAdmin) return true;
      }
    }
    reply.status(401).send(operationOutcome(['Platform admin key or Medplum project-admin token required']));
    return false;
  };

  async function resolveTenant(req: FastifyRequest, slugOverride?: string): Promise<TenantRow | undefined> {
    const headerTenant = typeof req.headers['x-tenant'] === 'string' ? req.headers['x-tenant'] : undefined;
    const hostTenant = tenantFromHost(req.headers.host);
    let slug = slugOverride ?? headerTenant ?? hostTenant ?? config.defaultTenantSlug;
    let tenant = await getTenant(pool, slug);
    if (!tenant && req.headers.host) {
      tenant = await getTenantByHost(pool, req.headers.host.split(':')[0]);
    }
    if (!tenant && slug === config.defaultTenantSlug) {
      tenant = await ensureDefaultTenant(pool, config);
    }
    return tenant;
  }

  async function ensureDefaultTenant(db: Pool, cfg: PlatformConfig): Promise<TenantRow> {
    const projectId = readBootstrapProjectId(cfg.configPath);
    return upsertTenant(db, {
      slug: cfg.defaultTenantSlug,
      name: cfg.defaultTenantName,
      type: 'hospital',
      medplumProjectId: projectId ?? null,
      medplumBaseUrl: cfg.medplumBaseUrl,
      region: 'NP',
      settings: { npCoreGuide: 'http://fhir.digitalhealth.gov.np/core', version: '1.0.0' },
    });
  }

  app.get('/health', async () => ({ ok: true, service: 'clinical-curator-platform', time: new Date().toISOString() }));
  app.get('/platform/health', async () => ({ ok: true, service: 'clinical-curator-platform', time: new Date().toISOString() }));

  app.get('/api/conformance', async (_req, reply) => {
    try {
      if (!existsSync(config.conformancePath)) {
        return reply.status(404).send(operationOutcome(['NP Core conformance report not generated yet (run setup)']));
      }
      const report = JSON.parse(readFileSync(config.conformancePath, 'utf8')) as Record<string, unknown>;
      return { ...report, live: true };
    } catch (error) {
      return reply.status(500).send(operationOutcome([`Could not read conformance report: ${error instanceof Error ? error.message : String(error)}`]));
    }
  });

  app.get('/api/tenants', async () => {
    const tenants = await listTenants(pool);
    return {
      resourceType: 'Bundle',
      type: 'collection',
      entry: tenants.map((t) => ({
        resourceType: 'Organization',
        id: t.slug,
        name: t.name,
        alias: [t.type],
        extension: [
          { url: 'urn:clinical-curator:tenant:slug', valueString: t.slug },
          { url: 'urn:clinical-curator:tenant:region', valueString: t.region },
        ],
      })),
    };
  });

  app.post('/api/tenants', async (req, reply) => {
    if (!(await authorizeAdmin(req, reply))) return;
    let body: Record<string, any>;
    try {
      body = jsonBody(req);
    } catch {
      return reply.status(400).send(operationOutcome(['Invalid JSON body']));
    }
    if (!body.slug || !body.name) return reply.status(400).send(operationOutcome(['slug and name are required']));
    const tenant = await upsertTenant(pool, {
      slug: String(body.slug),
      name: String(body.name),
      type: body.type,
      medplumProjectId: body.medplumProjectId,
      medplumBaseUrl: body.medplumBaseUrl ?? config.medplumBaseUrl,
      region: body.region,
      settings: body.settings,
    });
    await recordAudit(pool, { tenantSlug: tenant.slug, action: 'tenant.upsert', resourceType: 'Tenant', resourceId: tenant.slug });
    return reply.status(201).send(tenant);
  });

  app.post('/api/tenants/:slug/domains', async (req, reply) => {
    if (!(await authorizeAdmin(req, reply))) return;
    const { slug } = req.params as { slug: string };
    const body = jsonBody<{ hostname?: string }>(req);
    if (!body.hostname) return reply.status(400).send(operationOutcome(['hostname is required']));
    await pool.query(
      `INSERT INTO platform_domain (hostname, tenant_slug) VALUES ($1, $2)
       ON CONFLICT (hostname) DO UPDATE SET tenant_slug = EXCLUDED.tenant_slug`,
      [body.hostname.toLowerCase(), slug],
    );
    return reply.status(201).send({ hostname: body.hostname.toLowerCase(), tenantSlug: slug });
  });

  app.get('/api/interop/connections', async (req, reply) => {
    if (!(await authorizeAdmin(req, reply))) return;
    const query = req.query as { tenant?: string };
    return { connections: await listConnections(pool, query.tenant) };
  });

  app.post('/api/interop/connections', async (req, reply) => {
    if (!(await authorizeAdmin(req, reply))) return;
    let body: Record<string, any>;
    try {
      body = jsonBody(req);
    } catch {
      return reply.status(400).send(operationOutcome(['Invalid JSON body']));
    }
    if (!body.tenantSlug || !body.kind || !body.name) {
      return reply.status(400).send(operationOutcome(['tenantSlug, kind and name are required']));
    }
    const connection = await createConnection(pool, {
      tenantSlug: String(body.tenantSlug),
      kind: String(body.kind),
      name: String(body.name),
      direction: body.direction,
      endpoint: body.endpoint,
      config: body.config,
    });
    await recordAudit(pool, { tenantSlug: connection.tenant_slug, action: 'interop.connection.create', resourceType: 'Connection', resourceId: connection.id });
    return reply.status(201).send(connection);
  });

  app.get('/api/directory', async (req) => {
    const query = req.query as { tenant?: string; q?: string };
    return { entries: await listDirectory(pool, query) };
  });

  app.post('/api/directory/entries', async (req, reply) => {
    if (!(await authorizeAdmin(req, reply))) return;
    const body = jsonBody<Record<string, any>>(req);
    if (!body.tenantSlug || !body.resourceRef || !body.name) {
      return reply.status(400).send(operationOutcome(['tenantSlug, resourceRef and name are required']));
    }
    const entry = await upsertDirectoryEntry(pool, body as never);
    return reply.status(201).send(entry);
  });

  app.post('/api/directory/sync', async (req, reply) => {
    if (!(await authorizeAdmin(req, reply))) return;
    const authorization = req.headers.authorization;
    if (!authorization) return reply.status(401).send(operationOutcome(['Authorization bearer token for Medplum is required']));
    const body = jsonBody<{ tenantSlug?: string }>(req);
    const tenant = await resolveTenant(req, body.tenantSlug);
    if (!tenant) return reply.status(404).send(operationOutcome(['Tenant not found']));
    const base = ensureTrailingSlash(tenant.medplum_base_url);
    const headers = { authorization, accept: 'application/fhir+json' };
    const fetchType = async (type: string) => {
      const res = await fetch(`${base}fhir/R4/${type}?_count=200`, { headers });
      if (!res.ok) throw new Error(`${type} search failed: ${res.status}`);
      const bundle = (await res.json()) as { entry?: Array<{ resource: Record<string, any> }> };
      return (bundle.entry ?? []).map((e) => e.resource);
    };
    try {
      const [orgs, locations, services] = await Promise.all([fetchType('Organization'), fetchType('Location'), fetchType('HealthcareService')]);
      let count = 0;
      for (const org of orgs) {
        if (!org.id) continue;
        await upsertDirectoryEntry(pool, {
          tenantSlug: tenant.slug,
          resourceType: 'Organization',
          resourceRef: `Organization/${org.id}`,
          name: org.name ?? 'Unnamed facility',
          category: org.type?.[0]?.text ?? org.type?.[0]?.coding?.[0]?.display ?? 'Facility',
          city: org.address?.[0]?.city ?? null,
          district: org.address?.[0]?.district ?? null,
          province: org.address?.[0]?.state ?? null,
          latitude: org.address?.[0]?.extension?.find((e: any) => e.url?.includes('geolocation'))?.value?.latitude ?? null,
          longitude: org.address?.[0]?.extension?.find((e: any) => e.url?.includes('geolocation'))?.value?.longitude ?? null,
          emergency: /hospital|emergency| Bir|TUTH/i.test(org.name ?? ''),
          payload: { id: org.id, identifier: org.identifier, telecom: org.telecom },
        });
        count += 1;
      }
      for (const loc of locations) {
        if (!loc.id) continue;
        await upsertDirectoryEntry(pool, {
          tenantSlug: tenant.slug,
          resourceType: 'Location',
          resourceRef: `Location/${loc.id}`,
          name: loc.name ?? 'Location',
          category: 'Location',
          city: loc.address?.city ?? null,
          emergency: /emergency|casualty|trauma/i.test(loc.name ?? ''),
          payload: { id: loc.id, managingOrganization: loc.managingOrganization },
        });
        count += 1;
      }
      for (const svc of services) {
        if (!svc.id) continue;
        await upsertDirectoryEntry(pool, {
          tenantSlug: tenant.slug,
          resourceType: 'HealthcareService',
          resourceRef: `HealthcareService/${svc.id}`,
          name: svc.name ?? 'Service',
          category: svc.type?.[0]?.text ?? svc.category?.[0]?.text ?? 'Service',
          emergency: /emergency|ambulance/i.test(svc.name ?? ''),
          payload: { id: svc.id, providedBy: svc.providedBy },
        });
        count += 1;
      }
      await recordAudit(pool, { tenantSlug: tenant.slug, action: 'directory.sync', resourceType: 'Directory', outcome: 'success' });
      await enqueueJob(pool, { tenantSlug: tenant.slug, kind: 'directory.sync.completed', payload: { count } });
      return { synced: count, tenant: tenant.slug };
    } catch (error) {
      return reply.status(502).send(operationOutcome([error instanceof Error ? error.message : String(error)]));
    }
  });

  app.post('/api/devices/enroll', async (req, reply) => {
    const authorization = req.headers.authorization;
    if (!authorization) return reply.status(401).send(operationOutcome(['Authorization bearer token is required']));
    const tenant = await resolveTenant(req);
    if (!tenant) return reply.status(404).send(operationOutcome(['Tenant not found']));
    const body = jsonBody<{ deviceId?: string; platform?: string; scopes?: string[] }>(req);
    const profile = await fetchMedplumProfile(tenant.medplum_base_url, authorization);
    if (!profile?.resourceType || !profile.id) return reply.status(401).send(operationOutcome(['Invalid Medplum access token']));
    const token = randomBytes(24).toString('base64url');
    const tokenHash = createHash('sha256').update(token).digest('hex');
    const ownerRef = `${profile.resourceType}/${profile.id}`;
    const result = await pool.query(
      `INSERT INTO platform_device_enrollment (tenant_slug, owner_ref, device_id, platform, token_hash, scopes)
       VALUES ($1,$2,$3,$4,$5,$6) RETURNING id, tenant_slug, owner_ref, device_id, platform, status, created_at`,
      [tenant.slug, ownerRef, body.deviceId ?? null, body.platform ?? 'unknown', tokenHash, JSON.stringify(body.scopes ?? ['vitals:write'])],
    );
    await recordAudit(pool, { tenantSlug: tenant.slug, actorRef: ownerRef, action: 'device.enroll', resourceType: 'DeviceEnrollment', resourceId: result.rows[0].id });
    return reply.status(201).send({ enrollment: result.rows[0], token, note: 'Store this token securely on the device; it is shown once.' });
  });

  app.get('/api/devices/enrollments', async (req, reply) => {
    const authorization = req.headers.authorization;
    if (!authorization) return reply.status(401).send(operationOutcome(['Authorization bearer token is required']));
    const tenant = await resolveTenant(req);
    if (!tenant) return reply.status(404).send(operationOutcome(['Tenant not found']));
    const profile = await fetchMedplumProfile(tenant.medplum_base_url, authorization);
    if (!profile?.resourceType || !profile.id) return reply.status(401).send(operationOutcome(['Invalid Medplum access token']));
    const ownerRef = `${profile.resourceType}/${profile.id}`;
    const result = await pool.query(
      `SELECT id, tenant_slug, owner_ref, device_id, platform, scopes, status, last_seen_at, created_at
       FROM platform_device_enrollment WHERE tenant_slug = $1 AND owner_ref = $2 ORDER BY created_at DESC`,
      [tenant.slug, ownerRef],
    );
    return { enrollments: result.rows };
  });

  /**
   * Generic vendor-agnostic FHIR import for PHR: pulls an external
   * Patient/$everything with a caller-supplied access token (not stored) and
   * attaches the returned bundle as a clinical DocumentReference owned by the
   * signed-in patient, recording a PHR link + audit trail.
   */
  app.post('/api/interop/fhir/import', async (req, reply) => {
    const authorization = req.headers.authorization;
    if (!authorization) return reply.status(401).send(operationOutcome(['Authorization bearer token is required']));
    const tenant = await resolveTenant(req);
    if (!tenant) return reply.status(404).send(operationOutcome(['Tenant not found']));
    const profile = await fetchMedplumProfile(tenant.medplum_base_url, authorization);
    if (!profile?.resourceType || !profile.id) return reply.status(401).send(operationOutcome(['Invalid Medplum access token']));
    if (profile.resourceType !== 'Patient') return reply.status(403).send(operationOutcome(['A PHR Patient session is required for external record import']));
    const body = jsonBody<{ baseUrl?: string; externalPatientId?: string; accessToken?: string }>(req);
    if (!body.baseUrl || !body.externalPatientId || !body.accessToken) {
      return reply.status(400).send(operationOutcome(['baseUrl, externalPatientId and accessToken are required']));
    }
    let baseUrl: URL;
    try {
      baseUrl = new URL(body.baseUrl);
    } catch {
      return reply.status(400).send(operationOutcome(['baseUrl must be a valid URL']));
    }
    if (!['http:', 'https:'].includes(baseUrl.protocol)) {
      return reply.status(400).send(operationOutcome(['baseUrl must use http or https']));
    }
    const rawBase = baseUrl.toString().replace(/\/+$/, '');
    const fhirBase = /\/fhir(\/R4)?$/i.test(rawBase) ? rawBase : `${rawBase}/fhir/R4`;
    const externalUrl = `${fhirBase}/Patient/${encodeURIComponent(body.externalPatientId)}/$everything?_count=200`;
    let externalRes: Response;
    try {
      externalRes = await fetch(externalUrl, {
        headers: { authorization: `Bearer ${body.accessToken}`, accept: 'application/fhir+json' },
        signal: AbortSignal.timeout(20_000),
      });
    } catch (error) {
      return reply.status(502).send(operationOutcome([`External FHIR server unreachable: ${error instanceof Error ? error.message : String(error)}`]));
    }
    if (!externalRes.ok) {
      const text = (await externalRes.text()).slice(0, 500);
      return reply.status(502).send(operationOutcome([`External FHIR server returned ${externalRes.status}: ${text}`]));
    }
    let externalBundle: Record<string, any>;
    try {
      externalBundle = (await externalRes.json()) as Record<string, any>;
    } catch {
      return reply.status(502).send(operationOutcome(['External server did not return JSON']));
    }
    const entries: Array<{ resource?: Record<string, any> }> = Array.isArray(externalBundle.entry) ? externalBundle.entry : [];
    const counts: Record<string, number> = {};
    for (const entry of entries) {
      const type = entry?.resource?.resourceType;
      if (type) counts[type] = (counts[type] ?? 0) + 1;
    }
    const patientRef = `Patient/${profile.id}`;
    const base = ensureTrailingSlash(tenant.medplum_base_url);
    const payload = JSON.stringify(externalBundle);
    const size = Buffer.byteLength(payload, 'utf8');
    if (size > 3 * 1024 * 1024) {
      return reply.status(413).send(operationOutcome([`External bundle too large to attach (${size} bytes, limit 3MB)`]));
    }
    const documentReference = {
      resourceType: 'DocumentReference',
      status: 'current',
      type: { text: 'External FHIR record import' },
      subject: { reference: patientRef },
      date: new Date().toISOString(),
      description: `Imported from ${externalUrl} (${entries.length} resources)`,
      content: [
        {
          attachment: {
            contentType: 'application/fhir+json',
            title: `External FHIR Bundle — ${baseUrl.host}`,
            data: Buffer.from(payload, 'utf8').toString('base64'),
          },
        },
      ],
    };
    const medplumRes = await fetch(`${base}fhir/R4/DocumentReference`, {
      method: 'POST',
      headers: { authorization, 'content-type': 'application/fhir+json', accept: 'application/fhir+json' },
      body: JSON.stringify(documentReference),
    });
    if (!medplumRes.ok) {
      const text = (await medplumRes.text()).slice(0, 400);
      return reply.status(502).send(operationOutcome([`Could not save imported record: ${text}`]));
    }
    const created = (await medplumRes.json()) as Record<string, any>;

    // Discrete mapping: copy NP Core-compatible external Observations into the PHR chart.
    let mappedObservations = 0;
    let mappingFailures = 0;
    for (const entry of entries) {
      const resource = entry?.resource;
      if (resource?.resourceType !== 'Observation') continue;
      const mapped = mapExternalObservation(resource, patientRef, baseUrl.toString());
      if (!mapped) continue;
      const obsRes = await fetch(`${base}fhir/R4/Observation`, {
        method: 'POST',
        headers: { authorization, 'content-type': 'application/fhir+json', accept: 'application/fhir+json' },
        body: JSON.stringify(mapped),
      });
      if (obsRes.ok) mappedObservations += 1;
      else mappingFailures += 1;
    }

    const link = await pool.query<{ id: string }>(
      `INSERT INTO platform_phr_link (tenant_slug, phr_patient_ref, source_type, external_base_url, external_patient_ref, scopes, status, last_sync_at)
       VALUES ($1,$2,'fhir-patient-access',$3,$4,$5,'active',now())
       RETURNING id`,
      [tenant.slug, patientRef, baseUrl.toString(), body.externalPatientId, ['patient/*.read']],
    );
    await recordAudit(pool, {
      tenantSlug: tenant.slug,
      actorRef: patientRef,
      action: 'interop.fhir.import',
      resourceType: 'DocumentReference',
      resourceId: created.id,
      outcome: 'success',
      purpose: `source:${baseUrl.host}`,
    });
    return reply.status(201).send({
      imported: entries.length,
      counts,
      mappedObservations,
      mappingFailures,
      documentReference: `DocumentReference/${created.id}`,
      linkId: link.rows[0].id,
    });
  });

  app.post('/devices/ingest', async (req, reply) => {
    const authorization = req.headers.authorization;
    if (!authorization) return reply.status(401).send(operationOutcome(['Authorization bearer token is required']));
    const tenant = await resolveTenant(req);
    if (!tenant) return reply.status(404).send(operationOutcome(['Tenant not found']));
    const deviceId = typeof req.headers['x-device-id'] === 'string' ? req.headers['x-device-id'] : undefined;
    let bundle: unknown;
    try {
      bundle = JSON.parse(rawBody(req).toString('utf8'));
    } catch {
      return reply.status(400).send(operationOutcome(['Invalid JSON body']));
    }
    const errors = validateDeviceBundle(bundle);
    if (errors.length > 0) return reply.status(422).send(operationOutcome(errors));
    const target = `${ensureTrailingSlash(tenant.medplum_base_url)}fhir/R4`;
    const upstream = await fetch(target, {
      method: 'POST',
      headers: { authorization, 'content-type': 'application/fhir+json', accept: 'application/fhir+json' },
      body: rawBody(req),
    });
    const text = await upstream.text();
    if (upstream.ok && deviceId) {
      await pool.query(
        `UPDATE platform_device_enrollment SET last_seen_at = now() WHERE tenant_slug = $1 AND device_id = $2 AND status = 'active'`,
        [tenant.slug, deviceId],
      );
    }
    await recordAudit(pool, {
      tenantSlug: tenant.slug,
      action: 'device.ingest',
      resourceType: 'Bundle',
      outcome: upstream.ok ? 'success' : 'failure',
      purpose: deviceId ? `device:${deviceId}` : undefined,
    });
    const contentType = upstream.headers.get('content-type') ?? 'application/fhir+json';
    return reply.status(upstream.status).header('content-type', contentType).send(text);
  });

  app.post('/api/emergency/sos', async (req, reply) => {
    const authorization = req.headers.authorization;
    if (!authorization) return reply.status(401).send(operationOutcome(['Authorization bearer token is required']));
    const tenant = await resolveTenant(req);
    if (!tenant) return reply.status(404).send(operationOutcome(['Tenant not found']));
    const profile = await fetchMedplumProfile(tenant.medplum_base_url, authorization);
    if (!profile?.resourceType || !profile.id) return reply.status(401).send(operationOutcome(['Invalid Medplum access token']));
    const body = jsonBody<{ pickup?: string; location?: { latitude?: number; longitude?: number }; note?: string }>(req);
    if (!body.pickup) return reply.status(400).send(operationOutcome(['pickup is required']));
    const patientRef = `${profile.resourceType}/${profile.id}`;
    const serviceRequest = {
      resourceType: 'ServiceRequest',
      status: 'active',
      intent: 'order',
      priority: 'stat',
      code: { coding: [{ system: 'urn:clinical-curator:service', code: 'ambulance', display: 'Ambulance' }], text: 'Ambulance' },
      subject: { reference: patientRef },
      requester: { reference: patientRef },
      authoredOn: new Date().toISOString(),
      note: [{ text: `Pickup: ${body.pickup}${body.note ? ` — ${body.note}` : ''}` }],
    };
    const upstream = await fetch(`${ensureTrailingSlash(tenant.medplum_base_url)}fhir/R4/ServiceRequest`, {
      method: 'POST',
      headers: { authorization, 'content-type': 'application/fhir+json', accept: 'application/fhir+json' },
      body: JSON.stringify(serviceRequest),
    });
    const text = await upstream.text();
    await recordAudit(pool, { tenantSlug: tenant.slug, actorRef: patientRef, action: 'emergency.sos', resourceType: 'ServiceRequest', outcome: upstream.ok ? 'success' : 'failure', purpose: 'emergency' });
    return reply.status(upstream.status).header('content-type', upstream.headers.get('content-type') ?? 'application/fhir+json').send(text);
  });

  // FHIR gateway: tenant-scoped /fhir/R4/* and /t/:slug/fhir/R4/*
  const proxyFhir = async (req: FastifyRequest, reply: FastifyReply, slugOverride?: string) => {
    const tenant = await resolveTenant(req, slugOverride);
    if (!tenant) return reply.status(404).send(operationOutcome(['Unknown tenant']));
    const rest = (req.params as Record<string, string>)['*'] ?? '';
    const queryIndex = req.url.indexOf('?');
    const query = queryIndex >= 0 ? req.url.slice(queryIndex) : '';
    const target = `${ensureTrailingSlash(tenant.medplum_base_url)}fhir/R4/${rest}${query}`;
    const forwarded = safeHeaders(req.headers, [
      'authorization',
      'accept',
      'content-type',
      'prefer',
      'if-match',
      'if-none-match',
      'if-modified-since',
      'if-none-exist',
      'x-medplum-project',
      'x-medplum-on-behalf-of',
      'cookie',
    ]);
    if (!forwarded.accept) forwarded.accept = 'application/fhir+json';
    const method = req.method.toUpperCase();
    const hasBody = !['GET', 'HEAD'].includes(method);

    // Consent/care-team patient access policy (audit by default, enforce when configured).
    const fhirTarget = parseFhirTarget(rest);
    let filterToAccessible: Set<string> | undefined;
    if (fhirTarget.resourceType === 'Patient' && req.headers.authorization) {
      const auth = req.headers.authorization;
      const actorCtx = await loadActorContext(tenant, auth);
      const purpose = typeof req.headers['x-access-purpose'] === 'string' ? req.headers['x-access-purpose'] : undefined;
      const breakGlassReason = typeof req.headers['x-break-glass-reason'] === 'string' ? req.headers['x-break-glass-reason'] : undefined;
      const decision = decidePatientAccess(fhirTarget, {
        mode: config.gatewayPolicyMode,
        actor: actorCtx.actor,
        accessiblePatientIds: actorCtx.accessible,
        purpose,
        breakGlassReason,
      });
      const policyAction = decision.breakGlass ? 'break-glass' : decision.allowed ? 'allow' : 'deny';
      await recordAudit(pool, {
        tenantSlug: tenant.slug,
        actorRef: actorCtx.actor?.profileRef,
        action: 'gateway.authz',
        resourceType: 'Patient',
        resourceId: fhirTarget.resourceId,
        outcome: decision.allowed ? 'success' : 'deny',
        purpose: decision.breakGlass ? `emergency:${breakGlassReason}` : decision.reason,
      });
      if (config.gatewayPolicyMode === 'enforce') {
        if (!decision.allowed) {
          return reply.status(403).send(operationOutcome([`Access denied: ${decision.reason}`]));
        }
        if (fhirTarget.resourceId) {
          filterToAccessible = new Set([fhirTarget.resourceId]);
        } else if (!decision.breakGlass && actorCtx.accessible) {
          filterToAccessible = actorCtx.accessible;
        }
      }
      app.log.debug({ tenant: tenant.slug, policy: policyAction, mode: config.gatewayPolicyMode });
    }

    const upstream = await fetch(target, {
      method,
      headers: forwarded,
      body: hasBody ? rawBody(req) : undefined,
      redirect: 'manual',
    });
    const buffer = Buffer.from(await upstream.arrayBuffer());
    const resourceType = fhirTarget.resourceType;
    if (!['GET', 'HEAD'].includes(method)) {
      await recordAudit(pool, {
        tenantSlug: tenant.slug,
        action: `fhir.proxy.${method.toLowerCase()}`,
        resourceType,
        outcome: upstream.ok ? 'success' : 'failure',
      });
    }

    // In enforce mode, filter Patient search bundles to the practitioner's care scope.
    if (
      method === 'GET' &&
      upstream.ok &&
      fhirTarget.resourceType === 'Patient' &&
      !fhirTarget.resourceId &&
      filterToAccessible &&
      (upstream.headers.get('content-type') ?? '').includes('json')
    ) {
      try {
        const bundle = JSON.parse(buffer.toString('utf8')) as Record<string, any>;
        const filtered = filterPatientBundle(bundle, filterToAccessible);
        return reply.status(200).header('content-type', 'application/fhir+json').send(JSON.stringify(filtered));
      } catch {
        // Fall through to raw proxied response if parsing fails.
      }
    }

    sendProxyHeaders(reply, upstream.headers);
    return reply.status(upstream.status).send(buffer);
  };

  /** Pass-through proxy for Medplum auth/OAuth/storage endpoints (tenant-resolved). */
  const proxyMedplum = async (req: FastifyRequest, reply: FastifyReply, slugOverride?: string) => {
    const tenant = await resolveTenant(req, slugOverride);
    if (!tenant) return reply.status(404).send(operationOutcome(['Unknown tenant']));
    const target = `${ensureTrailingSlash(tenant.medplum_base_url)}${req.url.replace(/^\/+/, '')}`;
    const forwarded = safeHeaders(req.headers, [
      'authorization',
      'accept',
      'content-type',
      'cookie',
      'origin',
      'referer',
      'x-medplum-project',
    ]);
    const method = req.method.toUpperCase();
    const hasBody = !['GET', 'HEAD'].includes(method);
    const upstream = await fetch(target, { method, headers: forwarded, body: hasBody ? rawBody(req) : undefined, redirect: 'manual' });
    const buffer = Buffer.from(await upstream.arrayBuffer());
    sendProxyHeaders(reply, upstream.headers);
    return reply.status(upstream.status).send(buffer);
  };

  app.all('/oauth2/*', async (req, reply) => proxyMedplum(req, reply));
  app.all('/auth/*', async (req, reply) => proxyMedplum(req, reply));
  app.all('/storage/*', async (req, reply) => proxyMedplum(req, reply));

  app.all('/t/:slug/fhir/R4/*', async (req, reply) => {
    const { slug } = req.params as { slug: string };
    return proxyFhir(req, reply, slug);
  });
  app.all('/fhir/R4/*', async (req, reply) => proxyFhir(req, reply));
  app.all('/fhir/R4', async (req, reply) => proxyFhir(req, reply));

  // Root convenience for tools that expect a FHIR base URL at /fhir.
  app.all('/fhir/*', async (req, reply) => {
    const { slug } = req.params as { slug?: string };
    return proxyFhir(req, reply, slug);
  });

  return app;
}

export async function initializeDatabase(pool: Pool, config: PlatformConfig): Promise<void> {
  await migrate(pool);
  const projectId = readBootstrapProjectId(config.configPath);
  await upsertTenant(pool, {
    slug: config.defaultTenantSlug,
    name: config.defaultTenantName,
    type: 'hospital',
    medplumProjectId: projectId ?? null,
    medplumBaseUrl: config.medplumBaseUrl,
    region: 'NP',
    settings: { npCoreGuide: 'http://fhir.digitalhealth.gov.np/core', version: '1.0.0' },
  });
}
