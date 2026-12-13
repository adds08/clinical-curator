import { StyleSheet, Text } from 'react-native';

import { Tk, TkText } from '@/theme/tokens';
import { Card, Screen } from '@/ui/kit';

/** Shown when no ClientApplication id could be resolved (see src/config.ts). */
export function ConfigError({ message }: { message: string }) {
  return (
    <Screen>
      <Card style={styles.card}>
        <Text style={TkText.title}>App not configured</Text>
        <Text style={TkText.meta}>{message}</Text>
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: { gap: Tk.s16, alignItems: 'flex-start' },
});