import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Tk, TkText } from '@/theme/tokens';

export type TabItem = { key: string; label: string; count?: number };

/** Pill tab row (tokens only). Active = dark pill, like the app's primary button. */
export function Tabs({
  tabs,
  active,
  onChange,
}: {
  tabs: TabItem[];
  active: string;
  onChange: (key: string) => void;
}) {
  return (
    <View style={styles.row} accessibilityRole="tablist">
      {tabs.map((tab) => {
        const isActive = tab.key === active;
        return (
          <Pressable
            key={tab.key}
            accessibilityRole="tab"
            accessibilityState={{ selected: isActive }}
            onPress={() => onChange(tab.key)}
            style={({ pressed }) => [
              styles.tab,
              { backgroundColor: isActive ? Tk.ink : Tk.chip },
              pressed && styles.pressed,
            ]}>
            <Text style={[TkText.label, { color: isActive ? Tk.onDark : Tk.ink2 }]}>
              {tab.count === undefined ? tab.label : `${tab.label} (${tab.count})`}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: Tk.s8 },
  tab: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: Tk.rPill,
    minHeight: 36,
    justifyContent: 'center',
  },
  pressed: { opacity: 0.7 },
});