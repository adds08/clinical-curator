import { normalizeErrorString } from '@medplum/core';
import { useMedplum } from '@medplum/react-hooks';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { useAuth } from '@/auth/auth-context';
import { buildEncounter } from '@/fhir/encounters';
import { formatName } from '@/fhir/format';
import { NP_CORE_SYSTEM } from '@/fhir/np-core';
import { useFhirList } from '@/fhir/use-list';
import { Tk, TkText } from '@/theme/tokens';
import { PageHeader } from '@/ui/form';
import { Card, EmptyState, ErrorState, LoadingState, Screen } from '@/ui/kit';

/** C5 start: pick a patient and open a live in-progress Encounter. */
export default function NewEncounterScreen() {
  const medplum = useMedplum();
  const { user } = useAuth();
  const patients = useFhirList('Patient', { _sort: 'name' });
  const [q, setQ] = useState('');
  const [busyId, setBusyId] = useState<string>();
  const [failure, setFailure] = useState<string>();

  const term = q.trim().toLowerCase();
  const filtered = patients.items.filter((p) => !term || formatName(p.name).toLowerCase().includes(term));

  const start = async (patientId: string) => {
    if (!user?.fhirRef.startsWith('Practitioner/')) {
      setFailure('Encounters can only be started by a Practitioner.');
      return;
    }
    setBusyId(patientId);
    setFailure(undefined);
    try {
      let facilityNhfr = 'DEMO-NHFR-0001';
      let serviceProvider: { reference: string } | undefined;
      try {
        const roles = await medplum.searchResources('PractitionerRole', { practitioner: user.fhirRef, _count: 20 });
        const orgRef = roles[0]?.organization?.reference;
        if (orgRef?.startsWith('Organization/')) {
          const org = await medplum.readResource('Organization', orgRef.slice('Organization/'.length));
          const code = org.identifier?.find((i) => i.system === NP_CORE_SYSTEM.nhfr)?.value;
          if (code) facilityNhfr = code;
          serviceProvider = { reference: orgRef };
        }
      } catch {
        // Facility lookup is best-effort; the encounter still records under the demo facility namespace.
      }
      const encounter = await medplum.createResource(
        buildEncounter({ reference: `Patient/${patientId}` }, { reference: user.fhirRef }, undefined, facilityNhfr, serviceProvider),
      );
      router.replace(`/encounters/${encounter.id}` as never);
    } catch (e) {
      setFailure(normalizeErrorString(e));
      setBusyId(undefined);
    }
  };

  return (
    <Screen>
      <PageHeader title="Start encounter" resource="Encounter" back />
      <TextInput
        style={styles.search}
        value={q}
        onChangeText={setQ}
        placeholder="Search patient"
        placeholderTextColor={Tk.muted}
        autoCapitalize="none"
      />
      {failure && <Text style={[TkText.meta, { color: Tk.critical }]}>{failure}</Text>}
      {patients.loading ? (
        <LoadingState />
      ) : patients.error ? (
        <ErrorState message={patients.error} onRetry={patients.reload} />
      ) : filtered.length === 0 ? (
        <EmptyState icon="people-outline" title="No patients" />
      ) : (
        <View>
          {filtered.map((p) => (
            <Card key={p.id} style={{ gap: Tk.s8 }}>
              <Pressable
                disabled={busyId === p.id}
                onPress={() => start(p.id as string)}
                style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
                <Text style={styles.name}>{formatName(p.name)}</Text>
                <Text style={[TkText.meta, { color: Tk.accent }]}>{busyId === p.id ? 'Opening…' : 'Start →'}</Text>
              </Pressable>
            </Card>
          ))}
        </View>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  search: { ...TkText.body, backgroundColor: Tk.card, borderRadius: Tk.rPill, paddingHorizontal: Tk.s16, paddingVertical: Tk.s12, minHeight: 44, marginBottom: Tk.s12 },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: Tk.s4 },
  name: { ...TkText.bodyMedium },
  pressed: { opacity: 0.6 },
});
