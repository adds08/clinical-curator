import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const ROOT = resolve(import.meta.dirname, '..');
const report = JSON.parse(readFileSync(resolve(ROOT, 'designs/f04-auth-matrix.json'), 'utf8'));

test('F04 live Medplum 5.2.19 probe passes all assertions and cleans up', () => {
  assert.equal(report.schemaVersion, 1);
  assert.equal(report.kind, 'medplum-capability-matrix');
  assert.equal(report.medplumVersion, '5.2.19');
  assert.equal(report.ok, true, JSON.stringify(report.assertions.filter((a) => !a.ok)));
  assert.ok(report.assertions.length >= 25, `expected >=25 assertions, got ${report.assertions.length}`);
  assert.ok(report.assertions.every((a) => a.ok), 'assertion failed');
  assert.equal(report.cleanup.ok, true, 'cleanup failed');
  assert.equal(report.cleanup.remainingContainers.length, 0);
  assert.equal(report.cleanup.remainingVolumes.length, 0);
  assert.ok(report.durationMs > 0);
});

test('F04 records version, three project setup, managed sign-in, preauthorize and token redemption', () => {
  const ops = report.operations.map((o) => o.operation).join('\n');
  for (const needle of [
    'client_credentials token',
    'project creation',
    'managed sign-in',
    'preauthorize',
    'patient access token redemption',
    'read intended patient with patient token',
    'SMART discovery',
  ]) {
    assert.ok(ops.includes(needle), `missing operation record: ${needle}`);
  }
  for (const operation of report.operations) {
    assert.ok(operation.actor && operation.policyRequirements && operation.result, 'operation missing actor/policy/result');
  }
  assert.equal(report.projects.hospitals.length, 2);
  assert.ok(report.projects.hospitals.every((h) => h.created && h.clientCreated));
  assert.ok(report.projects.phr.created && report.projects.phr.clientCreated);
  assert.equal(report.effectiveMembership.admin.adminFlag, true);
  assert.equal(report.effectiveMembership.admin.projectMatches, true);
  assert.equal(report.effectiveMembership.admin.active, true);
});

test('F04 proves obtained profile belongs to the intended patient and no other patient', () => {
  assert.equal(report.smartDiscovery.httpStatus, 200);
  assert.deepEqual(report.smartDiscovery.requiredScopesMissing, []);
  assert.ok(report.smartDiscovery.scopesSupported.includes('patient/*.rs'));
  assert.ok(report.smartDiscovery.capabilities.includes('launch-standalone'));
  for (const cap of ['launch-standalone', 'context-ehr-patient', 'permission-patient']) {
    assert.ok(report.smartDiscovery.capabilities.includes(cap), `missing capability ${cap}`);
  }
  assert.equal(report.preauthorize.httpStatus, 200);
  assert.equal(report.preauthorize.codeIssued, true);
  assert.equal(report.patientTokenRedemption.httpStatus, 200);
  assert.equal(report.patientTokenRedemption.accessTokenIssued, true);
  assert.equal(report.patientTokenRedemption.idTokenProfileMatchesIntendedPatient, true);
  assert.match(report.patientTokenRedemption.grantedScope, /patient\/\*\.(rs|read)/);
  const proof = report.patientProfileProof;
  assert.equal(proof.readIntendedStatus, 200);
  assert.equal(proof.returnedResourceType, 'Patient');
  assert.equal(proof.identifierMatchesIntended, true);
  assert.equal(proof.otherPatientBlocked, true);
  assert.equal(proof.idTokenProfileMatchesIntendedPatient, true);
  assert.equal(proof.searchOnlyIntendedPatient, true);
  assert.equal(proof.tokenCanReadMembership, false);
  assert.equal(report.effectivePatientMembership.readableByProjectAdmin, true);
  assert.equal(report.effectivePatientMembership.profileMatchesIntendedPatient, true);
  assert.equal(report.effectivePatientMembership.accessPolicyMatches, true);
  assert.equal(report.effectivePatientMembership.inactive, false);
  assert.equal(report.effectivePatientMembership.adminFlag, false);
  assert.equal(report.hospitalProjectIsolation.patientCreatedInA, true);
  assert.equal(report.hospitalProjectIsolation.crossProjectReadBlocked, true);
  assert.equal(report.hospitalProjectIsolation.crossProjectSearchEmpty, true);
});

test('F04 report is sanitized and gaps for F07 are recorded', () => {
  const text = JSON.stringify(report);
  for (const forbidden of ['access_token', 'id_token"', 'preAuthorizedCode"', 'client_secret', 'Synthetic-F04-', 'Synthetic-Patient-', 'Bearer ey']) {
    assert.ok(!text.includes(forbidden), `report contains sensitive field/value marker: ${forbidden}`);
  }
  const gapIds = report.gapsForF07.map((g) => g.id);
  assert.ok(gapIds.includes('smart-discovery-preauthorized-grant-not-advertised'));
  assert.ok(gapIds.includes('smart-scopes-use-rs-shorthand'));
  assert.ok(gapIds.includes('preauthorize-requires-admin-on-behalf-header'));
  for (const gap of report.gapsForF07) {
    assert.ok(gap.severity && gap.detail && gap.resolutionNeededBefore, 'gap missing severity/detail/resolution');
  }
});

test('F04 capability matrix doc exists and probe script is isolated', () => {
  const doc = readFileSync(resolve(ROOT, 'docs/architecture/medplum-capability-matrix.md'), 'utf8');
  assert.ok(doc.includes('5.2.19'));
  assert.ok(doc.includes('X-Medplum-On-Behalf-Of'));
  assert.ok(doc.includes('smart-discovery-preauthorized-grant-not-advertised'));
  const script = readFileSync(resolve(ROOT, 'tooling/f04-auth-matrix.mjs'), 'utf8');
  assert.ok(script.includes("createRunSpec"));
  assert.ok(script.includes("'postgres', 'redis', 'medplum-server'"));
  assert.ok(script.includes('cleanup(spec)'));
  assert.ok(!script.includes("project: 'clinical-curator'"));
});
