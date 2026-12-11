// One-off approval capture for design-v3 page 1 (clinician Overview).
// Logs in on the debug web build, then screenshots the dashboard at web and
// phone widths into build/screenshots/review/.
import { execSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

async function loadPlaywright() {
  if (process.env.PLAYWRIGHT_ENTRY) {
    return import(pathToFileURL(process.env.PLAYWRIGHT_ENTRY).href);
  }
  const globalRoot = execSync('npm root -g', { encoding: 'utf8' }).trim();
  return import(pathToFileURL(`${globalRoot}/playwright/index.mjs`).href);
}

const BASE = process.env.BASE ?? 'http://host.docker.internal:51888';
const EMAIL = process.env.EMAIL ?? 'arpan@example.com';
const PASSWORD = process.env.PASSWORD ?? 'password123';
const ROUTE = process.env.ROUTE ?? '/clinician/home';
const OUT = 'build/screenshots/review';

const { chromium } = await loadPlaywright();
const browser = await chromium.launch({
  args: ['--force-renderer-accessibility'],
});
const page = await browser.newPage({ viewport: { width: 1440, height: 960 } });

async function boot(url) {
  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 60000 });
  // First request to a debug web server triggers an on-demand compile; give
  // the engine plenty of time before judging the page state.
  await page.waitForSelector('canvas', { timeout: 120000 }).catch(() => {});
  await page.waitForTimeout(12000);
}

await boot(`${BASE}/login`);
const boxCount = await page.locator('[role="textbox"], flt-semantics[role="textbox"]').count();
console.log('textboxes:', boxCount);

async function typeLogin() {
  const boxes = page.locator('[role="textbox"], flt-semantics[role="textbox"]');
  if ((await boxes.count()) >= 2) {
    await boxes.nth(0).click();
    await page.keyboard.type(EMAIL, { delay: 15 });
    await boxes.nth(1).click();
    await page.keyboard.type(PASSWORD, { delay: 15 });
    return;
  }
  // No semantics: rely on focus traversal. First Tab lands on the email
  // field, second on password; the outer code submits.
  await page.keyboard.press('Tab');
  await page.waitForTimeout(400);
  await page.keyboard.type(EMAIL, { delay: 15 });
  await page.keyboard.press('Tab');
  await page.waitForTimeout(300);
  await page.keyboard.type(PASSWORD, { delay: 15 });
}

await typeLogin();
const signIn = page
  .locator('[role="button"]:has-text("Sign In"), flt-semantics:has-text("Sign In")')
  .first();
if ((await signIn.count()) > 0) {
  await signIn.click({ timeout: 5000 }).catch(() => {});
} else {
  await page.keyboard.press('Enter');
}
let ok = await page
  .waitForURL((u) => !u.pathname.includes('login'), { timeout: 30000 })
  .then(() => true)
  .catch(() => false);
if (!ok) {
  console.warn('login attempt 1 failed — retrying with cleared fields');
  await boot(`${BASE}/login`);
  await typeLogin();
  await page.keyboard.press('Enter');
  ok = await page
      .waitForURL((u) => !u.pathname.includes('login'), { timeout: 30000 })
      .then(() => true)
      .catch(() => false);
}
console.log('login:', ok, '->', page.url());

mkdirSync(OUT, { recursive: true });

async function shot(route, width, height, name) {
  await page.setViewportSize({ width: width, height: height });
  await boot(`${BASE}${route}`);
  await page.screenshot({ path: `${OUT}/${name}.png`, fullPage: true });
  console.log('shot', `${OUT}/${name}.png`);
}

await shot(ROUTE, 1440, 960, 'dashboard-web-1440');
await shot(ROUTE, 1280, 900, 'dashboard-web-1280');
await shot(ROUTE, 390, 852, 'dashboard-phone-390');
await shot('/clinician/schedule', 1280, 900, 'schedule-web-1280');

await browser.close();
