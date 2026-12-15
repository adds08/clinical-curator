import { allOk, normalizeErrorString } from '@medplum/core';
import { useSearchResources } from '@medplum/react-hooks';
import type {
  AllergyIntolerance,
  Appointment,
  MedicationRequest,
  Observation,
  OperationOutcome,
  Practitioner,
  PractitionerRole,
} from '@medplum/fhirtypes';

export type PatientData = {
  appointments: Appointment[];
  nextAppointment?: Appointment;
  observations: Observation[];
  medicationRequests: MedicationRequest[];
  allergyIntolerances: AllergyIntolerance[];
  /** Practitioner id -> Practitioner, for resolving appointment participants. */
  practitioners: Record<string, Practitioner>;
  practitionerRoles: PractitionerRole[];
  loading: boolean;
  /** First error message from any of the searches, if any. */
  error?: string;
};

function outcomeMessage(o: OperationOutcome | undefined): string | undefined {
  return o ? normalizeErrorString(o) : undefined;
}

/**
 * Live FHIR data for the signed-in Patient. The patient AccessPolicy scopes
 * every search to the patient's own compartment, so no explicit subject
 * filter is needed — the server returns only this patient's resources.
 */
export function usePatientData(): PatientData {
  const [appointments, apptsLoading, apptsError] = useSearchResources('Appointment', {});
  const [observations, obsLoading, obsError] = useSearchResources('Observation', {});
  const [medicationRequests, medsLoading, medsError] = useSearchResources('MedicationRequest', {});
  const [allergyIntolerances, allergiesLoading, allergiesError] = useSearchResources(
    'AllergyIntolerance',
    {},
  );
  const [practitioners] = useSearchResources('Practitioner', {});
  const [practitionerRoles] = useSearchResources('PractitionerRole', {});

  const loading =
    apptsLoading || obsLoading || medsLoading || allergiesLoading;
  // useSearchResources returns the informational `allOk` outcome ("All OK") on
  // success, so only non-allOk outcomes are real errors.
  const error = [apptsError, obsError, medsError, allergiesError].find((e) => e && e !== allOk);

  const apptList = appointments ?? [];
  const nowIso = new Date().toISOString();
  const upcoming = apptList
    .filter((a) => a.status === 'booked' && (a.start ?? '') >= nowIso)
    .sort((a, b) => (a.start ?? '').localeCompare(b.start ?? ''));

  const practitionerMap: Record<string, Practitioner> = {};
  for (const p of practitioners ?? []) {
    if (p.id) practitionerMap[p.id] = p;
  }

  return {
    appointments: apptList,
    nextAppointment: upcoming[0],
    observations: observations ?? [],
    medicationRequests: medicationRequests ?? [],
    allergyIntolerances: allergyIntolerances ?? [],
    practitioners: practitionerMap,
    practitionerRoles: practitionerRoles ?? [],
    loading,
    error: outcomeMessage(error),
  };
}