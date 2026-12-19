// Automates first-use path budgets, direct links, browser Back, selection
// context, locale switching, interaction timings and bundle sizes for the three
// reference flows. Usage: node tooling/screenshots/paths-and-perf.mjs
import { gzipSync } from 'node:zlib';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { FIXED_TIME } from './page-states.mjs';
import {
  FIXTURE_DIST,
  ROOT,
  clickTestId,
  launchBrowser,
  loadPlaywright,
  newDeterministicContext,
  preparePage,
  startStaticServer,
  textOf,
  waitForReady,
} from './harness.mjs';

const PATHS_REPORT = join(ROOT, 'designs/d04/paths-report.json');
const PERF_REPORT = join(ROOT, 'designs/d04/performance.json');
const PATH_BUDGETS = JSON.parse(readFileSync(join(ROOT, 'designs/d01/first-use-paths.json'), 'utf8'));
const scenario = (id) => PATH_BUDGETS.scenarios.find((s) => s.id === id);

const results = { schemaVersion: 1, kind: 'first-use-automation', generatedAt: new Date().toISOString(), budgets: [], directLinks: [], browserBack: [], locale: [], ok: true };
const failures = [];
const check = (condition, message) => {
  if (!condition) {
    failures.push(message);
    results.ok = false;
  }
};

async function gotoState(page, baseUrl, route, waitFor) {
  await page.goto(`${baseUrl}${route}`, { waitUntil: 'domcontentloaded', timeout: 30000 });
  await waitForReady(page, waitFor);
}

async function measureClick(page, testId, waitFor) {
  const started = Date.now();
  await clickTestId(page, testId);
  await page.waitForSelector(`[data-testid="${waitFor}"]`, { timeout: 10000 });
  await page.waitForTimeout(60);
  return Date.now() - started;
}

async function main() {
  mkdirSync(join(ROOT, 'designs/d04'), { recursive: true });
  const server = await startStaticServer();
  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  const playwright = await loadPlaywright();
  const browser = await launchBrowser(playwright);
  const context = await newDeterministicContext(browser, {
    viewport: { width: 1440, height: 1000 },
    locale: 'en',
    fixedTime: FIXED_TIME,
  });
  const { page } = await preparePage(context, { fixedTime: FIXED_TIME });

  const perf = {
    schemaVersion: 1,
    kind: 'reference-flow-performance',
    generatedAt: new Date().toISOString(),
    runtime: { node: process.version, browser: 'msedge-headless', timezone: 'Asia/Kathmandu', fixedTime: FIXED_TIME },
    flows: {},
    interactions: [],
    bundleSizes: {},
    ok: true,
  };

  try {
    // ---- First-use path budgets ----
    const budgetCase = async (id, run) => {
      const meta = scenario(id);
      if (!meta) throw new Error(`Missing D01 scenario ${id}`);
      const outcome = await run();
      const ok = outcome.choices <= meta.maxChoices;
      results.budgets.push({ id, goal: meta.goal, expectedFirstChoice: meta.expectedFirstChoice, choices: outcome.choices, maxChoices: meta.maxChoices, actions: outcome.actions ?? outcome.choices, steps: outcome.steps, ok });
      check(ok, `${id}: choices ${outcome.choices} exceed budget ${meta.maxChoices}`);
    };

    await budgetCase('phr.emergency', async () => {
      await gotoState(page, baseUrl, '/reference?surface=phr&screen=home&locale=en', 'phr-home');
      await clickTestId(page, 'phr-emergency');
      await page.waitForSelector('[data-testid="phr-emergency-screen"]');
      return { choices: 1, steps: ['Home', 'Emergency'] };
    });

    await budgetCase('phr.book', async () => {
      await gotoState(page, baseUrl, '/reference?surface=phr&screen=home&locale=en', 'phr-home');
      await clickTestId(page, 'phr-book');
      await page.waitForSelector('[data-testid="phr-book-screen"]');
      let actions = 1;
      await clickTestId(page, 'phr-slot-0');
      await clickTestId(page, 'phr-book-confirm');
      actions += 2;
      await page.waitForSelector('[data-testid="phr-receipt"]');
      const receipt = await textOf(page, 'phr-receipt');
      check(receipt.includes('SYN-REF-1042'), 'PHR receipt reference code missing');
      return { choices: 1, actions, steps: ['Home', 'Book appointment', 'Select slot', 'Confirm'] };
    });

    await budgetCase('phr.message', async () => {
      await gotoState(page, baseUrl, '/reference?surface=phr&screen=home&locale=en', 'phr-home');
      await clickTestId(page, 'phr-nav-messages');
      await page.waitForSelector('[data-testid="phr-messages-screen"]');
      return { choices: 1, steps: ['Home', 'Messages'] };
    });

    await budgetCase('emr.next_waiting', async () => {
      await gotoState(page, baseUrl, '/reference?surface=emr&screen=queue&locale=en', 'emr-queue-screen');
      await clickTestId(page, 'emr-queue-row-maya');
      await page.waitForSelector('[data-testid="emr-chart-screen"]');
      const contextText = await textOf(page, 'emr-patient-context');
      check(contextText.includes('Maya Tamang') && contextText.includes('Central Clinic (Synthetic)'), 'EMR chart patient context missing');
      return { choices: 1, steps: ['Today queue row', 'Patient chart'] };
    });

    await budgetCase('emr.check_in', async () => {
      await gotoState(page, baseUrl, '/reference?surface=emr&screen=queue&locale=en', 'emr-queue-screen');
      await clickTestId(page, 'emr-check-in');
      await page.waitForSelector('[data-testid="emr-notice"]');
      return { choices: 1, steps: ['Today', 'Check in'] };
    });

    await budgetCase('emr.corrected_result', async () => {
      await gotoState(page, baseUrl, '/reference?surface=emr&screen=queue&locale=en', 'emr-queue-screen');
      await clickTestId(page, 'staff-nav-emr-results');
      await page.waitForSelector('[data-testid="emr-results-tab"]');
      await clickTestId(page, 'emr-result-open');
      await page.waitForSelector('[data-testid="emr-result-review"]');
      return { choices: 2, steps: ['Results rail', 'Review corrected result'] };
    });

    await budgetCase('ops.failed_import', async () => {
      await gotoState(page, baseUrl, '/reference?surface=ops&screen=list&locale=en', 'ops-verification-list');
      await clickTestId(page, 'ops-verif-row-0');
      await page.waitForSelector('[data-testid="ops-evidence"]');
      return { choices: 1, steps: ['Work queue verification row', 'Evidence detail'] };
    });

    // ---- Direct links ----
    const directCase = async (label, route, waitFor, expectedText) => {
      await gotoState(page, baseUrl, route, waitFor);
      const body = await page.evaluate(() => document.body.innerText);
      const ok = body.includes(expectedText);
      results.directLinks.push({ label, route, waitFor, expectedText, ok });
      check(ok, `Direct link ${label} missing expected text "${expectedText}"`);
    };
    await directCase('phr-receipt', '/reference?surface=phr&screen=receipt&slot=slot-1&service=General%20medicine&locale=en', 'phr-receipt', '11:15 AM');
    await directCase('emr-chart-results', '/reference?surface=emr&screen=chart&patient=maya&tab=results&locale=en', 'emr-results-tab', 'HbA1c');
    await directCase('emr-result-review', '/reference?surface=emr&screen=result&patient=maya&locale=en', 'emr-result-review', 'corrected report');
    await directCase('ops-evidence', '/reference?surface=ops&screen=evidence&request=v-1&locale=en', 'ops-evidence', 'Sunita Rai');
    await directCase('ops-decision', '/reference?surface=ops&screen=decision&request=v-1&intent=changes&locale=en', 'ops-decision', 'Reason for practitioner');

    // ---- Locale direct + toggle ----
    await gotoState(page, baseUrl, '/reference?surface=phr&screen=home&locale=ne', 'phr-home');
    const neBody = await page.evaluate(() => document.body.innerText);
    const neOk = neBody.includes('गृह') && neBody.includes('सन्देश') && neBody.includes('आपतकालीन') && neBody.includes('अपोइन्टमेन्ट बुक गर्नुहोस्');
    await clickTestId(page, 'locale-toggle');
    await page.waitForTimeout(150);
    const enBody = await page.evaluate(() => document.body.innerText);
    const toggleOk = page.url().includes('locale=en') && enBody.includes('Home') && enBody.includes('Messages');
    results.locale.push({ route: '/reference?surface=phr&screen=home&locale=ne', nepaliLabelsVisible: neOk, toggleBackToEnglish: toggleOk });
    check(neOk, 'Nepali labels not visible on locale=ne direct link');
    check(toggleOk, 'Locale toggle did not restore English labels');

    // ---- Browser Back and selection context ----
    await gotoState(page, baseUrl, '/reference?surface=phr&screen=home&locale=en', 'phr-home');
    await clickTestId(page, 'phr-book');
    await page.waitForSelector('[data-testid="phr-book-screen"]');
    await clickTestId(page, 'phr-slot-1');
    await clickTestId(page, 'phr-book-confirm');
    await page.waitForSelector('[data-testid="phr-receipt"]');
    await page.goBack();
    await page.waitForSelector('[data-testid="phr-book-screen"]');
    const slotText = await textOf(page, 'phr-slot-1');
    const phrBackOk = page.url().includes('slot=slot-1') && slotText.includes('Selected');
    await page.goBack();
    await page.waitForSelector('[data-testid="phr-home"]');
    results.browserBack.push({ flow: 'phr', steps: ['Home', 'Book', 'Receipt'], backRestoresSelectedSlot: phrBackOk, secondBackRestoresHome: true });
    check(phrBackOk, 'Browser Back did not restore PHR booking with selected slot');

    await gotoState(page, baseUrl, '/reference?surface=emr&screen=queue&locale=en', 'emr-queue-screen');
    await clickTestId(page, 'emr-queue-row-maya');
    await page.waitForSelector('[data-testid="emr-chart-screen"]');
    await clickTestId(page, 'emr-back-queue');
    await page.waitForSelector('[data-testid="emr-queue-screen"]');
    const afterBackBody = await page.evaluate(() => document.body.innerText);
    const selectionContextOk = afterBackBody.includes('Context: Maya Tamang');
    await gotoState(page, baseUrl, '/reference?surface=emr&screen=chart&patient=maya&tab=results&locale=en', 'emr-results-tab');
    await clickTestId(page, 'emr-result-open');
    await page.waitForSelector('[data-testid="emr-result-review"]');
    await page.goBack();
    await page.waitForSelector('[data-testid="emr-results-tab"]');
    const resultsBackBody = await page.evaluate(() => document.body.innerText);
    const emrResultBackOk = resultsBackBody.includes('Maya Tamang') && resultsBackBody.includes('HbA1c');
    results.browserBack.push({ flow: 'emr', backToTodayPreservesPatientContext: selectionContextOk, browserBackRestoresChartResultsTab: emrResultBackOk });
    check(selectionContextOk, 'EMR Back to Today did not preserve selected patient context');
    check(emrResultBackOk, 'EMR browser Back from result did not restore chart Results tab');

    await gotoState(page, baseUrl, '/reference?surface=ops&screen=list&locale=en', 'ops-verification-list');
    await clickTestId(page, 'ops-verif-row-0');
    await page.waitForSelector('[data-testid="ops-evidence"]');
    await clickTestId(page, 'ops-decision-changes');
    await page.waitForSelector('[data-testid="ops-decision"]');
    await page.goBack();
    await page.waitForSelector('[data-testid="ops-evidence"]');
    const opsBack1 = await textOf(page, 'ops-evidence');
    await page.goBack();
    await page.waitForSelector('[data-testid="ops-verification-list"]');
    const opsBackOk = opsBack1.includes('Sunita Rai') && opsBack1.includes('Evidence checklist');
    results.browserBack.push({ flow: 'ops', browserBackRestoresEvidenceThenList: opsBackOk });
    check(opsBackOk, 'Ops browser Back did not restore evidence and list');

    // ---- Performance and bundle sizes ----
    const jsSummary = async () =>
      page.evaluate(() => {
        const entries = performance.getEntriesByType('resource').filter((entry) => /\.js(\?|$)/.test(entry.name));
        const nav = performance.getEntriesByType('navigation')[0];
        const sum = (key) => entries.reduce((total, entry) => total + (entry[key] ?? 0), 0);
        return {
          jsFileCount: entries.length,
          transferBytes: sum('transferSize'),
          decodedBytes: sum('decodedBodySize'),
          encodedBytes: sum('encodedBodySize'),
          domContentLoadedMs: nav ? Number(nav.domContentLoadedEventEnd.toFixed(1)) : null,
          loadEventMs: nav ? Number(nav.loadEventEnd.toFixed(1)) : null,
        };
      });

    const flowCases = [
      { key: 'phr', route: '/reference?surface=phr&screen=home&locale=en', waitFor: 'phr-home' },
      { key: 'emr', route: '/reference?surface=emr&screen=queue&locale=en', waitFor: 'emr-queue-screen' },
      { key: 'ops', route: '/reference?surface=ops&screen=list&locale=en', waitFor: 'ops-verification-list' },
    ];
    for (const flow of flowCases) {
      const started = Date.now();
      await gotoState(page, baseUrl, flow.route, flow.waitFor);
      const initialLoadMs = Date.now() - started;
      const metrics = await jsSummary();
      perf.flows[flow.key] = { route: flow.route, initialLoadMs, ...metrics };
    }

    const interactionCases = [
      { flow: 'phr', label: 'open book appointment', url: '/reference?surface=phr&screen=home&locale=en', ready: 'phr-home', click: 'phr-book', waitFor: 'phr-book-screen' },
      { flow: 'phr', label: 'confirm booking to receipt', url: '/reference?surface=phr&screen=book&slot=slot-0&locale=en', ready: 'phr-book-screen', click: 'phr-book-confirm', waitFor: 'phr-receipt' },
      { flow: 'emr', label: 'open patient chart', url: '/reference?surface=emr&screen=queue&locale=en', ready: 'emr-queue-screen', click: 'emr-queue-row-maya', waitFor: 'emr-chart-screen' },
      { flow: 'emr', label: 'open corrected result', url: '/reference?surface=emr&screen=chart&patient=maya&tab=results&locale=en', ready: 'emr-results-tab', click: 'emr-result-open', waitFor: 'emr-result-review' },
      { flow: 'ops', label: 'open verification evidence', url: '/reference?surface=ops&screen=list&locale=en', ready: 'ops-verification-list', click: 'ops-verif-row-0', waitFor: 'ops-evidence' },
      { flow: 'ops', label: 'choose decision intent', url: '/reference?surface=ops&screen=evidence&request=v-1&locale=en', ready: 'ops-evidence', click: 'ops-decision-changes', waitFor: 'ops-decision' },
    ];
    for (const item of interactionCases) {
      await gotoState(page, baseUrl, item.url, item.ready);
      const ms = await measureClick(page, item.click, item.waitFor);
      perf.interactions.push({ flow: item.flow, label: item.label, ms });
    }

    // Bundle sizes from fixture export files
    const jsDir = join(FIXTURE_DIST, '_expo/static/js/web');
    const files = existsSync(jsDir) ? readdirSync(jsDir).filter((f) => f.endsWith('.js')) : [];
    const bundleTotals = files.reduce(
      (acc, file) => {
        const raw = readFileSync(join(jsDir, file));
        acc.rawBytes += raw.length;
        acc.gzipBytes += gzipSync(raw).length;
        acc.files += 1;
        if (/^reference-/.test(file)) {
          acc.referenceChunk = { file, rawBytes: raw.length, gzipBytes: gzipSync(raw).length };
        }
        return acc;
      },
      { rawBytes: 0, gzipBytes: 0, files: 0, referenceChunk: null },
    );
    perf.bundleSizes = {
      build: 'build/d03-reference (fixture build)',
      sharedNote: 'All three reference flows share the dedicated reference-*.js route chunk; per-flow initial JS bytes are measured from browser resource timing.',
      referenceChunk: bundleTotals.referenceChunk,
      allRouteAndSharedJs: { fileCount: bundleTotals.files, rawBytes: bundleTotals.rawBytes, gzipBytes: bundleTotals.gzipBytes },
    };
    for (const flow of flowCases) {
      perf.bundleSizes.perFlow = perf.bundleSizes.perFlow ?? {};
      perf.bundleSizes.perFlow[flow.key] = {
        initialJsTransferBytes: perf.flows[flow.key].transferBytes,
        initialJsDecodedBytes: perf.flows[flow.key].decodedBytes,
        initialJsFileCount: perf.flows[flow.key].jsFileCount,
        sharedFlowChunk: bundleTotals.referenceChunk,
      };
    }
  } catch (error) {
    failures.push(error instanceof Error ? error.message : String(error));
  } finally {
    await context.close();
    await browser.close();
    server.close();
  }

  results.failures = failures;
  results.ok = failures.length === 0;
  perf.ok = perf.interactions.length > 0 && Object.keys(perf.flows).length === 3;
  perf.totals = {
    initialLoadMsMax: Math.max(...Object.values(perf.flows).map((f) => f.initialLoadMs), 0),
    interactionMsMax: Math.max(...perf.interactions.map((i) => i.ms), 0),
    interactionMsP50: perf.interactions.length ? [...perf.interactions].sort((a, b) => a.ms - b.ms)[Math.floor(perf.interactions.length / 2)].ms : 0,
  };
  writeFileSync(PATHS_REPORT, `${JSON.stringify(results, null, 2)}\n`, 'utf8');
  writeFileSync(PERF_REPORT, `${JSON.stringify(perf, null, 2)}\n`, 'utf8');
  console.log(`[paths] ${results.ok ? 'PASS' : 'FAIL'} budgets ${results.budgets.filter((b) => b.ok).length}/${results.budgets.length}, direct ${results.directLinks.filter((d) => d.ok).length}/${results.directLinks.length}, back ${results.browserBack.length}, locale ${results.locale[0]?.nepaliLabelsVisible && results.locale[0]?.toggleBackToEnglish}`);
  console.log(`[perf] initial load max ${perf.totals.initialLoadMsMax}ms, interaction max ${perf.totals.interactionMsMax}ms, ref chunk ${perf.bundleSizes.referenceChunk?.rawBytes ?? 0}B raw / ${perf.bundleSizes.referenceChunk?.gzipBytes ?? 0}B gzip`);
  if (!results.ok) {
    for (const failure of failures) console.error(`  - ${failure}`);
    process.exit(1);
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
});
