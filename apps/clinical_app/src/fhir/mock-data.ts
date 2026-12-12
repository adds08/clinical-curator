import type {
  AllergyIntolerance,
  Appointment,
  MedicationRequest,
  Observation,
  Patient,
  Practitioner,
  PractitionerRole,
} from 'fhir/r4';

/**
 * In-memory FHIR R4 mock data, mirrored from packages/data/lib/mock/mock_seed.dart
 * (same ids, names, codes). Used while the app runs without a server.
 */

export type MockUser = {
  email: string;
  password: string;
  displayName: string;
  role: 'patient' | 'practitioner';
  /** `Patient/<id>` or `Practitioner/<id>` */
  fhirRef: string;
};

export const mockUsers: MockUser[] = [
  { email: 'arjun@example.com', password: 'password123', displayName: 'Arjun Maharjan', role: 'patient', fhirRef: 'Patient/patient-arjun' },
  { email: 'sunita@example.com', password: 'password123', displayName: 'Sunita Rajbhandari', role: 'patient', fhirRef: 'Patient/patient-sunita' },
  { email: 'arpan@example.com', password: 'password123', displayName: 'Dr. Arpan K. Sharma', role: 'practitioner', fhirRef: 'Practitioner/practitioner-arpan' },
  { email: 'elena@example.com', password: 'password123', displayName: 'Dr. Elena Vance', role: 'practitioner', fhirRef: 'Practitioner/practitioner-elena' },
];

const now = new Date();
const at = (dayOffset: number, hour: number, minute = 0) => {
  const d = new Date(now);
  d.setDate(d.getDate() + dayOffset);
  d.setHours(hour, minute, 0, 0);
  return d.toISOString();
};
const plusMin = (iso: string, m: number) => new Date(new Date(iso).getTime() + m * 60000).toISOString();

const patient = (id: string, given: string, family: string, gender: Patient['gender'], birthDate: string, healthId: string): Patient => ({
  resourceType: 'Patient',
  id,
  identifier: [{ system: 'urn:nepal:health-id', value: healthId }],
  name: [{ use: 'official', given: [given], family }],
  gender,
  birthDate,
  address: [{ city: 'Kathmandu', country: 'NP' }],
});

export const patients: Patient[] = [
  patient('patient-arjun', 'Arjun', 'Maharjan', 'male', '1990-05-15', 'NEP-2024-8842-19'),
  patient('patient-sunita', 'Sunita', 'Rajbhandari', 'female', '1985-11-02', 'NEP-2024-7731-05'),
];

const practitioner = (id: string, given: string[], family: string, license: string): Practitioner => ({
  resourceType: 'Practitioner',
  id,
  active: true,
  name: [{ prefix: ['Dr.'], given, family }],
  identifier: [{ system: 'urn:nepal:nmc', value: license }],
});

export const practitioners: Practitioner[] = [
  practitioner('practitioner-arpan', ['Arpan', 'K.'], 'Sharma', 'NMC-12345'),
  practitioner('practitioner-elena', ['Elena'], 'Vance', 'NMC-67890'),
  practitioner('practitioner-bikesh', ['Bikesh'], 'Shrestha', 'NMC-99887'),
  practitioner('practitioner-suman', ['Suman'], 'Karki', 'NMC-55431'),
];

const role = (pid: string, specialty: string, snomed: string): PractitionerRole => ({
  resourceType: 'PractitionerRole',
  id: `role-${pid}`,
  active: true,
  practitioner: { reference: `Practitioner/${pid}` },
  specialty: [{ coding: [{ system: 'http://snomed.info/sct', code: snomed, display: specialty }], text: specialty }],
});

export const practitionerRoles: PractitionerRole[] = [
  role('practitioner-arpan', 'Cardiology', '394579002'),
  role('practitioner-elena', 'Internal Medicine', '394802001'),
  role('practitioner-bikesh', 'Orthopedics', '394801008'),
  role('practitioner-suman', 'Pediatrics', '394537008'),
];

const appointment = (
  id: string,
  patientId: string,
  practitionerId: string,
  status: Appointment['status'],
  start: string,
  minutes: number,
  serviceType: string,
  appointmentType: 'ROUTINE' | 'FOLLOWUP' | 'EMERGENCY',
  comment?: string,
): Appointment => ({
  resourceType: 'Appointment',
  id,
  status,
  serviceType: [{ text: serviceType }],
  appointmentType: {
    coding: [{ system: 'http://terminology.hl7.org/CodeSystem/v2-0276', code: appointmentType }],
  },
  start,
  end: plusMin(start, minutes),
  minutesDuration: minutes,
  comment,
  participant: [
    { actor: { reference: `Patient/${patientId}` }, status: 'accepted' },
    { actor: { reference: `Practitioner/${practitionerId}` }, status: 'accepted' },
  ],
});

export const appointments: Appointment[] = [
  appointment('appt-arjun-01', 'patient-arjun', 'practitioner-arpan', 'booked', at(1, 9), 30, 'Cardiology consultation', 'FOLLOWUP', 'Review lipid panel'),
  appointment('appt-arjun-02', 'patient-arjun', 'practitioner-elena', 'booked', at(9, 14, 30), 30, 'General check-up', 'ROUTINE'),
  appointment('appt-arjun-03', 'patient-arjun', 'practitioner-arpan', 'fulfilled', at(-14, 10), 60, 'Encounter for check up', 'ROUTINE'),
  appointment('appt-arjun-04', 'patient-arjun', 'practitioner-bikesh', 'cancelled', at(-5, 11), 30, 'Knee pain', 'ROUTINE'),
];

const vital = (id: string, subject: string, display: string, loinc: string, value: number, unit: string, code: string): Observation => ({
  resourceType: 'Observation',
  id,
  status: 'final',
  category: [{ coding: [{ system: 'http://terminology.hl7.org/CodeSystem/observation-category', code: 'vital-signs' }] }],
  code: { coding: [{ system: 'http://loinc.org', code: loinc, display }], text: display },
  subject: { reference: subject },
  effectiveDateTime: now.toISOString(),
  valueQuantity: { value, unit, system: 'http://unitsofmeasure.org', code },
});

export const observations: Observation[] = [
  vital('obs-arjun-hr', 'Patient/patient-arjun', 'Heart rate', '8867-4', 95, 'bpm', '/min'),
  {
    resourceType: 'Observation',
    id: 'obs-arjun-bp',
    status: 'final',
    category: [{ coding: [{ system: 'http://terminology.hl7.org/CodeSystem/observation-category', code: 'vital-signs' }] }],
    code: { coding: [{ system: 'http://loinc.org', code: '85354-9', display: 'Blood pressure panel' }], text: 'Blood pressure' },
    subject: { reference: 'Patient/patient-arjun' },
    effectiveDateTime: now.toISOString(),
    component: [
      { code: { coding: [{ system: 'http://loinc.org', code: '8480-6', display: 'Systolic blood pressure' }] }, valueQuantity: { value: 120, unit: 'mmHg', code: 'mm[Hg]' } },
      { code: { coding: [{ system: 'http://loinc.org', code: '8462-4', display: 'Diastolic blood pressure' }] }, valueQuantity: { value: 80, unit: 'mmHg', code: 'mm[Hg]' } },
    ],
  },
  vital('obs-arjun-temp', 'Patient/patient-arjun', 'Body temperature', '8310-5', 98.6, '°F', '[degF]'),
  vital('obs-arjun-spo2', 'Patient/patient-arjun', 'Oxygen saturation', '2708-6', 98, '%', '%'),
];

export const medicationRequests: MedicationRequest[] = [
  {
    resourceType: 'MedicationRequest',
    id: 'medreq-arjun-amox',
    status: 'active',
    intent: 'order',
    medicationCodeableConcept: {
      coding: [{ system: 'http://www.nlm.nih.gov/research/umls/rxnorm', code: '723', display: 'Amoxicillin 500mg' }],
      text: 'Amoxicillin 500mg',
    },
    subject: { reference: 'Patient/patient-arjun' },
    requester: { reference: 'Practitioner/practitioner-arpan' },
    authoredOn: now.toISOString(),
    dosageInstruction: [{ text: '500mg orally three times daily for 7 days' }],
  },
];

export const allergyIntolerances: AllergyIntolerance[] = [
  {
    resourceType: 'AllergyIntolerance',
    id: 'allergy-sunita-pen',
    clinicalStatus: { coding: [{ system: 'http://terminology.hl7.org/CodeSystem/allergyintolerance-clinical', code: 'active' }] },
    category: ['medication'],
    criticality: 'high',
    code: { coding: [{ system: 'http://snomed.info/sct', code: '764146007', display: 'Penicillin' }], text: 'Penicillin' },
    patient: { reference: 'Patient/patient-sunita' },
  },
];
