import type { Consent, Patient, Practitioner, Reference } from '@medplum/fhirtypes';

import { refId } from './format';

/** Practitioner id a Consent grants access to (provision.actor, or a Practitioner performer in older seed data). */
export function consentPractitionerId(c: Consent): string | undefined {
  const fromProvision = c.provision?.actor?.map((a) => a.reference).find((r) => r?.reference?.startsWith('Practitioner/'));
  const fromPerformer = c.performer?.find((r) => r.reference?.startsWith('Practitioner/'));
  return refId(fromProvision ?? fromPerformer);
}

/** A new patient-privacy Consent permitting one Practitioner to read the record. */
export function newConsent(patient: Reference<Patient>, practitioner: Reference<Practitioner>): Consent {
  return {
    resourceType: 'Consent',
    status: 'active',
    scope: { coding: [{ system: 'http://terminology.hl7.org/CodeSystem/consentscope', code: 'patient-privacy' }] },
    category: [{ coding: [{ system: 'http://loinc.org', code: '59284-0', display: 'Consent Document' }] }],
    patient,
    dateTime: new Date().toISOString(),
    performer: [patient],
    policyRule: { text: 'Patient grants the named practitioner access to their health record for treatment.' },
    provision: {
      type: 'permit',
      actor: [
        {
          role: { coding: [{ system: 'http://terminology.hl7.org/CodeSystem/v3-ParticipationType', code: 'IRCP', display: 'information recipient' }] },
          reference: practitioner,
        },
      ],
    },
  };
}
