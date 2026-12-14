import { normalizeErrorString } from '@medplum/core';
import type { DocumentReference, Task } from '@medplum/fhirtypes';
import { useMedplum } from '@medplum/react-hooks';
import { useState } from 'react';
import { Text, View } from 'react-native';

import { useAuth } from '@/auth/auth-context';
import { useFhirList } from '@/fhir/use-list';
import { Tk, TkText } from '@/theme/tokens';
import { Field, PageHeader } from '@/ui/form';
import { Card, PillButton, ResourceTag, Screen, SectionHeader, StatusPill } from '@/ui/kit';

/**
 * C10 NMC verification request. Submits a DocumentReference (a Binary record of
 * the licence details) plus a Task asking an admin to verify the practitioner.
 * A captured licence image/file needs a native build with a document picker;
 * on this build the licence details are stored as a text Binary (labelled).
 */
export default function PractitionerVerificationScreen() {
  const medplum = useMedplum();
  const { user } = useAuth();
  const practitionerRef = user?.fhirRef ?? '';

  // `for` is a resource element, not a search param on this server; `requester` is.
  const tasks = useFhirList('Task', practitionerRef ? { requester: practitionerRef } : { _id: 'none' }, 'Task');
  const [nmc, setNmc] = useState('');
  const [licence, setLicence] = useState('');
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string>();
  const [ok, setOk] = useState<string>();

  const pending = tasks.items.find((t: Task) => t.status === 'requested' || t.status === 'accepted');

  const submit = async () => {
    if (!practitionerRef.startsWith('Practitioner/')) {
      setFailure('Only a signed-in practitioner can submit verification.');
      return;
    }
    if (!nmc.trim()) {
      setFailure('NMC number is required.');
      return;
    }
    setBusy(true);
    setFailure(undefined);
    setOk(undefined);
    try {
      const data = new TextEncoder().encode(`NMC number: ${nmc}\n${licence}\nSubmitted ${new Date().toISOString()}`);
      const binary = await medplum.createBinary({ data, contentType: 'text/plain' });
      const doc = await medplum.createResource<DocumentReference>({
        resourceType: 'DocumentReference',
        status: 'current',
        type: { coding: [{ system: 'http://loinc.org', code: '42411-6', display: 'Physician identity/prescriptive authority' }], text: 'NMC licence' },
        subject: { reference: practitionerRef },
        date: new Date().toISOString(),
        content: [{ attachment: { url: `Binary/${binary.id}`, contentType: 'text/plain', title: 'NMC licence' } }],
      });
      await medplum.createResource<Task>({
        resourceType: 'Task',
        status: 'requested',
        intent: 'order',
        for: { reference: practitionerRef },
        requester: { reference: practitionerRef },
        focus: doc.id ? { reference: `DocumentReference/${doc.id}` } : undefined,
        description: `NMC licence verification request for ${nmc.trim()}`,
        authoredOn: new Date().toISOString(),
      });
      setOk('Verification submitted. An admin will review it.');
      tasks.reload();
    } catch (e) {
      setFailure(normalizeErrorString(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen>
      <PageHeader title="NMC verification" resource="Practitioner" back />
      <Card style={{ gap: Tk.s8 }}>
        <SectionHeader title="Current status" />
        {tasks.loading ? (
          <Text style={TkText.meta}>Checking…</Text>
        ) : tasks.error ? (
          <Text style={[TkText.meta, { color: Tk.critical }]}>{tasks.error}</Text>
        ) : pending ? (
          <StatusPill label={`Verification ${pending.status}`} tone="warning" />
        ) : (
          <StatusPill label="Not submitted" tone="neutral" />
        )}
      </Card>

      <Card style={{ gap: Tk.s16 }}>
        <View style={{ gap: Tk.s4 }}>
          <ResourceTag name="DocumentReference" />
          <SectionHeader title="Submit licence" />
        </View>
        <Field label="NMC number" value={nmc} onChangeText={setNmc} placeholder="NMC-12345" keyboardType="numbers-and-punctuation" />
        <Field label="Licence details" value={licence} onChangeText={setLicence} multiline placeholder="Issuing council, expiry date, specialisation" />
        <Text style={TkText.meta}>
          A captured licence file/photo requires a native build with a document picker; the details above are stored as a text Binary and linked to the Task.
        </Text>
        {failure && <Text style={[TkText.meta, { color: Tk.critical }]}>{failure}</Text>}
        {ok && <Text style={[TkText.meta, { color: Tk.success }]}>{ok}</Text>}
        <PillButton label="Submit verification" tone="accent" icon="shield-checkmark-outline" loading={busy} onPress={submit} block />
      </Card>
    </Screen>
  );
}
