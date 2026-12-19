import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';

import { STATES, VIEWPORTS, inventory } from './screenshots/page-states.mjs';

const ROOT = resolve(import.meta.dirname, '..');
const readJson = (path) => JSON.parse(readFileSync(resolve(ROOT, path), 'utf8'));
const sha256 = (path) => createHash('sha256').update(readFileSync(resolve(ROOT, path))).digest('hex');

test('page state inventory is traceable by route, viewport and locale', () => {
  const inv = inventory();
  assert.equal(inv.schemaVersion, 1);
  assert.equal(inv.states.length, STATES.length);
  assert.ok(inv.states.length >= 20, 'expected broad state coverage');
  const ids = new Set();
  const triples = new Set();
  for (const state of inv.states) {
    assert.ok(!ids.has(state.id), `duplicate state id ${state.id}`);
    ids.add(state.id);
    assert.ok(state.route.startsWith('/reference?'), `${state.id} route must be a direct link`);
    for (const key of ['surface', 'screen']) {
      assert.ok(new URLSearchParams(state.route.split('?')[1]).get(key), `${state.id} route missing ${key}`);
    }
    assert.ok(['en', 'ne'].includes(state.locale), `${state.id} invalid locale`);
    assert.ok(VIEWPORTS[state.viewport], `${state.id} invalid viewport`);
    assert.equal(state.width, VIEWPORTS[state.viewport].width);
    assert.equal(state.height, VIEWPORTS[state.viewport].height);
    triples.add(`${state.viewport}|${state.locale}`);
  }
  for (const triple of ['desktop|en', 'narrow|en', 'desktop|ne']) {
    assert.ok(triples.has(triple), `inventory missing viewport/locale combination ${triple}`);
  }
  for (const surface of ['phr', 'emr', 'ops']) {
    assert.ok(inv.states.some((s) => s.surface === surface), `inventory missing surface ${surface}`);
  }
});

test('visual baselines are explicit, hash-tracked and match the manifest', () => {
  const manifest = readJson('designs/d04/baseline-manifest.json');
  assert.equal(manifest.schemaVersion, 1);
  assert.equal(manifest.kind, 'visual-baselines');
  assert.ok(manifest.reason && manifest.reason.length > 3, 'baseline update reason missing');
  for (const state of STATES) {
    const meta = manifest.states[state.id];
    assert.ok(meta, `missing manifest entry for ${state.id}`);
    assert.equal(meta.route, state.route);
    assert.equal(meta.viewport, state.viewport);
    assert.equal(meta.locale, state.locale);
    assert.equal(meta.surface, state.surface);
    assert.equal(meta.width, VIEWPORTS[state.viewport].width);
    assert.equal(meta.height, VIEWPORTS[state.viewport].height);
    assert.ok(meta.reason && meta.updatedAt, `manifest traceability missing for ${state.id}`);
    const baselinePath = `designs/d04/baselines/${state.id}.png`;
    assert.ok(existsSync(resolve(ROOT, baselinePath)), `missing baseline ${baselinePath}`);
    assert.equal(sha256(baselinePath), meta.sha256, `baseline hash mismatch for ${state.id}`);
  }
});

test('visual comparison and accessibility report passes with zero axe violations', () => {
  const report = readJson('designs/d04/visual-report.json');
  assert.equal(report.schemaVersion, 1);
  assert.equal(report.mode, 'compare');
  assert.equal(report.ok, true);
  assert.equal(report.totals.states, STATES.length);
  assert.equal(report.totals.failed, 0);
  assert.equal(report.totals.axeViolations, 0);
  assert.equal(report.totals.changedPixels, 0);
  for (const state of report.states) {
    assert.equal(state.ok, true, `${state.id} failed`);
    assert.deepEqual(state.axeViolations ?? [], [], `${state.id} has axe violations`);
    assert.ok((state.overflowPx ?? 0) <= 1, `${state.id} has horizontal overflow`);
  }
});

test('deliberate perturbation was detected with reviewable changed images and diffs', () => {
  const report = readJson('designs/d04/visual-report-perturbation.json');
  assert.equal(report.ok, false);
  assert.ok(report.totals.failed > 0);
  assert.ok(report.totals.changedPixels > 0);
  assert.ok(report.reviewDir, 'review dir missing');
  assert.ok(existsSync(resolve(ROOT, report.reviewDir)), 'review dir does not exist');
  const failed = report.states.filter((s) => !s.ok && (s.diffPixels ?? 0) > 0);
  assert.ok(failed.length >= 5, 'perturbation should affect several states');
  const evidenceDir = resolve(ROOT, 'designs/d04/evidence/perturbation');
  assert.ok(existsSync(join(evidenceDir, 'manifest.json')), 'perturbation manifest missing');
  const changedDir = join(evidenceDir, 'changed');
  const diffDir = join(evidenceDir, 'diffs');
  assert.ok(readdirSync(changedDir).length >= 5, 'changed images missing');
  assert.ok(readdirSync(diffDir).length >= 5, 'diff images missing');
  const manifest = readJson('designs/d04/evidence/perturbation/manifest.json');
  assert.ok(manifest.failures.some((line) => line.includes('pixels changed')));
});

test('visual harness refuses blind baseline updates', () => {
  const code = readFileSync(resolve(ROOT, 'tooling/screenshots/visual.mjs'), 'utf8');
  assert.ok(code.includes('Refusing blind baseline update'));
  assert.ok(code.includes("--update-baseline --confirm --reason"));
  assert.ok(code.includes("mode: updateBaseline ? 'update-baseline' : 'compare'"));
  assert.ok(code.includes('baseline modified outside baseline update'));
  assert.ok(code.includes('designs/d04/review'));
});

test('first-use budgets, direct links, browser Back, selection context and locale pass', () => {
  const report = readJson('designs/d04/paths-report.json');
  assert.equal(report.ok, true);
  assert.equal(report.budgets.length, 7);
  for (const budget of report.budgets) {
    assert.equal(budget.ok, true, `${budget.id} over budget`);
    assert.ok(budget.choices <= budget.maxChoices);
  }
  assert.equal(report.directLinks.length, 5);
  assert.ok(report.directLinks.every((d) => d.ok), 'direct link failed');
  assert.equal(report.browserBack.length, 3);
  const phrBack = report.browserBack.find((b) => b.flow === 'phr');
  const emrBack = report.browserBack.find((b) => b.flow === 'emr');
  const opsBack = report.browserBack.find((b) => b.flow === 'ops');
  assert.equal(phrBack.backRestoresSelectedSlot, true);
  assert.equal(phrBack.secondBackRestoresHome, true);
  assert.equal(emrBack.backToTodayPreservesPatientContext, true);
  assert.equal(emrBack.browserBackRestoresChartResultsTab, true);
  assert.equal(opsBack.browserBackRestoresEvidenceThenList, true);
  assert.equal(report.locale[0].nepaliLabelsVisible, true);
  assert.equal(report.locale[0].toggleBackToEnglish, true);
});

test('initial load, interaction timings and bundle sizes captured for all flows', () => {
  const perf = readJson('designs/d04/performance.json');
  assert.equal(perf.ok, true);
  for (const flow of ['phr', 'emr', 'ops']) {
    const entry = perf.flows[flow];
    assert.ok(entry, `missing flow ${flow}`);
    assert.ok(entry.initialLoadMs > 0);
    assert.ok(entry.jsFileCount > 0, `${flow} JS resource count missing`);
    assert.ok(entry.transferBytes > 0, `${flow} transfer bytes missing`);
    assert.ok(perf.bundleSizes.perFlow[flow], `${flow} bundle entry missing`);
    assert.ok(perf.bundleSizes.perFlow[flow].sharedFlowChunk.rawBytes > 0);
  }
  assert.ok(perf.bundleSizes.referenceChunk.rawBytes > 0);
  assert.ok(perf.bundleSizes.referenceChunk.gzipBytes > 0);
  assert.ok(perf.interactions.length >= 6);
  for (const interaction of perf.interactions) assert.ok(interaction.ms >= 0);
  assert.ok(perf.totals.initialLoadMsMax > 0);
  assert.ok(perf.totals.interactionMsMax > 0);
});

test('reference flows implement URL state, browser history and locale', () => {
  const root = resolve(ROOT, 'apps/clinical_app/src/reference');
  for (const file of ['PhrFlow.tsx', 'EmrFlow.tsx', 'OpsFlow.tsx', 'ReferenceFlows.tsx']) {
    const source = readFileSync(join(root, file), 'utf8');
    assert.ok(source.includes('updateUrlParams'), `${file} missing URL state updates`);
    assert.ok(source.includes('usePopState'), `${file} missing popstate handling`);
  }
  const urlState = readFileSync(join(root, 'url-state.ts'), 'utf8');
  assert.ok(urlState.includes('pushState') && urlState.includes('replaceState') && urlState.includes('popstate'));
  const pkg = JSON.parse(readFileSync(resolve(ROOT, 'apps/clinical_app/package.json'), 'utf8'));
  for (const dep of ['playwright', 'pngjs', 'pixelmatch', 'axe-core']) {
    assert.ok(pkg.devDependencies?.[dep], `missing devDependency ${dep}`);
  }
});
