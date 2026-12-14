import type { Composition, CompositionSection, Encounter, Observation, Condition, MedicationRequest, Patient, Practitioner, Reference } from '@medplum/fhirtypes';
import type { MedplumClient } from '@medplum/core';

const LOINC = 'http://loinc.org';
/** Progress note (R4 document type). */
const PROGRESS_NOTE = { system: LOINC, code: '11506-3', display: 'Progress note' };

// Standard LOINC document-section codes for the four SOAP headings.
const SECTION_CODES = {
  S: { system: LOINC, code: '11348-0', display: 'History and physical examination narrative' },
  O: { system: LOINC, code: '80211-6', display: 'Physical examination section' },
  A: { system: LOINC, code: '51848-0', display: 'Assessment section' },
  P: { system: LOINC, code: '18776-5', display: 'Plan of treatment section' },
} as const;

export interface SoapDraft {
  subjective: string;
  objective: string;
  assessment: string;
  plan: string;
}

export interface SignEvidence {
  observations: Observation[];
  conditions: Condition[];
  medications: MedicationRequest[];
}

interface SignInput {
  encounter: Encounter;
  practitionerRef: Reference<Practitioner>;
  soap: SoapDraft;
  evidence: SignEvidence;
}

/**
 * C6 sign: creates a final Composition (progress note, four SOAP sections with
 * evidence references) plus a Provenance recording the signing practitioner.
 * Both are Medplum writes — no custom storage.
 */
export async function createSignedNote(medplum: MedplumClient, input: SignInput): Promise<Composition> {
  const { encounter, practitionerRef, soap, evidence } = input;
  const now = new Date().toISOString();
  const encounterRef = encounter.id ? `Encounter/${encounter.id}` : undefined;

  const entries = (refs: (string | undefined)[]) =>
    refs.filter(Boolean).map((reference) => ({ reference: reference as string }));

  const composition: Composition = {
    resourceType: 'Composition',
    status: 'final',
    type: { coding: [PROGRESS_NOTE], text: 'Progress note' },
    subject: encounter.subject as Reference<Patient>,
    encounter: encounter.id ? { reference: encounterRef } : undefined,
    date: now,
    author: [practitionerRef],
    title: 'Encounter note',
    section: [
      section('S', 'Subjective', soap.subjective, SECTION_CODES.S, []),
      section('O', 'Objective', soap.objective, SECTION_CODES.O, [
        ...entries(evidence.observations.map((o) => o.id && `Observation/${o.id}`)),
      ]),
      section('A', 'Assessment', soap.assessment, SECTION_CODES.A, [
        ...entries(evidence.conditions.map((c) => c.id && `Condition/${c.id}`)),
      ]),
      section('P', 'Plan', soap.plan, SECTION_CODES.P, [
        ...entries(evidence.medications.map((m) => m.id && `MedicationRequest/${m.id}`)),
      ]),
    ],
  };

  const created = await medplum.createResource<Composition>(composition);

  await medplum.createResource({
    resourceType: 'Provenance',
    recorded: now,
    activity: { coding: [{ system: 'http://terminology.hl7.org/CodeSystem/provenance-activity', code: 'sign', display: 'Signed' }], text: 'Signed' },
    agent: [{ who: practitionerRef }],
    target: [{ reference: `Composition/${created.id}` }],
    signature: [{ type: [{ display: 'Electronic signature' }], who: practitionerRef, when: now }],
  });

  return created;
}

function section(
  _key: keyof typeof SECTION_CODES,
  title: string,
  text: string,
  code: { system: string; code: string; display: string },
  entry: { reference: string }[],
): CompositionSection {
  return {
    title,
    code: { coding: [code], text: title },
    text: text.trim() ? { status: 'generated', div: `<div>${escapeHtml(text)}</div>` } : undefined,
    entry: entry.length ? entry : undefined,
  };
}

function escapeHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}
