import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { mapExternalObservation, NP_CORE } from './interop';

const LOINC = 'http://loinc.org';

describe('external FHIR observation mapping', () => {
  it('maps a LOINC heart rate into NPCoreHeartRateObservation', () => {
    const mapped = mapExternalObservation(
      {
        resourceType: 'Observation',
        status: 'final',
        code: { coding: [{ system: LOINC, code: '8867-4', display: 'Heart rate' }] },
        subject: { reference: 'Patient/external' },
        effectiveDateTime: '2026-12-15T10:00:00+05:45',
        valueQuantity: { value: 72, unit: 'bpm', code: '/min' },
      },
      'Patient/phr1',
      'https://vendor.example/fhir/R4',
    );
    assert.ok(mapped);
    assert.deepEqual(mapped.meta.profile, [`${NP_CORE}/StructureDefinition/np-core-heart-rate-observation`]);
    assert.equal(mapped.subject.reference, 'Patient/phr1');
    assert.equal(mapped.valueQuantity.system, 'http://unitsofmeasure.org');
    assert.equal(mapped.valueQuantity.code, '/min');
  });

  it('requires systolic and diastolic for blood pressure', () => {
    const base = {
      resourceType: 'Observation',
      status: 'final',
      code: { coding: [{ system: LOINC, code: '85354-9' }] },
      effectiveDateTime: '2026-12-15T10:00:00+05:45',
    };
    const bad = mapExternalObservation(
      { ...base, component: [{ code: { coding: [{ system: LOINC, code: '8480-6' }] }, valueQuantity: { value: 120, code: 'mm[Hg]' } }] },
      'Patient/phr1',
      'https://vendor.example',
    );
    assert.equal(bad, undefined);
    const good = mapExternalObservation(
      {
        ...base,
        component: [
          { code: { coding: [{ system: LOINC, code: '8480-6' }] }, valueQuantity: { value: 120, unit: 'mmHg', code: 'mm[Hg]' } },
          { code: { coding: [{ system: LOINC, code: '8462-4' }] }, valueQuantity: { value: 80, unit: 'mmHg', code: 'mm[Hg]' } },
        ],
      },
      'Patient/phr1',
      'https://vendor.example',
    );
    assert.ok(good);
    assert.equal(good.component.length, 2);
    assert.deepEqual(good.meta.profile, [`${NP_CORE}/StructureDefinition/np-core-blood-pressure-observation`]);
  });

  it('maps laboratory observations to NPCoreLabResultObservation with laboratory category', () => {
    const mapped = mapExternalObservation(
      {
        resourceType: 'Observation',
        status: 'final',
        category: [{ coding: [{ system: 'http://terminology.hl7.org/CodeSystem/observation-category', code: 'laboratory' }] }],
        code: { coding: [{ system: LOINC, code: '4548-4', display: 'HbA1c' }] },
        effectiveDateTime: '2026-12-15T10:00:00+05:45',
        valueQuantity: { value: 7.1, unit: '%', code: '%' },
      },
      'Patient/phr1',
      'https://vendor.example',
    );
    assert.ok(mapped);
    assert.deepEqual(mapped.meta.profile, [`${NP_CORE}/StructureDefinition/np-core-lab-result-observation`]);
    assert.equal(mapped.category[0].coding[0].code, 'laboratory');
  });

  it('rejects observations without LOINC or usable value', () => {
    assert.equal(
      mapExternalObservation(
        { resourceType: 'Observation', status: 'final', code: { coding: [{ system: 'urn:local', code: 'x' }] }, valueQuantity: { value: 1, code: 'kg' } },
        'Patient/phr1',
        'https://vendor.example',
      ),
      undefined,
    );
    assert.equal(
      mapExternalObservation(
        { resourceType: 'Observation', status: 'final', code: { coding: [{ system: LOINC, code: '8867-4' }] } },
        'Patient/phr1',
        'https://vendor.example',
      ),
      undefined,
    );
  });
});
