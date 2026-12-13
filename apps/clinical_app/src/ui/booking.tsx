import type { Slot } from '@medplum/fhirtypes';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { type Bookable } from '@/fhir/booking';
import { formatName, formatTime } from '@/fhir/format';
import { Tk, TkText } from '@/theme/tokens';

import { Chips } from './form';
import { Avatar, Card, EmptyState, ResourceTag } from './kit';

/** Step 1: search + pick a Practitioner who has a Schedule. */
export function PractitionerPicker({
  bookable,
  selectedId,
  onSelect,
}: {
  bookable: Bookable[];
  selectedId?: string;
  onSelect: (b: Bookable) => void;
}) {
  const [search, setSearch] = useState('');
  const q = search.trim().toLowerCase();
  const shown = bookable.filter(
    (b) =>
      !q ||
      formatName(b.practitioner.name).toLowerCase().includes(q) ||
      (b.specialty ?? '').toLowerCase().includes(q),
  );
  return (
    <View style={styles.gap}>
      <TextInput
        style={styles.search}
        value={search}
        onChangeText={setSearch}
        placeholder="Search by name or specialty"
        placeholderTextColor={Tk.muted}
        accessibilityLabel="Search Practitioners"
      />
      {shown.length === 0 ? (
        <EmptyState icon="search-outline" title="No Practitioners found" body="Try a different name or specialty." />
      ) : (
        shown.map((b) => {
          const name = formatName(b.practitioner.name);
          const active = b.practitioner.id === selectedId;
          return (
            <Pressable key={b.practitioner.id} accessibilityRole="button" onPress={() => onSelect(b)}>
              <Card style={[styles.person, active && styles.active]}>
                <Avatar name={name} size={40} />
                <View style={styles.grow}>
                  <Text style={TkText.subtitle}>{name}</Text>
                  <Text style={TkText.meta}>{b.specialty ?? b.schedule.serviceType?.[0]?.text ?? 'General'}</Text>
                </View>
                <ResourceTag name="PractitionerRole" />
              </Card>
            </Pressable>
          );
        })
      )}
    </View>
  );
}

/** Step 2: pick a day, then a free Slot on that day. */
export function SlotPicker({
  byDay,
  day,
  onDay,
  slotId,
  onSlot,
}: {
  byDay: Map<string, Slot[]>;
  day?: string;
  onDay: (d: string) => void;
  slotId?: string;
  onSlot: (s: Slot) => void;
}) {
  const days = [...byDay.keys()];
  if (days.length === 0) {
    return <EmptyState icon="calendar-outline" title="No free Slots" body="This Practitioner has no free Slots in the next 14 days." />;
  }
  const slots = day ? (byDay.get(day) ?? []) : [];
  return (
    <View style={styles.gap}>
      <Chips
        options={days.map((d) => ({
          key: d,
          label: new Date(`${d}T12:00:00`).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' }),
        }))}
        value={day}
        onChange={onDay}
      />
      {day && (
        <Chips
          options={slots.map((s) => ({ key: s.id ?? '', label: formatTime(s.start) }))}
          value={slotId}
          onChange={(id) => {
            const slot = slots.find((s) => s.id === id);
            if (slot) onSlot(slot);
          }}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  gap: { gap: Tk.s12 },
  grow: { flex: 1 },
  search: { ...TkText.body, backgroundColor: Tk.card, borderRadius: Tk.rPill, paddingHorizontal: Tk.s16, minHeight: 44 },
  person: { flexDirection: 'row', alignItems: 'center', gap: Tk.s12, padding: Tk.s16 },
  active: { borderWidth: 2, borderColor: Tk.ink },
});
