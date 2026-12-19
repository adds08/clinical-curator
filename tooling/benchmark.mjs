// Repeatable local tooling benchmark with a versioned report.
// This is not a substitute for the stack workload gates in docs/production-budget.md;
// it provides a fast, deterministic regression signal for pure shared logic.
// Usage: node tooling/benchmark.mjs [--iterations 200] [--out tooling/reports/benchmark.json]
import { createRequire } from 'node:module';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { cpus, platform, release, totalmem } from 'node:os';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { parsePlan, queue } from './plan-next.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const requireFromPlatform = createRequire(resolve(ROOT, 'services/platform/package.json'));

function arg(name, fallback) {
  const index = process.argv.indexOf(`--${name}`);
  return index >= 0 && process.argv[index + 1] ? process.argv[index + 1] : fallback;
}

function stats(samples) {
  const sorted = [...samples].sort((a, b) => a - b);
  const pick = (p) => sorted[Math.min(sorted.length - 1, Math.max(0, Math.ceil(p * sorted.length) - 1))];
  const sum = sorted.reduce((total, value) => total + value, 0);
  return {
    minMs: Number(sorted[0].toFixed(4)),
    meanMs: Number((sum / sorted.length).toFixed(4)),
    p50Ms: Number(pick(0.5).toFixed(4)),
    p95Ms: Number(pick(0.95).toFixed(4)),
    p99Ms: Number(pick(0.99).toFixed(4)),
    maxMs: Number(sorted[sorted.length - 1].toFixed(4)),
  };
}

function measure(iterations, work) {
  for (let i = 0; i < Math.min(20, iterations); i += 1) work();
  const samples = [];
  for (let i = 0; i < iterations; i += 1) {
    const started = process.hrtime.bigint();
    work();
    samples.push(Number(process.hrtime.bigint() - started) / 1e6);
  }
  return stats(samples);
}

function main() {
  const iterations = Number(arg('iterations', '200'));
  const outPath = resolve(arg('out', resolve(ROOT, 'tooling/reports/benchmark.json')));
  if (!Number.isInteger(iterations) || iterations < 1) throw new Error('--iterations must be a positive integer');

  const backlog = readFileSync(resolve(ROOT, 'docs/implementation-backlog.md'), 'utf8');
  const journal = readFileSync(resolve(ROOT, 'docs/implementation-journal.md'), 'utf8');

  const validation = requireFromPlatform(resolve(ROOT, 'services/platform/dist/validation.js'));
  const interop = requireFromPlatform(resolve(ROOT, 'services/platform/dist/interop.js'));

  const validBundle = {
    resourceType: 'Bundle',
    type: 'transaction',
    entry: [
      {
        resource: {
          resourceType: 'Observation',
          status: 'final',
          meta: { profile: ['http://fhir.digitalhealth.gov.np/core/StructureDefinition/np-core-blood-pressure-observation'] },
          category: [{ coding: [{ system: 'http://terminology.hl7.org/CodeSystem/observation-category', code: 'vital-signs' }] }],
          code: { coding: [{ system: 'http://loinc.org', code: '85354-9', display: 'Blood pressure panel' }] },
          subject: { reference: 'Patient/synthetic-benchmark' },
          effectiveDateTime: '2026-01-01T00:00:00+05:45',
          component: [
            {
              code: { coding: [{ system: 'http://loinc.org', code: '8480-6' }] },
              valueQuantity: { value: 120, unit: 'mmHg', system: 'http://unitsofmeasure.org', code: 'mm[Hg]' },
            },
            {
              code: { coding: [{ system: 'http://loinc.org', code: '8462-4' }] },
              valueQuantity: { value: 80, unit: 'mmHg', system: 'http://unitsofmeasure.org', code: 'mm[Hg]' },
            },
          ],
        },
        request: { method: 'POST', url: 'Observation' },
      },
    ],
  };

  const externalObservation = {
    resourceType: 'Observation',
    status: 'final',
    code: { coding: [{ system: 'http://loinc.org', code: '8867-4', display: 'Heart rate' }] },
    effectiveDateTime: '2026-01-01T00:00:00+05:45',
    valueQuantity: { value: 72, unit: '/min', system: 'http://unitsofmeasure.org', code: '/min' },
  };

  const workloads = {
    planQueueParse: measure(iterations, () => queue(parsePlan(backlog, journal))),
    deviceBundleValidation: measure(iterations, () => validation.validateDeviceBundle(validBundle)),
    externalObservationMapping: measure(iterations, () => interop.mapExternalObservation(externalObservation, 'Patient/synthetic-benchmark', 'https://synthetic.invalid')),
  };

  for (const [name, result] of Object.entries(workloads)) {
    if (name === 'deviceBundleValidation' && validation.validateDeviceBundle(validBundle).length !== 0) {
      throw new Error('Benchmark fixture is no longer valid');
    }
    if (name === 'externalObservationMapping' && !interop.mapExternalObservation(externalObservation, 'Patient/synthetic-benchmark', 'https://synthetic.invalid')) {
      throw new Error('Benchmark observation mapping regressed');
    }
    if (!result || !Number.isFinite(result.p95Ms)) throw new Error(`Benchmark failed: ${name}`);
  }

  const report = {
    schemaVersion: 1,
    kind: 'tooling-benchmark',
    generatedAt: new Date().toISOString(),
    runner: {
      os: `${platform()} ${release()}`,
      cpuModel: cpus()[0]?.model ?? 'unknown',
      cpuCount: cpus().length,
      totalMemBytes: totalmem(),
      node: process.version,
    },
    parameters: { iterations, warmupIterations: Math.min(20, iterations) },
    units: 'milliseconds per single operation',
    workloads,
    ok: true,
  };
  mkdirSync(dirname(outPath), { recursive: true });
  writeFileSync(outPath, `${JSON.stringify(report, null, 2)}\n`, 'utf8');
  console.log(JSON.stringify({ ok: report.ok, iterations, workloads, report: outPath }, null, 2));
}

try {
  main();
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
}
