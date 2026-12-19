import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const ROOT = resolve(import.meta.dirname, '..');
const read = (path) => readFileSync(resolve(ROOT, path), 'utf8');

test('D01 audit inventories every More item with an owner and backlog mapping', () => {
  const more = read('apps/clinical_app/src/app/(app)/more.tsx');
  const audit = read('docs/design/d01-audit.md');
  const rows = [...more.matchAll(/\{\s*label:\s*'([^']+)',\s*href:\s*'([^']+)'/g)];
  assert.ok(rows.length >= 30, `expected >=30 More entries, found ${rows.length}`);
  for (const [, label, href] of rows) {
    assert.ok(audit.includes(label), `audit missing More label: ${label}`);
    assert.ok(audit.includes(href), `audit missing More href: ${href}`);
  }
});

test('selected prototype B encodes task-first navigation in English and Nepali', () => {
  const html = read('designs/d01/prototype-b.html');
  const navMatch = html.match(/<nav aria-label="PHR primary navigation">([\s\S]*?)<\/nav>/);
  assert.ok(navMatch, 'PHR primary navigation missing');
  const tabs = [...navMatch[1].matchAll(/data-tab="([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(tabs, ['Home', 'Appointments', 'Records', 'Messages']);
  for (const required of [
    'Emergency',
    'आपतकालीन',
    'Book appointment',
    'अपोइन्टमेन्ट बुक गर्नुहोस्',
    'Lab results',
    'प्रयोगशाला परिणाम',
    'Viewing: Maya Tamang',
    "Today's patients",
    'Work queue',
    'Back to Today',
    'Workspace: Practitioner',
    'Manage access',
    'Verification queue',
    'System health',
  ]) {
    assert.ok(html.includes(required), `prototype B missing: ${required}`);
  }
  assert.ok(!/>More</.test(html), 'prototype B must not contain a catch-all More menu');
  assert.ok(!/>Services</.test(html), 'prototype B must not contain a Services catch-all tab');
});

test('prototype A demonstrates legacy/catch-all structure for comparison', () => {
  const html = read('designs/d01/prototype-a.html');
  assert.ok(/>More</.test(html));
  assert.ok(/>Services</.test(html));
  assert.ok(html.includes('Overview dashboard'));
  assert.ok(html.includes('More → Ambulance'));
});

test('first-choice path budgets pass for selected B and expose legacy A failures', () => {
  const fixtures = JSON.parse(read('designs/d01/first-use-paths.json'));
  assert.equal(fixtures.schemaVersion, 1);
  assert.equal(fixtures.selected, 'B');
  assert.equal(fixtures.scenarios.length, 10);
  for (const scenario of fixtures.scenarios) {
    assert.ok(scenario.choicesB <= scenario.maxChoices, `${scenario.id}: B exceeds navigation budget`);
    assert.ok(scenario.choicesB < scenario.choicesA || scenario.choicesB === scenario.maxChoices, `${scenario.id}: B should not be worse than A`);
    assert.ok(Array.isArray(scenario.pathB) && scenario.pathB.length >= 1);
  }
  const legacyFailures = fixtures.scenarios.filter((s) => s.choicesA > s.maxChoices);
  assert.ok(legacyFailures.length >= 5, 'legacy baseline should expose the documented friction');
});

test('local fixture gallery is present and explicitly marked as reconstruction', () => {
  const gallery = read('designs/d01/fixture-gallery.html');
  assert.ok(gallery.includes('LOCAL FIXTURE RECONSTRUCTION'));
  assert.ok(gallery.includes('#E8603C'));
  assert.ok(gallery.includes('All modules (catch-all)'));
  assert.ok(gallery.includes('LOCAL FIXTURE RECONSTRUCTION') && !gallery.includes('LIVE CAPTURE'));
});
