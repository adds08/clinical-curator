/** Mapping external FHIR observations into NP Core-profiled PHR observations. */
export const NP_CORE = 'http://fhir.digitalhealth.gov.np/core';
export const NP_CORE_OBSERVATION_PROFILES = new Set([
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

const PROFILE_BY_LOINC: Record<string, string> = {
  '8867-4': 'np-core-heart-rate-observation',
  '85354-9': 'np-core-blood-pressure-observation',
  '2708-6': 'np-core-oxygen-saturation-observation',
  '8310-5': 'np-core-body-temperature-observation',
  '29463-7': 'np-core-body-weight-observation',
  '8302-2': 'np-core-body-height-observation',
  '85353-1': 'np-core-vital-signs-panel',
};

const CATEGORY_SYSTEM = 'http://terminology.hl7.org/CodeSystem/observation-category';

function sanitizeQuantity(q: any): Record<string, any> | undefined {
  if (!q || typeof q.value !== 'number') return undefined;
  if (typeof q.code !== 'string' || !q.code) return undefined;
  return {
    value: q.value,
    unit: typeof q.unit === 'string' && q.unit ? q.unit : q.code,
    system: 'http://unitsofmeasure.org',
    code: q.code,
  };
}

function firstLoinc(obs: Record<string, any>): string | undefined {
  return obs.code?.coding?.find((c: any) => c?.system === 'http://loinc.org' && typeof c.code === 'string')?.code;
}

/**
 * Convert one external Observation into an NP Core-profiled Observation copy
 * owned by the PHR patient. Returns undefined when required NP Core elements
 * cannot be produced safely (the original remains in the attached bundle).
 */
export function mapExternalObservation(
  obs: Record<string, any>,
  patientRef: string,
  sourceBaseUrl: string,
): Record<string, any> | undefined {
  if (obs?.resourceType !== 'Observation') return undefined;
  const loinc = firstLoinc(obs);
  if (!loinc) return undefined;
  const externalProfileNames: string[] = (obs.meta?.profile ?? [])
    .filter((p: unknown): p is string => typeof p === 'string' && p.startsWith(`${NP_CORE}/StructureDefinition/`))
    .map((p: string) => p.slice(`${NP_CORE}/StructureDefinition/`.length));
  const matchedProfile = externalProfileNames.find((p) => NP_CORE_OBSERVATION_PROFILES.has(p));
  const isLab =
    obs.category?.some((c: any) => c?.coding?.some((x: any) => x?.code === 'laboratory')) || loinc.startsWith('2') || false;
  const profile = matchedProfile ?? PROFILE_BY_LOINC[loinc] ?? (isLab ? 'np-core-lab-result-observation' : 'np-core-observation');
  if (!NP_CORE_OBSERVATION_PROFILES.has(profile)) return undefined;

  const status = ['final', 'amended', 'corrected', 'preliminary'].includes(obs.status) ? obs.status : 'final';
  const category = profile === 'np-core-lab-result-observation'
    ? [{ coding: [{ system: CATEGORY_SYSTEM, code: 'laboratory', display: 'Laboratory' }] }]
    : [{ coding: [{ system: CATEGORY_SYSTEM, code: 'vital-signs', display: 'Vital Signs' }] }];

  const mapped: Record<string, any> = {
    resourceType: 'Observation',
    meta: {
      profile: [`${NP_CORE}/StructureDefinition/${profile}`],
      tag: [{ system: 'urn:clinical-curator:interop', code: 'imported', display: `Imported from ${sourceBaseUrl}` }],
    },
    status,
    category,
    code: { coding: obs.code.coding.filter((c: any) => typeof c?.system === 'string' && typeof c?.code === 'string'), text: obs.code.text },
    subject: { reference: patientRef },
    effectiveDateTime: obs.effectiveDateTime ?? new Date().toISOString(),
    note: [{ text: `Imported from ${sourceBaseUrl}${obs.id ? ` (Observation/${obs.id})` : ''}` }],
  };

  if (Array.isArray(obs.component) && obs.component.length > 0) {
    mapped.component = obs.component
      .map((c: any) => ({
        code: c?.code,
        valueQuantity: sanitizeQuantity(c?.valueQuantity),
      }))
      .filter((c: any) => c.valueQuantity);
    if (mapped.component.length === 0) return undefined;
    if (profile === 'np-core-blood-pressure-observation') {
      const codes = mapped.component.map((c: any) => c.code?.coding?.find((x: any) => x?.system === 'http://loinc.org')?.code);
      if (!codes.includes('8480-6') || !codes.includes('8462-4')) return undefined;
    }
  } else if (obs.valueQuantity) {
    const q = sanitizeQuantity(obs.valueQuantity);
    if (!q) return undefined;
    mapped.valueQuantity = q;
  } else if (obs.valueCodeableConcept) {
    mapped.valueCodeableConcept = obs.valueCodeableConcept;
  } else if (typeof obs.valueString === 'string') {
    mapped.valueString = obs.valueString;
  } else {
    return undefined;
  }

  return mapped;
}
