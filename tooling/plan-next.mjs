// Read-only. Run with Node from any working directory.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export function parsePlan(markdown, journal) {
  const tasks = new Map();
  for (const line of markdown.split(/\r?\n/)) {
    if (!line.startsWith('|') || /^\| (ID |---)/.test(line) || line.startsWith('|---')) continue;
    const cells = line.split('|').slice(1, -1).map(s => s.trim());
    const [id, needs, title, work, accept, state, evidence] = cells;
    if (cells.length !== 7 || cells.some(c => !c) || !/^[A-Z]\d\d$/.test(id) || tasks.has(id))
      throw Error('Invalid or duplicate row ' + line);
    if (!['TODO','ACTIVE','BLOCKED','DONE'].includes(state)) throw Error('Unknown state ' + id);
    if (state !== 'TODO') {
      if (!new RegExp('^' + id + '-[1-9]\\d*$').test(evidence)) throw Error('Missing evidence ID ' + id);
      const entries = journal.split(/^## /m).filter(s => s.split(/\s/)[0] === evidence);
      if (entries.length !== 1 || !entries[0].split(/\r?\n/).slice(1).join('').trim())
        throw Error('Missing or duplicate journal entry ' + evidence);
    }
    tasks.set(id, {id, deps: needs === '-' ? [] : needs.split(/\s+/), title, work, accept, state, evidence});
  }
  if (!tasks.size) throw Error('Empty backlog');
  const checked = new Set(), path = new Set();
  function visit(id) {
    if (checked.has(id)) return;
    if (path.has(id)) throw Error('Cycle at ' + id);
    const t = tasks.get(id);
    if (!t) throw Error('Missing dependency ' + id);
    path.add(id);
    for (const d of t.deps) visit(d);
    path.delete(id);
    checked.add(id);
    t.ready = t.deps.every(d => tasks.get(d).state === 'DONE');
    if (!t.ready && ['ACTIVE','DONE'].includes(t.state)) throw Error('Unfinished dependency for ' + id);
  }
  for (const id of tasks.keys()) visit(id);
  const list = [...tasks.values()];
  if (list.filter(t => t.state === 'ACTIVE').length > 1) throw Error('Keep one ACTIVE task');
  return list;
}

export function queue(list) {
  return ['ACTIVE','TODO'].flatMap(s => list.filter(t => t.ready && t.state === s && !t.id.startsWith('R')));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const read = name => readFileSync(new URL('../docs/' + name + '.md', import.meta.url), 'utf8');
  const list = parsePlan(read('implementation-backlog'), read('implementation-journal'));
  const local = list.filter(t => !t.id.startsWith('R'));
  const remaining = local.filter(t => t.state !== 'DONE');
  const ready = queue(list);
  const ids = items => items.map(t => t.id).join(' ') || 'none';
  console.log('Local done', local.length - remaining.length, 'of', local.length);
  console.log('Blocked', ids(list.filter(t => t.state === 'BLOCKED')));
  console.log('External pending', ids(list.filter(t => t.id.startsWith('R') && t.state !== 'DONE')));
  console.log('Available in order', ids(ready));
  const next = ready[0];
  if (next) console.log(next.id, next.title, '\n' + next.work, '\nAcceptance:', next.accept);
  else if (remaining.length) console.log('Review blocked entries and their dependencies. Local work remains.');
  else console.log('Local queue complete. Review external evidence separately. No deployment authorized.');
}
