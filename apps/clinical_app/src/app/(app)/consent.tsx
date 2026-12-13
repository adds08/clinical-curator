import { normalizeErrorString } from '@medplum/core';
import type { Consent } from '@medplum/fhirtypes';
import { useMedplum, useMedplumProfile } from '@medplum/react-hooks';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { consentPractitionerId, newConsent } from '@/fhir/consent';
import { formatName, specialtyOf } from '@/fhir/format';
import { useFhirList } from '@/fhir/use-list';
import { Tk, TkText } from '@/theme/tokens';
import { PageHeader } from '@/ui/form';
import { Avatar, Card, EmptyState, ErrorState, LoadingState, PillButton, Screen, SectionHeader, StatusPill } from '@/ui/kit';

/** P5 Consent: grant or revoke a Practitioner's access to the record (Consent.status active ↔ inactive). */
export default function ConsentScreen() {
  const medplum = useMedplum();
  const profile = useMedplumProfile();
  const consents = useFhirList('Consent', {}, 'Consent');
  const practitioners = useFhirList('Practitioner', { active: 'true' });
  const roles = useFhirList('PractitionerRole');
  const [busyId, setBusyId] = useState<string>();
  const [failure, setFailure] = useState<string>();

  if (consents.loading || practitioners.loading) return <Screen><LoadingState label="Loading Consents…" /></Screen>;
  const error = consents.error ?? practitioners.error;
  if (error) return <Screen><ErrorState message={error} onRetry={consents.reload} /></Screen>;

  const run = async (id: string, action: () => Promise<unknown>) => {
    setBusyId(id);
    setFailure(undefined);
    try {
      await action();
      consents.reload();
    } catch (e) {
      setFailure(normalizeErrorString(e));
    } finally {
      setBusyId(undefined);
    }
  };

  const activeFor = (pid?: string) => consents.items.find((c) => c.status === 'active' && consentPractitionerId(c) === pid);

  return (
    <Screen>
      <PageHeader title="Consent" resource="Consent" back />
      <Text style={TkText.body}>Choose which Practitioners may read your record. You can revoke access at any time.</Text>
      {failure && <Text style={[TkText.meta, { color: Tk.critical }]}>{failure}</Text>}
      <View style={{ gap: Tk.s12 }}>
        <SectionHeader title="Practitioners" />
        {practitioners.items.length === 0 && <EmptyState icon="people-outline" title="No Practitioners" />}
        {practitioners.items.map((p) => {
          const active = activeFor(p.id);
          const name = formatName(p.name);
          return (
            <Card key={p.id} style={styles.row}>
              <Avatar name={name} size={40} />
              <View style={styles.grow}>
                <Text style={TkText.subtitle}>{name}</Text>
                <Text style={TkText.meta}>{specialtyOf(p.id, roles.items) ?? 'Practitioner'}</Text>
              </View>
              {active ? (
                <View style={styles.actions}>
                  <StatusPill label="active" tone="success" />
                  <PillButton label="Revoke" tone="light" loading={busyId === p.id} onPress={() => run(p.id ?? '', () => medplum.updateResource<Consent>({ ...active, status: 'inactive' }))} />
                </View>
              ) : (
                <PillButton
                  label="Grant"
                  loading={busyId === p.id}
                  onPress={() => profile && run(p.id ?? '', () => medplum.createResource(newConsent({ reference: `Patient/${profile.id}` }, { reference: `Practitioner/${p.id}` })))}
                />
              )}
            </Card>
          );
        })}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: Tk.s12, flexWrap: 'wrap' },
  grow: { flex: 1, minWidth: 140 },
  actions: { flexDirection: 'row', alignItems: 'center', gap: Tk.s8 },
});
