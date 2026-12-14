import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { formatName } from '@/fhir/format';
import { useFhirList } from '@/fhir/use-list';
import { Tk, TkText } from '@/theme/tokens';
import { ErrorState, LoadingState } from '@/ui/kit';

/** Compact searchable Patient selector used by the practitioner order screens. */
export function PatientPicker({ value, onChange }: { value?: string; onChange: (id: string) => void }) {
  const patients = useFhirList('Patient', { _sort: 'name' });
  const [q, setQ] = useState('');
  const term = q.trim().toLowerCase();
  const matches = patients.items.filter((p) => !term || formatName(p.name).toLowerCase().includes(term)).slice(0, 6);

  return (
    <View style={{ gap: Tk.s8 }}>
      <Text style={TkText.label}>Patient</Text>
      <TextInput
        style={styles.search}
        value={q}
        onChangeText={setQ}
        placeholder="Search patient by name"
        placeholderTextColor={Tk.muted}
        autoCapitalize="none"
      />
      {patients.loading ? (
        <LoadingState label="Loading patients…" />
      ) : patients.error ? (
        <ErrorState message={patients.error} onRetry={patients.reload} />
      ) : (
        <View style={styles.chips}>
          {matches.map((p) => {
            const active = p.id === value;
            return (
              <Pressable
                key={p.id}
                onPress={() => onChange(p.id as string)}
                style={({ pressed }) => [styles.chip, { backgroundColor: active ? Tk.ink : Tk.chip }, pressed && styles.pressed]}>
                <Text style={[TkText.label, { color: active ? Tk.onDark : Tk.ink2 }]}>{formatName(p.name)}</Text>
              </Pressable>
            );
          })}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  search: { ...TkText.body, backgroundColor: Tk.chip, borderRadius: Tk.r16, paddingHorizontal: Tk.s12, paddingVertical: Tk.s12, minHeight: 44 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: Tk.s8 },
  chip: { paddingHorizontal: Tk.s12, paddingVertical: Tk.s8, borderRadius: Tk.rPill, minHeight: 32 },
  pressed: { opacity: 0.7 },
});
