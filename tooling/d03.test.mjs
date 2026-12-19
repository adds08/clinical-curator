import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';

const ROOT = resolve(import.meta.dirname, '..');
const APP = resolve(ROOT, 'apps/clinical_app');
const read = (path) => readFileSync(resolve(APP, path), 'utf8');

function walk(dir) {
  const out = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) out.push(...walk(full));
    else if (/\.(ts|tsx|js|jsx)$/.test(entry)) out.push(full);
  }
  return out;
}

test('typed destination registry defines role-specific task-first navigation without catch-all hubs', () => {
  const registry = read('src/navigation/destinations.ts');
  for (const required of [
    "'phr.home'", "'phr.appointments'", "'phr.records'", "'phr.messages'", "'phr.emergency'",
    "'emr.today'", "'emr.schedule'", "'emr.patients'", "'emr.results'", "'emr.inbox'",
    "'ops.workQueue'", "'ops.people'", "'ops.facilities'", "'ops.connections'", "'ops.reports'", "'ops.audit'",
    "export type DestinationId", "export function primaryNavigation", "export function destinationHref",
  ]) {
    assert.ok(registry.includes(required), `registry missing ${required}`);
  }
  assert.ok(!/['"]More['"]/.test(registry), 'registry must not define a More catch-all destination');
  assert.ok(!/['"]Services['"]/.test(registry), 'registry must not define a Services catch-all tab');
  const phrTabs = registry.match(/export const NAV_ORDER[\s\S]*?phr:\s*\[([^\]]+)\]/);
  assert.ok(phrTabs);
  assert.deepEqual([...phrTabs[1].matchAll(/'([^']+)'/g)].map((m) => m[1]), [
    'phr.home', 'phr.appointments', 'phr.records', 'phr.messages',
  ]);
});

test('reference fixtures are isolated from production routes and stripped by Metro when disabled', () => {
  const files = walk(resolve(APP, 'src'));
  const referenceImports = [];
  const markerHits = [];
  for (const file of files) {
    const rel = relative(APP, file).replace(/\\/g, '/');
    const source = readFileSync(file, 'utf8');
    if (source.includes('CC_REFERENCE_FIXTURE_SYNTHETIC_ONLY_9F3A')) markerHits.push(rel);
    if (/from ['"]@\/reference/.test(source) || /import\(['"]@\/reference/.test(source)) referenceImports.push(rel);
  }
  assert.deepEqual(markerHits, ['src/reference/fixtures.ts']);
  assert.deepEqual(referenceImports, ['src/app/reference.tsx']);

  const metro = read('metro.config.js');
  assert.ok(metro.includes("process.env.EXPO_PUBLIC_REFERENCE_FLOWS === '1'"));
  assert.ok(metro.includes("type: 'empty'"));
  assert.ok(metro.includes("'@/reference/'"));
  const layout = read('src/app/_layout.tsx');
  assert.ok(layout.includes("process.env.EXPO_PUBLIC_REFERENCE_FLOWS === '1'"));
  const route = read('src/app/reference.tsx');
  assert.ok(route.includes('not included in production builds'));
  assert.ok(route.includes('ReferenceRuntime'));
});

test('reference flows exercise the three required flows and failure layouts with test IDs', () => {
  const phr = read('src/reference/PhrFlow.tsx');
  const emr = read('src/reference/EmrFlow.tsx');
  const ops = read('src/reference/OpsFlow.tsx');
  for (const id of ['phr-book', 'phr-book-confirm', 'phr-receipt', 'phr-book-error', 'phr-emergency']) {
    assert.ok(phr.includes(id), `PHR flow missing testID ${id}`);
  }
  for (const id of ['emr-queue-screen', 'emr-queue-row-', 'emr-back-queue', 'emr-chart-tab-', 'emr-result-open', 'emr-result-ack', 'emr-result-release', 'emr-result-error', 'emr-queue-error']) {
    assert.ok(emr.includes(id), `EMR flow missing testID ${id}`);
  }
  for (const id of ['ops-verification-list', 'ops-verif-row-', 'ops-evidence', 'ops-decision-changes', 'ops-decision-submit', 'ops-decision-error', 'ops-decision-done', 'ops-list-error']) {
    assert.ok(ops.includes(id), `Ops flow missing testID ${id}`);
  }
  assert.ok(read('src/ui/v2/primitives.tsx').includes('focusStyle'));
  assert.ok(read('src/ui/v2/navigation.tsx').includes('primaryNavigation'));
});
