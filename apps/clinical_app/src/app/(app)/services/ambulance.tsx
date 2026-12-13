import { normalizeErrorString } from '@medplum/core';
import type { ServiceRequest, Task } from '@medplum/fhirtypes';
import { useMedplum, useMedplumProfile } from '@medplum/react-hooks';
import { useState } from 'react';
import { Text, View } from 'react-native';

import { refId } from '@/fhir/format';
import { useFhirList } from '@/fhir/use-list';
import { Tk, TkText } from '@/theme/tokens';
import { Field, PageHeader } from '@/ui/form';
import { Card, EmptyState, ErrorState, LoadingState, PillButton, Screen, SectionHeader, StatusPill, type StatusTone } from '@/ui/kit';

const AMBULANCE_SYSTEM = 'urn:clinical-curator:service';

const STEPS: { status: Task['status']; label: string }[] = [
  { status: 'requested', label: 'Requested' },
  { status: 'accepted', label: 'Accepted' },
  { status: 'in-progress', label: 'On the way' },
  { status: 'completed', label: 'Completed' },
];

const tone = (s: Task['status']): StatusTone => (s === 'completed' ? 'success' : s === 'cancelled' || s === 'failed' || s === 'rejected' ? 'critical' : s === 'requested' ? 'warning' : 'info');

/** P8 Ambulance: ServiceRequest (stat) → ambulance-dispatch Bot creates a Task; status updates live via subscriptions. */
export default function AmbulanceScreen() {
  const medplum = useMedplum();
  const profile = useMedplumProfile();
  const requests = useFhirList('ServiceRequest', { _sort: '-authored' }, 'ServiceRequest');
  const tasks = useFhirList('Task', {}, 'Task');
  const [pickup, setPickup] = useState('');
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string>();

  if (requests.loading && requests.items.length === 0) return <Screen><LoadingState /></Screen>;
  if (requests.error) return <Screen><ErrorState message={requests.error} onRetry={requests.reload} /></Screen>;

  const ambulance = requests.items.filter((r) => r.code?.coding?.some((c) => c.system === AMBULANCE_SYSTEM && c.code === 'ambulance'));
  const taskFor = (r: ServiceRequest) => tasks.items.find((t) => refId(t.focus) === r.id);
  const open = ambulance.some((r) => r.status === 'active');

  const request = async () => {
    if (profile?.resourceType !== 'Patient') return;
    if (!pickup.trim()) {
      setFailure('Enter the pickup address.');
      return;
    }
    setBusy(true);
    setFailure(undefined);
    try {
      await medplum.createResource<ServiceRequest>({
        resourceType: 'ServiceRequest',
        status: 'active',
        intent: 'order',
        priority: 'stat',
        code: { coding: [{ system: AMBULANCE_SYSTEM, code: 'ambulance', display: 'Ambulance' }], text: 'Ambulance' },
        subject: { reference: `Patient/${profile.id}` },
        requester: { reference: `Patient/${profile.id}` },
        authoredOn: new Date().toISOString(),
        note: [{ text: `Pickup: ${pickup.trim()}` }],
      });
      setPickup('');
      requests.reload();
    } catch (e) {
      setFailure(normalizeErrorString(e));
    } finally {
      setBusy(false);
    }
  };

  const cancel = async (r: ServiceRequest) => {
    try {
      await medplum.updateResource<ServiceRequest>({ ...r, status: 'revoked' });
      requests.reload();
    } catch (e) {
      setFailure(normalizeErrorString(e));
    }
  };

  return (
    <Screen>
      <PageHeader title="Ambulance" resource="ServiceRequest · Task" back />
      <Card style={{ gap: Tk.s12 }}>
        <Text style={TkText.body}>In a life-threatening emergency, call your local emergency number first. This sends a request to the facility dispatcher; it does not track a vehicle.</Text>
        <Field label="Pickup address" value={pickup} onChangeText={setPickup} multiline />
        {failure && <Text style={[TkText.meta, { color: Tk.critical }]}>{failure}</Text>}
        <PillButton label={open ? 'A request is already open' : 'Request ambulance'} tone="accent" loading={busy} onPress={open ? undefined : request} />
      </Card>
      <SectionHeader title="Requests" />
      {ambulance.length === 0 ? <EmptyState icon="car-outline" title="No ambulance requests" /> : (
        <View style={{ gap: Tk.s12 }}>
          {ambulance.map((r) => {
            const task = taskFor(r);
            const status = task?.status ?? 'requested';
            return (
              <Card key={r.id} style={{ gap: Tk.s8 }}>
                <StatusPill label={r.status === 'revoked' ? 'cancelled by you' : STEPS.find((s) => s.status === status)?.label ?? status} tone={r.status === 'revoked' ? 'critical' : tone(status)} />
                <Text style={TkText.body}>{r.note?.[0]?.text}</Text>
                <Text style={TkText.meta}>{(r.authoredOn ?? '').replace('T', ' ').slice(0, 16)}</Text>
                {r.status === 'active' && status !== 'completed' && <PillButton label="Cancel request" tone="light" onPress={() => cancel(r)} />}
              </Card>
            );
          })}
        </View>
      )}
    </Screen>
  );
}
