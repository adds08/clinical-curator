import type { AllergyIntolerance, MedicationRequest } from '@medplum/fhirtypes';

export type ConflictFlag = {
  medication: string;
  allergy: string;
  level: 'critical' | 'warning';
  message: string;
};

type SubstanceGroup = { name: string; keywords: string[] };

/**
 * Curated substance groups for the demo. A production deployment binds these to
 * RxNorm (medications) and the allergy SNOMED/ICD codes; here we match on the
 * normalized display text so the flag is transparent and never invented.
 */
const GROUPS: SubstanceGroup[] = [
  { name: 'Penicillins', keywords: ['penicillin', 'amoxicillin', 'ampicillin', 'augmentin', 'cloxacillin'] },
  { name: 'Sulfonamides', keywords: ['sulfa', 'sulfamethoxazole', 'cotrimoxazole', 'bactrim'] },
  { name: 'NSAIDs / Aspirin', keywords: ['aspirin', 'ibuprofen', 'diclofenac', 'naproxen', 'aceclofenac', 'nimesulide', 'ketorolac'] },
  { name: 'Cephalosporins', keywords: ['cephalexin', 'ceftriaxone', 'cefuroxime', 'cefixime', 'ceph'] },
  { name: 'Iodinated contrast', keywords: ['iodine', 'contrast', 'iopamidol', 'omnipaque'] },
  { name: 'Statins', keywords: ['atorvastatin', 'simvastatin', 'rosuvastatin'] },
];

function haystack(coding?: { text?: string; coding?: { display?: string; code?: string }[] }): string {
  const parts = [coding?.text ?? '', ...(coding?.coding ?? []).map((c) => `${c.display ?? ''} ${c.code ?? ''}`)];
  return parts.join(' ').toLowerCase();
}

function groupOf(text: string): string | undefined {
  return GROUPS.find((g) => g.keywords.some((k) => text.includes(k)))?.name;
}

/**
 * Allergy × active-medication conflict screen. Flags when a medication and an
 * allergy resolve to the same substance group. Heuristic keyword matching — the
 * UI labels it as "review", not an authoritative interaction check.
 */
export function computeConflictFlags(
  medications: MedicationRequest[],
  allergies: AllergyIntolerance[],
): ConflictFlag[] {
  const flags: ConflictFlag[] = [];
  for (const med of medications) {
    const medText = haystack(med.medicationCodeableConcept);
    const medName = med.medicationCodeableConcept?.text ?? med.medicationCodeableConcept?.coding?.[0]?.display ?? 'Medication';
    const medGroup = groupOf(medText);
    if (!medGroup) continue;
    for (const allergy of allergies) {
      const allergyGroup = groupOf(haystack(allergy.code));
      if (allergyGroup && allergyGroup === medGroup) {
        flags.push({
          medication: medName,
          allergy: allergy.code?.text ?? allergy.code?.coding?.[0]?.display ?? 'allergy',
          level: allergy.criticality === 'high' ? 'critical' : 'warning',
          message: `${medName} is in the ${allergyGroup} group, matching a recorded allergy.`,
        });
      }
    }
  }
  return flags;
}
