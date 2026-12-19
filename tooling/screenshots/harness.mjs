// Shared deterministic Playwright harness for D04 visual, accessibility and
// interaction checks. Uses system Edge via channel 'msedge' (no browser download)
// and synthetic fixtures from build/d03-reference.
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { existsSync, readFileSync } from 'node:fs';
import { extname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const ROOT = resolve(fileURLToPath(new URL('../..', import.meta.url)));
export const APP_ROOT = resolve(ROOT, 'apps/clinical_app');
export const FIXTURE_DIST = resolve(ROOT, 'build/d03-reference');
export const EDGE = process.env.EDGE_PATH ?? 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';

const requireFromApp = createRequire(resolve(APP_ROOT, 'package.json'));

export async function loadPlaywright() {
  const entry = requireFromApp.resolve('playwright');
  const mod = await import(pathToFileURL(entry).href);
  const pw = mod.chromium ? mod : mod.default;
  if (!pw?.chromium) throw new Error('Playwright module did not expose chromium');
  return pw;
}

export async function loadPixelTools() {
  const pixelmatchMod = await import(pathToFileURL(requireFromApp.resolve('pixelmatch')).href);
  const { PNG } = requireFromApp('pngjs');
  return { pixelmatch: pixelmatchMod.default ?? pixelmatchMod, PNG };
}

export function axePath() {
  return requireFromApp.resolve('axe-core/axe.min.js');
}

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.ttf': 'font/ttf',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.html.txt': 'text/plain',
};

export function startStaticServer(dist = FIXTURE_DIST) {
  if (!existsSync(dist)) throw new Error(`Fixture export missing: ${dist} (build with EXPO_PUBLIC_REFERENCE_FLOWS=1)`);
  return new Promise((resolveServer) => {
    const server = createServer((req, res) => {
      const url = new URL(req.url ?? '/', 'http://127.0.0.1');
      let pathname = decodeURIComponent(url.pathname);
      if (pathname === '/') pathname = '/index.html';
      let filePath = join(dist, pathname);
      if (!filePath.startsWith(dist) || !existsSync(filePath) || !extname(filePath)) {
        filePath = join(dist, 'index.html');
      }
      try {
        const data = readFileSync(filePath);
        res.writeHead(200, { 'content-type': MIME[extname(filePath)] ?? 'application/octet-stream' });
        res.end(data);
      } catch {
        res.writeHead(404);
        res.end('not found');
      }
    });
    server.listen(0, '127.0.0.1', () => resolveServer(server));
  });
}

export async function launchBrowser(playwright) {
  const common = { headless: true, args: ['--disable-gpu', '--no-first-run', '--hide-scrollbars', '--disable-lcd-text'] };
  try {
    return await playwright.chromium.launch({ ...common, channel: 'msedge' });
  } catch {
    if (!existsSync(EDGE)) throw new Error(`Could not launch Edge/Chromium. EDGE_PATH=${EDGE}`);
    return await playwright.chromium.launch({ ...common, executablePath: EDGE });
  }
}

export async function newDeterministicContext(browser, { viewport, locale, fixedTime }) {
  const context = await browser.newContext({
    viewport,
    deviceScaleFactor: 1,
    locale: locale === 'ne' ? 'ne-NP' : 'en-US',
    timezoneId: 'Asia/Kathmandu',
    colorScheme: 'light',
    reducedMotion: 'reduce',
    javaScriptEnabled: true,
  });
  await context.addInitScript(() => {
    try {
      const style = document.createElement('style');
      style.textContent = '*,*::before,*::after{animation:none!important;transition:none!important;caret-color:transparent!important}';
      const attach = () => {
        if (document.head) document.head.appendChild(style);
        else document.addEventListener('DOMContentLoaded', () => document.head && document.head.appendChild(style), { once: true });
      };
      attach();
    } catch {
      // ignore
    }
  });
  if (fixedTime) {
    context._fixedTime = fixedTime;
  }
  return context;
}

export async function preparePage(context) {
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (err) => errors.push(String(err)));
  // Deterministic time comes from static fixture strings, fixed timezone and
  // reduced-motion; the clock API is intentionally not installed here because
  // it masks performance resource-timing entries used by the perf capture.
  return { page, errors };
}

export async function waitForReady(page, testId, timeout = 30000) {
  await page.waitForSelector('[data-testid="reference-shell"]', { timeout });
  if (testId) await page.waitForSelector(`[data-testid="${testId}"]`, { timeout });
  await page.evaluate(() => (document.fonts ? document.fonts.ready.then(() => true) : true));
  await page.waitForTimeout(120);
}

export async function clickTestId(page, testId) {
  const locator = page.locator(`[data-testid="${testId}"]`).first();
  await locator.scrollIntoViewIfNeeded();
  await locator.click();
  await page.waitForTimeout(80);
}

export async function runStateActions(page, actions = []) {
  for (const action of actions) {
    if (action.click) await clickTestId(page, action.click);
    if (action.fill) {
      const locator = page.locator(`[data-testid="${action.fill}"]`).first();
      await locator.fill(action.text ?? '');
    }
  }
}

export async function textOf(page, testId) {
  return page.locator(`[data-testid="${testId}"]`).first().innerText();
}
