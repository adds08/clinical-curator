import { normalizeErrorString } from '@medplum/core';
import type { Encounter } from '@medplum/fhirtypes';
import { useMedplum } from '@medplum/react-hooks';
import { useState } from 'react';
import { Text, View } from 'react-native';

import { createSignedNote, type SoapDraft } from '@/fhir/sign';
import { useFhirList } from '@/fhir/use-list';
import { Tk, TkText } from '@/theme/tokens';
import { Field } from '@/ui/form';
import { Card, PillButton, ResourceTag, SectionHeader, StatusPill } from '@/ui/kit';

/** C6 Review & sign: SOAP note with evidence, produces a final Composition + Provenance. */
export function SignNoteCard({ encounter, patientRef, practitionerRef }: { encounter: Encounter; patientRef: string; practitionerRef: string }) {
  const medplum = useMedplum();
  const existing = useFhirList('Composition', { encounter: `Encounter/${encounter.id}`, status: 'final' }, 'Composition');
  const observations = useFhirList('Observation', { subject: patientRef, _sort: '-date' });
  const conditions = useFhirList('Condition', { subject: patientRef, clinicalStatus: 'active' });
  const medications = useFhirList('MedicationRequest', { subject: patientRef, status: 'active' });

  const [soap, setSoap] = useState<SoapDraft>({ subjective: '', objective: '', assessment: '', plan: '' });
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string>();

  if (existing.loading) return <Card><Text style={TkText.meta}>Checking for an existing note…</Text></Card>;
  if (existing.items.length > 0) {
    return (
      <Card style={{ gap: Tk.s8 }}>
        <SectionHeader title="Signed note" />
        <StatusPill label="Signed" tone="success" />
        <Text style={TkText.meta}>This encounter has been signed. The Composition and its Provenance are in the record.</Text>
      </Card>
    );
  }

  const sign = async () => {
    if (!soap.subjective.trim() || !soap.assessment.trim()) {
      setFailure('Subjective and Assessment are required to sign.');
      return;
    }
    setBusy(true);
    setFailure(undefined);
    try {
      await createSignedNote(medplum, {
        encounter,
        practitionerRef: { reference: practitionerRef },
        soap,
        evidence: { observations: observations.items, conditions: conditions.items, medications: medications.items },
      });
      existing.reload();
    } catch (e) {
      setFailure(normalizeErrorString(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card style={{ gap: Tk.s16 }}>
      <View style={{ gap: Tk.s4 }}>
        <ResourceTag name="Composition" />
        <SectionHeader title="Review & sign (SOAP)" />
      </View>
      <Field label="Subjective" value={soap.subjective} onChangeText={(v) => setSoap({ ...soap, subjective: v })} multiline placeholder="Chief complaint, history in the patient's words" />
      <Field label="Objective" value={soap.objective} onChangeText={(v) => setSoap({ ...soap, objective: v })} multiline placeholder="Exam findings, measurements" />
      <Field label="Assessment" value={soap.assessment} onChangeText={(v) => setSoap({ ...soap, assessment: v })} multiline placeholder="Differential and clinical impression" />
      <Field label="Plan" value={soap.plan} onChangeText={(v) => setSoap({ ...soap, plan: v })} multiline placeholder="Management, orders, follow-up" />

      <Text style={TkText.meta}>
        Evidence attached: {observations.items.length} Observations · {conditions.items.length} active Conditions · {medications.items.length} active Medications
      </Text>
      {failure && <Text style={[TkText.meta, { color: Tk.critical }]}>{failure}</Text>}
      <PillButton label="Sign note" tone="accent" icon="create-outline" loading={busy} onPress={sign} block />
    </Card>
  );
}
