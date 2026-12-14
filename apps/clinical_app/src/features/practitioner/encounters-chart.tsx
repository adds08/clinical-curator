import { StyleSheet, Text, View } from 'react-native';

import type { EncounterDay } from '@/fhir/practitioner-data';
import { Tk, TkText } from '@/theme/tokens';

/**
 * Dependency-free 7-day bar chart of Encounter counts. Bars scale to the
 * tallest week; the tallest bar sets the accent. Heights come from tokens.
 */
export function EncountersChart({ series }: { series: EncounterDay[] }) {
  const max = Math.max(1, ...series.map((d) => d.count));
  const trackHeight = Tk.s48 * 2;
  return (
    <View style={styles.root}>
      <View style={styles.bars}>
        {series.map((d) => {
          const h = d.count === 0 ? 3 : Math.max(6, Math.round((d.count / max) * trackHeight));
          const isTop = d.count > 0 && d.count === max;
          return (
            <View key={d.key} style={styles.col}>
              <Text style={TkText.meta}>{d.count}</Text>
              <View style={styles.track}>
                <View
                  style={[
                    styles.bar,
                    { height: h, backgroundColor: isTop ? Tk.accent : Tk.chip },
                  ]}
                />
              </View>
              <Text style={[TkText.label, styles.dayLabel]}>{d.label}</Text>
            </View>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { width: '100%' },
  bars: { flexDirection: 'row', alignItems: 'flex-end', gap: Tk.s8 },
  col: { flex: 1, alignItems: 'center', gap: Tk.s4 },
  track: { height: Tk.s48 * 2, justifyContent: 'flex-end', width: '100%', alignItems: 'center' },
  bar: { width: '68%', borderRadius: Tk.r10, minHeight: 3 },
  dayLabel: { color: Tk.ink2 },
});
