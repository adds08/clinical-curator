const test = require('node:test');
const assert = require('node:assert/strict');
const { existsSync, readFileSync, readdirSync } = require('node:fs');
const path = require('node:path');

const SETUP_ROOT = path.resolve(__dirname, '..');
const MEDPLUM_ROOT = path.resolve(SETUP_ROOT, '..');

test('bot manifest maps every bot to an existing source and compiled handler', () => {
  const manifest = JSON.parse(readFileSync(path.join(MEDPLUM_ROOT, 'medplum.config.json'), 'utf8'));
  const bots = manifest.bots ?? [];
  assert.ok(bots.length >= 9, 'expected all deployed bots in medplum.config.json');
  const ids = new Set();
  for (const bot of bots) {
    assert.ok(bot.id && !ids.has(bot.id), `duplicate or missing bot id: ${bot.id}`);
    ids.add(bot.id);
    const source = path.join(MEDPLUM_ROOT, bot.source);
    const compiled = path.join(SETUP_ROOT, bot.dist);
    assert.ok(existsSync(source), `source missing for ${bot.id}: ${bot.source}`);
    assert.ok(existsSync(compiled), `compiled output missing for ${bot.id}: ${bot.dist}`);
    const code = readFileSync(compiled, 'utf8');
    assert.match(code, /exports\.handler\s*=/, `${bot.id} compiled output lacks exports.handler`);
  }
});

test('seed fixtures load as transaction bundles and pass the offline NP Core check', () => {
  const seedDir = path.join(MEDPLUM_ROOT, 'seed');
  const files = readdirSync(seedDir).filter((name) => name.endsWith('.json')).sort();
  assert.ok(files.length >= 4, 'expected seed bundle files');
  let entries = 0;
  for (const file of files) {
    const bundle = JSON.parse(readFileSync(path.join(seedDir, file), 'utf8'));
    assert.equal(bundle.resourceType, 'Bundle', `${file} is not a Bundle`);
    if (bundle.type !== undefined) assert.equal(bundle.type, 'transaction', `${file} has an unexpected bundle type`);
    assert.ok(Array.isArray(bundle.entry) && bundle.entry.length > 0, `${file} has no entries`);
    for (const entry of bundle.entry) {
      assert.ok(entry.resource?.resourceType, `${file} has an entry without resourceType`);
      entries += 1;
    }
  }
  assert.ok(entries >= 150, `expected seeded resources, found ${entries}`);

  const checker = require(path.join(SETUP_ROOT, 'dist', 'np-core-check.js'));
  const result = checker.checkNpCoreSeeds();
  assert.deepEqual(result.errors, []);
  assert.ok(result.checked >= 150, `expected >=150 checked resources, got ${result.checked}`);
  assert.ok(result.profiled >= 100, `expected >=100 NP Core profile claims, got ${result.profiled}`);
});

test('official NP Core IG artifacts are present and pinned to 1.0.0', () => {
  const profileDir = path.join(MEDPLUM_ROOT, 'profiles', 'np-core');
  const pkg = JSON.parse(readFileSync(path.join(profileDir, 'package.json'), 'utf8'));
  assert.match(pkg.name, /^np\.core(?:\.r4)?$/);
  assert.equal(pkg.version, '1.0.0');
  assert.equal(pkg.canonical, 'http://fhir.digitalhealth.gov.np/core');
  assert.ok(existsSync(path.join(profileDir, '.index.json')));
  const structureDefs = readdirSync(profileDir).filter((name) => name.startsWith('StructureDefinition-') && name.endsWith('.json'));
  assert.ok(structureDefs.length >= 50, `expected official StructureDefinitions, found ${structureDefs.length}`);
  for (const required of ['np-core-patient', 'np-core-practitioner', 'np-core-encounter', 'np-core-observation', 'np-core-lab-report']) {
    assert.ok(
      existsSync(path.join(profileDir, `StructureDefinition-${required}.json`)),
      `missing official artifact StructureDefinition-${required}.json`,
    );
  }
});
