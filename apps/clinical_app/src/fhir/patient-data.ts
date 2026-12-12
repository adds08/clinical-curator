import { useMemo } from 'react';

import { useAuth } from '@/auth/auth-context';

import {
  allergyIntolerances,
  appointments,
  medicationRequests,
  observations,
  patients,
} from './mock-data';

/** FHIR resources for the signed-in Patient (mock store). */
export function usePatientData() {
  const { user } = useAuth();
  const ref = user?.role === 'patient' ? user.fhirRef : undefined;

  return useMemo(() => {
    const id = ref?.split('/')[1];
    const forPatient = (r?: string) => !!ref && r === ref;
    const nowIso = new Date().toISOString();

    const appts = appointments.filter((a) =>
      a.participant.some((p) => forPatient(p.actor?.reference)),
    );
    const upcoming = appts
      .filter((a) => a.status === 'booked' && (a.start ?? '') >= nowIso)
      .sort((a, b) => (a.start ?? '').localeCompare(b.start ?? ''));

    return {
      patient: patients.find((p) => p.id === id),
      appointments: appts,
      nextAppointment: upcoming[0],
      observations: observations.filter((o) => forPatient(o.subject?.reference)),
      medicationRequests: medicationRequests.filter((m) => forPatient(m.subject.reference)),
      allergyIntolerances: allergyIntolerances.filter((a) => forPatient(a.patient.reference)),
    };
  }, [ref]);
}
