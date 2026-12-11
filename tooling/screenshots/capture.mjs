#!/usr/bin/env node
// Screenshot capture harness (UIUX_PLAN.md §6).
//
// For every configured app: launches Chromium, signs in with the seeded
// demo credentials, then captures a full-page PNG per route x viewport to
//   build/screenshots/<app>/<route-slug>__<width>x<height>.png
//
// Normally run inside the Playwright Docker image via run.ps1 / run.sh —
// see README.md. Can also run on the host with a local Node + Playwright.
//
// Env vars:
//   CLINICAL_BASE_URL   base URL of the clinical web app   (default http://localhost:3000)
//   ADMIN_BASE_URL      base URL of the admin web app      (default http://localhost:3001)
//   OUT_DIR             output directory                   (default build/screenshots)
//   SETTLE_MS           settle delay after network idle    (default 2500)
//   NAV_TIMEOUT_MS      per-navigation timeout             (default 30000)
//   ONLY                comma-separated app names to run   (default: all)
//   PLAYWRIGHT_ENTRY    explicit path to playwright's index.mjs (auto-detected otherwise)

import { execSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';

import { apps, viewports } from './config.mjs';

const OUT_DIR = process.env.OUT_DIR ?? 'build/screenshots';
const SETTLE_MS = Number(process.env.SETTLE_MS ?? 7000);
const NAV_TIMEOUT_MS = Number(process.env.NAV_TIMEOUT_MS ?? 30000);
const ONLY = (process.env.ONLY ?? '')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);

async function loadPlaywright() {
  if (process.env.PLAYWRIGHT_ENTRY) {
    return import(pathToFileURL(process.env.PLAYWRIGHT_ENTRY).href);
  }
  try {
    return await import('playwright');
  } catch {
    // The mcr.microsoft.com/playwright image ships playwright as a global
    // npm package, which ESM resolution does not see by default.
    try {
      const globalRoot = execSync('npm root -g', { encoding: 'utf8' }).trim();
      return await import(
        pathToFileURL(join(globalRoot, 'playwright', 'index.mjs')).href
      );
    } catch {
      throw new Error(
        'Could not load the "playwright" module. Run this script inside the ' +
          'mcr.microsoft.com/playwright Docker image (tooling/screenshots/run.ps1 / ' +
          'run.sh), or install it locally: npm install playwright.',
      );
    }
  }
}

function slug(route) {
  const s = route
    .replace(/^\/+/, '')
    .replace(/[^a-zA-Z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return s || 'root';
}

async function gotoAndSettle(page, url, notes, label) {
  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: NAV_TIMEOUT_MS });
  // Flutter web boots on a canvas: wait for the canvas to exist (engine up)
  // before any settle delay, or screenshots catch the splash screen.
  await page
    .waitForSelector('canvas', { timeout: NAV_TIMEOUT_MS })
    .catch(() => {});
  try {
    // Flutter web keeps a persistent Serverpod realtime connection open, so
    // networkidle may never fire — treat it as best-effort and always apply
    // the settle delay afterwards.
    await page.waitForLoadState('networkidle', { timeout: 10_000 });
  } catch {
    // ignore — settle delay below covers it
  }
  await page.waitForTimeout(SETTLE_MS);
  const finalUrl = page.url();
  if (label && finalUrl !== url) {
    notes.push(`- \`${label}\` redirected to \`${finalUrl}\` (screenshot shows what rendered after the redirect).`);
  }
  return finalUrl;
}

async function captureRoute(page, app, route, viewport, notes) {
  const url = `${app.baseUrl}${route}`;
  await page.setViewportSize({ width: viewport.width, height: viewport.height });
  await gotoAndSettle(page, url, notes, `${app.name}${route}`);

  const file = join(
    OUT_DIR,
    app.name,
    `${slug(route)}__${viewport.width}x${viewport.height}.png`,
  );
  mkdirSync(dirname(file), { recursive: true });
  await page.screenshot({ path: file, fullPage: true });
  console.log(`  ok  ${app.name}${route} @ ${viewport.width}x${viewport.height} -> ${file}`);
}

async function typeInto(page, locator, text) {
  await locator.click({ timeout: 5000 });
  await page.keyboard.press('Control+a');
  await page.keyboard.press('Delete');
  await page.keyboard.type(text, { delay: 20 });
}

async function attemptLogin(page, app, notes) {
  const { email, password } = app.login;
  const loginUrl = `${app.baseUrl}${app.loginRoute ?? '/login'}`;
  await gotoAndSettle(page, loginUrl, notes, null);

  // Flutter web renders to a canvas. With --force-renderer-accessibility the
  // framework exposes a semantics tree as DOM nodes (role="textbox" /
  // role="button") — real <input> elements never exist. Prefer those; fall
  // back to a blind Tab sequence when semantics are absent.
  for (let attempt = 1; attempt <= 2; attempt += 1) {
    const boxes = page.locator('[role="textbox"], flt-semantics[role="textbox"]');
    let typed = false;
    if ((await boxes.count()) >= 2) {
      try {
        await typeInto(page, boxes.nth(0), email);
        await typeInto(page, boxes.nth(1), password);
        typed = true;
      } catch {
        typed = false;
      }
    }
    if (!typed) {
      await page.mouse.click(
        page.viewportSize()?.width ? 200 : 100,
        300,
      ).catch(() => {});
      await page.keyboard.press('Tab');
      await page.keyboard.press('Control+a');
      await page.keyboard.press('Delete');
      await page.keyboard.type(email, { delay: 20 });
      await page.keyboard.press('Tab');
      await page.keyboard.press('Control+a');
      await page.keyboard.press('Delete');
      await page.keyboard.type(password, { delay: 20 });
    }

    // Submit: prefer the semantics Sign In button, else Enter.
    const signIn = page
      .locator('[role="button"]:has-text("Sign In"), flt-semantics:has-text("Sign In")')
      .first();
    if ((await signIn.count()) > 0) {
      await signIn.click({ timeout: 5000 }).catch(() => {});
    } else {
      await page.keyboard.press('Enter');
    }

    const landed = await page
      .waitForURL((u) => !u.pathname.includes('login'), { timeout: 25_000 })
      .then(() => true)
      .catch(() => false);
    if (landed) break;
    if (attempt === 1) {
      console.warn(`  !! ${app.name}: login attempt 1 did not leave /login — retrying`);
      await page.waitForTimeout(3000);
      await gotoAndSettle(page, loginUrl, notes, null);
    }
  }

  const url = page.url();
  const signedIn = !url.includes('login');
  if (!signedIn) {
    notes.push(
      `- \`${app.name}\`: STILL ON THE LOGIN SCREEN after two attempts with ${email} — credentials rejected or server unreachable. Route screenshots below will show the login page.`,
    );
    console.error(`  XX ${app.name}: login FAILED for ${email} (still at ${url})`);
  } else if (url.includes('onboarding')) {
    notes.push(
      `- \`${app.name}\`: first login for ${email} landed on /onboarding (first-run flow). Captured routes may redirect through onboarding.`,
    );
  }
  console.log(`  ${signedIn ? 'ok' : 'XX'} ${app.name}: ${signedIn ? 'signed in as' : 'login failed for'} ${email} (now at ${url})`);
  return signedIn;
}

async function main() {
  const { chromium } = await loadPlaywright();
  const browser = await chromium.launch({
    args: ['--force-renderer-accessibility'],
  });
  const notes = [];
  const selected = ONLY.length ? apps.filter((a) => ONLY.includes(a.name)) : apps;
  if (selected.length === 0) {
    throw new Error(`ONLY=${ONLY.join(',')} matched no apps in config.mjs`);
  }

  for (const app of selected) {
    app.baseUrl = (
      process.env[app.baseUrlEnv] ||
      app.defaultBaseUrl
    ).replace(/\/+$/, '');
    console.log(`\n=== ${app.name} (${app.baseUrl}) ===`);

    const context = await browser.newContext({
      viewport: { width: viewports[0].width, height: viewports[0].height },
      deviceScaleFactor: 1,
    });
    const page = await context.newPage();

    for (const route of app.publicRoutes ?? []) {
      for (const viewport of viewports) {
        await captureRoute(page, app, route, viewport, notes);
      }
    }

    if (app.login) {
      await attemptLogin(page, app, notes);
      for (const route of app.routes ?? []) {
        for (const viewport of viewports) {
          await captureRoute(page, app, route, viewport, notes);
        }
      }
    }

    await context.close();
  }

  await browser.close();

  const notesFile = join(OUT_DIR, 'NOTES.md');
  mkdirSync(dirname(notesFile), { recursive: true });
  writeFileSync(
    notesFile,
    [
      '# Screenshot pass notes',
      '',
      `Generated ${new Date().toISOString()}.`,
      '',
      notes.length ? notes.join('\n') : 'No redirects, login problems, or role-guard notes.',
      '',
    ].join('\n'),
  );
  console.log(`\nDone. Screenshots in ${OUT_DIR}/, notes in ${notesFile}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});