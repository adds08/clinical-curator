// Isolated Docker Compose test harness for Clinical Curator.
// Creates a unique Compose project, synthetic env, run-owned volumes and
// non-colliding host ports, waits for setup + real FHIR round trip, records a
// sanitized baseline report, and tears down only run-owned resources.
import { spawnSync } from 'node:child_process';
import { randomBytes, randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { createServer } from 'node:net';
import { cpus, freemem, platform, release, tmpdir, totalmem } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const COMPOSE_FILE = join(ROOT, 'docker-compose.yml');
const PROTECTED_PROJECT = 'clinical-curator';

export async function freePorts(count) {
  const ports = new Set();
  const servers = [];
  try {
    while (ports.size < count) {
      const server = createServer();
      await new Promise((resolveListen, reject) => {
        server.once('error', reject);
        server.listen(0, '127.0.0.1', resolveListen);
      });
      const address = server.address();
      if (typeof address === 'object' && address) ports.add(address.port);
      servers.push(server);
    }
  } finally {
    await Promise.all(servers.map((server) => new Promise((done) => server.close(done))));
  }
  return [...ports];
}

export function uniqueProjectName(prefix = 'cctest') {
  const stamp = Date.now().toString(36);
  const rand = randomBytes(3).toString('hex');
  const name = `${prefix}-${stamp}-${rand}`.toLowerCase();
  return name.slice(0, 63).replace(/[^a-z0-9-]/g, '-');
}

export function createRunSpec({ project = uniqueProjectName(), dir, ports } = {}) {
  const runDir = dir ?? mkdtempSync(join(tmpdir(), 'clinical-curator-test-'));
  const token = randomBytes(12).toString('hex');
  const resolvedPorts = ports ?? { pending: true };
  const env = {
    STACK_TAG: project,
    WEB_PORT: String(resolvedPorts.web ?? ''),
    MEDPLUM_SERVER_PORT: String(resolvedPorts.medplum ?? ''),
    MEDPLUM_APP_PORT: String(resolvedPorts.medplumApp ?? ''),
    POSTGRES_PORT: String(resolvedPorts.postgres ?? ''),
    REDIS_PORT: String(resolvedPorts.redis ?? ''),
    PLATFORM_PORT: String(resolvedPorts.platform ?? ''),
    POSTGRES_USER: 'medplum',
    POSTGRES_PASSWORD: `synthetic-pg-${token}`,
    POSTGRES_DB: 'medplum',
    REDIS_PASSWORD: `synthetic-redis-${token}`,
    MEDPLUM_BASE_URL: `http://localhost:${resolvedPorts.medplum ?? ''}/`,
    MEDPLUM_APP_BASE_URL: `http://localhost:${resolvedPorts.medplumApp ?? ''}/`,
    MEDPLUM_VM_CONTEXT_BASE_URL: 'http://medplum-server:8103/',
    MEDPLUM_SUPER_ADMIN_EMAIL: 'admin@synthetic.invalid',
    MEDPLUM_SUPER_ADMIN_PASSWORD: `synthetic-super-${token}`,
    MEDPLUM_SUPER_ADMIN_CLIENT_ID: randomUUID(),
    MEDPLUM_SUPER_ADMIN_CLIENT_SECRET: `synthetic-client-${token}`,
    DEMO_PASSWORD: `synthetic-demo-${token}`,
    PLATFORM_ADMIN_KEY: `synthetic-platform-${token}`,
    EXPO_PUBLIC_DEMO_ACCOUNTS: '0',
    EXPO_PUBLIC_APP_SURFACE: 'all',
    GATEWAY_POLICY_MODE: 'audit',
    AI_API_KEY: '',
    KHALTI_SECRET_KEY: '',
    ESEWA_SECRET_KEY: '',
  };
  const envFile = join(runDir, '.env.synthetic');
  const spec = {
    project,
    dir: runDir,
    envFile,
    ports: resolvedPorts,
    env,
    secrets: [
      env.POSTGRES_PASSWORD,
      env.REDIS_PASSWORD,
      env.MEDPLUM_SUPER_ADMIN_PASSWORD,
      env.MEDPLUM_SUPER_ADMIN_CLIENT_SECRET,
      env.DEMO_PASSWORD,
      env.PLATFORM_ADMIN_KEY,
    ],
  };
  return spec;
}

export function writeRunSpec(spec) {
  mkdirSync(spec.dir, { recursive: true });
  const lines = Object.entries(spec.env).map(([key, value]) => `${key}=${value}`);
  writeFileSync(spec.envFile, `${lines.join('\n')}\n`, { encoding: 'utf8' });
  return spec.envFile;
}

export function composeArgs(spec, args) {
  return ['compose', '-f', COMPOSE_FILE, '--env-file', spec.envFile, '-p', spec.project, ...args];
}

export function assertSafeProject(spec) {
  if (!spec.project || spec.project === PROTECTED_PROJECT || spec.project.startsWith(`${PROTECTED_PROJECT}-`)) {
    throw new Error(`Refusing to operate on protected Compose project: ${spec.project}`);
  }
  if (!/^cctest-[a-z0-9-]+$/.test(spec.project)) {
    throw new Error(`Test project must use the cctest- prefix: ${spec.project}`);
  }
  if (!existsSync(spec.envFile)) throw new Error('Run spec env file has not been written');
}

export function sanitize(text, secrets) {
  let out = String(text ?? '');
  for (const secret of secrets ?? []) {
    if (secret && secret.length >= 6) out = out.split(secret).join('[redacted]');
  }
  return out;
}

function run(cmd, args, { cwd = ROOT, env = process.env, timeout = 600_000 } = {}) {
  const result = spawnSync(cmd, args, { cwd, env, encoding: 'utf8', timeout, maxBuffer: 20 * 1024 * 1024 });
  return { status: result.status, stdout: result.stdout ?? '', stderr: result.stderr ?? '', error: result.error };
}

function compose(spec, args, opts) {
  return run('docker', composeArgs(spec, args), opts);
}

export function parseComposePs(output) {
  const text = String(output ?? '').trim();
  if (!text) return [];
  try {
    const parsed = JSON.parse(text);
    return Array.isArray(parsed) ? parsed : [parsed];
  } catch {
    return text
      .split(/\r?\n/)
      .map((line) => {
        try {
          return JSON.parse(line);
        } catch {
          return undefined;
        }
      })
      .filter(Boolean);
  }
}

export async function waitFor(label, probe, { timeoutMs = 240_000, intervalMs = 2_000 } = {}) {
  const started = Date.now();
  let lastError = 'not ready';
  while (Date.now() - started < timeoutMs) {
    try {
      const result = await probe();
      if (result) return result;
    } catch (error) {
      lastError = error instanceof Error ? error.message : String(error);
    }
    await new Promise((r) => setTimeout(r, intervalMs));
  }
  throw new Error(`Timed out waiting for ${label} after ${timeoutMs}ms: ${lastError}`);
}

function setupContainer(spec) {
  const ids = compose(spec, ['ps', '-a', '-q', 'setup']);
  const id = ids.stdout.trim().split(/\r?\n/).filter(Boolean)[0];
  if (!id) return undefined;
  const info = run('docker', ['inspect', '--format', '{{json .State}}', id]);
  if (info.status !== 0) return undefined;
  try {
    return JSON.parse(info.stdout.trim());
  } catch {
    return undefined;
  }
}

async function fetchJson(url, timeoutMs = 8000) {
  const res = await fetch(url, { signal: AbortSignal.timeout(timeoutMs) });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

export async function fhirRoundTrip(spec, config) {
  const requireFromSetup = createRequire(join(ROOT, 'medplum', 'setup', 'package.json'));
  const { MedplumClient } = requireFromSetup('@medplum/core');
  const baseUrl = `http://127.0.0.1:${spec.ports.medplum}/`;
  const client = new MedplumClient({ baseUrl, clientId: config.clientId });
  let response = await client.startLogin({
    email: 'admin@example.com',
    password: spec.env.DEMO_PASSWORD,
    clientId: config.clientId,
  });
  let guard = 0;
  while (!response.code && guard < 3) {
    guard += 1;
    if (!response.memberships?.length) throw new Error('Admin login returned no memberships');
    response = await client.post('auth/profile', {
      login: response.login,
      profile: response.memberships[0].id,
    });
  }
  if (!response.code) throw new Error('Admin login produced no authorization code');
  await client.processCode(response.code, { clientId: config.clientId });

  const system = 'urn:clinical-curator:test-harness';
  const value = spec.project;
  const created = await client.createResource({
    resourceType: 'Patient',
    identifier: [{ system, value }],
    name: [{ family: 'Synthetic', given: ['Harness'] }],
    gender: 'unknown',
  });
  if (!created?.id) throw new Error('Patient create returned no id');
  const readBack = await client.readResource('Patient', created.id);
  const found = await client.searchResources('Patient', { identifier: `${system}|${value}` });
  const matched = found.some((p) => p.id === created.id);
  if (readBack?.id !== created.id || !matched) throw new Error('FHIR read-back/search did not return the created Patient');
  return { ok: true, resourceType: 'Patient', createdId: created.id, searchMatches: found.length, identifierSystem: system };
}

function containersForProject(spec) {
  const ps = run('docker', ['ps', '-a', '--filter', `label=com.docker.compose.project=${spec.project}`, '--format', '{{.Names}}']);
  return ps.stdout.trim().split(/\r?\n/).filter(Boolean);
}

function volumeNamesForProject(spec) {
  const vols = run('docker', ['volume', 'ls', '--filter', `label=com.docker.compose.project=${spec.project}`, '--format', '{{.Name}}']);
  return vols.stdout.trim().split(/\r?\n/).filter(Boolean);
}

function protectedVolumes() {
  // Names only; never inspect contents. Confirms pre-existing local data is still present.
  const vols = run('docker', ['volume', 'ls', '--format', '{{.Name}}']);
  return vols.stdout
    .trim()
    .split(/\r?\n/)
    .filter((name) => name.startsWith(`${PROTECTED_PROJECT}_`) || name === 'cc_pubcache')
    .sort();
}

function runnerInfo() {
  const docker = run('docker', ['version', '--format', '{{.Server.Version}}']);
  const composeVersion = run('docker', ['compose', 'version', '--short']);
  return {
    os: `${platform()} ${release()}`,
    cpuModel: cpus()[0]?.model ?? 'unknown',
    cpuCount: cpus().length,
    totalMemBytes: totalmem(),
    freeMemBytesAtStart: freemem(),
    node: process.version,
    docker: docker.stdout.trim(),
    compose: composeVersion.stdout.trim(),
  };
}

function resourcesSnapshot() {
  const stats = run('docker', [
    'stats',
    '--no-stream',
    '--format',
    '{{.Name}}|{{.CPUPerc}}|{{.MemUsage}}|{{.MemPerc}}',
  ]);
  return stats.stdout
    .trim()
    .split(/\r?\n/)
    .filter(Boolean)
    .map((line) => {
      const [name, cpu, mem, memPerc] = line.split('|');
      return { name, cpu, mem, memPerc };
    });
}

async function collectImages(spec) {
  const out = compose(spec, ['config', '--images']);
  return out.stdout.trim().split(/\r?\n/).filter(Boolean);
}

export function ownedImageTags(spec) {
  return ['platform', 'setup', 'web'].map((name) => `clinical-curator-${name}:${spec.project}`);
}

function removeOwnedImages(spec) {
  for (const tag of ownedImageTags(spec)) run('docker', ['image', 'rm', tag]);
}

function remainingOwnedImages(spec) {
  const all = run('docker', ['images', '--format', '{{.Repository}}:{{.Tag}}']);
  const owned = new Set(ownedImageTags(spec));
  return all.stdout
    .trim()
    .split(/\r?\n/)
    .filter((tag) => owned.has(tag));
}

export async function cleanup(spec) {
  assertSafeProject(spec);
  const down = compose(spec, ['down', '-v', '--remove-orphans']);
  removeOwnedImages(spec);
  const remainingContainers = containersForProject(spec);
  const remainingVolumes = volumeNamesForProject(spec);
  const remainingImages = remainingOwnedImages(spec);
  return {
    ok:
      down.status === 0 &&
      remainingContainers.length === 0 &&
      remainingVolumes.length === 0 &&
      remainingImages.length === 0,
    exitCode: down.status,
    remainingContainers,
    remainingVolumes,
    remainingImages,
  };
}

export async function runIsolatedStack({ reportPath, keep = false, log = () => {}, timeoutMs = 240_000 } = {}) {
  const ports = await freePorts(6);
  const [web, medplum, medplumApp, postgres, redis, platformPort] = ports;
  const spec = createRunSpec({ ports: { web, medplum, medplumApp, postgres, redis, platform: platformPort } });
  writeRunSpec(spec);
  const protectedBefore = protectedVolumes();
  const started = Date.now();
  const report = {
    project: spec.project,
    startedAt: new Date().toISOString(),
    runner: runnerInfo(),
    ports: spec.ports,
    steps: {},
    ready: false,
    cleanup: undefined,
  };
  let failure;
  try {
    assertSafeProject(spec);
    log(`[test-stack] project ${spec.project} ports web=${web} medplum=${medplum} platform=${platformPort}`);
    const upStart = Date.now();
    const up = compose(spec, ['up', '-d', '--build'], { timeout: 900_000 });
    report.steps.composeUp = { ms: Date.now() - upStart, exitCode: up.status };
    if (up.status !== 0) {
      const logs = compose(spec, ['logs', '--tail=120', 'setup']);
      const detail = sanitize(`${logs.stdout}\n${logs.stderr}`, spec.secrets).slice(-4000);
      throw new Error(`compose up failed (exit ${up.status}): ${sanitize((up.stderr || up.stdout).slice(-1200), spec.secrets)}\n--- setup logs (redacted) ---\n${detail}`);
    }
    report.images = await collectImages(spec);
    log('[test-stack] waiting for one-shot setup to exit 0');

    const setupStart = Date.now();
    let setupState;
    try {
      setupState = await waitFor(
        'setup exit 0',
        () => {
          const state = setupContainer(spec);
          if (!state) return false;
          if (state.Status === 'exited') {
            if (state.ExitCode === 0) return state;
            throw new Error(`setup exited ${state.ExitCode}`);
          }
          return false;
        },
        { timeoutMs, intervalMs: 2000 },
      );
    } catch (error) {
      const logs = compose(spec, ['logs', '--tail=80', 'setup']);
      throw new Error(`${error.message}\n--- setup logs (redacted) ---\n${sanitize(logs.stdout + logs.stderr, spec.secrets).slice(-4000)}`);
    }
    report.steps.setup = { ms: Date.now() - setupStart, exitCode: setupState.ExitCode };
    log('[test-stack] waiting for medplum, platform and web runtime config');

    await waitFor('medplum healthcheck', async () => {
      const data = await fetchJson(`http://127.0.0.1:${medplum}/healthcheck`);
      return data?.ok === true;
    }, { timeoutMs: 120_000 });
    await waitFor('platform health', async () => {
      const data = await fetchJson(`http://127.0.0.1:${platformPort}/health`);
      return data?.ok === true;
    }, { timeoutMs: 60_000 });
    await waitFor('web root', async () => {
      const res = await fetch(`http://127.0.0.1:${web}/`, { signal: AbortSignal.timeout(8000) });
      return res.ok;
    }, { timeoutMs: 60_000 });
    const config = await waitFor('web runtime config', () => fetchJson(`http://127.0.0.1:${web}/config.json`), {
      timeoutMs: 60_000,
    });
    if (!config?.clientId || !config?.projectId) throw new Error('Runtime config missing clientId/projectId');
    report.runtimeConfig = { clientId: config.clientId, projectId: config.projectId };

    const fhirStart = Date.now();
    const roundTrip = await fhirRoundTrip(spec, config);
    report.steps.fhirRoundTrip = { ms: Date.now() - fhirStart, ...roundTrip };
    log('[test-stack] FHIR round trip passed');

    const ps = parseComposePs(compose(spec, ['ps', '--format', 'json']).stdout);
    report.services = ps.map((s) => ({
      service: s.Service,
      state: s.State,
      health: s.Health,
    }));
    report.resourceSnapshot = resourcesSnapshot();
    report.ready = true;
    report.durationMs = Date.now() - started;
  } catch (error) {
    failure = error;
    report.error = sanitize(error instanceof Error ? error.message : String(error), spec.secrets);
  } finally {
    report.protectedVolumesBefore = protectedBefore;
    if (keep) {
      report.cleanup = { skipped: true, project: spec.project, dir: spec.dir };
    } else {
      const cleaned = await cleanup(spec);
      report.cleanup = cleaned;
      try {
        rmSync(spec.dir, { recursive: true, force: true });
      } catch {
        // best-effort temp cleanup
      }
    }
    report.protectedVolumesAfter = protectedVolumes();
    report.existingDataPreserved = JSON.stringify(report.protectedVolumesBefore) === JSON.stringify(report.protectedVolumesAfter);
    report.finishedAt = new Date().toISOString();
    if (reportPath) {
      mkdirSync(dirname(resolve(reportPath)), { recursive: true });
      writeFileSync(resolve(reportPath), `${JSON.stringify(report, null, 2)}\n`, 'utf8');
    }
  }
  if (failure) throw failure;
  return report;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const flag = (name) => args.includes(name);
  const value = (name) => {
    const index = args.indexOf(name);
    return index >= 0 ? args[index + 1] : undefined;
  };
  const command = args[0] ?? 'run';
  if (command !== 'run') {
    console.error('Usage: node tooling/test-stack.mjs run [--keep] [--report <file>]');
    process.exit(2);
  }
  runIsolatedStack({ keep: flag('--keep'), reportPath: value('--report'), log: (line) => console.log(line) })
    .then((report) => {
      console.log(
        JSON.stringify(
          {
            project: report.project,
            ready: report.ready,
            durationMs: report.durationMs,
            setupExit: report.steps.setup?.exitCode,
            fhirOk: report.steps.fhirRoundTrip?.ok,
            serviceCount: report.services?.length,
            cleanup: report.cleanup,
            existingDataPreserved: report.existingDataPreserved,
            report: value('--report') ?? null,
          },
          null,
          2,
        ),
      );
    })
    .catch((error) => {
      console.error(error instanceof Error ? error.message : String(error));
      process.exit(1);
    });
}
