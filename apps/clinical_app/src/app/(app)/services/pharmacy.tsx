import { normalizeErrorString } from '@medplum/core';
import type { CommunicationRequest, MedicationRequest } from '@medplum/fhirtypes';
import { useMedplum, useMedplumProfile } from '@medplum/react-hooks';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { PayPanel } from '@/features/patient/pay-panel';
import { refId } from '@/fhir/format';
import { conceptText } from '@/fhir/records';
import { useFhirList } from '@/fhir/use-list';
import { Tk, TkText } from '@/theme/tokens';
import { Chips, PageHeader } from '@/ui/form';
import { Card, EmptyState, ErrorState, LoadingState, PillButton, Screen, SectionHeader, StatusPill } from '@/ui/kit';

/** P8 Pharmacy: MedicationRequest list; "Request refill" creates a CommunicationRequest to the chosen pharmacy. */
export default function PharmacyScreen() {
  const medplum = useMedplum();
  const profile = useMedplumProfile();
  const meds = useFhirList('MedicationRequest');
  const requests = useFhirList('CommunicationRequest', {}, 'CommunicationRequest');
  const orgs = useFhirList('Organization');
  const pharmacies = orgs.items.filter((o) => o.type?.some((t) => t.text === 'Pharmacy'));
  const [pharmacyId, setPharmacyId] = useState<string>();
  const [busyId, setBusyId] = useState<string>();
  const [failure, setFailure] = useState<string>();
  const [payId, setPayId] = useState<string>();
  const chosen = pharmacyId ?? pharmacies[0]?.id;

  if (meds.loading || requests.loading || orgs.loading) return <Screen><LoadingState label="Loading medications…" /></Screen>;
  const error = meds.error ?? requests.error ?? orgs.error;
  if (error) return <Screen><ErrorState message={error} onRetry={meds.reload} /></Screen>;

  const pending = (m: MedicationRequest) =>
    requests.items.some((r) => r.status === 'active' && r.basedOn?.some((b) => refId(b) === m.id));

  const refill = async (m: MedicationRequest) => {
    if (profile?.resourceType !== 'Patient' || !chosen) return;
    setBusyId(m.id);
    setFailure(undefined);
    try {
      const request: CommunicationRequest = {
        resourceType: 'CommunicationRequest',
        status: 'active',
        subject: { reference: `Patient/${profile.id}` },
        requester: { reference: `Patient/${profile.id}` },
        sender: { reference: `Patient/${profile.id}` },
        recipient: [{ reference: `Organization/${chosen}` }],
        basedOn: [{ reference: `MedicationRequest/${m.id}` }],
        authoredOn: new Date().toISOString(),
        payload: [{ contentString: `Refill request: ${conceptText(m.medicationCodeableConcept)}` }],
      };
      await medplum.createResource(request);
      requests.reload();
    } catch (e) {
      setFailure(normalizeErrorString(e));
    } finally {
      setBusyId(undefined);
    }
  };

  return (
    <Screen>
      <PageHeader title="Pharmacy" resource="MedicationRequest · CommunicationRequest" back />
      {pharmacies.length > 0 && (
        <View style={{ gap: Tk.s8 }}>
          <Text style={TkText.label}>Send refill requests to</Text>
          <Chips options={pharmacies.map((p) => ({ key: p.id ?? '', label: p.name ?? 'Pharmacy' }))} value={chosen} onChange={setPharmacyId} />
        </View>
      )}
      {failure && <Text style={[TkText.meta, { color: Tk.critical }]}>{failure}</Text>}
      <SectionHeader title="Your medications" />
      {meds.items.length === 0 && <EmptyState icon="medkit-outline" title="No medications" />}
      {meds.items.map((m) => (
        <Card key={m.id} style={styles.row}>
          <View style={styles.grow}>
            <Text style={TkText.subtitle}>{conceptText(m.medicationCodeableConcept)}</Text>
            <Text style={TkText.meta}>{m.dosageInstruction?.[0]?.text ?? '—'}</Text>
          </View>
          <StatusPill label={m.status} tone={m.status === 'active' ? 'success' : 'neutral'} />
          {m.status === 'active' && m.id && (
            <PillButton
              label={payId === m.id ? 'Close pay' : 'Pay'}
              tone="light"
              icon="card-outline"
              onPress={() => setPayId(payId === m.id ? undefined : m.id)}
            />
          )}
          {m.status === 'active' &&
            (pending(m) ? (
              <StatusPill label="refill requested" tone="info" />
            ) : (
              <PillButton label="Request refill" tone="light" loading={busyId === m.id} onPress={() => refill(m)} />
            ))}
          {payId === m.id && m.id && (
            <PayPanel
              target={{ key: m.id, label: conceptText(m.medicationCodeableConcept), serviceReference: `MedicationRequest/${m.id}` }}
              defaultAmountNpr={650}
            />
          )}
        </Card>
      ))}
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: Tk.s12, flexWrap: 'wrap' },
  grow: { flex: 1, minWidth: 160, gap: Tk.s4 },
});
