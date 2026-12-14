import type { Patient } from '@medplum/fhirtypes';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { formatName } from '@/fhir/format';
import { useFhirList } from '@/fhir/use-list';
import { Tk, TkText } from '@/theme/tokens';
import { useLayout } from '@/theme/use-layout';
import { PageHeader } from '@/ui/form';
import { Card, EmptyState, ErrorState, LoadingState, PillButton, Screen } from '@/ui/kit';
import { go } from '@/ui/nav';

/** C2 Patients directory: searchable list — table on wide screens, cards on phones. */
export default function PatientsScreen() {
  const { wide } = useLayout();
  const patients = useFhirList('Patient', { _sort: 'name' }, 'Patient');
  const [q, setQ] = useState('');

  const term = q.trim().toLowerCase();
  const filtered = patients.items.filter((p) => !term || formatName(p.name).toLowerCase().includes(term));

  return (
    <Screen>
      <PageHeader title="Patients" resource="Patient" />
      <View style={{ gap: Tk.s12 }}>
        <TextInput
          style={styles.search}
          value={q}
          onChangeText={setQ}
          placeholder="Search by name"
          placeholderTextColor={Tk.muted}
          autoCapitalize="none"
        />
        <PillButton label="Add Patient" tone="accent" icon="add" onPress={() => go('/patients/new')} />
      </View>

      {patients.loading ? (
        <LoadingState label="Loading patients…" />
      ) : patients.error ? (
        <ErrorState message={patients.error} onRetry={patients.reload} />
      ) : filtered.length === 0 ? (
        <EmptyState icon="people-outline" title="No patients" body={term ? 'No match for that name.' : 'Add your first patient.'} />
      ) : wide ? (
        <PatientsTable rows={filtered} />
      ) : (
        <View style={{ gap: Tk.s12 }}>
          {filtered.map((p) => (
            <PatientCard key={p.id} patient={p} />
          ))}
        </View>
      )}
    </Screen>
  );
}

function open(p: Patient) {
  go(`/patients/${p.id}`);
}

function demographic(p: Patient): string {
  const gender = p.gender ?? '—';
  const age = p.birthDate ? `${ageFrom(p.birthDate)}y` : '';
  return [gender !== 'unknown' ? gender : '', age].filter(Boolean).join(' · ') || '—';
}

function PatientsTable({ rows }: { rows: Patient[] }) {
  return (
    <Card style={{ gap: Tk.s8 }}>
      <View style={[styles.row, styles.head]}>
        <Text style={[TkText.label, styles.cName]}>Name</Text>
        <Text style={[TkText.label, styles.cMid]}>Gender · Age</Text>
        <Text style={[TkText.label, styles.cMid]}>Phone</Text>
        <Text style={[TkText.label, styles.cMid]}>City</Text>
      </View>
      {rows.map((p) => (
        <Pressable key={p.id} onPress={() => open(p)} style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
          <Text style={[TkText.bodyMedium, styles.cName]} numberOfLines={1}>
            {formatName(p.name)}
          </Text>
          <Text style={[TkText.body, styles.cMid]}>{demographic(p)}</Text>
          <Text style={[TkText.body, styles.cMid]} numberOfLines={1}>
            {p.telecom?.find((t) => t.system === 'phone')?.value ?? '—'}
          </Text>
          <Text style={[TkText.body, styles.cMid]} numberOfLines={1}>
            {p.address?.[0]?.city ?? '—'}
          </Text>
        </Pressable>
      ))}
    </Card>
  );
}

function PatientCard({ patient: p }: { patient: Patient }) {
  return (
    <Card style={{ gap: Tk.s4 }} onPress={() => open(p)}>
      <Text style={TkText.bodyMedium}>{formatName(p.name)}</Text>
      <Text style={TkText.meta}>
        {[demographic(p), p.address?.[0]?.city].filter((x) => x && x !== '—').join(' · ')}
      </Text>
    </Card>
  );
}

function ageFrom(birthDate: string): number {
  const now = new Date();
  const b = new Date(birthDate);
  let age = now.getFullYear() - b.getFullYear();
  const m = now.getMonth() - b.getMonth();
  if (m < 0 || (m === 0 && now.getDate() < b.getDate())) age -= 1;
  return age;
}

const styles = StyleSheet.create({
  search: { ...TkText.body, backgroundColor: Tk.card, borderRadius: Tk.rPill, paddingHorizontal: Tk.s16, paddingVertical: Tk.s12, minHeight: 44 },
  row: { flexDirection: 'row', gap: Tk.s12, paddingVertical: Tk.s8, alignItems: 'center' },
  head: { borderBottomWidth: 1, borderBottomColor: Tk.hairline },
  pressed: { opacity: 0.7 },
  cName: { flex: 3 },
  cMid: { flex: 2 },
});
