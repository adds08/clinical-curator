import { normalizeErrorString } from '@medplum/core';
import type { MedplumClient } from '@medplum/core';
import type { CodeableConcept, Consent, Encounter, Organization, Patient, Practitioner, Reference } from '@medplum/fhirtypes';

import { encounterIdentifier, npMeta } from './np-core';

const ACT_CODE = 'http://terminology.hl7.org/CodeSystem/v3-ActCode';
/** Local purpose code marking a consent that permits recording the encounter. */
export const RECORDING_PURPOSE = 'urn:clinical-curator:consent-purpose';

export function buildEncounter(
  patientRef: Reference<Patient>,
  practitionerRef: Reference<Practitioner>,
  reason?: string,
  facilityNhfr = 'DEMO-NHFR-0001',
  serviceProvider?: Reference<Organization>,
): Encounter {
  const now = new Date().toISOString();
  return {
    resourceType: 'Encounter',
    meta: npMeta('encounter'),
    identifier: [encounterIdentifier(facilityNhfr, `ENC-${Date.now()}`)],
    status: 'in-progress',
    class: { system: ACT_CODE, code: 'AMB', display: 'ambulatory' },
    type: [{ text: 'Clinical encounter' }],
    subject: patientRef,
    participant: [{ individual: practitionerRef }],
    serviceProvider,
    reasonCode: reason ? [{ text: reason }] : undefined,
    period: { start: now },
  };
}

/** Move an Encounter forward in its lifecycle; sets period.end when finished/cancelled. */
export function setEncounterStatus(medplum: MedplumClient, encounter: Encounter, status: Encounter['status']): Promise<Encounter> {
  const ending = status === 'finished' || status === 'cancelled';
  return medplum.updateResource<Encounter>({
    ...encounter,
    status,
    period: {
      start: encounter.period?.start ?? new Date().toISOString(),
      end: ending ? new Date().toISOString() : undefined,
    },
  });
}

function hasCoding(c: CodeableConcept, code: string): boolean {
  return (c.coding ?? []).some((x) => x.system === RECORDING_PURPOSE && x.code === code);
}

/**
 * A recording consent is an active Consent for the patient whose provision
 * permits access and is tagged with the local recording purpose code. With none
 * present the encounter stays out of the Recording stage (honest gate).
 */
export async function hasRecordingConsent(medplum: MedplumClient, patientRef: string, practitionerRef: string): Promise<boolean> {
  try {
    const consents = await medplum.searchResources('Consent', { patient: patientRef, _count: '100' });
    return consents.some((c: Consent) => {
      if (c.status !== 'active') return false;
      const purposes: CodeableConcept[] = [...(c.provision?.purpose ?? []), ...(c.category ?? [])];
      const tagged = purposes.some((p) => hasCoding(p, 'recording'));
      const actors = (c.provision?.actor ?? []).map((a) => a.reference?.reference).filter(Boolean);
      const practitionerCovered = actors.length === 0 || actors.includes(practitionerRef);
      return tagged && practitionerCovered;
    });
  } catch (e) {
    throw new Error(normalizeErrorString(e));
  }
}

/**
 * Store a captured encounter recording as Binary + Media, linked to the
 * Encounter and Patient. Called only when a real recording URI is available
 * (native builds with expo-audio).
 */
export async function addEncounterRecording(
  medplum: MedplumClient,
  data: Uint8Array,
  contentType: string,
  encounterRef: string,
  subjectRef: string,
): Promise<void> {
  const binary = await medplum.createBinary({ data, contentType });
  await medplum.createResource({
    resourceType: 'Media',
    status: 'completed',
    type: { coding: [{ system: 'http://loinc.org', code: '74447-9', display: 'Clinical recording' }], text: 'Encounter audio' },
    content: { contentType, url: `Binary/${binary.id}` },
    encounter: { reference: encounterRef },
    subject: { reference: subjectRef },
  });
}
