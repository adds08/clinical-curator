// Drives the D03 reference flows in headless Edge via CDP, captures screenshots
// and writes a flow trace. Requires a fixture export at build/d03-reference.
// Usage: node tooling/d03-flows.mjs
import { spawn, spawnSync } from 'node:child_process';
import { createServer } from 'node:http';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(fileURLToPath(import.meta.url), '../..');
const DIST = resolve(ROOT, 'build/d03-reference');
const OUT = resolve(ROOT, 'designs/d03/screens');
const TRACE = resolve(ROOT, 'designs/d03/flow-trace.json');
const EDGE = process.env.EDGE_PATH ?? 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'application/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.ico': 'image/x-icon', '.ttf': 'font/ttf', '.woff': 'font/woff', '.woff2': 'font/woff2' };

function freePort() {
  return new Promise((resolvePort, reject) => {
    const server = createServer();
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      server.close(() => resolvePort(port));
    });
  });
}

function startStaticServer() {
  return new Promise((resolveServer) => {
    const server = createServer((req, res) => {
      const url = new URL(req.url ?? '/', 'http://127.0.0.1');
      let pathname = decodeURIComponent(url.pathname);
      if (pathname === '/') pathname = '/index.html';
      let filePath = join(DIST, pathname);
      if (!filePath.startsWith(DIST) || !existsSync(filePath) || !extname(filePath)) filePath = join(DIST, 'index.html');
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

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function waitForDebug(port) {
  for (let i = 0; i < 80; i += 1) {
    try {
      const res = await fetch(`http://127.0.0.1:${port}/json/list`);
      if (res.ok) {
        const list = await res.json();
        const page = list.find((t) => t.type === 'page');
        if (page?.webSocketDebuggerUrl) return page.webSocketDebuggerUrl;
      }
    } catch {
      // retry
    }
    await sleep(250);
  }
  throw new Error('Edge DevTools endpoint did not start');
}

class Cdp {
  constructor(ws) {
    this.ws = ws;
    this.nextId = 1;
    this.pending = new Map();
    this.events = [];
    ws.addEventListener('message', (event) => {
      const msg = JSON.parse(typeof event.data === 'string' ? event.data : Buffer.from(event.data).toString('utf8'));
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve: ok, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(`${msg.error.message} (${JSON.stringify(msg.error.data ?? '')})`));
        else ok(msg.result);
      } else if (msg.method) {
        this.events.push(msg);
      }
    });
  }
  send(method, params = {}) {
    const id = this.nextId++;
    return new Promise((resolveCall, reject) => {
      this.pending.set(id, { resolve: resolveCall, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }
  async evaluate(expression) {
    const result = await this.send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (result.exceptionDetails) throw new Error(result.exceptionDetails.text ?? 'evaluate failed');
    return result.result?.value;
  }
  async waitFor(testID, timeoutMs = 15000) {
    const start = Date.now();
    while (Date.now() - start < timeoutMs) {
      const found = await this.evaluate(`Boolean(document.querySelector('[data-testid="${testID}"]'))`);
      if (found) return true;
      await sleep(150);
    }
    const bodyText = await this.evaluate(`document.body ? document.body.innerText.slice(0, 600) : ''`);
    throw new Error(`Timeout waiting for testID "${testID}". Body: ${bodyText}`);
  }
  async click(testID) {
    await this.waitFor(testID);
    const rect = await this.evaluate(`(() => { const el = document.querySelector('[data-testid="${testID}"]'); if (!el) return null; el.scrollIntoView({ block: 'center', inline: 'center' }); const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height }; })()`);
    if (!rect || rect.w === 0 || rect.h === 0) throw new Error(`Element ${testID} not clickable`);
    await this.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: rect.x, y: rect.y, button: 'left', clickCount: 1 });
    await this.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: rect.x, y: rect.y, button: 'left', clickCount: 1 });
    await sleep(120);
  }
  async type(testID, text) {
    await this.click(testID);
    await this.send('Input.insertText', { text });
    await sleep(120);
  }
  async viewport(width, height) {
    await this.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: width < 768 });
    await sleep(200);
  }
  async screenshot(name) {
    mkdirSync(OUT, { recursive: true });
    const result = await this.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
    const file = join(OUT, name);
    writeFileSync(file, Buffer.from(result.data, 'base64'));
    return `designs/d03/screens/${name}`;
  }
  async text(testID) {
    return this.evaluate(`(() => { const el = document.querySelector('[data-testid="${testID}"]'); return el ? el.innerText : ''; })()`);
  }
}

async function main() {
  if (!existsSync(DIST)) throw new Error('Fixture export missing: run EXPO_PUBLIC_REFERENCE_FLOWS=1 npx expo export --platform web --output-dir ../../build/d03-reference');
  if (!existsSync(EDGE)) throw new Error(`Edge not found at ${EDGE}`);
  const server = await startStaticServer();
  const webPort = server.address().port;
  const debugPort = await freePort();
  const profile = mkdtempSync(join(tmpdir(), 'cc-d03-edge-'));
  const edge = spawn(EDGE, [
    '--headless=new',
    '--disable-gpu',
    '--no-first-run',
    '--hide-scrollbars',
    `--remote-debugging-port=${debugPort}`,
    `--user-data-dir=${profile}`,
    '--window-size=1440,1000',
    'about:blank',
  ], { stdio: 'ignore' });

  const trace = { schemaVersion: 1, kind: 'reference-flow-trace', generatedAt: new Date().toISOString(), steps: [], screenshots: [], ok: false };
  const step = async (label, fn) => {
    const started = Date.now();
    await fn();
    trace.steps.push({ label, ok: true, ms: Date.now() - started });
    console.log(`[d03] ok ${label}`);
  };
  const shot = async (name) => {
    trace.screenshots.push(await cdp.screenshot(name));
  };

  let cdp;
  try {
    const wsUrl = await waitForDebug(debugPort);
    const ws = new WebSocket(wsUrl);
    await new Promise((resolveOpen, rejectOpen) => {
      ws.addEventListener('open', resolveOpen);
      ws.addEventListener('error', rejectOpen);
    });
    cdp = new Cdp(ws);
    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');
    await cdp.viewport(1440, 1000);
    await cdp.send('Page.navigate', { url: `http://127.0.0.1:${webPort}/reference?surface=phr` });
    await cdp.waitFor('reference-shell', 30000);
    await cdp.waitFor('phr-home');

    await step('PHR home loads', async () => {
      const body = await cdp.evaluate('document.body.innerText');
      if (!body.includes('Good morning, Maya')) throw new Error('PHR home greeting missing');
      if (!body.includes('Book appointment')) throw new Error('PHR home book action missing');
      if (!body.includes('Emergency')) throw new Error('Emergency action missing');
      await shot('phr-home-1440.png');
    });

    await step('PHR book -> failure -> receipt', async () => {
      await cdp.click('phr-book');
      await cdp.waitFor('phr-book-screen');
      await cdp.click('phr-slot-0');
      await shot('phr-book-1440.png');
      await cdp.click('phr-simulate-failure');
      await cdp.click('phr-book-confirm');
      await cdp.waitFor('phr-book-error');
      await shot('phr-book-error-1440.png');
      await cdp.click('phr-retry-booking');
      await cdp.click('phr-book-confirm');
      await cdp.waitFor('phr-receipt');
      const receipt = await cdp.text('phr-receipt');
      if (!receipt.includes('SYN-REF-1042') || !receipt.includes('Appointment confirmed')) throw new Error('Receipt content missing');
      await shot('phr-receipt-1440.png');
      await cdp.click('phr-receipt-home');
      await cdp.waitFor('phr-home');
    });

    await step('PHR tabs + emergency', async () => {
      await cdp.click('phr-nav-records');
      await cdp.waitFor('phr-records-screen');
      const records = await cdp.text('phr-records-screen');
      if (!records.includes('Lab results')) throw new Error('Records lab results missing');
      await cdp.click('phr-nav-messages');
      await cdp.waitFor('phr-messages-screen');
      await cdp.click('phr-emergency');
      await cdp.waitFor('phr-emergency-screen');
      await shot('phr-emergency-1440.png');
      await cdp.click('phr-emergency-back');
      await cdp.waitFor('phr-home');
    });

    await step('PHR narrow layout', async () => {
      await cdp.viewport(390, 844);
      await cdp.waitFor('phr-home');
      await shot('phr-home-narrow-390.png');
      await cdp.click('phr-book');
      await cdp.waitFor('phr-book-screen');
      await shot('phr-book-narrow-390.png');
      await cdp.click('phr-book-back');
      await cdp.waitFor('phr-home');
      await cdp.viewport(1440, 1000);
    });

    await step('EMR queue -> chart -> result review', async () => {
      await cdp.click('surface-emr');
      await cdp.waitFor('emr-queue-screen');
      const queue = await cdp.text('emr-queue-screen');
      if (!queue.includes("Today's patients") || !queue.includes('Maya Tamang')) throw new Error('EMR queue content missing');
      await shot('emr-queue-1440.png');
      await cdp.click('emr-simulate-load-failure');
      await cdp.waitFor('emr-queue-error');
      await shot('emr-queue-error-1440.png');
      await cdp.click('emr-retry-queue');
      await cdp.waitFor('emr-queue-row-maya');
      await cdp.click('emr-queue-row-maya');
      await cdp.waitFor('emr-chart-screen');
      const chart = await cdp.text('emr-chart-screen');
      if (!chart.includes('Back to Today') || !chart.includes('Verified') || !chart.includes('Central Clinic')) throw new Error('EMR chart context missing');
      await shot('emr-chart-1440.png');
      await cdp.click('emr-chart-tab-results');
      await cdp.waitFor('emr-results-tab');
      await shot('emr-results-tab-1440.png');
      await cdp.click('emr-result-open');
      await cdp.waitFor('emr-result-review');
      await cdp.click('emr-result-release');
      await cdp.waitFor('emr-result-error');
      const errorText = await cdp.text('emr-result-error');
      if (!errorText.includes('Acknowledge')) throw new Error('Result acknowledgement validation missing');
      await shot('emr-result-error-1440.png');
      await cdp.click('emr-result-ack');
      await cdp.click('emr-simulate-release-failure');
      await cdp.click('emr-result-release');
      await cdp.waitFor('emr-result-error');
      const netError = await cdp.text('emr-result-error');
      if (!netError.includes('network unavailable')) throw new Error('Simulated network release error missing');
      await cdp.click('emr-result-release');
      await cdp.waitFor('emr-result-released');
      await shot('emr-result-released-1440.png');
      await cdp.click('emr-result-done-queue');
      await cdp.waitFor('emr-queue-screen');
    });

    await step('EMR narrow layout', async () => {
      await cdp.viewport(390, 844);
      await cdp.waitFor('emr-queue-screen');
      await shot('emr-queue-narrow-390.png');
      await cdp.click('emr-queue-row-maya');
      await cdp.waitFor('emr-chart-screen');
      await shot('emr-chart-narrow-390.png');
      await cdp.click('emr-back-queue');
      await cdp.waitFor('emr-queue-screen');
      await cdp.viewport(1440, 1000);
    });

    await step('Ops verification list -> evidence -> decision', async () => {
      await cdp.click('surface-ops');
      await cdp.waitFor('ops-verification-list');
      const list = await cdp.text('ops-verification-list');
      if (!list.includes('Work queue') || !list.includes('Sunita Rai')) throw new Error('Ops verification list content missing');
      await shot('ops-verification-list-1440.png');
      await cdp.click('ops-simulate-load-failure');
      await cdp.waitFor('ops-list-error');
      await shot('ops-list-error-1440.png');
      await cdp.click('ops-retry-list');
      await cdp.waitFor('ops-verif-row-0');
      await cdp.click('ops-verif-row-0');
      await cdp.waitFor('ops-evidence');
      const evidence = await cdp.text('ops-evidence');
      if (!evidence.includes('Evidence checklist') || !evidence.includes('NMC-SYN-12345')) throw new Error('Ops evidence missing');
      await shot('ops-evidence-1440.png');
      await cdp.click('ops-decision-changes');
      await cdp.waitFor('ops-decision');
      await cdp.click('ops-decision-submit');
      await cdp.waitFor('ops-decision-error');
      const err = await cdp.text('ops-decision-error');
      if (!err.includes('At least 10 characters') && !err.includes('short reason')) throw new Error('Ops decision validation missing');
      await shot('ops-decision-error-1440.png');
      await cdp.type('ops-decision-note', 'Upload the signed facility appointment letter.');
      await cdp.click('ops-simulate-decision-failure');
      await cdp.click('ops-decision-submit');
      await cdp.waitFor('ops-decision-error');
      const conflict = await cdp.text('ops-decision-error');
      if (!conflict.includes('Another reviewer')) throw new Error('Ops conflict simulation missing');
      await cdp.click('ops-decision-submit');
      await cdp.waitFor('ops-decision-done');
      await shot('ops-decision-done-1440.png');
      await cdp.click('ops-done-list');
      await cdp.waitFor('ops-verification-list');
    });

    await step('Ops narrow layout', async () => {
      await cdp.viewport(390, 844);
      await cdp.waitFor('ops-verification-list');
      await shot('ops-verification-list-narrow-390.png');
      await cdp.click('ops-verif-row-0');
      await cdp.waitFor('ops-evidence');
      await shot('ops-evidence-narrow-390.png');
      await cdp.click('ops-evidence-back');
      await cdp.viewport(1440, 1000);
    });

    const exceptions = cdp.events.filter((e) => e.method === 'Runtime.exceptionThrown');
    if (exceptions.length) {
      trace.exceptions = exceptions.map((e) => e.params?.exceptionDetails?.text ?? 'unknown exception');
      throw new Error(`Runtime exceptions: ${trace.exceptions.join('; ')}`);
    }
    trace.ok = true;
  } catch (error) {
    trace.error = error instanceof Error ? error.message : String(error);
    console.error(`[d03] FAILED: ${trace.error}`);
    process.exitCode = 1;
  } finally {
    trace.finishedAt = new Date().toISOString();
    writeFileSync(TRACE, `${JSON.stringify(trace, null, 2)}\n`, 'utf8');
    try {
      cdp?.ws?.close();
    } catch {
      // ignore
    }
    try {
      if (process.platform === 'win32') spawnSync('taskkill', ['/PID', String(edge.pid), '/T', '/F'], { stdio: 'ignore' });
      else edge.kill();
    } catch {
      // ignore
    }
    server.close();
    await sleep(300);
    try {
      rmSync(profile, { recursive: true, force: true });
    } catch {
      // ignore
    }
    console.log(`[d03] trace: ${TRACE}`);
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
