import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  consentGrantsActor,
  decidePatientAccess,
  extractAccessiblePatientIds,
  filterPatientBundle,
  parseFhirTarget,
} from './authorization';

describe('gateway authorization helpers', () => {
  it('parses FHIR target paths', () => {
    assert.deepEqual(parseFhirTarget('Patient/abc123'), { resourceType: 'Patient', resourceId: 'abc123' });
    assert.deepEqual(parseFhirTarget('/Patient?name=x'), { resourceType: 'Patient', resourceId: undefined });
    assert.deepEqual(parseFhirTarget(''), {});
  });

  it('extracts patient ids from encounters, appointments and care teams', () => {
    const ids = extractAccessiblePatientIds([
      { resourceType: 'Encounter', subject: { reference: 'Patient/p1' } },
      { resourceType: 'Appointment', participant: [{ actor: { reference: 'Patient/p2' } }, { actor: { reference: 'Practitioner/d1' } }] },
      { resourceType: 'CareTeam', subject: { reference: 'Patient/p3' } },
    ]);
    assert.deepEqual([...ids].sort(), ['p1', 'p2', 'p3']);
  });

  it('only counts active consent when actor is grantee', () => {
    assert.equal(consentGrantsActor({ status: 'active', provision: { actor: [{ reference: 'Practitioner/d1' }] } }, 'Practitioner/d1'), true);
    assert.equal(consentGrantsActor({ status: 'inactive', provision: { actor: [{ reference: 'Practitioner/d1' }] } }, 'Practitioner/d1'), false);
    assert.equal(consentGrantsActor({ status: 'active', provision: { actor: [{ reference: 'Practitioner/other' }] } }, 'Practitioner/d1'), false);
  });

  it('denies practitioner access to patients outside care scope', () => {
    const ctx = {
      mode: 'enforce' as const,
      actor: { profileRef: 'Practitioner/d1', resourceType: 'Practitioner', isAdmin: false },
      accessiblePatientIds: new Set(['p1']),
    };
    assert.equal(decidePatientAccess({ resourceType: 'Patient', resourceId: 'p1' }, ctx).allowed, true);
    const denied = decidePatientAccess({ resourceType: 'Patient', resourceId: 'p2' }, ctx);
    assert.equal(denied.allowed, false);
    assert.equal(denied.reason, 'patient-outside-care-scope');
  });

  it('allows break-glass with emergency purpose and reason', () => {
    const ctx = {
      mode: 'enforce' as const,
      actor: { profileRef: 'Practitioner/d1', resourceType: 'Practitioner', isAdmin: false },
      accessiblePatientIds: new Set<string>(),
      purpose: 'emergency',
      breakGlassReason: 'unconscious patient in ED',
    };
    const decision = decidePatientAccess({ resourceType: 'Patient', resourceId: 'p9' }, ctx);
    assert.equal(decision.allowed, true);
    assert.equal(decision.breakGlass, true);
  });

  it('allows admin and patient-self through baseline checks', () => {
    const admin = decidePatientAccess(
      { resourceType: 'Patient', resourceId: 'p9' },
      { mode: 'enforce', actor: { profileRef: 'Practitioner/a1', resourceType: 'Practitioner', isAdmin: true } },
    );
    assert.equal(admin.allowed, true);
    const self = decidePatientAccess(
      { resourceType: 'Patient', resourceId: 'p9' },
      { mode: 'enforce', actor: { profileRef: 'Patient/p9', resourceType: 'Patient', isAdmin: false } },
    );
    assert.equal(self.allowed, true);
  });

  it('filters Patient search bundles by accessible ids', () => {
    const bundle = {
      resourceType: 'Bundle',
      type: 'searchset',
      entry: [
        { resource: { resourceType: 'Patient', id: 'p1' } },
        { resource: { resourceType: 'Patient', id: 'p2' } },
      ],
    };
    const filtered = filterPatientBundle(bundle, new Set(['p1']));
    assert.equal(filtered.entry.length, 1);
    assert.equal(filtered.entry[0].resource.id, 'p1');
  });
});
