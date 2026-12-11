// One-off: capture FULL uncaught-error text (incl. Dart stack in debug
// builds) from the web app boot. No form interaction, no API reliance.
import { execSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

async function loadPlaywright() {
  if (process.env.PLAYWRIGHT_ENTRY) {
    return import(pathToFileURL(process.env.PLAYWRIGHT_ENTRY).href);
  }
  const globalRoot = execSync('npm root -g', { encoding: 'utf8' }).trim();
  return import(pathToFileURL(`${globalRoot}/playwright/index.mjs`).href);
}

const BASE = process.env.PROBE_BASE ?? 'http://localhost:51000';

const { chromium } = await loadPlaywright();
const browser = await chromium.launch();
const page = await browser.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push('PAGEERROR:\n' + String(e)));
page.on('console', (m) => {
  if (m.type() === 'error') errors.push('CONSOLE-ERR: ' + m.text());
});
await page.goto(`${BASE}/`, { waitUntil: 'domcontentloaded', timeout: 60000 });
await page.waitForTimeout(25000);
const counts = await page.evaluate(() => ({
  canvas: document.querySelectorAll('canvas').length,
  glassPane: document.querySelectorAll('flt-glass-pane').length,
  semantics: document.querySelectorAll('flt-semantics').length,
  scripts: [...document.querySelectorAll('script[src]')].map((s) => s.src.split('/').pop()).slice(0, 6),
  txt: document.body.innerText.slice(0, 150),
}));
console.log('COUNTS:', JSON.stringify(counts));
console.log('--- ERRORS ---');
for (const e of errors.slice(0, 6)) console.log(e.slice(0, 4000));
await browser.close();