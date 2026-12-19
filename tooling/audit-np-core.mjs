// Read-only comparison of published declarations. No records, writes or credentials.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const guide = JSON.parse(readFileSync(new URL(
  '../medplum/profiles/np-core/CapabilityStatement-np-core-server-capabilitystatement.json',
  import.meta.url
), 'utf8'));
const server = cs => (cs.rest ?? []).filter(r => r.mode === 'server').flatMap(r => r.resource ?? []);
const expected = server(guide);
const expectation = p => p.extension?.find(e => e.url ===
  'http://hl7.org/fhir/StructureDefinition/capabilitystatement-expectation')?.valueCode;
const matches = (actual, url) => actual === url || actual === url + '|' + guide.version;

export function compareDeclarations(cs) {
  if (cs?.resourceType !== 'CapabilityStatement' || !server(cs).length || cs.kind !== 'instance')
    throw Error('Expected the deployed server instance CapabilityStatement. A requirements artifact is not a runtime statement.');
  const actual = server(cs);
  const rows = expected.map(r => {
    const entries = actual.filter(a => a.type === r.type);
    const profiles = entries.flatMap(a => a.supportedProfile ?? []);
    const interactions = entries.flatMap(a => a.interaction ?? []).map(i => i.code);
    const searches = entries.flatMap(a => a.searchParam ?? []);
    const missingSearch = level => r.searchParam.filter(p => expectation(p) === level &&
      !searches.some(s => s.name === p.name && s.type === p.type)).map(p => p.name);
    return {
      type: r.type,
      listed: entries.length > 0,
      missingProfiles: r.supportedProfile.filter(url => !profiles.some(p => matches(p, url))),
      missingInteractions: r.interaction.map(i => i.code).filter(c => !interactions.includes(c)),
      missingRequiredSearch: missingSearch('SHALL'),
      missingRecommendedSearch: missingSearch('SHOULD')
    };
  });
  function count(prop, size) {
    const total = expected.reduce((n,r) => n + size(r), 0);
    return { matched: total - rows.flatMap(r => r[prop]).length, total };
  }
  const checks = {
    fhirVersion: cs.fhirVersion,
    expectedVersion: guide.fhirVersion,
    actorDeclared: (cs.instantiates ?? []).some(u => matches(u, guide.url)),
    resourceTypes: {matched: rows.filter(r => r.listed).length, total: rows.length},
    profiles: count('missingProfiles', r => r.supportedProfile.length),
    interactions: count('missingInteractions', r => r.interaction.length),
    requiredSearch: count('missingRequiredSearch', r => r.searchParam.filter(p => expectation(p) === 'SHALL').length),
    recommendedSearch: count('missingRecommendedSearch', r => r.searchParam.filter(p => expectation(p) === 'SHOULD').length)
  };
  const complete = checks.fhirVersion === guide.fhirVersion && checks.actorDeclared &&
    ['resourceTypes','profiles','interactions','requiredSearch'].every(k => checks[k].matched === checks[k].total);
  return {
    package: 'np.core#' + guide.version,
    scope: 'Server declaration comparison only. No instance validation, search behavior, authorization, Creator or Consumer testing.',
    result: complete ? 'DECLARATIONS_MATCH_REVIEW_BEHAVIOR' : 'DECLARATION_GAPS',
    ...checks, rows
  };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [file] = process.argv.slice(2).filter(arg => !arg.startsWith('--'));
  let statement;
  if (file) {
    statement = JSON.parse(readFileSync(file, 'utf8'));
  } else {
    const response = await fetch('http://127.0.0.1:8080/fhir/R4/metadata', {
      headers: { Accept: 'application/fhir+json' }, redirect: 'error', signal: AbortSignal.timeout(8000)
    });
    if (!response.ok) throw Error('Metadata unavailable (HTTP ' + response.status + ')');
    statement = await response.json();
  }
  const { rows, ...summary } = compareDeclarations(statement);
  console.log(JSON.stringify(process.argv.includes('--details') ? {...summary, rows} : summary, null, 2));
  if (summary.result === 'DECLARATION_GAPS') process.exitCode = 1;
}
