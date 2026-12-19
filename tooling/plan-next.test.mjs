import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parsePlan, queue } from './plan-next.mjs';

const source = readFileSync(new URL('../docs/implementation-backlog.md', import.meta.url), 'utf8');
const initial = source.replace(/\| (TODO|ACTIVE|DONE|BLOCKED) \| [^|]+ \|$/gm, '| TODO | - |');
const tasks = parsePlan(initial, '');
function fixture(state = {}) {
  let journal = '';
  const markdown = initial.replace(/^\| ([A-Z]\d\d) \|.*$/gm, (line, id) => {
    if (!state[id]) return line;
    journal += '## ' + id + '-1  test\nSynthetic checkpoint\n';
    return line.replace('| TODO | - |', '| ' + state[id] + ' | ' + id + '-1 |');
  });
  return parsePlan(markdown, journal);
}

test('starts with inventory and resumes active work before pending work', () => {
  assert.equal(queue(tasks)[0].id, 'F01');
  assert.equal(queue(fixture({F01:'DONE', D01:'ACTIVE'}))[0].id, 'D01');
});
test('blocked runtime work leaves independent tasks available', () => {
  const ready = queue(fixture({F01:'DONE',F02:'BLOCKED'})).map(t => t.id);
  assert.ok(ready.includes('D01') && !ready.includes('F04'));
});
test('detects cycles, unknown references and unfinished requirements', () => {
  assert.throws(() => parsePlan(initial.replace('| F01 | - |','| F01 | F02 |'), ''), /Cycle/);
  assert.throws(() => parsePlan(initial.replace('| F01 | - |','| F01 | Z99 |'), ''), /Missing dependency/);
  assert.throws(() => fixture({F02:'DONE'}), /Unfinished/);
  assert.throws(() => parsePlan(initial.replace('| TODO | - |','| DONE | F01-1 |'), ''), /journal/);
  assert.throws(() => fixture({F01:'DONE', F02:'ACTIVE', F03:'ACTIVE'}), /one ACTIVE/);
});
test('every local task can be completed in order and external gates stay manual', () => {
  const state = {};
  while (true) {
    const ready = queue(fixture(state));
    if (!ready.length) break;
    assert.ok(!ready[0].id.startsWith('R'));
    state[ready[0].id] = 'DONE';
  }
  const remaining = fixture(state).filter(t => t.state !== 'DONE');
  assert.deepEqual(remaining.map(t => t.id), tasks.filter(t => t.id.startsWith('R')).map(t => t.id));
  assert.ok(remaining.some(t => t.ready));
});
