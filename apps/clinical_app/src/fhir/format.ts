import type { Appointment, HumanName, Observation, Practitioner, Reference } from 'fhir/r4';

import type { StatusTone } from '@/ui/kit';

import { practitionerRoles, practitioners } from './mock-data';

export function formatName(name?: HumanName[]): string {
  const n = name?.find((x) => x.use === 'official') ?? name?.[0];
  if (!n) return 'Unknown';
  if (n.text) return n.text;
  return [...(n.prefix ?? []), ...(n.given ?? []), n.family].filter(Boolean).join(' ');
}

export function refId(ref?: Reference): string | undefined {
  return ref?.reference?.split('/')[1];
}

export function practitionerOf(appt: Appointment): Practitioner | undefined {
  const ref = appt.participant.find((p) => p.actor?.reference?.startsWith('Practitioner/'))?.actor;
  return practitioners.find((p) => p.id === refId(ref));
}

export function specialtyOf(practitionerId?: string): string | undefined {
  return practitionerRoles.find((r) => refId(r.practitioner) === practitionerId)?.specialty?.[0]?.text;
}

/** Appointment.status (FHIR R4 value set) → pill tone. */
export function appointmentTone(status: Appointment['status']): StatusTone {
  switch (status) {
    case 'booked':
    case 'arrived':
    case 'checked-in':
      return 'success';
    case 'pending':
    case 'proposed':
    case 'waitlist':
      return 'warning';
    case 'cancelled':
    case 'noshow':
    case 'entered-in-error':
      return 'critical';
    default:
      return 'neutral';
  }
}

export function formatDate(iso?: string): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
}

export function formatTime(iso?: string): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
}

/** Observation value as display string (valueQuantity or BP components). */
export function observationValue(o: Observation): { value: string; unit: string } {
  if (o.component?.length) {
    const v = o.component.map((c) => c.valueQuantity?.value ?? '—').join('/');
    return { value: v, unit: o.component[0].valueQuantity?.unit ?? '' };
  }
  return { value: String(o.valueQuantity?.value ?? '—'), unit: o.valueQuantity?.unit ?? '' };
}
