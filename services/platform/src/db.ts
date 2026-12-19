import { Pool } from 'pg';

export interface TenantRow {
  slug: string;
  name: string;
  type: string;
  medplum_project_id: string | null;
  medplum_base_url: string;
  region: string;
  status: string;
  settings: Record<string, unknown>;
  created_at: Date;
  updated_at: Date;
}

export interface ConnectionRow {
  id: string;
  tenant_slug: string;
  kind: string;
  name: string;
  direction: string;
  endpoint: string | null;
  status: string;
  config: Record<string, unknown>;
  last_sync_at: Date | null;
  created_at: Date;
}

export interface DirectoryRow {
  id: string;
  tenant_slug: string;
  resource_type: string;
  resource_ref: string;
  name: string;
  category: string | null;
  city: string | null;
  district: string | null;
  province: string | null;
  latitude: number | null;
  longitude: number | null;
  emergency: boolean;
  payload: Record<string, unknown>;
}

export function createPool(databaseUrl: string): Pool {
  return new Pool({ connectionString: databaseUrl, max: 10 });
}

export async function migrate(pool: Pool): Promise<void> {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS platform_tenant (
      slug text PRIMARY KEY,
      name text NOT NULL,
      type text NOT NULL DEFAULT 'hospital',
      medplum_project_id text,
      medplum_base_url text NOT NULL,
      region text NOT NULL DEFAULT 'NP',
      status text NOT NULL DEFAULT 'active',
      settings jsonb NOT NULL DEFAULT '{}'::jsonb,
      created_at timestamptz NOT NULL DEFAULT now(),
      updated_at timestamptz NOT NULL DEFAULT now()
    );
    CREATE TABLE IF NOT EXISTS platform_domain (
      hostname text PRIMARY KEY,
      tenant_slug text NOT NULL REFERENCES platform_tenant(slug) ON DELETE CASCADE,
      created_at timestamptz NOT NULL DEFAULT now()
    );
    CREATE TABLE IF NOT EXISTS platform_connection (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      tenant_slug text NOT NULL REFERENCES platform_tenant(slug) ON DELETE CASCADE,
      kind text NOT NULL,
      name text NOT NULL,
      direction text NOT NULL DEFAULT 'inbound',
      endpoint text,
      status text NOT NULL DEFAULT 'configured',
      config jsonb NOT NULL DEFAULT '{}'::jsonb,
      last_sync_at timestamptz,
      created_at timestamptz NOT NULL DEFAULT now()
    );
    CREATE TABLE IF NOT EXISTS platform_phr_link (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      tenant_slug text NOT NULL,
      phr_patient_ref text NOT NULL,
      source_type text NOT NULL DEFAULT 'fhir-patient-access',
      external_base_url text,
      external_patient_ref text,
      scopes text[] NOT NULL DEFAULT '{}',
      status text NOT NULL DEFAULT 'active',
      consent_ref text,
      last_sync_at timestamptz,
      created_at timestamptz NOT NULL DEFAULT now()
    );
    CREATE TABLE IF NOT EXISTS platform_device_enrollment (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      tenant_slug text NOT NULL,
      owner_ref text NOT NULL,
      device_id text,
      platform text NOT NULL DEFAULT 'unknown',
      token_hash text NOT NULL UNIQUE,
      scopes jsonb NOT NULL DEFAULT '[]'::jsonb,
      status text NOT NULL DEFAULT 'active',
      last_seen_at timestamptz,
      created_at timestamptz NOT NULL DEFAULT now()
    );
    CREATE TABLE IF NOT EXISTS platform_directory_entry (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      tenant_slug text NOT NULL,
      resource_type text NOT NULL,
      resource_ref text NOT NULL,
      name text NOT NULL,
      category text,
      city text,
      district text,
      province text,
      latitude double precision,
      longitude double precision,
      emergency boolean NOT NULL DEFAULT false,
      payload jsonb NOT NULL DEFAULT '{}'::jsonb,
      updated_at timestamptz NOT NULL DEFAULT now(),
      UNIQUE (tenant_slug, resource_ref)
    );
    CREATE TABLE IF NOT EXISTS platform_audit_index (
      id bigserial PRIMARY KEY,
      tenant_slug text,
      actor_ref text,
      action text NOT NULL,
      resource_type text,
      resource_id text,
      outcome text NOT NULL DEFAULT 'success',
      purpose text,
      created_at timestamptz NOT NULL DEFAULT now()
    );
    CREATE TABLE IF NOT EXISTS platform_job (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      tenant_slug text,
      kind text NOT NULL,
      status text NOT NULL DEFAULT 'queued',
      payload jsonb NOT NULL DEFAULT '{}'::jsonb,
      result jsonb,
      error text,
      created_at timestamptz NOT NULL DEFAULT now(),
      updated_at timestamptz NOT NULL DEFAULT now()
    );
    CREATE INDEX IF NOT EXISTS platform_directory_tenant_idx ON platform_directory_entry (tenant_slug);
    CREATE INDEX IF NOT EXISTS platform_job_status_idx ON platform_job (status, created_at);
  `);
}

export async function upsertTenant(
  pool: Pool,
  input: {
    slug: string;
    name: string;
    type?: string;
    medplumProjectId?: string | null;
    medplumBaseUrl: string;
    region?: string;
    settings?: Record<string, unknown>;
  },
): Promise<TenantRow> {
  const result = await pool.query<TenantRow>(
    `INSERT INTO platform_tenant (slug, name, type, medplum_project_id, medplum_base_url, region, settings)
     VALUES ($1, $2, $3, $4, $5, $6, $7)
     ON CONFLICT (slug) DO UPDATE SET
       name = EXCLUDED.name,
       type = EXCLUDED.type,
       medplum_project_id = COALESCE(EXCLUDED.medplum_project_id, platform_tenant.medplum_project_id),
       medplum_base_url = EXCLUDED.medplum_base_url,
       region = EXCLUDED.region,
       settings = platform_tenant.settings || EXCLUDED.settings,
       updated_at = now()
     RETURNING *`,
    [
      input.slug,
      input.name,
      input.type ?? 'hospital',
      input.medplumProjectId ?? null,
      input.medplumBaseUrl,
      input.region ?? 'NP',
      JSON.stringify(input.settings ?? {}),
    ],
  );
  return result.rows[0];
}

export async function getTenant(pool: Pool, slug: string): Promise<TenantRow | undefined> {
  const result = await pool.query<TenantRow>('SELECT * FROM platform_tenant WHERE slug = $1', [slug]);
  return result.rows[0];
}

export async function listTenants(pool: Pool): Promise<TenantRow[]> {
  const result = await pool.query<TenantRow>('SELECT * FROM platform_tenant ORDER BY name');
  return result.rows;
}

export async function getTenantByHost(pool: Pool, hostname: string): Promise<TenantRow | undefined> {
  const result = await pool.query<TenantRow>(
    `SELECT t.* FROM platform_tenant t
     JOIN platform_domain d ON d.tenant_slug = t.slug
     WHERE lower(d.hostname) = lower($1)`,
    [hostname],
  );
  return result.rows[0];
}

export async function listConnections(pool: Pool, tenantSlug?: string): Promise<ConnectionRow[]> {
  const result = tenantSlug
    ? await pool.query<ConnectionRow>('SELECT * FROM platform_connection WHERE tenant_slug = $1 ORDER BY created_at DESC', [tenantSlug])
    : await pool.query<ConnectionRow>('SELECT * FROM platform_connection ORDER BY created_at DESC');
  return result.rows;
}

export async function createConnection(
  pool: Pool,
  input: {
    tenantSlug: string;
    kind: string;
    name: string;
    direction?: string;
    endpoint?: string | null;
    config?: Record<string, unknown>;
  },
): Promise<ConnectionRow> {
  const result = await pool.query<ConnectionRow>(
    `INSERT INTO platform_connection (tenant_slug, kind, name, direction, endpoint, config)
     VALUES ($1, $2, $3, $4, $5, $6) RETURNING *`,
    [input.tenantSlug, input.kind, input.name, input.direction ?? 'inbound', input.endpoint ?? null, JSON.stringify(input.config ?? {})],
  );
  return result.rows[0];
}

export async function listDirectory(pool: Pool, filters: { tenant?: string; q?: string }): Promise<DirectoryRow[]> {
  const clauses: string[] = [];
  const values: unknown[] = [];
  if (filters.tenant) {
    values.push(filters.tenant);
    clauses.push(`tenant_slug = $${values.length}`);
  }
  if (filters.q) {
    values.push(`%${filters.q}%`);
    clauses.push(`(name ILIKE $${values.length} OR category ILIKE $${values.length} OR city ILIKE $${values.length})`);
  }
  const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
  const result = await pool.query<DirectoryRow>(`SELECT * FROM platform_directory_entry ${where} ORDER BY name LIMIT 200`, values);
  return result.rows;
}

export async function upsertDirectoryEntry(
  pool: Pool,
  input: {
    tenantSlug: string;
    resourceType: string;
    resourceRef: string;
    name: string;
    category?: string | null;
    city?: string | null;
    district?: string | null;
    province?: string | null;
    latitude?: number | null;
    longitude?: number | null;
    emergency?: boolean;
    payload?: Record<string, unknown>;
  },
): Promise<DirectoryRow> {
  const result = await pool.query<DirectoryRow>(
    `INSERT INTO platform_directory_entry
       (tenant_slug, resource_type, resource_ref, name, category, city, district, province, latitude, longitude, emergency, payload, updated_at)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,now())
     ON CONFLICT (tenant_slug, resource_ref) DO UPDATE SET
       resource_type = EXCLUDED.resource_type,
       name = EXCLUDED.name,
       category = EXCLUDED.category,
       city = EXCLUDED.city,
       district = EXCLUDED.district,
       province = EXCLUDED.province,
       latitude = EXCLUDED.latitude,
       longitude = EXCLUDED.longitude,
       emergency = EXCLUDED.emergency,
       payload = EXCLUDED.payload,
       updated_at = now()
     RETURNING *`,
    [
      input.tenantSlug,
      input.resourceType,
      input.resourceRef,
      input.name,
      input.category ?? null,
      input.city ?? null,
      input.district ?? null,
      input.province ?? null,
      input.latitude ?? null,
      input.longitude ?? null,
      input.emergency ?? false,
      JSON.stringify(input.payload ?? {}),
    ],
  );
  return result.rows[0];
}

export async function recordAudit(
  pool: Pool,
  entry: { tenantSlug?: string | null; actorRef?: string | null; action: string; resourceType?: string; resourceId?: string; outcome?: string; purpose?: string },
): Promise<void> {
  await pool.query(
    `INSERT INTO platform_audit_index (tenant_slug, actor_ref, action, resource_type, resource_id, outcome, purpose)
     VALUES ($1,$2,$3,$4,$5,$6,$7)`,
    [entry.tenantSlug ?? null, entry.actorRef ?? null, entry.action, entry.resourceType ?? null, entry.resourceId ?? null, entry.outcome ?? 'success', entry.purpose ?? null],
  );
}

export async function enqueueJob(pool: Pool, input: { tenantSlug?: string; kind: string; payload?: Record<string, unknown> }): Promise<string> {
  const result = await pool.query<{ id: string }>(
    `INSERT INTO platform_job (tenant_slug, kind, payload) VALUES ($1, $2, $3) RETURNING id`,
    [input.tenantSlug ?? null, input.kind, JSON.stringify(input.payload ?? {})],
  );
  return result.rows[0].id;
}
