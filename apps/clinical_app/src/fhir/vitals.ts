import type { Observation, Patient, Reference } from '@medplum/fhirtypes';

import { NP_CORE_SYSTEM, npMeta, type NpCoreProfileKey } from './np-core';

export type VitalKey = 'bp' | 'hr' | 'temp' | 'spo2' | 'weight' | 'glucose';

type VitalDef = {
  key: VitalKey;
  label: string;
  /** LOINC code of the Observation (BP uses the panel code with components). */
  loinc: string;
  display: string;
  unit: string;
  /** UCUM code for the unit. */
  ucum: string;
  /** NP Core IG v1.0.0 profile for the Observation. */
  profile: NpCoreProfileKey;
  /** Glucose is a laboratory analyte (NPCoreLabResultObservation), the rest are vital signs. */
  category: 'vital-signs' | 'laboratory';
};

const LOINC = 'http://loinc.org';
const UCUM = 'http://unitsofmeasure.org';

export const VITALS: VitalDef[] = [
  { key: 'bp', label: 'Blood pressure', loinc: '85354-9', display: 'Blood pressure panel with all children optional', unit: 'mmHg', ucum: 'mm[Hg]', profile: 'bloodPressure', category: 'vital-signs' },
  { key: 'hr', label: 'Heart rate', loinc: '8867-4', display: 'Heart rate', unit: 'bpm', ucum: '/min', profile: 'heartRate', category: 'vital-signs' },
  { key: 'temp', label: 'Temperature', loinc: '8310-5', display: 'Body temperature', unit: '°C', ucum: 'Cel', profile: 'bodyTemperature', category: 'vital-signs' },
  { key: 'spo2', label: 'SpO₂', loinc: '2708-6', display: 'Oxygen saturation in Arterial blood', unit: '%', ucum: '%', profile: 'oxygenSaturation', category: 'vital-signs' },
  { key: 'weight', label: 'Weight', loinc: '29463-7', display: 'Body weight', unit: 'kg', ucum: 'kg', profile: 'bodyWeight', category: 'vital-signs' },
  { key: 'glucose', label: 'Blood glucose', loinc: '2339-0', display: 'Glucose [Mass/volume] in Blood', unit: 'mg/dL', ucum: 'mg/dL', profile: 'labResult', category: 'laboratory' },
];

const quantity = (value: number, def: { unit: string; ucum: string }) => ({ value, unit: def.unit, system: UCUM, code: def.ucum });

/** Self-reported vital-signs Observation (performer = the Patient). BP takes systolic/diastolic. */
export function buildVital(
  def: VitalDef,
  patient: Reference<Patient>,
  values: { value?: number; systolic?: number; diastolic?: number },
): Observation {
  const base: Observation = {
    resourceType: 'Observation',
    meta: npMeta(def.profile),
    status: 'final',
    category: [
      {
        coding: [
          {
            system: NP_CORE_SYSTEM.observationCategory,
            code: def.category,
            display: def.category === 'laboratory' ? 'Laboratory' : 'Vital Signs',
          },
        ],
      },
    ],
    code: { coding: [{ system: LOINC, code: def.loinc, display: def.display }], text: def.label },
    subject: patient,
    performer: [patient],
    effectiveDateTime: new Date().toISOString(),
  };
  if (def.key === 'bp') {
    return {
      ...base,
      component: [
        { code: { coding: [{ system: LOINC, code: '8480-6', display: 'Systolic blood pressure' }] }, valueQuantity: quantity(values.systolic ?? 0, def) },
        { code: { coding: [{ system: LOINC, code: '8462-4', display: 'Diastolic blood pressure' }] }, valueQuantity: quantity(values.diastolic ?? 0, def) },
      ],
    };
  }
  return { ...base, valueQuantity: quantity(values.value ?? 0, def) };
}

/** Plausible ranges, so a typo is caught before it becomes a clinical record. */
export const RANGES: Record<VitalKey, [number, number]> = {
  bp: [30, 300],
  hr: [20, 250],
  temp: [30, 45],
  spo2: [50, 100],
  weight: [1, 400],
  glucose: [10, 1000],
};
