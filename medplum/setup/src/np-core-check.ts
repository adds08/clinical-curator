import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';

function readdirSafe(dir: string): string[] | null {
  try {
    return readdirSync(dir);
  } catch {
    return null;
  }
}

const SEED_DIR = readdirSafe(path.join(__dirname, '..', 'seed'))
  ? path.join(__dirname, '..', 'seed')
  : path.join(__dirname, '..', '..', 'seed');
const PROFILE_DIR = readdirSafe(path.join(__dirname, '..', 'profiles', 'np-core'))
  ? path.join(__dirname, '..', 'profiles', 'np-core')
  : path.join(__dirname, '..', '..', 'profiles', 'np-core');
const NP = 'http://fhir.digitalhealth.gov.np/core';
const PROFILE_PREFIX = `${NP}/StructureDefinition/`;

const COUNCIL_SYSTEMS = new Set([
  'http://nmc.org.np',
  'http://nnc.org.np',
  'http://namc.org.np',
  'http://nhpc.org.np',
  'http://nepalpharmacycouncil.org.np',
  'http://nhwr.digitalhealth.gov.np',
]);

const FACILITY_TYPE_SYSTEMS = new Set([
  'http://terminology.hl7.org/CodeSystem/organization-type',
  `${NP}/CodeSystem/facility-authority`,
  `${NP}/CodeSystem/facility-authority-level`,
  `${NP}/CodeSystem/facility-ownership`,
  `${NP}/CodeSystem/health-facility-type`,
]);

type Json = Record<string, any>;

function loadSeedResources(): Json[] {
  const files = readdirSync(SEED_DIR).filter((f) => f.endsWith('.json')).sort();
  const out: Json[] = [];
  for (const file of files) {
    const bundle = JSON.parse(readFileSync(path.join(SEED_DIR, file), 'utf8')) as Json;
    for (const entry of bundle.entry ?? []) if (entry?.resource) out.push(entry.resource as Json);
  }
  return out;
}

function loadProfileUrls(): Set<string> {
  const urls = new Set<string>();
  for (const file of readdirSync(PROFILE_DIR).filter((f) => f.startsWith('StructureDefinition-') && f.endsWith('.json'))) {
    const sd = JSON.parse(readFileSync(path.join(PROFILE_DIR, file), 'utf8')) as Json;
    if (sd.url) urls.add(sd.url as string);
  }
  return urls;
}

function hasProfile(r: Json, name: string): boolean {
  return (r.meta?.profile ?? []).includes(`${PROFILE_PREFIX}${name}`);
}

function profileNames(r: Json): string[] {
  return (r.meta?.profile ?? []).filter((p: string) => p.startsWith(PROFILE_PREFIX)).map((p: string) => p.slice(PROFILE_PREFIX.length));
}

function hasAddressCountry(r: Json): boolean[] {
  const errors: boolean[] = [];
  for (const address of r.address ?? []) {
    if (address?.country !== 'NP') errors.push(false);
  }
  return errors;
}

/** Lightweight offline check of the seed bundles against key NP Core IG v1.0.0 rules. */
export function checkNpCoreSeeds(): { checked: number; profiled: number; errors: string[] } {
  const resources = loadSeedResources();
  const profileUrls = loadProfileUrls();
  const errors: string[] = [];
  let profiled = 0;

  for (const r of resources) {
    const label = `${r.resourceType}/${r.identifier?.[0]?.value ?? r.id ?? r.name ?? '?'}`;
    const profiles: string[] = r.meta?.profile ?? [];
    for (const p of profiles) {
      if (!profileUrls.has(p)) errors.push(`${label}: unknown profile ${p}`);
      else profiled += 1;
    }
    for (const ok of hasAddressCountry(r)) {
      if (!ok) errors.push(`${label}: address.country must be NP (NP Core Address requires country)`);
    }

    switch (r.resourceType) {
      case 'Patient': {
        if (!hasProfile(r, 'np-core-patient')) errors.push(`${label}: missing np-core-patient profile`);
        const healthId = (r.identifier ?? []).find(
          (i: Json) => i.system === `${NP}/NamingSystem/nepal-health-id`,
        );
        if (!healthId?.value) errors.push(`${label}: missing mandatory Nepal Health ID identifier`);
        if (!Array.isArray(r.name) || r.name.length === 0) errors.push(`${label}: name 1..* required`);
        for (const name of r.name ?? []) {
          if (!name.family && !name.given) errors.push(`${label}: name needs family or given (np-pat-1)`);
        }
        break;
      }
      case 'Practitioner': {
        if (!hasProfile(r, 'np-core-practitioner')) errors.push(`${label}: missing np-core-practitioner profile`);
        const council = (r.identifier ?? []).find((i: Json) => COUNCIL_SYSTEMS.has(i.system));
        if (!council?.value) errors.push(`${label}: needs a council/NHWR identifier (np-prac-1)`);
        if (!Array.isArray(r.name) || r.name.length === 0) errors.push(`${label}: name required`);
        break;
      }
      case 'PractitionerRole':
        if (!hasProfile(r, 'np-core-practitionerrole')) errors.push(`${label}: missing np-core-practitionerrole profile`);
        if (!r.practitioner?.reference) errors.push(`${label}: practitioner 1..1 required`);
        break;
      case 'Organization': {
        if (hasProfile(r, 'np-core-health-facility')) {
          const nhfr = (r.identifier ?? []).find((i: Json) => i.system === 'http://nhfr.digitalhealth.gov.np');
          if (!nhfr?.value) errors.push(`${label}: NPCoreHealthFacility requires NHFR identifier`);
          const typeSystems = new Set((r.type ?? []).flatMap((t: Json) => (t.coding ?? []).map((c: Json) => c.system)));
          for (const sys of FACILITY_TYPE_SYSTEMS) {
            if (!typeSystems.has(sys)) errors.push(`${label}: missing required type slice from ${sys}`);
          }
          if ((r.type ?? []).length < 5) errors.push(`${label}: Organization.type 5..* required for health facility`);
        } else if (hasProfile(r, 'np-core-organization')) {
          // base organization profile: name required, address country checked above
        } else {
          errors.push(`${label}: Organization needs NP Core profile`);
        }
        if (!r.name) errors.push(`${label}: Organization.name required`);
        break;
      }
      case 'Location':
        if (!hasProfile(r, 'np-core-location')) errors.push(`${label}: missing np-core-location profile`);
        if (!r.name) errors.push(`${label}: Location.name required`);
        break;
      case 'HealthcareService':
        if (!hasProfile(r, 'np-core-healthcareservice')) errors.push(`${label}: missing np-core-healthcareservice profile`);
        if (!r.name) errors.push(`${label}: HealthcareService.name required`);
        break;
      case 'Encounter': {
        if (!hasProfile(r, 'np-core-encounter')) errors.push(`${label}: missing np-core-encounter profile`);
        const namespaced = (r.identifier ?? []).some(
          (i: Json) => typeof i.system === 'string' && i.system.startsWith('http://nhfr.digitalhealth.gov.np/') && i.system !== 'http://nhfr.digitalhealth.gov.np/',
        );
        if (!namespaced) errors.push(`${label}: needs identifier under http://nhfr.digitalhealth.gov.np/{nhfrCode} (np-enc-1)`);
        if (!r.subject?.reference) errors.push(`${label}: subject required`);
        break;
      }
      case 'Condition': {
        if (!hasProfile(r, 'np-core-condition')) errors.push(`${label}: missing np-core-condition profile`);
        const coding = r.code?.coding?.[0];
        if (!coding || coding.system !== 'http://id.who.int/icd/release/11/mms' || !coding.code) {
          errors.push(`${label}: Condition.code must be bound to ICD-11`);
        }
        break;
      }
      case 'Observation': {
        const name = profileNames(r).find((p) => p.endsWith('-observation') && p.startsWith('np-core-'));
        if (!name) errors.push(`${label}: Observation needs an NP Core observation profile`);
        if (!r.category?.length) errors.push(`${label}: category required`);
        if (!r.code?.coding?.[0]?.code) errors.push(`${label}: code required`);
        if (hasProfile(r, 'np-core-blood-pressure-observation')) {
          const comp = (r.component ?? []).map((c: Json) => c.code?.coding?.[0]?.code);
          if (!comp.includes('8480-6') || !comp.includes('8462-4')) errors.push(`${label}: BP needs systolic/diastolic components`);
        }
        if (hasProfile(r, 'np-core-heart-rate-observation') && r.code?.coding?.[0]?.code !== '8867-4') {
          errors.push(`${label}: Heart rate profile requires LOINC 8867-4`);
        }
        if (hasProfile(r, 'np-core-lab-result-observation')) {
          const labCat = (r.category ?? []).some((c: Json) => (c.coding ?? []).some((x: Json) => x.code === 'laboratory'));
          if (!labCat) errors.push(`${label}: lab result needs laboratory category`);
        }
        break;
      }
      case 'DiagnosticReport': {
        if (hasProfile(r, 'np-core-lab-report')) {
          const lab = (r.category ?? []).some((c: Json) => (c.coding ?? []).some((x: Json) => x.code === 'LAB'));
          if (!lab) errors.push(`${label}: LabReport needs category LAB`);
          for (const field of ['subject', 'encounter', 'issued', 'performer']) {
            if (!r[field]) errors.push(`${label}: LabReport requires ${field}`);
          }
          if (!r.result?.length) errors.push(`${label}: LabReport requires result 1..*`);
        }
        if (hasProfile(r, 'np-core-radiology-report')) {
          const rad = (r.category ?? []).some((c: Json) => (c.coding ?? []).some((x: Json) => x.code === 'RAD'));
          if (!rad) errors.push(`${label}: RadiologyReport needs category RAD`);
          for (const field of ['subject', 'encounter', 'issued', 'performer']) {
            if (!r[field]) errors.push(`${label}: RadiologyReport requires ${field}`);
          }
        }
        break;
      }
      case 'Immunization': {
        if (!hasProfile(r, 'np-core-immunization')) errors.push(`${label}: missing np-core-immunization profile`);
        if (!r.vaccineCode?.coding?.some((c: Json) => c.system === 'http://snomed.info/sct')) {
          errors.push(`${label}: vaccineCode should use SNOMED CT (NPCoreVaccineVS)`);
        }
        if (!r.patient?.reference) errors.push(`${label}: patient required`);
        break;
      }
      case 'MedicationRequest': {
        if (!hasProfile(r, 'np-core-medicationrequest')) errors.push(`${label}: missing np-core-medicationrequest profile`);
        if (!r.medicationCodeableConcept && !r.medicationReference) errors.push(`${label}: medication[x] required`);
        break;
      }
      case 'ServiceRequest':
        if (!hasProfile(r, 'np-core-servicerequest')) errors.push(`${label}: missing np-core-servicerequest profile`);
        if (!r.subject?.reference) errors.push(`${label}: subject required`);
        break;
      case 'AllergyIntolerance':
        if (!hasProfile(r, 'np-core-allergyintolerance')) errors.push(`${label}: missing np-core-allergyintolerance profile`);
        if (!r.patient?.reference) errors.push(`${label}: patient required`);
        break;
      default:
        break;
    }
  }

  return { checked: resources.length, profiled, errors };
}

if (require.main === module) {
  const result = checkNpCoreSeeds();
  if (result.errors.length > 0) {
    for (const error of result.errors) console.error(`NP Core check: ${error}`);
    process.exit(1);
  }
  console.log(`NP Core check passed: ${result.checked} seed resources, ${result.profiled} profile claims`);
}
