import { normalizeErrorString } from '@medplum/core';
import type { ServiceRequest } from '@medplum/fhirtypes';
import { useMedplum, useMedplumProfile } from '@medplum/react-hooks';
import { useState } from 'react';
import { Text, View } from 'react-native';

import { PayPanel } from '@/features/patient/pay-panel';
import { npMeta } from '@/fhir/np-core';
import { conceptText } from '@/fhir/records';
import { useFhirList } from '@/fhir/use-list';
import { Tk, TkText } from '@/theme/tokens';
import { Chips, PageHeader, Row } from '@/ui/form';
import { Card, EmptyState, ErrorState, LoadingState, PillButton, Screen, SectionHeader, StatusPill } from '@/ui/kit';

const LOINC = 'http://loinc.org';

/** Bookable tests (LOINC). */
const TESTS = [
  { key: '58410-2', label: 'Complete blood count' },
  { key: '4548-4', label: 'HbA1c' },
  { key: '57698-3', label: 'Lipid panel' },
  { key: '2339-0', label: 'Blood glucose' },
  { key: '3016-3', label: 'TSH' },
] as const;

const AMBULANCE_SYSTEM = 'urn:clinical-curator:service';

const dayOptions = Array.from({ length: 7 }, (_, i) => {
  const d = new Date(Date.now() + (i + 1) * 86_400_000);
  const iso = d.toISOString().slice(0, 10);
  return { key: iso, label: d.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' }) };
});

/** P8 Lab booking: a proposed ServiceRequest (LOINC code, preferred date); existing requests listed with status. */
export default function LabScreen() {
  const medplum = useMedplum();
  const profile = useMedplumProfile();
  const requests = useFhirList('ServiceRequest', { _sort: '-authored' }, 'ServiceRequest');
  const [test, setTest] = useState<(typeof TESTS)[number]['key']>(TESTS[0].key);
  const [day, setDay] = useState(dayOptions[0].key);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string>();
  const [payId, setPayId] = useState<string>();

  const book = async () => {
    if (profile?.resourceType !== 'Patient') return;
    const picked = TESTS.find((t) => t.key === test) ?? TESTS[0];
    setBusy(true);
    setFailure(undefined);
    try {
      const sr: ServiceRequest = {
        resourceType: 'ServiceRequest',
        meta: npMeta('serviceRequest'),
        status: 'active',
        intent: 'proposal',
        priority: 'routine',
        category: [{ coding: [{ system: 'http://snomed.info/sct', code: '108252007', display: 'Laboratory procedure' }] }],
        code: { coding: [{ system: LOINC, code: picked.key, display: picked.label }], text: picked.label },
        subject: { reference: `Patient/${profile.id}` },
        requester: { reference: `Patient/${profile.id}` },
        authoredOn: new Date().toISOString(),
        occurrenceDateTime: day,
      };
      await medplum.createResource(sr);
      requests.reload();
    } catch (e) {
      setFailure(normalizeErrorString(e));
    } finally {
      setBusy(false);
    }
  };

  const lab = requests.items.filter((r) => !r.code?.coding?.some((c) => c.system === AMBULANCE_SYSTEM));

  return (
    <Screen>
      <PageHeader title="Lab tests" resource="ServiceRequest" back />
      <Card style={{ gap: Tk.s12 }}>
        <SectionHeader title="Book a test" />
        <Chips options={TESTS.map((t) => ({ key: t.key, label: t.label }))} value={test} onChange={setTest} />
        <Text style={TkText.label}>Preferred day</Text>
        <Chips options={dayOptions} value={day} onChange={setDay} />
        {failure && <Text style={[TkText.meta, { color: Tk.critical }]}>{failure}</Text>}
        <PillButton label="Request test" tone="accent" loading={busy} onPress={book} />
      </Card>
      <SectionHeader title="Your requests" />
      {requests.loading ? <LoadingState /> : requests.error ? <ErrorState message={requests.error} onRetry={requests.reload} /> : lab.length === 0 ? (
        <EmptyState icon="flask-outline" title="No lab requests" />
      ) : (
        <View style={{ gap: Tk.s12 }}>
          {lab.map((r) => (
            <Card key={r.id} style={{ gap: Tk.s8 }}>
              <Row label={conceptText(r.code)} value={<StatusPill label={r.status} tone="neutral" />} />
              <Text style={TkText.meta}>{[r.intent, (r.occurrenceDateTime ?? r.authoredOn ?? '').slice(0, 10)].filter(Boolean).join(' · ')}</Text>
              {r.id && (
                <PillButton
                  label={payId === r.id ? 'Close pay' : 'Pay'}
                  tone="light"
                  icon="card-outline"
                  onPress={() => setPayId(payId === r.id ? undefined : r.id)}
                />
              )}
              {r.id && payId === r.id && (
                <PayPanel
                  target={{ key: r.id, label: conceptText(r.code), serviceReference: `ServiceRequest/${r.id}` }}
                  defaultAmountNpr={800}
                />
              )}
            </Card>
          ))}
        </View>
      )}
    </Screen>
  );
}
