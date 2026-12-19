import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { RUNNER_PATH, discoverTestFiles } from './run-tests.mjs';

function makeTempProject() {
  return mkdtempSync(join(tmpdir(), 'cc-runner-test-'));
}

test('new test files are discovered automatically and ignored folders are skipped', () => {
  const dir = makeTempProject();
  try {
    mkdirSync(join(dir, 'nested'), { recursive: true });
    mkdirSync(join(dir, 'node_modules'), { recursive: true });
    writeFileSync(join(dir, 'a.test.mjs'), '// test\n');
    writeFileSync(join(dir, 'nested', 'b.test.cjs'), '// test\n');
    writeFileSync(join(dir, 'node_modules', 'ignored.test.js'), '// ignored\n');
    writeFileSync(join(dir, 'helper.js'), '// not a test\n');
    const found = discoverTestFiles([dir]).map((p) => p.replace(/\\/g, '/'));
    assert.equal(found.length, 2);
    assert.ok(found.some((p) => p.endsWith('/a.test.mjs')));
    assert.ok(found.some((p) => p.endsWith('/nested/b.test.cjs')));
    assert.ok(!found.some((p) => p.includes('node_modules')));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('runner passes a new passing fixture and fails on a temporary failing fixture', () => {
  const dir = makeTempProject();
  try {
    const reportPath = join(dir, 'report.json');
    writeFileSync(
      join(dir, 'sample.test.mjs'),
      "import test from 'node:test'; import assert from 'node:assert/strict'; test('passes', () => assert.equal(1 + 1, 2));\n",
    );
    const pass = spawnSync(process.execPath, [RUNNER_PATH, dir, '--label', 'fixture-pass', '--report', reportPath], {
      encoding: 'utf8',
    });
    assert.equal(pass.status, 0, pass.stderr);
    const passReport = JSON.parse(readFileSync(reportPath, 'utf8'));
    assert.equal(passReport.schemaVersion, 1);
    assert.equal(passReport.kind, 'test-run');
    assert.equal(passReport.fileCount, 1);
    assert.equal(passReport.exitCode, 0);
    assert.equal(passReport.files.length, 1);
    assert.ok(passReport.files[0].endsWith('sample.test.mjs'));

    writeFileSync(join(dir, 'failing.test.mjs'), "import test from 'node:test'; import assert from 'node:assert/strict'; test('fails', () => assert.equal(1, 2));\n");
    const fail = spawnSync(process.execPath, [RUNNER_PATH, dir, '--label', 'fixture-fail', '--report', reportPath], {
      encoding: 'utf8',
    });
    assert.notEqual(fail.status, 0);
    const failReport = JSON.parse(readFileSync(reportPath, 'utf8'));
    assert.equal(failReport.fileCount, 2);
    assert.notEqual(failReport.exitCode, 0);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
