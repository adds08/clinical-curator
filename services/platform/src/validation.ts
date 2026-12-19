/** NP Core IG v1.0.0 device/vitals ingest validation. No PHI is logged here. */
export const NP_CORE = 'http://fhir.digitalhealth.gov.np/core';
export const NP_CORE_PROFILE_PREFIX = `${NP_CORE}/StructureDefinition/`;

const ALLOWED_NP_OBSERVATION_PROFILES = new Set([
  'np-core-observation',
  'np-core-heart-rate-observation',
  'np-core-blood-pressure-observation',
  'np-core-body-temperature-observation',
  'np-core-oxygen-saturation-observation',
  'np-core-body-weight-observation',
  'np-core-body-height-observation',
  'np-core-vital-signs-panel',
  'np-core-lab-result-observation',
  'np-core-lab-panel-observation',
]);

type Json = Record<string, any>;

function isNpObservationProfile(profile: unknown): boolean {
  if (typeof profile !== 'string' || !profile.startsWith(NP_CORE_PROFILE_PREFIX)) return false;
  const name = profile.slice(NP_CORE_PROFILE_PREFIX.length);
  return ALLOWED_NP_OBSERVATION_PROFILES.has(name);
}

function hasLoinc(code: unknown): boolean {
  return Array.isArray((code as Json)?.coding) && (code as Json).coding.some((c: Json) => c?.system === 'http://loinc.org' && typeof c.code === 'string' && c.code.length > 0);
}

function hasEffective(obs: Json): boolean {
  return Boolean(obs.effectiveDateTime || obs.effectivePeriod?.start || obs.effectiveInstant);
}

/**
 * Validate a device-ingest FHIR Bundle before it is forwarded to Medplum.
 * Returns a list of human-readable errors (empty = valid).
 */
export function validateDeviceBundle(bundle: unknown): string[] {
  const errors: string[] = [];
  if (!bundle || typeof bundle !== 'object') return ['Body must be a FHIR Bundle'];
  const b = bundle as Json;
  if (b.resourceType !== 'Bundle') errors.push('resourceType must be Bundle');
  if (b.type !== 'transaction' && b.type !== 'collection') errors.push('Bundle.type must be transaction or collection');
  const entries: Json[] = Array.isArray(b.entry) ? b.entry : [];
  if (entries.length === 0) errors.push('Bundle.entry must contain at least one Observation');
  let observationCount = 0;

  for (const [index, entry] of entries.entries()) {
    const resource = entry?.resource as Json | undefined;
    const label = `entry[${index}]${resource?.resourceType ? ` ${resource.resourceType}` : ''}`;
    if (!resource?.resourceType) {
      errors.push(`${label}: missing resource.resourceType`);
      continue;
    }
    if (b.type === 'transaction' && !entry.request?.method) {
      errors.push(`${label}: transaction entry requires request.method`);
    }
    if (resource.resourceType === 'Provenance' || resource.resourceType === 'Device') continue;
    if (resource.resourceType !== 'Observation') {
      errors.push(`${label}: only Observation, Device and Provenance are accepted by device ingest`);
      continue;
    }
    observationCount += 1;

    const profiles: unknown[] = Array.isArray(resource.meta?.profile) ? resource.meta.profile : [];
    if (!profiles.some(isNpObservationProfile)) {
      errors.push(`${label}: Observation must carry an NP Core observation profile in meta.profile`);
    }
    if (!['final', 'amended', 'corrected', 'preliminary'].includes(resource.status)) {
      errors.push(`${label}: Observation.status must be final/amended/corrected/preliminary`);
    }
    if (!hasLoinc(resource.code)) errors.push(`${label}: Observation.code must include a LOINC coding`);
    if (!resource.subject?.reference) errors.push(`${label}: Observation.subject.reference is required`);
    if (!hasEffective(resource)) errors.push(`${label}: Observation requires effectiveDateTime/effectivePeriod/effectiveInstant`);
    if (!Array.isArray(resource.category) || resource.category.length === 0) {
      errors.push(`${label}: Observation.category is required`);
    }
    if (!resource.valueQuantity && !resource.valueCodeableConcept && !resource.valueString && !Array.isArray(resource.component) && !Array.isArray(resource.hasMember)) {
      errors.push(`${label}: Observation requires a value, component or hasMember`);
    }
    if (resource.valueQuantity) {
      const q = resource.valueQuantity;
      if (typeof q.value !== 'number' || !q.unit || q.system !== 'http://unitsofmeasure.org' || !q.code) {
        errors.push(`${label}: valueQuantity must carry value, unit, UCUM system and code`);
      }
    }
    for (const [ci, comp] of (resource.component ?? []).entries()) {
      if (!hasLoinc(comp?.code)) errors.push(`${label}: component[${ci}] must include a LOINC coding`);
      const q = comp?.valueQuantity;
      if (q && (q.system !== 'http://unitsofmeasure.org' || !q.code || typeof q.value !== 'number')) {
        errors.push(`${label}: component[${ci}] valueQuantity must use UCUM with value/code`);
      }
    }
    if (profiles.some((p) => typeof p === 'string' && p.endsWith('/np-core-blood-pressure-observation'))) {
      const codes = (resource.component ?? []).map((c: Json) => c?.code?.coding?.find((x: Json) => x?.system === 'http://loinc.org')?.code);
      if (!codes.includes('8480-6') || !codes.includes('8462-4')) {
        errors.push(`${label}: NPCoreBloodPressureObservation requires systolic (8480-6) and diastolic (8462-4) components`);
      }
    }
  }
  if (observationCount === 0) errors.push('Bundle must include at least one Observation');
  return errors;
}

export function operationOutcome(errors: string[]): Json {
  return {
    resourceType: 'OperationOutcome',
    issue: errors.map((text) => ({ severity: 'error', code: 'invalid', diagnostics: text })),
  };
}

export function tenantFromHost(host: string | undefined): string | undefined {
  if (!host) return undefined;
  const bare = host.split(':')[0].toLowerCase();
  if (!bare || bare === 'localhost' || /^\d+\.\d+\.\d+\.\d+$/.test(bare)) return undefined;
  const parts = bare.split('.');
  if (parts.length >= 3) return parts[0];
  return undefined;
}
