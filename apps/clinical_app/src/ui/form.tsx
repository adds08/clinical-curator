import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View, type KeyboardTypeOptions } from 'react-native';

import { Tk, TkText } from '@/theme/tokens';
import { useLayout } from '@/theme/use-layout';

import { ResourceTag } from './kit';

/** Screen title with an optional back link and FHIR resource tag. */
export function PageHeader({ title, resource, back }: { title: string; resource?: string; back?: boolean }) {
  const { compact } = useLayout();
  return (
    <View style={styles.header}>
      {back && (
        <Pressable accessibilityRole="button" onPress={() => router.back()} style={styles.back} hitSlop={8}>
          <Ionicons name="arrow-back" size={16} color={Tk.ink2} />
          <Text style={TkText.meta}>Back</Text>
        </Pressable>
      )}
      <Text style={compact ? TkText.displayCompact : TkText.display}>{title}</Text>
      {resource && <ResourceTag name={resource} />}
    </View>
  );
}

/** Single-choice chip row (tokens only). */
export function Chips<T extends string>({
  options,
  value,
  onChange,
}: {
  options: { key: T; label: string }[];
  value?: T;
  onChange: (key: T) => void;
}) {
  return (
    <View style={styles.chips}>
      {options.map((o) => {
        const active = o.key === value;
        return (
          <Pressable
            key={o.key}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
            onPress={() => onChange(o.key)}
            style={({ pressed }) => [
              styles.chip,
              { backgroundColor: active ? Tk.ink : Tk.chip },
              pressed && styles.pressed,
            ]}>
            <Text style={[TkText.label, { color: active ? Tk.onDark : Tk.ink2 }]}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** Labelled text input. */
export function Field({
  label,
  value,
  onChangeText,
  placeholder,
  multiline,
  keyboardType,
  secureTextEntry,
  autoCapitalize,
}: {
  label: string;
  value: string;
  onChangeText: (v: string) => void;
  placeholder?: string;
  multiline?: boolean;
  keyboardType?: KeyboardTypeOptions;
  secureTextEntry?: boolean;
  autoCapitalize?: 'none' | 'sentences' | 'words' | 'characters';
}) {
  return (
    <View style={styles.field}>
      <Text style={TkText.label}>{label}</Text>
      <TextInput
        style={[styles.input, multiline && styles.multiline]}
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={Tk.muted}
        multiline={multiline}
        keyboardType={keyboardType}
        secureTextEntry={secureTextEntry}
        autoCapitalize={autoCapitalize}
      />
    </View>
  );
}

/** Label / value row for detail cards. */
export function Row({ label, value }: { label: string; value: ReactNode }) {
  return (
    <View style={styles.row}>
      <Text style={[TkText.meta, styles.rowLabel]}>{label}</Text>
      {typeof value === 'string' ? <Text style={[TkText.bodyMedium, styles.rowValue]}>{value}</Text> : value}
    </View>
  );
}

const styles = StyleSheet.create({
  header: { gap: Tk.s4 },
  back: { flexDirection: 'row', alignItems: 'center', gap: Tk.s4, marginBottom: Tk.s8, alignSelf: 'flex-start' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: Tk.s8 },
  chip: { paddingHorizontal: Tk.s12, paddingVertical: Tk.s8, borderRadius: Tk.rPill, minHeight: 32 },
  pressed: { opacity: 0.7 },
  field: { gap: Tk.s4 },
  input: { ...TkText.body, backgroundColor: Tk.chip, borderRadius: Tk.r16, padding: Tk.s12, minHeight: 44 },
  multiline: { minHeight: 72, textAlignVertical: 'top' },
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: Tk.s12 },
  rowLabel: { flex: 1 },
  rowValue: { flex: 2, textAlign: 'right' },
});
