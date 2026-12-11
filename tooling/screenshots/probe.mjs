// One-off diagnostic probe: loads the login page in the harness browser and
// reports (a) whether Flutter semantics nodes exist, (b) every /api/ request
// the app makes + its response status, (c) console/page errors, (d) the final
// URL after a submit attempt. Run inside the playwright container with the
// API proxy active (see run.ps1). Not part of the baseline capture.
import { execSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

async function loadPlaywright() {
  if (process.env.PLAYWRIGHT_ENTRY) {
    return import(pathToFileURL(process.env.PLAYWRIGHT_ENTRY).href);
  }
  try {
    return await import('playwright');
  } catch {
    const globalRoot = execSync('npm root -g', { encoding: 'utf8' }).trim();
    return import(pathToFileURL(`${globalRoot}/playwright/index.mjs`).href);
  }
}

const BASE = process.env.CLINICAL_BASE_URL ?? 'http://localhost:3000';

const { chromium } = await loadPlaywright();
const browser = await chromium.launch({
  args: ['--force-renderer-accessibility'],
});
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });

const apiRequests = [];
page.on('request', (r) => {
  if (r.url().includes('/api/')) apiRequests.push(`REQ ${r.method()} ${r.url()}`);
});
page.on('response', (r) => {
  if (r.url().includes('/api/')) apiRequests.push(`RES ${r.status()} ${r.url()}`);
});
page.on('console', (m) => {
  if (m.type() === 'error') apiRequests.push(`CONSOLE-ERR ${m.text().slice(0, 300)}`);
});
page.on('pageerror', (e) => apiRequests.push(`PAGE-ERR ${String(e).slice(0, 2500)}`));

await page.goto(`${BASE}/login`, { waitUntil: 'domcontentloaded', timeout: 30000 });
await page.waitForSelector('canvas', { timeout: 30000 }).catch(() => {});
await page.waitForTimeout(9000);

const counts = await page.evaluate(() => ({
  canvas: document.querySelectorAll('canvas').length,
  textbox: document.querySelectorAll('[role="textbox"]').length,
  semantics: document.querySelectorAll('flt-semantics').length,
  buttons: document.querySelectorAll('[role="button"]').length,
  bodyText: document.body.innerText.slice(0, 200),
}));
console.log('DOM COUNTS:', JSON.stringify(counts));

// Attempt the input sequence the capture harness uses.
const boxes = page.locator('[role="textbox"], flt-semantics[role="textbox"]');
console.log('textbox locator count:', await boxes.count());
if ((await boxes.count()) >= 2) {
  await boxes.nth(0).click({ timeout: 5000 }).catch((e) => console.log('click0 err', e.message));
  await page.keyboard.type('arjun@example.com', { delay: 20 });
  await boxes.nth(1).click({ timeout: 5000 }).catch((e) => console.log('click1 err', e.message));
  await page.keyboard.type('password123', { delay: 20 });
  const signIn = page.locator('[role="button"]:has-text("Sign In")').first();
  console.log('signin count:', await signIn.count());
  if ((await signIn.count()) > 0) {
    await signIn.click({ timeout: 5000 }).catch((e) => console.log('signin err', e.message));
  } else {
    await page.keyboard.press('Enter');
  }
} else {
  console.log('NO SEMANTIC TEXTBOXES — keyboard fallback');
  await page.mouse.click(400, 400).catch(() => {});
  await page.keyboard.press('Tab');
  await page.keyboard.type('arjun@example.com', { delay: 20 });
  await page.keyboard.press('Tab');
  await page.keyboard.type('password123', { delay: 20 });
  await page.keyboard.press('Enter');
}

await page.waitForTimeout(12000);
console.log('FINAL URL:', page.url());
console.log('--- API/ERROR TRACE ---');
for (const line of apiRequests.slice(0, 60)) console.log(line);
await browser.close();