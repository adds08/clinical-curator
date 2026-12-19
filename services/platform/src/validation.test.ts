import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { operationOutcome, validateDeviceBundle } from './validation';

const NP = 'http://fhir.digitalhealth.gov.np/core/StructureDefinition/';

function bundle(observation: Record<string, unknown>) {
  return {
    resourceType: 'Bundle',
    type: 'transaction',
    entry: [
      {
        resource: observation,
        request: { method: 'POST', url: 'Observation' },
      },
    ],
  };
}

function bpObservation() {
  return {
    resourceType: 'Observation',
    meta: { profile: [`${NP}np-core-blood-pressure-observation`] },
    status: 'final',
    category: [{ coding: [{ system: 'http://terminology.hl7.org/CodeSystem/observation-category', code: 'vital-signs' }] }],
    code: { coding: [{ system: 'http://loinc.org', code: '85354-9' }] },
    subject: { reference: 'Patient/1' },
    effectiveDateTime: '2026-12-15T10:00:00+05:45',
    component: [
      { code: { coding: [{ system: 'http://loinc.org', code: '8480-6' }] }, valueQuantity: { value: 120, unit: 'mmHg', system: 'http://unitsofmeasure.org', code: 'mm[Hg]' } },
      { code: { coding: [{ system: 'http://loinc.org', code: '8462-4' }] }, valueQuantity: { value: 80, unit: 'mmHg', system: 'http://unitsofmeasure.org', code: 'mm[Hg]' } },
    ],
  };
}

describe('device vitals ingest validation', () => {
  it('accepts a valid NP Core BP transaction bundle', () => {
    assert.deepEqual(validateDeviceBundle(bundle(bpObservation())), []);
  });

  it('rejects missing NP Core profile', () => {
    const obs = bpObservation();
    delete (obs as { meta?: unknown }).meta;
    assert.match(validateDeviceBundle(bundle(obs)).join('\n'), /NP Core observation profile/);
  });

  it('rejects non-LOINC observation code', () => {
    const obs = bpObservation();
    obs.code = { coding: [{ system: 'urn:local', code: 'bp' }] };
    assert.match(validateDeviceBundle(bundle(obs)).join('\n'), /LOINC/);
  });

  it('rejects malformed BP components', () => {
    const obs = bpObservation();
    obs.component = obs.component.slice(0, 1);
    assert.match(validateDeviceBundle(bundle(obs)).join('\n'), /systolic \(8480-6\) and diastolic \(8462-4\)/);
  });

  it('rejects non-UCUM quantities', () => {
    const obs = bpObservation();
    obs.component[0].valueQuantity.system = 'http://example.org';
    assert.match(validateDeviceBundle(bundle(obs)).join('\n'), /UCUM/);
  });

  it('rejects unexpected resource types', () => {
    const b = bundle(bpObservation());
    b.entry.push({ resource: { resourceType: 'Patient' }, request: { method: 'POST', url: 'Patient' } } as never);
    assert.match(validateDeviceBundle(b).join('\n'), /only Observation, Device and Provenance/);
  });

  it('returns FHIR OperationOutcome', () => {
    const out = operationOutcome(['bad']);
    assert.equal(out.resourceType, 'OperationOutcome');
    assert.equal(out.issue[0].severity, 'error');
  });
});
