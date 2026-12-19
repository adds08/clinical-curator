/**
 * Synthetic-only fixture data for D03 reference flows.
 * This module is excluded from production bundles by metro.config.js and is
 * only resolvable when EXPO_PUBLIC_REFERENCE_FLOWS=1.
 */
export const FIXTURE_MARKER = 'CC_REFERENCE_FIXTURE_SYNTHETIC_ONLY_9F3A';

export const patient = {
  name: 'Maya Tamang',
  firstName: 'Maya',
  mrn: 'SYN-00412',
  dob: '1994-03-02',
  sex: 'Female',
  healthId: 'NP-SYN-0000-0412',
  allergies: 'None recorded',
  facility: 'Central Clinic (Synthetic)',
};

export const phrSlots = [
  { id: 'slot-0', date: 'Tomorrow · Thu 13 May', time: '10:30 AM', doctor: 'Dr. Sunita Rai', specialty: 'General medicine', location: 'Central Clinic · Outpatient building', available: true },
  { id: 'slot-1', date: 'Tomorrow · Thu 13 May', time: '11:15 AM', doctor: 'Dr. Sunita Rai', specialty: 'General medicine', location: 'Central Clinic · Outpatient building', available: true },
  { id: 'slot-2', date: 'Fri 14 May', time: '2:00 PM', doctor: 'Dr. Bikash Shrestha', specialty: 'Internal medicine', location: 'Patan Community Clinic (Synthetic)', available: true },
  { id: 'slot-3', date: 'Fri 14 May', time: '2:45 PM', doctor: 'Dr. Bikash Shrestha', specialty: 'Internal medicine', location: 'Patan Community Clinic (Synthetic)', available: false },
];

export const phrAppointments = [
  { id: 'appt-1', when: 'Tomorrow · Thu 13 May · 10:30 AM', title: 'General medicine follow-up', with: 'Dr. Sunita Rai', where: 'Central Clinic (Synthetic) · Outpatient building', status: 'Confirmed', tone: 'success' as const },
  { id: 'appt-2', when: 'Mon 2 May · 9:00 AM', title: 'Annual health check', with: 'Dr. Sunita Rai', where: 'Central Clinic (Synthetic)', status: 'Completed', tone: 'neutral' as const },
];

export const phrResults = [
  { id: 'res-1', title: 'Haemoglobin A1c (HbA1c)', value: '6.9 %', when: 'Today · 8:40 AM', where: 'Central Clinic (Synthetic)', flag: 'Within target range', tone: 'success' as const },
  { id: 'res-2', title: 'Lipid profile — LDL cholesterol', value: '2.8 mmol/L', when: 'Today · 8:40 AM', where: 'Central Clinic (Synthetic)', flag: 'Normal', tone: 'success' as const },
  { id: 'res-3', title: 'Blood pressure (clinic reading)', value: '118/76 mmHg', when: 'Mon 2 May', where: 'Central Clinic (Synthetic)', flag: 'Normal', tone: 'success' as const },
];

export const phrMessages = [
  { id: 'msg-1', from: 'Central Clinic (Synthetic)', subject: 'New lab report available', preview: 'Your HbA1c result is ready to view in Records.', when: 'Today · 9:05 AM', unread: true },
  { id: 'msg-2', from: 'Central Clinic (Synthetic)', subject: 'Appointment reminder', preview: 'General medicine follow-up tomorrow at 10:30 AM.', when: 'Mon 11 May', unread: false },
];

export type QueuePatient = {
  id: string;
  time: string;
  name: string;
  mrn: string;
  visit: string;
  status: string;
  statusTone: 'warning' | 'info' | 'success';
};

export const queuePatients: QueuePatient[] = [
  { id: 'maya', time: '10:30', name: 'Maya Tamang', mrn: 'SYN-00412', visit: 'Follow-up', status: 'Waiting', statusTone: 'warning' },
  { id: 'arjun', time: '10:45', name: 'Arjun Poudel', mrn: 'SYN-00913', visit: 'New visit', status: 'Arrived', statusTone: 'info' },
  { id: 'sunita', time: '11:15', name: 'Sunita Gurung', mrn: 'SYN-00915', visit: 'Lab review', status: 'Done', statusTone: 'success' },
];

export const chartSummary = {
  vitals: [
    { label: 'Blood pressure', value: '118/76', unit: 'mmHg', note: 'Mon 2 May' },
    { label: 'Heart rate', value: '72', unit: 'bpm', note: 'Mon 2 May' },
    { label: 'SpO₂', value: '98', unit: '%', note: 'Mon 2 May' },
    { label: 'Weight', value: '58', unit: 'kg', note: 'Mon 2 May' },
  ],
  problems: ['Type 2 diabetes (synthetic)', 'Hypertension (synthetic)'],
  medications: [
    { name: 'Metformin 500 mg', dose: '1 tablet twice daily after meals', status: 'Active' },
    { name: 'Amlodipine 5 mg', dose: '1 tablet each morning', status: 'Active' },
  ],
};

export const unreviewedResults = [
  { id: 'hba1c', title: 'HbA1c (corrected report)', when: 'Collected today · 8:40 AM', badge: 'Corrected', badgeTone: 'warning' as const, status: 'Unreviewed', summary: '7.1 % · replaces prior 6.4 %' },
  { id: 'lipid', title: 'Lipid profile', when: 'Collected today · 8:40 AM', badge: 'Final', badgeTone: 'success' as const, status: 'Unreviewed', summary: 'LDL 2.8 mmol/L' },
];

export const resultDetails = {
  title: 'HbA1c — corrected report',
  source: 'Central Clinic (Synthetic) · Laboratory',
  collected: 'Today · 8:40 AM',
  rows: [
    { label: 'Haemoglobin A1c', value: '7.1 %', reference: '< 6.5 %', flag: 'High', correctedFrom: '6.4 %' },
    { label: 'Previous result (Mon 2 May)', value: '6.9 %', reference: '< 6.5 %', flag: 'High', correctedFrom: '' },
  ],
  note: 'Corrected report replaces the earlier 6.4 % value. Compare with prior results and document acknowledgement before releasing to the patient.',
  reviewer: 'Dr. Sunita Rai',
};

export type VerificationRequest = {
  id: string;
  name: string;
  council: string;
  councilId: string;
  specialty: string;
  facility: string;
  submitted: string;
  status: string;
  statusTone: 'warning' | 'info' | 'success' | 'critical';
  age: string;
};

export const verificationRequests: VerificationRequest[] = [
  { id: 'v-1', name: 'Sunita Rai', council: 'Nepal Medical Council', councilId: 'NMC-SYN-12345', specialty: 'General practice', facility: 'Central Clinic (Synthetic)', submitted: '11 May 2026', status: 'Pending evidence review', statusTone: 'warning', age: '2d' },
  { id: 'v-2', name: 'Bikash Shrestha', council: 'Nepal Medical Council', councilId: 'NMC-SYN-67890', specialty: 'Internal medicine', facility: 'Patan Community Clinic (Synthetic)', submitted: '8 May 2026', status: 'Needs information', statusTone: 'info', age: '5d' },
  { id: 'v-3', name: 'Rita Lama', council: 'Nursing and Social Welfare Council', councilId: 'NNC-SYN-44120', specialty: 'Nursing — midwifery', facility: 'Central Clinic (Synthetic)', submitted: '7 May 2026', status: 'Escalated', statusTone: 'critical', age: '6d' },
];

export const verificationEvidence = [
  { id: 'e-1', document: 'Council registration certificate', detail: 'NMC-SYN-12345 · valid through 2028', state: 'Verified', tone: 'success' as const },
  { id: 'e-2', document: 'Citizenship / national ID', detail: 'Synthetic identifier ending 0412', state: 'Verified', tone: 'success' as const },
  { id: 'e-3', document: 'Facility appointment letter', detail: 'Central Clinic (Synthetic) · uploaded 10 May', state: 'Needs review', tone: 'warning' as const },
  { id: 'e-4', document: 'Signature specimen', detail: 'Synthetic specimen · captured 11 May', state: 'Verified', tone: 'success' as const },
];

export const scheduleSlots = [
  { time: '09:00', status: 'Available', statusTone: 'success' as const },
  { time: '09:30', status: 'Booked · Maya Tamang', statusTone: 'warning' as const },
  { time: '10:00', status: 'Available', statusTone: 'success' as const },
];
