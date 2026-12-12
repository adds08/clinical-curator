import type { ErrorBoundaryProps } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';

import { Tk, TkText } from '@/theme/tokens';
import { Card, PillButton, Screen } from '@/ui/kit';

/** SDK 58 screen error boundary: kit card + retry. Wired via unstable_settings. */
export function AppErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  return (
    <Screen>
      <Card style={styles.card}>
        <Text style={TkText.title}>Something went wrong</Text>
        <Text style={TkText.meta}>{error.message}</Text>
        <View style={styles.actions}>
          <PillButton label="Try again" onPress={retry} />
        </View>
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: { gap: Tk.s16, alignItems: 'flex-start' },
  actions: { alignSelf: 'stretch' },
});