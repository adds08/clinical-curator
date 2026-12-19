import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import {
  buildArtifacts,
  checkContrast,
  checkDrift,
  checkTokenShape,
  contrastRatio,
  generateCss,
  generateLabels,
  generateTs,
  loadSource,
  runCheck,
  validateAll,
} from './design-tokens.mjs';

const ROOT = resolve(import.meta.dirname, '..');
const source = loadSource();

test('token source has required groups, density modes, chart palettes and bilingual labels', () => {
  assert.deepEqual(checkTokenShape(source), []);
  assert.equal(source.typography.dynamicType.levels[0], 1);
  assert.ok(source.typography.dynamicType.levels.at(-1) >= 1.3);
  assert.deepEqual(Object.keys(source.density).sort(), ['comfortable', 'compact', 'touch']);
  assert.ok(source.chartPalette.light.length >= 8);
  assert.ok(source.chartPalette.dark.length >= 8);
  assert.ok(source.icons.rules.length >= 3);
});

test('light and dark semantic pairs and navigation surfaces meet WCAG contrast', () => {
  assert.deepEqual(checkContrast(source), []);
  for (const [fg, bg, min] of [
    ['#0f172a', '#ffffff', 7],
    ['#ffffff', '#004ac6', 4.5],
    ['#64748b', '#ffffff', 4.5],
  ]) {
    assert.ok(contrastRatio(fg, bg) >= min, `${fg} on ${bg} below ${min}`);
  }
});

test('a deliberately low-contrast token pair is rejected', () => {
  const broken = structuredClone(source);
  broken.color.light.textSecondary = '#cbd5e1';
  const failures = checkContrast(broken);
  assert.ok(failures.some((line) => line.includes('textSecondary on bgSurface')));
});

test('generator is deterministic and emits typed native values, web variables and labels', () => {
  const a = buildArtifacts(source);
  const b = buildArtifacts(source);
  assert.equal(a.ts, generateTs(source));
  assert.equal(a.css, generateCss(source));
  assert.equal(a.labels, generateLabels(source));
  assert.deepEqual(a, b);
  assert.match(a.ts, /export const designTokens = \{/);
  assert.match(a.ts, /export const density = designTokens\.density/);
  assert.match(a.ts, /export type DesignTokens = typeof designTokens/);
  assert.match(a.css, /--cc-color-bg-surface: #ffffff/);
  assert.match(a.css, /\[data-theme="dark"\]/);
  assert.match(a.css, /--cc-nav-active-bg/);
  assert.match(a.css, /\[data-density="compact"\]/);
  assert.match(a.css, /--cc-focus-ring/);
  assert.match(a.css, /--cc-chart-8/);
  assert.match(a.labels, /अपोइन्टमेन्ट बुक गर्नुहोस्/);
  assert.match(a.labels, /export type LabelKey/);
});

test('generated artifacts are in sync with source tokens (no drift)', () => {
  const result = runCheck(source);
  assert.deepEqual(result.errors, []);
  assert.equal(result.ok, true);
  assert.deepEqual(validateAll(source), []);
  assert.deepEqual(checkDrift(source), []);
});

test('component gallery includes all required cases and uses generated CSS', () => {
  const html = readFileSync(resolve(ROOT, 'designs/d02/component-gallery.html'), 'utf8');
  assert.match(html, /href="\.\.\/tokens\/clinical-curator\.css"/);
  assert.match(html, /data-theme="light"/);
  assert.match(html, /data-theme="dark"/);
  assert.match(html, /data-density="compact"/);
  for (const marker of [
    'case-long-en',
    'case-long-ne',
    'case-dynamic-type',
    'case-keyboard-focus',
    'case-disabled',
    'case-error',
    'case-offline',
    'case-high-density',
    'case-chart-palette',
    'case-loading',
  ]) {
    assert.ok(html.includes(marker), `gallery missing case: ${marker}`);
  }
});
