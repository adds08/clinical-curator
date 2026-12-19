import { normalizeErrorString } from '@medplum/core';
import { useMedplum } from '@medplum/react-hooks';
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Text, View } from 'react-native';

import { useAuth } from '@/auth/auth-context';
import { PatientPicker } from '@/features/practitioner/patient-picker';
import { NP_CORE_SYSTEM, npMeta } from '@/fhir/np-core';
import { conceptText } from '@/fhir/records';
import { useFhirList } from '@/fhir/use-list';
import { Tk, TkText } from '@/theme/tokens';
import { Chips, PageHeader } from '@/ui/form';
import { Card, EmptyState, ErrorState, LoadingState, PillButton, Screen, SectionHeader, StatusPill } from '@/ui/kit';

const LOINC = 'http://loinc.org';
const SNOMED = 'http://snomed.info/sct';
const RXNORM = 'http://www.nlm.nih.gov/research/umls/rxnorm';

const TESTS = [
  { key: '58410-2', label: 'Complete blood count' },
  { key: '4548-4', label: 'HbA1c' },
  { key: '57698-3', label: 'Lipid panel' },
  { key: '2339-0', label: 'Blood glucose' },
  { key: '3016-3', label: 'TSH' },
] as const;
const IMAGING = [
  { key: '399208008', label: 'Chest X-ray (2 views)' },
  { key: '418394000', label: 'Abdominal ultrasound' },
  { key: '303653007', label: 'CT head' },
  { key: '29303009', label: '12-lead ECG' },
] as const;
const MEDICATIONS = [
  { key: 'paracetamol', label: 'Paracetamol 500mg', system: NP_CORE_SYSTEM.nepalDrug, display: 'Paracetamol' },
  { key: '723', label: 'Amoxicillin 500mg', system: RXNORM, display: 'Amoxicillin 500mg' },
  { key: 'metformin', label: 'Metformin 500mg', system: NP_CORE_SYSTEM.nepalDrug, display: 'Metformin' },
  { key: 'atorvastatin', label: 'Atorvastatin 20mg', system: NP_CORE_SYSTEM.nepalDrug, display: 'Atorvastatin' },
  { key: 'amlodipine', label: 'Amlodipine 5mg', system: NP_CORE_SYSTEM.nepalDrug, display: 'Amlodipine' },
  { key: '7646', label: 'Omeprazole 20mg', system: RXNORM, display: 'Omeprazole 20mg' },
] as const;

type OrderType = 'lab' | 'imaging' | 'prescription';
const ORDER_TYPES: { key: OrderType; label: string }[] = [
  { key: 'lab', label: 'Lab' },
  { key: 'imaging', label: 'Imaging' },
  { key: 'prescription', label: 'Prescription' },
];

/** C7 orders: lab / imaging ServiceRequests, MedicationRequest prescriptions, and dispensing. */
export default function NewOrderScreen() {
  const { patientId } = useLocalSearchParams<{ patientId?: string }>();
  const medplum = useMedplum();
  const { user } = useAuth();
  const [patient, setPatient] = useState<string | undefined>(patientId);
  const [type, setType] = useState<OrderType>('lab');
  const [item, setItem] = useState<string>(TESTS[0].key);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string>();
  const [ok, setOk] = useState<string>();

  const options = type === 'lab' ? TESTS : type === 'imaging' ? IMAGING : MEDICATIONS;

  const create = async () => {
    if (!patient) {
      setFailure('Choose a patient first.');
      return;
    }
    if (!user?.fhirRef.startsWith('Practitioner/')) {
      setFailure('Only practitioners can create orders.');
      return;
    }
    setBusy(true);
    setFailure(undefined);
    setOk(undefined);
    const subjectRef = { reference: `Patient/${patient}` };
    const requesterRef = { reference: user.fhirRef };
    const picked = options.find((o) => o.key === item) ?? options[0];
    try {
      if (type === 'prescription') {
        const med = picked as (typeof MEDICATIONS)[number];
        await medplum.createResource({
          resourceType: 'MedicationRequest',
          meta: npMeta('medicationRequest'),
          status: 'active',
          intent: 'order',
          medicationCodeableConcept: { coding: [{ system: med.system, code: med.key, display: med.display }], text: med.label },
          subject: subjectRef,
          requester: requesterRef,
          authoredOn: new Date().toISOString(),
        });
      } else {
        const imaging = type === 'imaging';
        await medplum.createResource({
          resourceType: 'ServiceRequest',
          meta: npMeta('serviceRequest'),
          status: 'active',
          intent: 'order',
          category: [{ coding: imaging ? [{ system: SNOMED, code: '397712008', display: 'Imaging' }] : [{ system: SNOMED, code: '108252007', display: 'Laboratory procedure' }] }],
          priority: 'routine',
          code: {
            coding: imaging
              ? [{ system: SNOMED, code: picked.key, display: picked.label }]
              : [{ system: LOINC, code: picked.key, display: picked.label }],
            text: picked.label,
          },
          subject: subjectRef,
          requester: requesterRef,
          authoredOn: new Date().toISOString(),
        });
      }
      setOk(`${picked.label} ordered.`);
    } catch (e) {
      setFailure(normalizeErrorString(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen>
      <PageHeader title="New order" resource="ServiceRequest" back />
      <Card style={{ gap: Tk.s16 }}>
        <PatientPicker value={patient} onChange={setPatient} />
        <Chips options={ORDER_TYPES} value={type} onChange={(t) => { setType(t); setItem((t === 'lab' ? TESTS : t === 'imaging' ? IMAGING : MEDICATIONS)[0].key); }} />
        <Chips options={options.map((o) => ({ key: o.key, label: o.label }))} value={item} onChange={setItem} />
        {failure && <Text style={[TkText.meta, { color: Tk.critical }]}>{failure}</Text>}
        {ok && <Text style={[TkText.meta, { color: Tk.success }]}>{ok}</Text>}
        <PillButton label="Create order" tone="accent" icon="add" loading={busy} onPress={create} />
      </Card>

      {patient && <DispenseSection patientRef={`Patient/${patient}`} />}
    </Screen>
  );
}

function DispenseSection({ patientRef }: { patientRef: string }) {
  const medplum = useMedplum();
  const meds = useFhirList('MedicationRequest', { subject: patientRef, status: 'active', _sort: '-authoredon' }, 'MedicationRequest');
  const [busyId, setBusyId] = useState<string>();
  const [failure, setFailure] = useState<string>();

  const dispense = async (id: string, medReq: (typeof meds.items)[number]) => {
    setBusyId(id);
    setFailure(undefined);
    try {
      await medplum.createResource({
        resourceType: 'MedicationDispense',
        meta: npMeta('medicationDispense'),
        status: 'completed',
        medicationCodeableConcept: medReq.medicationCodeableConcept,
        subject: medReq.subject,
        type: { coding: [{ system: SNOMED, code: '20673007', display: 'Dispensing' }], text: 'Dispensing' },
      });
      meds.reload();
    } catch (e) {
      setFailure(normalizeErrorString(e));
    } finally {
      setBusyId(undefined);
    }
  };

  if (meds.loading) return <LoadingState />;
  if (meds.error) return <ErrorState message={meds.error} onRetry={meds.reload} />;
  return (
    <View style={{ gap: Tk.s12 }}>
      <SectionHeader title="Dispense (active prescriptions)" />
      {failure && <Text style={[TkText.meta, { color: Tk.critical }]}>{failure}</Text>}
      {meds.items.length === 0 && <EmptyState icon="medkit-outline" title="No active prescriptions" />}
      {meds.items.map((m) => (
        <Card key={m.id} style={{ flexDirection: 'row', alignItems: 'center', gap: Tk.s12 }}>
          <View style={{ flex: 1 }}>
            <Text style={TkText.bodyMedium}>{conceptText(m.medicationCodeableConcept)}</Text>
            <Text style={TkText.meta}>{m.authoredOn?.slice(0, 10) ?? 'recent'}</Text>
          </View>
          <StatusPill label={m.status} tone="neutral" />
          <PillButton label={busyId === m.id ? '…' : 'Dispense'} tone="light" loading={busyId === m.id} onPress={() => dispense(m.id as string, m)} />
        </Card>
      ))}
    </View>
  );
}
