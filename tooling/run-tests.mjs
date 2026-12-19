// Deterministic test discovery and execution for Clinical Curator.
// Usage: node tooling/run-tests.mjs <path...> [--report <file>] [--label <name>]
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname, extname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const RUNNER_PATH = fileURLToPath(import.meta.url);
const TEST_FILE_PATTERN = /\.test\.(?:mjs|cjs|js)$/;
const SKIP_DIRS = new Set(['node_modules', '.git', '.expo', 'coverage', '.turbo', '.next']);

/**
 * Recursively discover test files under one or more files/directories.
 * A new `*.test.mjs|cjs|js` file is picked up without editing any list.
 */
export function discoverTestFiles(targets, cwd = process.cwd()) {
  const found = new Set();
  const visit = (absPath) => {
    const stats = statSync(absPath);
    if (stats.isFile()) {
      if (TEST_FILE_PATTERN.test(absPath)) found.add(absPath);
      return;
    }
    if (!stats.isDirectory()) return;
    for (const entry of readdirSync(absPath, { withFileTypes: true })) {
      if (entry.isDirectory()) {
        if (SKIP_DIRS.has(entry.name)) continue;
        visit(join(absPath, entry.name));
      } else if (entry.isFile() && TEST_FILE_PATTERN.test(entry.name)) {
        found.add(join(absPath, entry.name));
      }
    }
  };
  for (const target of targets) {
    const abs = resolve(cwd, target);
    if (!existsSync(abs)) throw new Error(`Test target not found: ${target}`);
    visit(abs);
  }
  return [...found].sort();
}

function parseArgs(argv) {
  const targets = [];
  let reportPath;
  let label;
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--report') reportPath = argv[++i];
    else if (arg === '--label') label = argv[++i];
    else if (arg === '--') continue;
    else if (arg.startsWith('-')) throw new Error(`Unknown option: ${arg}`);
    else targets.push(arg);
  }
  if (targets.length === 0) throw new Error('No test targets provided');
  return { targets, reportPath, label };
}

function writeReport(reportPath, report) {
  if (!reportPath) return;
  const abs = resolve(reportPath);
  mkdirSync(dirname(abs), { recursive: true });
  writeFileSync(abs, `${JSON.stringify(report, null, 2)}\n`, 'utf8');
}

export function runTests({ targets, cwd = process.cwd(), reportPath, label } = {}) {
  const started = Date.now();
  const files = discoverTestFiles(targets, cwd);
  const report = {
    schemaVersion: 1,
    kind: 'test-run',
    label: label ?? targets.join(','),
    generatedAt: new Date().toISOString(),
    node: process.version,
    platform: process.platform,
    cwd,
    targets,
    files: files.map((file) => relative(cwd, file).replace(/\\/g, '/')),
    fileCount: files.length,
    exitCode: null,
    durationMs: 0,
  };
  if (files.length === 0) {
    console.error(`[tests] no test files discovered under: ${targets.join(', ')}`);
    report.exitCode = 1;
    report.durationMs = Date.now() - started;
    writeReport(reportPath, report);
    return report;
  }
  console.log(`[tests] ${label ?? ''} ${files.length} file(s): ${report.files.join(', ')}`);
  const childEnv = { ...process.env };
  delete childEnv.NODE_TEST_CONTEXT;
  delete childEnv.NODE_TEST_WORKER_ID;
  const result = spawnSync(process.execPath, ['--test', ...files], { cwd, env: childEnv, stdio: 'inherit' });
  report.exitCode = typeof result.status === 'number' ? result.status : 1;
  report.durationMs = Date.now() - started;
  writeReport(reportPath, report);
  return report;
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(RUNNER_PATH)) {
  try {
    const options = parseArgs(process.argv.slice(2));
    const report = runTests(options);
    process.exit(report.exitCode === 0 ? 0 : 1);
  } catch (error) {
    console.error(`[tests] ${error instanceof Error ? error.message : String(error)}`);
    process.exit(1);
  }
}
