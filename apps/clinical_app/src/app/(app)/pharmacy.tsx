import { normalizeErrorString } from '@medplum/core';
import type { MedicationAdministration, MedicationDispense, MedicationRequest, Patient } from '@medplum/fhirtypes';
import { useMedplum } from '@medplum/react-hooks';
import { useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { useAuth } from '@/auth/auth-context';
import { npMeta } from '@/fhir/np-core';
import { conceptText } from '@/fhir/records';
import { useFhirList } from '@/fhir/use-list';
import { Tk, TkText } from '@/theme/tokens';
import { PageHeader, Row } from '@/ui/form';
import { Card, EmptyState, ErrorState, LoadingState, PillButton, Screen, SectionHeader, StatusPill } from '@/ui/kit';

/** Pharmacy & MAR: dispense active prescriptions and record administrations. */
export default function PharmacyScreen() {
  const medplum = useMedplum();
  const { user } = useAuth();
  const requests = useFhirList('MedicationRequest', { _sort: '-authored-on', _count: 300 }, 'MedicationRequest');
  const dispenses = useFhirList('MedicationDispense', { _count: 300 }, 'MedicationDispense');
  const administrations = useFhirList('MedicationAdministration', { _count: 300 }, 'MedicationAdministration');
  const patients = useFhirList('Patient', { _count: 500 });
  const [busyId, setBusyId] = useState<string>();
  const [failure, setFailure] = useState<string>();
  const [ok, setOk] = useState<string>();

  const patientMap = useMemo(() => {
    const map: Record<string, Patient> = {};
    for (const p of patients.items) if (p.id) map[p.id] = p;
    return map;
  }, [patients.items]);

  const dispensedFor = (req: MedicationRequest) =>
    dispenses.items.some((d) => d.authorizingPrescription?.some((p) => p.reference === `MedicationRequest/${req.id}`));
  const administeredFor = (req: MedicationRequest) =>
    administrations.items.some((a) => a.request?.reference === `MedicationRequest/${req.id}`);

  const actorRef = user?.fhirRef;

  const dispense = async (req: MedicationRequest) => {
    if (!req.id || !actorRef) return;
    setBusyId(req.id);
    setFailure(undefined);
    setOk(undefined);
    try {
      await medplum.createResource<MedicationDispense>({
        resourceType: 'MedicationDispense',
        meta: npMeta('medicationDispense'),
        status: 'completed',
        medicationCodeableConcept: req.medicationCodeableConcept,
        subject: req.subject,
        context: req.encounter,
        authorizingPrescription: [{ reference: `MedicationRequest/${req.id}` }],
        performer: [{ actor: { reference: actorRef } }],
        whenHandedOver: new Date().toISOString(),
      });
      setOk('Medication dispensed.');
      dispenses.reload();
    } catch (e) {
      setFailure(normalizeErrorString(e));
    } finally {
      setBusyId(undefined);
    }
  };

  const administer = async (req: MedicationRequest) => {
    if (!req.id || !actorRef) return;
    setBusyId(req.id);
    setFailure(undefined);
    setOk(undefined);
    try {
      await medplum.createResource<MedicationAdministration>({
        resourceType: 'MedicationAdministration',
        meta: npMeta('medicationAdministration'),
        status: 'completed',
        medicationCodeableConcept: req.medicationCodeableConcept,
        subject: req.subject,
        context: req.encounter,
        effectiveDateTime: new Date().toISOString(),
        request: { reference: `MedicationRequest/${req.id}` },
        performer: [{ actor: { reference: actorRef } }],
      });
      setOk('Administration recorded.');
      administrations.reload();
    } catch (e) {
      setFailure(normalizeErrorString(e));
    } finally {
      setBusyId(undefined);
    }
  };

  if (requests.loading || patients.loading) return <Screen><LoadingState label="Loading prescriptions…" /></Screen>;
  if (requests.error) return <Screen><ErrorState message={requests.error} onRetry={requests.reload} /></Screen>;

  return (
    <Screen>
      <PageHeader title="Pharmacy & MAR" resource="MedicationRequest · MedicationDispense · MedicationAdministration" back />
      {failure && <Text style={[TkText.meta, { color: Tk.critical }]}>{failure}</Text>}
      {ok && <Text style={[TkText.meta, { color: Tk.success }]}>{ok}</Text>}
      <SectionHeader title={`Prescriptions (${requests.items.length})`} />
      {requests.items.length === 0 ? (
        <EmptyState icon="medkit-outline" title="No prescriptions" />
      ) : (
        <View style={{ gap: Tk.s12 }}>
          {requests.items.map((req) => {
            const pid = req.subject?.reference?.split('/')[1];
            const patient = pid ? patientMap[pid] : undefined;
            const dispensed = dispensedFor(req);
            const administered = administeredFor(req);
            const busy = busyId === req.id;
            return (
              <Card key={req.id} style={styles.card}>
                <View style={styles.top}>
                  <View style={{ flex: 1 }}>
                    <Text style={TkText.title}>{conceptText(req.medicationCodeableConcept) ?? 'Medication'}</Text>
                    <Text style={TkText.meta}>
                      {[patient?.name?.[0]?.text ?? [patient?.name?.[0]?.given?.join(' '), patient?.name?.[0]?.family].filter(Boolean).join(' '), req.dosageInstruction?.[0]?.text, req.authoredOn?.slice(0, 10)]
                        .filter(Boolean)
                        .join(' · ')}
                    </Text>
                  </View>
                  <StatusPill label={req.status} tone={req.status === 'active' ? 'success' : 'neutral'} />
                </View>
                <Row label="Dispensed" value={dispensed ? 'Yes' : 'No'} />
                <Row label="Administered" value={administered ? 'Yes' : 'No'} />
                <View style={styles.actions}>
                  {!dispensed && <PillButton label="Dispense" tone="accent" loading={busy} onPress={() => dispense(req)} />}
                  {!administered && <PillButton label="Record administration" tone="light" loading={busy} onPress={() => administer(req)} />}
                </View>
              </Card>
            );
          })}
        </View>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: { gap: Tk.s8 },
  top: { flexDirection: 'row', alignItems: 'center', gap: Tk.s12 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: Tk.s8 },
});
