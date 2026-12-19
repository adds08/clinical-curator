import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {compareDeclarations} from './audit-np-core.mjs';

const guide = JSON.parse(readFileSync(new URL('../medplum/profiles/np-core/CapabilityStatement-np-core-server-capabilitystatement.json', import.meta.url),'utf8'));
const mock = () => ({...structuredClone(guide), kind:'instance', instantiates:[guide.url+'|1.0.0']});

test('a requirements document cannot pass as the deployed endpoint', () => {
  assert.throws(()=>compareDeclarations(guide), /instance/);
});
test('even a full declaration match still requires behavior testing', () => {
  const report=compareDeclarations(mock());
  assert.equal(report.result,'DECLARATIONS_MATCH_REVIEW_BEHAVIOR');
  assert.deepEqual(report.profiles,{matched:35,total:35});
  assert.deepEqual(report.requiredSearch,{matched:50,total:50});
});
test('an undeclared actor, wrong version or omitted profile each fail independently', () => {
  for(const mutate of [d=>d.instantiates=[],d=>d.fhirVersion='5.0.0',d=>d.rest[0].resource[0].supportedProfile=[]]){
    const d=mock();
    mutate(d);
    assert.equal(compareDeclarations(d).result,'DECLARATION_GAPS');
  }
});
test('a type mismatch is a missing search declaration and client entries cannot replace server support', () => {
  const d=mock();
  d.rest.push({...structuredClone(d.rest[0]),mode:'client'});
  const p=d.rest[0].resource.find(r=>r.type==='Patient');
  p.searchParam.find(s=>s.name==='identifier').type='string';
  p.interaction=p.interaction.filter(i=>i.code!=='read');
  const report=compareDeclarations(d);
  assert.equal(report.requiredSearch.matched,49);
  assert.deepEqual(report.rows.find(r=>r.type==='Patient').missingInteractions,['read']);
  assert.equal(report.result,'DECLARATION_GAPS');
});
test('recommended search is separately counted', () => {
  const d=mock();
  const p=d.rest[0].resource.find(r=>r.type==='Patient');
  p.searchParam=p.searchParam.filter(s=>s.name!=='family');
  const report=compareDeclarations(d);
  assert.equal(report.recommendedSearch.matched,57);
  assert.equal(report.result,'DECLARATIONS_MATCH_REVIEW_BEHAVIOR');
});
