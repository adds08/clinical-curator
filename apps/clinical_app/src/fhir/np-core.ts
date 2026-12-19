import type { Address, Identifier, Organization } from '@medplum/fhirtypes';

/** Official NP Core IG v1.0.0 canonical base (MoHFS Nepal). */
export const NP_CORE = 'http://fhir.digitalhealth.gov.np/core';

export const NP_CORE_PROFILE = {
  patient: `${NP_CORE}/StructureDefinition/np-core-patient`,
  practitioner: `${NP_CORE}/StructureDefinition/np-core-practitioner`,
  practitionerRole: `${NP_CORE}/StructureDefinition/np-core-practitionerrole`,
  organization: `${NP_CORE}/StructureDefinition/np-core-organization`,
  healthFacility: `${NP_CORE}/StructureDefinition/np-core-health-facility`,
  location: `${NP_CORE}/StructureDefinition/np-core-location`,
  healthcareService: `${NP_CORE}/StructureDefinition/np-core-healthcareservice`,
  relatedPerson: `${NP_CORE}/StructureDefinition/np-core-relatedperson`,
  encounter: `${NP_CORE}/StructureDefinition/np-core-encounter`,
  condition: `${NP_CORE}/StructureDefinition/np-core-condition`,
  procedure: `${NP_CORE}/StructureDefinition/np-core-procedure`,
  observation: `${NP_CORE}/StructureDefinition/np-core-observation`,
  heartRate: `${NP_CORE}/StructureDefinition/np-core-heart-rate-observation`,
  bloodPressure: `${NP_CORE}/StructureDefinition/np-core-blood-pressure-observation`,
  bodyTemperature: `${NP_CORE}/StructureDefinition/np-core-body-temperature-observation`,
  oxygenSaturation: `${NP_CORE}/StructureDefinition/np-core-oxygen-saturation-observation`,
  bodyWeight: `${NP_CORE}/StructureDefinition/np-core-body-weight-observation`,
  bodyHeight: `${NP_CORE}/StructureDefinition/np-core-body-height-observation`,
  vitalSignsPanel: `${NP_CORE}/StructureDefinition/np-core-vital-signs-panel`,
  labResult: `${NP_CORE}/StructureDefinition/np-core-lab-result-observation`,
  labPanel: `${NP_CORE}/StructureDefinition/np-core-lab-panel-observation`,
  labReport: `${NP_CORE}/StructureDefinition/np-core-lab-report`,
  radiologyReport: `${NP_CORE}/StructureDefinition/np-core-radiology-report`,
  specimen: `${NP_CORE}/StructureDefinition/np-core-specimen`,
  device: `${NP_CORE}/StructureDefinition/np-core-device`,
  medication: `${NP_CORE}/StructureDefinition/np-core-medication`,
  medicationRequest: `${NP_CORE}/StructureDefinition/np-core-medicationrequest`,
  medicationDispense: `${NP_CORE}/StructureDefinition/np-core-medicationdispense`,
  medicationAdministration: `${NP_CORE}/StructureDefinition/np-core-medicationadministration`,
  medicationStatement: `${NP_CORE}/StructureDefinition/np-core-medicationstatement`,
  immunization: `${NP_CORE}/StructureDefinition/np-core-immunization`,
  serviceRequest: `${NP_CORE}/StructureDefinition/np-core-servicerequest`,
  referralRequest: `${NP_CORE}/StructureDefinition/np-core-referral-request`,
  allergyIntolerance: `${NP_CORE}/StructureDefinition/np-core-allergyintolerance`,
  clinicalDocumentReference: `${NP_CORE}/StructureDefinition/np-core-clinical-documentreference`,
} as const;

export type NpCoreProfileKey = keyof typeof NP_CORE_PROFILE;

export const NP_CORE_SYSTEM = {
  healthId: `${NP_CORE}/NamingSystem/nepal-health-id`,
  healthIdType: `${NP_CORE}/CodeSystem/np-core-identifier-type`,
  nhfr: 'http://nhfr.digitalhealth.gov.np',
  nhwr: 'http://nhwr.digitalhealth.gov.np',
  nmc: 'http://nmc.org.np',
  nnc: 'http://nnc.org.np',
  namc: 'http://namc.org.np',
  nhpc: 'http://nhpc.org.np',
  npc: 'http://nepalpharmacycouncil.org.np',
  nationalId: 'http://donidcr.gov.np',
  citizenship: 'http://moha.gov.np',
  healthInsurance: 'http://hib.gov.np',
  passport: 'http://nepalpassport.gov.np',
  ssf: 'http://ssf.gov.np',
  icd11: 'http://id.who.int/icd/release/11/mms',
  nepalDrug: `${NP_CORE}/CodeSystem/nepal-drug`,
  observationCategory: 'http://terminology.hl7.org/CodeSystem/observation-category',
  v2_0203: 'http://terminology.hl7.org/CodeSystem/v2-0203',
  v2_0074: 'http://terminology.hl7.org/CodeSystem/v2-0074',
} as const;

/** `meta.profile` for a resource claiming conformance to an NP Core profile. */
export function npMeta(profile: NpCoreProfileKey): { profile: string[] } {
  return { profile: [NP_CORE_PROFILE[profile]] };
}

/** Nepal Health ID identifier (required 1..1 on NPCorePatient). */
export function healthIdIdentifier(value: string): Identifier {
  return {
    use: 'official',
    type: {
      coding: [
        {
          system: NP_CORE_SYSTEM.healthIdType,
          code: 'health-id',
          display: 'Nepal Health ID',
        },
      ],
    },
    system: NP_CORE_SYSTEM.healthId,
    value,
  };
}

export function findHealthId(identifiers?: Identifier[]): string | undefined {
  return identifiers?.find((i) => i.system === NP_CORE_SYSTEM.healthId)?.value;
}

export type PractitionerCouncil = 'nmc' | 'nnc' | 'namc' | 'nhpc' | 'npc' | 'nhwr';

export const PRACTITIONER_COUNCILS: Record<
  PractitionerCouncil,
  { label: string; system: string; typeCode: string; typeDisplay: string }
> = {
  nmc: { label: 'NMC (Medical)', system: NP_CORE_SYSTEM.nmc, typeCode: 'MD', typeDisplay: 'Medical License number' },
  nnc: { label: 'NNC (Nursing)', system: NP_CORE_SYSTEM.nnc, typeCode: 'RN', typeDisplay: 'Registered Nurse Number' },
  namc: { label: 'NAMC (Ayurveda)', system: NP_CORE_SYSTEM.namc, typeCode: 'LN', typeDisplay: 'Local license' },
  nhpc: { label: 'NHPC (Allied Health)', system: NP_CORE_SYSTEM.nhpc, typeCode: 'LN', typeDisplay: 'Local license' },
  npc: { label: 'NPC (Pharmacy)', system: NP_CORE_SYSTEM.npc, typeCode: 'RPH', typeDisplay: 'Registered Pharmacist' },
  nhwr: { label: 'NHWR (Workforce Registry)', system: NP_CORE_SYSTEM.nhwr, typeCode: 'NPI', typeDisplay: 'National provider identifier' },
};

/** Council registration identifier for NPCorePractitioner (satisfies np-prac-1). */
export function councilIdentifier(council: PractitionerCouncil, value: string): Identifier {
  const def = PRACTITIONER_COUNCILS[council];
  return {
    use: 'official',
    type: { coding: [{ system: NP_CORE_SYSTEM.v2_0203, code: def.typeCode, display: def.typeDisplay }] },
    system: def.system,
    value,
  };
}

/** NHFR facility identifier (required on NPCoreHealthFacility). */
export function nhfrIdentifier(value: string): Identifier {
  return {
    use: 'official',
    type: { coding: [{ system: NP_CORE_SYSTEM.v2_0203, code: 'FI', display: 'Facility ID' }] },
    system: NP_CORE_SYSTEM.nhfr,
    value,
  };
}

/** Encounter identifier namespaced under the assigning facility's NHFR code (np-enc-1). */
export function encounterIdentifier(nhfrCode: string, value: string): Identifier {
  return {
    use: 'official',
    system: `${NP_CORE_SYSTEM.nhfr}/${nhfrCode}`,
    value,
  };
}

/** Nepal address datatype profile constraints: country is required (ISO alpha-2, "NP" for Nepal). */
export function nepalAddress(input: { line?: string; city?: string; district?: string; state?: string; postalCode?: string }): Address {
  return {
    use: 'home',
    type: 'physical',
    line: input.line ? [input.line] : undefined,
    city: input.city,
    district: input.district,
    state: input.state,
    postalCode: input.postalCode,
    country: 'NP',
  };
}

const FACILITY_SYSTEMS = {
  facilityAuthority: `${NP_CORE}/CodeSystem/facility-authority`,
  facilityAuthorityLevel: `${NP_CORE}/CodeSystem/facility-authority-level`,
  facilityOwnership: `${NP_CORE}/CodeSystem/facility-ownership`,
  facilityType: `${NP_CORE}/CodeSystem/health-facility-type`,
} as const;

export type FacilityClassification = {
  authority: '1' | '2';
  authorityLevel: 'federal' | 'provincial' | 'local';
  ownership: string;
  facilityType: string;
};

const FACILITY_LABELS: Record<keyof typeof FACILITY_SYSTEMS, Record<string, string>> = {
  facilityAuthority: { '1': 'Government', '2': 'Non-Government' },
  facilityAuthorityLevel: { federal: 'Federal', provincial: 'Provincial', local: 'Local' },
  facilityOwnership: {
    '1': 'Ministry of Defense',
    '2': 'Ministry of Education',
    '5': 'Ministry of Health and Food Safety',
    '8': 'Charitable/Trust',
    '11': 'NGO/INGO',
    '14': 'Private Enterprise',
    '19': 'Local Government',
    '20': 'Provincial Government',
  },
  facilityType: {
    '2': 'Basic Hospital (5 to 15 beds)',
    '3': 'General Hospital',
    '5': 'Specialist Hospital',
    '7': 'Academy of Health Science/ Teaching hospital/ Institute of Health Sciences',
    '18': 'Health Clinic',
    '19': 'Specialist Clinic',
    '20': 'Poly Clinic',
  },
};

/** NP Core HealthFacility type slices (organizationType fixed `prov` + four Nepal classifications). */
export function healthFacilityTypes(input: FacilityClassification): NonNullable<Organization['type']> {
  const coding = (slice: keyof typeof FACILITY_SYSTEMS, code: string) => ({
    coding: [{ system: FACILITY_SYSTEMS[slice], code, display: FACILITY_LABELS[slice][code] ?? code }],
  });
  return [
    { coding: [{ system: 'http://terminology.hl7.org/CodeSystem/organization-type', code: 'prov', display: 'Healthcare Provider' }] },
    coding('facilityAuthority', input.authority),
    coding('facilityAuthorityLevel', input.authorityLevel),
    coding('facilityOwnership', input.ownership),
    coding('facilityType', input.facilityType),
  ];
}
