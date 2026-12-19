import { loadConfig } from './config';
import { createPool, migrate, upsertTenant } from './db';

function arg(name: string, fallback?: string): string | undefined {
  const prefix = `--${name}=`;
  const found = process.argv.find((a) => a.startsWith(prefix));
  if (found) return found.slice(prefix.length);
  const index = process.argv.indexOf(`--${name}`);
  if (index >= 0 && process.argv[index + 1]) return process.argv[index + 1];
  return fallback;
}

async function main(): Promise<void> {
  const config = loadConfig();
  const slug = arg('slug');
  const name = arg('name');
  if (!slug || !name) {
    console.error('Usage: npm run provision-tenant -- --slug=clinic-a --name="Clinic A" [--type=clinic] [--project-id=...] [--medplum-url=...]');
    process.exit(1);
  }
  const pool = createPool(config.databaseUrl);
  await migrate(pool);
  const tenant = await upsertTenant(pool, {
    slug,
    name,
    type: arg('type', 'clinic'),
    medplumProjectId: arg('project-id') ?? null,
    medplumBaseUrl: arg('medplum-url', config.medplumBaseUrl) as string,
    region: arg('region', 'NP'),
    settings: { npCoreGuide: 'http://fhir.digitalhealth.gov.np/core', version: '1.0.0' },
  });
  console.log(JSON.stringify(tenant, null, 2));
  await pool.end();
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
