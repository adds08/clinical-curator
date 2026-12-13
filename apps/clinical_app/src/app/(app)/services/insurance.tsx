import { normalizeErrorString } from '@medplum/core';
import type { Claim, Coverage } from '@medplum/fhirtypes';
import { useMedplum, useMedplumProfile } from '@medplum/react-hooks';
import { useState } from 'react';
import { Text, View } from 'react-native';

import { refId } from '@/fhir/format';
import { conceptText } from '@/fhir/records';
import { useFhirList } from '@/fhir/use-list';
import { Tk, TkText } from '@/theme/tokens';
import { Chips, Field, PageHeader, Row } from '@/ui/form';
import { Card, EmptyState, ErrorState, LoadingState, PillButton, Screen, SectionHeader, StatusPill } from '@/ui/kit';

/** P8 Insurance: Coverage + Claim list, and a simple claim submission (status active, total in NPR). */
export default function InsuranceScreen() {
  const medplum = useMedplum();
  const profile = useMedplumProfile();
  const coverage = useFhirList('Coverage');
  const claims = useFhirList('Claim', { _sort: '-created' }, 'Claim');
  const orgs = useFhirList('Organization');
  const hospitals = orgs.items.filter((o) => o.type?.some((t) => t.text === 'Hospital'));
  const [providerId, setProviderId] = useState<string>();
  const [amount, setAmount] = useState('');
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string>();

  if (coverage.loading || claims.loading || orgs.loading) return <Screen><LoadingState label="Loading insurance…" /></Screen>;
  const error = coverage.error ?? claims.error ?? orgs.error;
  if (error) return <Screen><ErrorState message={error} onRetry={coverage.reload} /></Screen>;

  const active = coverage.items.find((c: Coverage) => c.status === 'active');
  const provider = providerId ?? hospitals[0]?.id;
  const nameOf = (id?: string) => orgs.items.find((o) => o.id === id)?.name ?? '—';

  const submit = async () => {
    const value = Number(amount);
    if (profile?.resourceType !== 'Patient' || !active?.id || !provider) return;
    if (!Number.isFinite(value) || value <= 0) {
      setFailure('Enter the claim amount in NPR.');
      return;
    }
    setBusy(true);
    setFailure(undefined);
    try {
      const claim: Claim = {
        resourceType: 'Claim',
        status: 'active',
        type: { coding: [{ system: 'http://terminology.hl7.org/CodeSystem/claim-type', code: 'professional' }] },
        use: 'claim',
        patient: { reference: `Patient/${profile.id}` },
        created: new Date().toISOString(),
        provider: { reference: `Organization/${provider}` },
        priority: { coding: [{ system: 'http://terminology.hl7.org/CodeSystem/processpriority', code: 'normal' }] },
        insurance: [{ sequence: 1, focal: true, coverage: { reference: `Coverage/${active.id}` } }],
        total: { value, currency: 'NPR' },
      };
      await medplum.createResource(claim);
      setAmount('');
      claims.reload();
    } catch (e) {
      setFailure(normalizeErrorString(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen>
      <PageHeader title="Insurance" resource="Coverage · Claim" back />
      {coverage.items.length === 0 ? (
        <EmptyState icon="shield-outline" title="No coverage on file" body="Ask your insurer or facility to add your Coverage." />
      ) : (
        coverage.items.map((c) => (
          <Card key={c.id} tone={c.id === active?.id ? 'accent' : 'neutral'} style={{ gap: Tk.s8 }}>
            <StatusPill label={c.status} tone={c.status === 'active' ? 'accent' : 'neutral'} />
            <Text style={[TkText.title, c.id === active?.id && { color: Tk.onAccent }]}>{nameOf(refId(c.payor?.[0]))}</Text>
            <Text style={[TkText.body, c.id === active?.id && { color: Tk.onAccent }]}>
              {[c.subscriberId, c.type && conceptText(c.type), c.period?.end && `until ${c.period.end.slice(0, 10)}`].filter(Boolean).join(' · ')}
            </Text>
          </Card>
        ))
      )}
      {active && (
        <Card style={{ gap: Tk.s12 }}>
          <SectionHeader title="Submit a claim" />
          {hospitals.length > 0 && <Chips options={hospitals.map((h) => ({ key: h.id ?? '', label: h.name ?? 'Hospital' }))} value={provider} onChange={setProviderId} />}
          <Field label="Amount (NPR)" value={amount} onChangeText={setAmount} keyboardType="decimal-pad" />
          {failure && <Text style={[TkText.meta, { color: Tk.critical }]}>{failure}</Text>}
          <PillButton label="Submit claim" loading={busy} onPress={submit} />
        </Card>
      )}
      <SectionHeader title="Claims" />
      {claims.items.length === 0 ? <EmptyState icon="receipt-outline" title="No claims" /> : (
        <View style={{ gap: Tk.s12 }}>
          {claims.items.map((c) => (
            <Card key={c.id} style={{ gap: Tk.s8 }}>
              <Row label={nameOf(refId(c.provider))} value={<StatusPill label={c.status} tone={c.status === 'active' ? 'success' : 'neutral'} />} />
              <Text style={TkText.meta}>{`${c.total?.currency ?? ''} ${c.total?.value ?? '—'} · ${c.created.slice(0, 10)}`}</Text>
            </Card>
          ))}
        </View>
      )}
    </Screen>
  );
}
