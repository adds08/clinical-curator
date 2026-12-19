// One-off UI probe: click through the booking flow as the demo patient.
const entry = process.env.PLAYWRIGHT_ENTRY || 'playwright';
const { chromium } = await import(entry);
const BASE = process.env.BASE_URL || 'http://host.docker.internal:8080';

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
const errors = [];
page.on('console', (m) => m.type() === 'error' && errors.push(m.text().slice(0, 200)));
page.on('pageerror', (e) => errors.push(`pageerror: ${String(e).slice(0, 200)}`));
await page.route('**://localhost:8103/**', (route) =>
  route.continue({ url: route.request().url().replace('localhost:8103', 'host.docker.internal:8103') }),
);

const step = async (label, fn) => {
  try {
    await fn();
    console.log(`ok  ${label}`);
  } catch (e) {
    console.log(`FAIL ${label}: ${e.message.split('\n')[0]}`);
    console.log('BODY:', (await page.locator('body').innerText()).slice(0, 600));
    await page.screenshot({ path: 'build/screenshots/book-fail.png', fullPage: true }).catch(() => {});
    process.exitCode = 1;
    await browser.close();
    process.exit(1);
  }
};

await step('login', async () => {
  await page.goto(`${BASE}/login`, { waitUntil: 'networkidle', timeout: 30000 });
  await page.fill('input[placeholder="Email"]', 'arjun@example.com');
  await page.fill('input[placeholder="Password"]', 'password123');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await page.getByText('Hello,').waitFor({ timeout: 30000 });
});

await step('open /book', async () => {
  await page.goto(`${BASE}/book`, { waitUntil: 'networkidle', timeout: 30000 });
  await page.getByText('1. Practitioner').waitFor({ timeout: 15000 });
});

await step('pick practitioner', async () => {
  const card = page.locator('[role="button"]').filter({ hasText: 'PractitionerRole' }).first();
  await card.waitFor({ timeout: 15000 });
  await card.click();
});

await step('pick day', async () => {
  const chip = page.locator('[role="button"]').filter({ hasText: /^[A-Z][a-z]{2} \d{1,2} [A-Z][a-z]{2}$/ }).first();
  await chip.waitFor({ timeout: 20000 });
  await chip.click();
});

await step('pick time', async () => {
  const chip = page.locator('[role="button"]').filter({ hasText: /^\d{1,2}:\d{2}/ }).first();
  await chip.waitFor({ timeout: 15000 });
  await chip.click();
});

await step('confirm booking', async () => {
  await page.fill('textarea[placeholder="Optional"], [role="textbox"]', 'UI probe').catch(() => {});
  await page.getByRole('button', { name: /^Book / }).click();
  await page.getByText('Booked').waitFor({ timeout: 30000 });
});

console.log('PASS: full booking flow works in UI');
await page.screenshot({ path: 'build/screenshots/book-verify.png', fullPage: true }).catch(() => {});
if (errors.length) console.log('console errors:', errors.slice(0, 5));
await browser.close();
