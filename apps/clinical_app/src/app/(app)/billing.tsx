import { normalizeErrorString } from '@medplum/core';
import type { Claim, Patient } from '@medplum/fhirtypes';
import { useMedplum } from '@medplum/react-hooks';
import { useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { useAuth } from '@/auth/auth-context';
import { PatientPicker } from '@/features/practitioner/patient-picker';
import { useFhirList } from '@/fhir/use-list';
import { Tk, TkText } from '@/theme/tokens';
import { Chips, Field, PageHeader, Row } from '@/ui/form';
import { Card, EmptyState, ErrorState, LoadingState, PillButton, Screen, SectionHeader, StatusPill } from '@/ui/kit';

/** Billing & insurance: coverage list, claims list and claim creation (NPR). */
export default function BillingScreen() {
  const medplum = useMedplum();
  const { user } = useAuth();
  const coverages = useFhirList('Coverage', { _count: 300 }, 'Coverage');
  const claims = useFhirList('Claim', { _sort: '-created', _count: 300 }, 'Claim');
  const patients = useFhirList('Patient', { _count: 500 });
  const [patientId, setPatientId] = useState<string>();
  const [coverageId, setCoverageId] = useState<string>();
  const [service, setService] = useState('Consultation');
  const [amount, setAmount] = useState('500');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string>();

  const patientMap = useMemo(() => {
    const map: Record<string, Patient> = {};
    for (const p of patients.items) if (p.id) map[p.id] = p;
    return map;
  }, [patients.items]);

  const patientCoverages = patientId
    ? coverages.items.filter((c) => c.beneficiary?.reference === `Patient/${patientId}`)
    : coverages.items;

  const createClaim = async () => {
    if (!patientId) {
      setMessage('Choose a patient.');
      return;
    }
    if (!coverageId) {
      setMessage('Choose a coverage/insurer.');
      return;
    }
    const net = Number(amount);
    if (!Number.isFinite(net) || net <= 0) {
      setMessage('Enter a valid amount.');
      return;
    }
    setBusy(true);
    setMessage(undefined);
    try {
      await medplum.createResource<Claim>({
        resourceType: 'Claim',
        status: 'active',
        type: {
          coding: [{ system: 'http://terminology.hl7.org/CodeSystem/claim-type', code: 'professional', display: 'Professional' }],
        },
        use: 'claim',
        patient: { reference: `Patient/${patientId}` },
        created: new Date().toISOString(),
        provider: { reference: user?.fhirRef ?? '' },
        priority: { coding: [{ system: 'http://terminology.hl7.org/CodeSystem/processpriority', code: 'normal', display: 'Normal' }] },
        insurance: [{ sequence: 1, focal: true, coverage: { reference: `Coverage/${coverageId}` } }],
        item: [{ sequence: 1, productOrService: { text: service.trim() || 'Service' }, net: { value: net, currency: 'NPR' } }],
        total: { value: net, currency: 'NPR' },
      });
      setMessage('Claim created.');
      claims.reload();
    } catch (e) {
      setMessage(normalizeErrorString(e));
    } finally {
      setBusy(false);
    }
  };

  if (coverages.loading || claims.loading || patients.loading) return <Screen><LoadingState label="Loading billing…" /></Screen>;
  const error = coverages.error ?? claims.error;
  if (error) return <Screen><ErrorState message={error} onRetry={claims.reload} /></Screen>;

  return (
    <Screen>
      <PageHeader title="Billing & insurance" resource="Coverage · Claim" back />
      <Card style={{ gap: Tk.s12 }}>
        <SectionHeader title="New claim" />
        <PatientPicker value={patientId} onChange={(id) => { setPatientId(id); setCoverageId(undefined); }} />
        <Text style={TkText.label}>Coverage</Text>
        <Chips
          options={patientCoverages.map((c) => ({ key: c.id ?? '', label: `${c.type?.text ?? c.subscriberId ?? 'Coverage'} · ${c.status}` }))}
          value={coverageId}
          onChange={setCoverageId}
        />
        <Field label="Service" value={service} onChangeText={setService} placeholder="Consultation, Lab panel…" />
        <Field label="Amount (NPR)" value={amount} onChangeText={setAmount} keyboardType="decimal-pad" />
        {message && <Text style={TkText.meta}>{message}</Text>}
        <PillButton label="Create claim" tone="accent" loading={busy} onPress={createClaim} />
      </Card>

      <SectionHeader title={`Claims (${claims.items.length})`} />
      {claims.items.length === 0 ? (
        <EmptyState icon="receipt-outline" title="No claims yet" />
      ) : (
        <View style={{ gap: Tk.s12 }}>
          {claims.items.map((claim) => {
            const pid = claim.patient?.reference?.split('/')[1];
            const patient = pid ? patientMap[pid] : undefined;
            const item = claim.item?.[0];
            return (
              <Card key={claim.id} style={styles.card}>
                <View style={styles.top}>
                  <View style={{ flex: 1 }}>
                    <Text style={TkText.title}>{item?.productOrService?.text ?? 'Claim'}</Text>
                    <Text style={TkText.meta}>
                      {[patient?.name?.[0]?.text ?? [patient?.name?.[0]?.given?.join(' '), patient?.name?.[0]?.family].filter(Boolean).join(' '), claim.created?.slice(0, 10)]
                        .filter(Boolean)
                        .join(' · ')}
                    </Text>
                  </View>
                  <StatusPill label={claim.status} tone={claim.status === 'active' ? 'info' : 'neutral'} />
                </View>
                <Row label="Total" value={`${claim.total?.value ?? item?.net?.value ?? 0} ${claim.total?.currency ?? item?.net?.currency ?? 'NPR'}`} />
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
});
