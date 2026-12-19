// Cross-platform local verification gate (no shell-specific commands).
// Usage: node tooling/check.mjs [--report <file>]
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { cpus, platform, release, totalmem } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const DOCKER = process.platform === 'win32' ? 'docker.exe' : 'docker';
const REPORT_DEFAULT = resolve(ROOT, 'tooling', 'reports', 'check-report.json');

function resolveNpm() {
  const candidates = [
    process.env.npm_execpath,
    join(dirname(process.execPath), 'node_modules', 'npm', 'bin', 'npm-cli.js'),
    join(dirname(process.execPath), '..', 'lib', 'node_modules', 'npm', 'bin', 'npm-cli.js'),
  ].filter(Boolean);
  const cli = candidates.find((candidate) => existsSync(candidate));
  if (cli) return { command: process.execPath, prefix: [cli] };
  return { command: platform() === 'win32' ? 'npm.cmd' : 'npm', prefix: [] };
}

const NPM = resolveNpm();
const npmArgs = (...args) => [...NPM.prefix, ...args];

function parseReportPath(argv) {
  const index = argv.indexOf('--report');
  if (index >= 0 && argv[index + 1]) return resolve(argv[index + 1]);
  return REPORT_DEFAULT;
}

const STEPS = [
  {
    name: 'tooling-tests',
    command: process.execPath,
    args: ['tooling/run-tests.mjs', 'tooling', '--label', 'tooling', '--report', 'tooling/reports/tooling-tests.json'],
  },
  {
    name: 'token-drift-and-contrast',
    command: process.execPath,
    args: ['tooling/design-tokens.mjs', '--check'],
  },
  {
    name: 'app-typecheck',
    cwd: 'apps/clinical_app',
    command: NPM.command,
    args: npmArgs('run', 'typecheck'),
  },
  {
    name: 'app-lint',
    cwd: 'apps/clinical_app',
    command: NPM.command,
    args: npmArgs('run', 'lint'),
  },
  {
    name: 'setup-build-and-typecheck',
    cwd: 'medplum/setup',
    command: NPM.command,
    args: npmArgs('run', 'build'),
  },
  {
    name: 'setup-tests',
    cwd: 'medplum/setup',
    command: NPM.command,
    args: npmArgs('test', '--', '--label', 'setup', '--report', '../../tooling/reports/setup-tests.json'),
  },
  {
    name: 'platform-build',
    cwd: 'services/platform',
    command: NPM.command,
    args: npmArgs('run', 'build'),
  },
  {
    name: 'platform-tests',
    cwd: 'services/platform',
    command: NPM.command,
    args: npmArgs('test', '--', '--label', 'platform', '--report', '../../tooling/reports/platform-tests.json'),
  },
  {
    name: 'compose-config',
    command: DOCKER,
    args: ['compose', 'config', '-q'],
  },
];

function main() {
  const reportPath = parseReportPath(process.argv.slice(2));
  const started = Date.now();
  const report = {
    schemaVersion: 1,
    kind: 'check-gate',
    generatedAt: new Date().toISOString(),
    runner: {
      os: `${platform()} ${release()}`,
      cpuCount: cpus().length,
      totalMemBytes: totalmem(),
      node: process.version,
      npm: spawnSync(NPM.command, npmArgs('--version'), { encoding: 'utf8' }).stdout?.trim() ?? 'unknown',
    },
    steps: [],
    ok: true,
    durationMs: 0,
  };

  for (const step of STEPS) {
    const cwd = step.cwd ? resolve(ROOT, step.cwd) : ROOT;
    const stepStarted = Date.now();
    console.log(`\n[check] ${step.name}`);
    const result = spawnSync(step.command, step.args, { cwd, stdio: 'inherit' });
    const exitCode = typeof result.status === 'number' ? result.status : 1;
    const entry = {
      name: step.name,
      command: [step.command, ...step.args].join(' '),
      cwd: step.cwd ?? '.',
      exitCode,
      ok: exitCode === 0,
      durationMs: Date.now() - stepStarted,
    };
    if (result.error) entry.error = result.error.message;
    report.steps.push(entry);
    if (exitCode !== 0) report.ok = false;
  }

  report.durationMs = Date.now() - started;
  report.totals = {
    steps: report.steps.length,
    passed: report.steps.filter((s) => s.ok).length,
    failed: report.steps.filter((s) => !s.ok).length,
  };
  mkdirSync(dirname(reportPath), { recursive: true });
  writeFileSync(reportPath, `${JSON.stringify(report, null, 2)}\n`, 'utf8');
  console.log(`\n[check] ${report.ok ? 'PASS' : 'FAIL'} ${report.totals.passed}/${report.totals.steps} steps in ${report.durationMs}ms`);
  console.log(`[check] report: ${reportPath}`);
  if (!report.ok) {
    for (const step of report.steps.filter((s) => !s.ok)) {
      console.error(`  failed: ${step.name} (exit ${step.exitCode})${step.error ? ` — ${step.error}` : ''}`);
    }
  }
  process.exit(report.ok ? 0 : 1);
}

main();
