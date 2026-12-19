import type { CodeableConcept, Resource } from '@medplum/fhirtypes';

/** Display text of a CodeableConcept: text, else first coding display/code. */
export function conceptText(c?: CodeableConcept): string {
  return c?.text ?? c?.coding?.[0]?.display ?? c?.coding?.[0]?.code ?? '—';
}

export type RecordKind =
  | 'Condition'
  | 'Encounter'
  | 'DiagnosticReport'
  | 'Observation'
  | 'MedicationRequest'
  | 'AllergyIntolerance'
  | 'Immunization'
  | 'DocumentReference'
  | 'CarePlan';

export const RECORD_TABS: { key: RecordKind; label: string }[] = [
  { key: 'Condition', label: 'Conditions' },
  { key: 'Encounter', label: 'Encounters' },
  { key: 'DiagnosticReport', label: 'Reports' },
  { key: 'Observation', label: 'Observations' },
  { key: 'MedicationRequest', label: 'Medications' },
  { key: 'AllergyIntolerance', label: 'Allergies' },
  { key: 'Immunization', label: 'Immunizations' },
  { key: 'DocumentReference', label: 'Documents' },
  { key: 'CarePlan', label: 'Care plans' },
];

export function isRecordKind(v: string | undefined): v is RecordKind {
  return RECORD_TABS.some((t) => t.key === v);
}

/** Row summary used by lists and the PDF export. */
export function summarize(r: Resource): { title: string; subtitle: string; status?: string; date?: string } {
  switch (r.resourceType) {
    case 'Condition':
      return {
        title: conceptText(r.code),
        subtitle: [r.clinicalStatus && conceptText(r.clinicalStatus), r.severity && conceptText(r.severity)].filter(Boolean).join(' · '),
        status: r.clinicalStatus?.coding?.[0]?.code,
        date: r.onsetDateTime ?? r.recordedDate,
      };
    case 'Encounter':
      return {
        title: r.type?.[0] ? conceptText(r.type[0]) : (r.class?.display ?? r.class?.code ?? 'Encounter'),
        subtitle: r.reasonCode?.[0] ? conceptText(r.reasonCode[0]) : '',
        status: r.status,
        date: r.period?.start,
      };
    case 'DiagnosticReport':
      return { title: conceptText(r.code), subtitle: r.conclusion ?? '', status: r.status, date: r.effectiveDateTime ?? r.issued };
    case 'Observation': {
      const value = r.valueQuantity
        ? `${r.valueQuantity.value ?? ''} ${r.valueQuantity.unit ?? ''}`.trim()
        : r.component?.length
          ? r.component.map((c) => c.valueQuantity?.value ?? '').join('/')
          : conceptText(r.valueCodeableConcept);
      return { title: conceptText(r.code), subtitle: value, status: r.status, date: r.effectiveDateTime };
    }
    case 'MedicationRequest':
      return {
        title: conceptText(r.medicationCodeableConcept),
        subtitle: r.dosageInstruction?.[0]?.text ?? '',
        status: r.status,
        date: r.authoredOn,
      };
    case 'AllergyIntolerance':
      return {
        title: conceptText(r.code),
        subtitle: [r.criticality, r.clinicalStatus && conceptText(r.clinicalStatus)].filter(Boolean).join(' · '),
        status: r.clinicalStatus?.coding?.[0]?.code,
        date: r.recordedDate ?? r.onsetDateTime,
      };
    case 'DocumentReference':
      return {
        title: r.description ?? conceptText(r.type) ?? 'Document',
        subtitle: r.content?.[0]?.attachment?.title ?? r.content?.[0]?.attachment?.contentType ?? '',
        status: r.status,
        date: r.date,
      };
    case 'Immunization':
      return { title: conceptText(r.vaccineCode), subtitle: r.lotNumber ? `Lot ${r.lotNumber}` : '', status: r.status, date: r.occurrenceDateTime };
    case 'CarePlan':
      return { title: r.title ?? r.note?.[0]?.text?.split('.')[0] ?? 'Care plan', subtitle: r.description ?? '', status: r.status, date: r.period?.start };
    default:
      return { title: r.resourceType, subtitle: '' };
  }
}

const escapeHtml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** Printable HTML of the patient's records (used with expo-print; the user saves it as PDF). */
export function recordsHtml(patientName: string, sections: { label: string; items: Resource[] }[]): string {
  const body = sections
    .filter((s) => s.items.length > 0)
    .map((s) => {
      const rows = s.items
        .map((r) => {
          const x = summarize(r);
          return `<tr><td>${escapeHtml(x.title)}</td><td>${escapeHtml(x.subtitle)}</td><td>${escapeHtml(x.status ?? '')}</td><td>${escapeHtml(x.date?.slice(0, 10) ?? '')}</td></tr>`;
        })
        .join('');
      return `<h2>${escapeHtml(s.label)}</h2><table><tr><th>Record</th><th>Detail</th><th>Status</th><th>Date</th></tr>${rows}</table>`;
    })
    .join('');
  return `<html><body style="font-family:sans-serif;padding:24px"><h1>Health records — ${escapeHtml(patientName)}</h1>${body || '<p>No records.</p>'}<style>table{border-collapse:collapse;width:100%;margin-bottom:16px}td,th{border:1px solid #ddd;padding:6px;text-align:left;font-size:12px}</style></body></html>`;
}
