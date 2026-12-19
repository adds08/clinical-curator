import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { ensureTrailingSlash } from './config';
import { tenantFromHost } from './validation';

describe('tenant resolution helpers', () => {
  it('resolves subdomain tenant', () => {
    assert.equal(tenantFromHost('bir.clinicalcurator.app'), 'bir');
    assert.equal(tenantFromHost('bir.clinicalcurator.app:8080'), 'bir');
  });
  it('ignores localhost and IP hosts', () => {
    assert.equal(tenantFromHost('localhost:8080'), undefined);
    assert.equal(tenantFromHost('127.0.0.1:8103'), undefined);
    assert.equal(tenantFromHost(undefined), undefined);
  });
  it('normalizes base urls', () => {
    assert.equal(ensureTrailingSlash('http://medplum-server:8103'), 'http://medplum-server:8103/');
    assert.equal(ensureTrailingSlash('http://medplum-server:8103/'), 'http://medplum-server:8103/');
  });
});
