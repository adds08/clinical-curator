import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';

import {
  assertSafeProject,
  composeArgs,
  createRunSpec,
  freePorts,
  ownedImageTags,
  parseComposePs,
  sanitize,
  uniqueProjectName,
  writeRunSpec,
} from './test-stack.mjs';

test('unique project names use the cctest prefix and never collide', () => {
  const names = new Set(Array.from({ length: 50 }, () => uniqueProjectName()));
  assert.equal(names.size, 50);
  for (const name of names) {
    assert.match(name, /^cctest-[a-z0-9-]+$/);
    assert.ok(name.length <= 63);
  }
});

test('free ports are distinct and usable', async () => {
  const ports = await freePorts(6);
  assert.equal(new Set(ports).size, 6);
  for (const port of ports) assert.ok(Number.isInteger(port) && port > 0 && port < 65536);
});

test('run spec is isolated: synthetic env, unique project and redaction values', () => {
  const spec = createRunSpec({
    ports: { web: 18080, medplum: 18103, medplumApp: 13000, postgres: 15432, redis: 16379, platform: 14000 },
  });
  assert.notEqual(spec.project, 'clinical-curator');
  assert.equal(spec.env.STACK_TAG, spec.project);
  assert.equal(spec.env.WEB_PORT, '18080');
  assert.equal(spec.env.PLATFORM_PORT, '14000');
  assert.equal(spec.env.MEDPLUM_BASE_URL, 'http://localhost:18103/');
  assert.equal(spec.env.AI_API_KEY, '');
  assert.equal(spec.env.KHALTI_SECRET_KEY, '');
  assert.equal(spec.env.ESEWA_SECRET_KEY, '');
  assert.equal(spec.env.EXPO_PUBLIC_DEMO_ACCOUNTS, '0');
  assert.ok(!spec.env.POSTGRES_PASSWORD.includes('change-me'));
  const args = composeArgs(spec, ['up', '-d']);
  assert.ok(args.includes('-p') && args.includes(spec.project));
  assert.ok(args.includes('--env-file') && args.includes(spec.envFile));
  assert.ok(args.some((arg) => arg.endsWith('docker-compose.yml')));
});

test('safety gate refuses protected or unrelated projects', () => {
  const spec = createRunSpec({ ports: { web: 1, medplum: 2, medplumApp: 3, postgres: 4, redis: 5, platform: 6 } });
  spec.envFile = joinMissing();
  writeRunSpec(spec);
  assert.ok(existsSync(spec.envFile));
  assert.doesNotThrow(() => assertSafeProject(spec));
  assert.throws(() => assertSafeProject({ ...spec, project: 'clinical-curator' }), /protected/);
  assert.throws(() => assertSafeProject({ ...spec, project: 'optix' }), /cctest-/);
});

test('sanitize redacts injected secrets', () => {
  const spec = createRunSpec({ ports: { web: 1, medplum: 2, medplumApp: 3, postgres: 4, redis: 5, platform: 6 } });
  const line = `error password=${spec.env.POSTGRES_PASSWORD} demo=${spec.env.DEMO_PASSWORD}`;
  const clean = sanitize(line, spec.secrets);
  assert.ok(!clean.includes(spec.env.POSTGRES_PASSWORD));
  assert.ok(!clean.includes(spec.env.DEMO_PASSWORD));
  assert.match(clean, /\[redacted\]/);
});

test('owned image tags are scoped to the run project only', () => {
  const spec = createRunSpec({ ports: { web: 1, medplum: 2, medplumApp: 3, postgres: 4, redis: 5, platform: 6 } });
  const tags = ownedImageTags(spec);
  assert.deepEqual(tags, [
    `clinical-curator-platform:${spec.project}`,
    `clinical-curator-setup:${spec.project}`,
    `clinical-curator-web:${spec.project}`,
  ]);
  for (const tag of tags) assert.ok(!tag.endsWith(':local'));
});

test('compose ps parser accepts array, ndjson and empty output', () => {
  assert.deepEqual(parseComposePs(''), []);
  assert.deepEqual(parseComposePs('[{"Service":"web","State":"running"}]'), [{ Service: 'web', State: 'running' }]);
  assert.deepEqual(parseComposePs('{"Service":"web"}\n{"Service":"platform"}'), [
    { Service: 'web' },
    { Service: 'platform' },
  ]);
});

function joinMissing() {
  return `${createRunSpec().dir}/.env.synthetic`;
}
