// Deterministic Playwright visual comparison + accessibility assertions for the
// D03 reference flows. Baselines are explicit and hash-tracked; comparison never
// updates baselines. Usage:
//   node tooling/screenshots/visual.mjs --update-baseline --confirm --reason "initial baselines"
//   node tooling/screenshots/visual.mjs
//   node tooling/screenshots/visual.mjs --only phr-home,emr-queue
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { STATES, VIEWPORTS, FIXED_TIME, inventory } from './page-states.mjs';
import {
  ROOT,
  axePath,
  clickTestId,
  launchBrowser,
  loadPixelTools,
  loadPlaywright,
  newDeterministicContext,
  preparePage,
  runStateActions,
  startStaticServer,
  waitForReady,
} from './harness.mjs';

const args = process.argv.slice(2);
const flag = (name) => args.includes(name);
const value = (name) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
};
const updateBaseline = flag('--update-baseline');
const confirmed = flag('--confirm');
const reason = value('--reason');
const only = (value('--only') ?? '')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);
const skipA11y = flag('--skip-a11y');

if (updateBaseline && (!confirmed || !reason)) {
  console.error('[visual] Refusing blind baseline update: pass --update-baseline --confirm --reason "<why>"');
  process.exit(2);
}

const BASELINE_DIR = join(ROOT, 'designs/d04/baselines');
const MANIFEST_PATH = join(ROOT, 'designs/d04/baseline-manifest.json');
const CURRENT_DIR = join(ROOT, 'build/d04/current');
const DIFF_DIR = join(ROOT, 'build/d04/diffs');
const REPORT_PATH = join(ROOT, 'designs/d04/visual-report.json');
const INVENTORY_PATH = join(ROOT, 'designs/d04/page-states.json');

function sha256(file) {
  return createHash('sha256').update(readFileSync(file)).digest('hex');
}

async function runAxe(page) {
  const results = await page.evaluate(async () => {
    // axe is injected by the caller as a global
    // eslint-disable-next-line no-undef
    const outcome = await axe.run(document, {
      runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] },
    });
    return outcome.violations.map((v) => ({
      id: v.id,
      impact: v.impact,
      help: v.help,
      nodes: v.nodes.slice(0, 4).map((n) => ({ target: n.target.join(' '), summary: (n.failureSummary ?? '').slice(0, 220) })),
    }));
  });
  return results;
}

async function main() {
  mkdirSync(BASELINE_DIR, { recursive: true });
  mkdirSync(CURRENT_DIR, { recursive: true });
  mkdirSync(DIFF_DIR, { recursive: true });
  mkdirSync(join(ROOT, 'designs/d04'), { recursive: true });
  writeFileSync(INVENTORY_PATH, `${JSON.stringify(inventory(), null, 2)}\n`, 'utf8');

  const selected = STATES.filter((s) => only.length === 0 || only.includes(s.id));
  if (selected.length === 0) throw new Error(`No states matched --only ${only.join(',')}`);

  const server = await startStaticServer();
  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  const playwright = await loadPlaywright();
  const browser = await launchBrowser(playwright);
  const { pixelmatch, PNG } = await loadPixelTools();

  const manifest = existsSync(MANIFEST_PATH)
    ? JSON.parse(readFileSync(MANIFEST_PATH, 'utf8'))
    : { schemaVersion: 1, kind: 'visual-baselines', generatedAt: new Date().toISOString(), states: {} };
  manifest.schemaVersion = 1;
  manifest.kind = 'visual-baselines';
  manifest.fixedTime = FIXED_TIME;

  const report = {
    schemaVersion: 1,
    kind: 'visual-comparison',
    mode: updateBaseline ? 'update-baseline' : 'compare',
    generatedAt: new Date().toISOString(),
    fixedTime: FIXED_TIME,
    states: [],
    totals: { states: 0, passed: 0, failed: 0, axeViolations: 0, changedPixels: 0 },
    ok: true,
  };
  const failures = [];
  const reviewDir = join(ROOT, 'designs/d04/review', `run-${new Date().toISOString().replace(/[:.]/g, '-')}`);

  const groups = new Map();
  for (const state of selected) {
    const key = `${state.viewport}|${state.locale}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(state);
  }

  try {
    for (const [groupKey, states] of groups) {
      const [viewportName, locale] = groupKey.split('|');
      const viewport = VIEWPORTS[viewportName];
      const context = await newDeterministicContext(browser, { viewport, locale, fixedTime: FIXED_TIME });
      for (const state of states) {
        const { page, errors } = await preparePage(context, { fixedTime: FIXED_TIME });
        const stateResult = {
          id: state.id,
          route: state.route,
          surface: state.surface,
          viewport: viewportName,
          width: viewport.width,
          height: viewport.height,
          locale: state.locale,
          actions: state.actions ?? [],
          ok: true,
        };
        try {
          await page.goto(`${baseUrl}${state.route}`, { waitUntil: 'domcontentloaded', timeout: 30000 });
          await waitForReady(page, state.waitFor);
          await runStateActions(page, state.actions ?? []);
          if (state.afterWaitFor) await page.waitForSelector(`[data-testid="${state.afterWaitFor}"]`, { timeout: 15000 });
          await page.waitForTimeout(150);
          await page.screenshot({ path: join(CURRENT_DIR, `${state.id}.png`), fullPage: false, animations: 'disabled' });
          const overflowPx = await page.evaluate(() => Math.max(0, document.documentElement.scrollWidth - window.innerWidth));
          stateResult.overflowPx = overflowPx;
          if (overflowPx > 1) {
            stateResult.ok = false;
            failures.push(`${state.id}: horizontal overflow ${overflowPx}px`);
          }
          if (!skipA11y) {
            await page.addScriptTag({ path: axePath() });
            const violations = await runAxe(page);
            stateResult.axeViolations = violations;
            if (violations.length > 0) {
              stateResult.ok = false;
              report.totals.axeViolations += violations.length;
              failures.push(`${state.id}: ${violations.length} accessibility violation(s): ${violations.map((v) => v.id).join(', ')}`);
            }
          }
          if (errors.length > 0) {
            stateResult.ok = false;
            stateResult.pageErrors = errors;
            failures.push(`${state.id}: page errors ${errors.join(' | ')}`);
          }
          if (updateBaseline) {
            const baselinePath = join(BASELINE_DIR, `${state.id}.png`);
            copyFileSync(join(CURRENT_DIR, `${state.id}.png`), baselinePath);
            manifest.states[state.id] = {
              route: state.route,
              surface: state.surface,
              viewport: viewportName,
              width: viewport.width,
              height: viewport.height,
              locale: state.locale,
              widthPx: viewport.width,
              heightPx: viewport.height,
              sha256: sha256(baselinePath),
              bytes: readFileSync(baselinePath).length,
              updatedAt: new Date().toISOString(),
              reason,
            };
            stateResult.baseline = 'updated';
          } else {
            const baselinePath = join(BASELINE_DIR, `${state.id}.png`);
            const meta = manifest.states[state.id];
            if (!existsSync(baselinePath) || !meta) {
              stateResult.ok = false;
              failures.push(`${state.id}: baseline missing (run explicit --update-baseline --confirm --reason)`);
            } else if (sha256(baselinePath) !== meta.sha256) {
              stateResult.ok = false;
              failures.push(`${state.id}: baseline modified outside baseline update (hash mismatch)`);
            } else {
              const baselinePng = PNG.sync.read(readFileSync(baselinePath));
              const currentPng = PNG.sync.read(readFileSync(join(CURRENT_DIR, `${state.id}.png`)));
              if (baselinePng.width !== currentPng.width || baselinePng.height !== currentPng.height) {
                stateResult.ok = false;
                failures.push(`${state.id}: dimensions changed ${baselinePng.width}x${baselinePng.height} -> ${currentPng.width}x${currentPng.height}`);
              } else {
                const diffPng = new PNG({ width: baselinePng.width, height: baselinePng.height });
                const diffPixels = pixelmatch(
                  baselinePng.data,
                  currentPng.data,
                  diffPng.data,
                  baselinePng.width,
                  baselinePng.height,
                  { threshold: 0.1, includeAA: false },
                );
                const totalPixels = baselinePng.width * baselinePng.height;
                stateResult.diffPixels = diffPixels;
                stateResult.changedPct = Number(((diffPixels / totalPixels) * 100).toFixed(4));
                stateResult.baseline = 'matched';
                if (diffPixels > 0) {
                  stateResult.ok = false;
                  const diffPath = join(DIFF_DIR, `${state.id}.png`);
                  writeFileSync(diffPath, PNG.sync.write(diffPng));
                  mkdirSync(join(reviewDir, 'changed'), { recursive: true });
                  mkdirSync(join(reviewDir, 'diffs'), { recursive: true });
                  copyFileSync(join(CURRENT_DIR, `${state.id}.png`), join(reviewDir, 'changed', `${state.id}.png`));
                  copyFileSync(diffPath, join(reviewDir, 'diffs', `${state.id}.png`));
                  stateResult.changedImage = `designs/d04/review/${reviewDir.split(/[\\/]/).pop()}/changed/${state.id}.png`;
                  stateResult.diffImage = `designs/d04/review/${reviewDir.split(/[\\/]/).pop()}/diffs/${state.id}.png`;
                  report.totals.changedPixels += diffPixels;
                  failures.push(`${state.id}: ${diffPixels} pixels changed (${stateResult.changedPct}%)`);
                }
              }
            }
          }
        } catch (error) {
          stateResult.ok = false;
          stateResult.error = error instanceof Error ? error.message : String(error);
          failures.push(`${state.id}: ${stateResult.error}`);
        } finally {
          await page.close();
        }
        report.states.push(stateResult);
        report.totals.states += 1;
        if (stateResult.ok) report.totals.passed += 1;
        else report.totals.failed += 1;
        console.log(`[visual] ${stateResult.ok ? 'ok  ' : 'FAIL'} ${state.id}${stateResult.diffPixels ? ` (${stateResult.diffPixels}px)` : ''}`);
      }
      await context.close();
    }
  } finally {
    await browser.close();
    server.close();
  }

  if (failures.length > 0) {
    mkdirSync(reviewDir, { recursive: true });
    writeFileSync(
      join(reviewDir, 'manifest.json'),
      `${JSON.stringify({ schemaVersion: 1, kind: 'visual-review', generatedAt: new Date().toISOString(), failures, states: report.states.filter((s) => !s.ok) }, null, 2)}\n`,
      'utf8',
    );
    report.reviewDir = `designs/d04/review/${reviewDir.split(/[\\/]/).pop()}`;
  }

  manifest.generatedAt = manifest.generatedAt ?? new Date().toISOString();
  if (updateBaseline) {
    manifest.updatedAt = new Date().toISOString();
    manifest.reason = reason;
    writeFileSync(MANIFEST_PATH, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
  }

  report.failures = failures;
  report.ok = failures.length === 0;
  writeFileSync(REPORT_PATH, `${JSON.stringify(report, null, 2)}\n`, 'utf8');
  console.log(
    `[visual] ${report.ok ? 'PASS' : 'FAIL'} ${report.totals.passed}/${report.totals.states} states, axe violations ${report.totals.axeViolations}, changed px ${report.totals.changedPixels}`,
  );
  if (!report.ok) {
    for (const failure of failures.slice(0, 25)) console.error(`  - ${failure}`);
    process.exit(1);
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
});

void clickTestId;
