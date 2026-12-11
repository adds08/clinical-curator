// Fetch a Dribbble shot's design images via a real browser — the page sits
// behind an AWS WAF challenge that plain HTTP fetches cannot pass.
// Usage: DRIBBBLE_URL=... node tooling/screenshots/dribbble-fetch.mjs
import { execSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

async function loadPlaywright() {
  if (process.env.PLAYWRIGHT_ENTRY) {
    return import(pathToFileURL(process.env.PLAYWRIGHT_ENTRY).href);
  }
  const globalRoot = execSync('npm root -g', { encoding: 'utf8' }).trim();
  return import(pathToFileURL(`${globalRoot}/playwright/index.mjs`).href);
}

const URL_ =
  process.env.DRIBBBLE_URL ??
  'https://dribbble.com/shots/27833435-Veyra-Health-Clinical-AI-Dashboard-Design';
const OUT = process.env.DRIBBBLE_OUT ?? 'build/dribbble';

const { chromium } = await loadPlaywright();
const browser = await chromium.launch({
  args: ['--disable-blink-features=AutomationControlled'],
});
const ctx = await browser.newContext({
  viewport: { width: 1440, height: 2200 },
  userAgent:
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 ' +
    '(KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
});
const page = await ctx.newPage();
await page.goto(URL_, { waitUntil: 'domcontentloaded', timeout: 60000 });
await page.waitForTimeout(15000); // WAF challenge + lazy-loaded images

mkdirSync(OUT, { recursive: true });
await page
  .screenshot({ path: `${OUT}/shot-page.png`, fullPage: true })
  .catch((e) => console.log('page shot failed:', e.message));

const srcs = await page.evaluate(() =>
  [...document.querySelectorAll('img')]
    .map((i) => i.currentSrc || i.src)
    .filter((s) => s && s.includes('dribbble.com')),
);
const unique = [...new Set(srcs)];
for (let i = 0; i < unique.length; i += 1) {
  const u = unique[i];
  const ext = (u.match(/\.(png|jpe?g|webp)(\?|$)/i)?.[1] ?? 'png').toLowerCase();
  const name = `${OUT}/shot-${String(i).padStart(2, '0')}.${ext === 'jpeg' ? 'jpg' : ext}`;
  try {
    const bytes = await page.evaluate(async (target) => {
      const r = await fetch(target);
      const b = await r.arrayBuffer();
      return Array.from(new Uint8Array(b));
    }, u);
    writeFileSync(name, Buffer.from(bytes));
    console.log('saved', name);
  } catch (e) {
    console.log('download failed', u, e.message);
  }
}
console.log('total images:', unique.length);
await browser.close();