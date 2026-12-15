import { StyleSheet, Text, View } from 'react-native';

import { Config } from '@/config';
import { Tk, TkText } from '@/theme/tokens';
import { PillButton } from '@/ui/kit';
import type { IconName } from '@/ui/kit';

const DEMO_PASSWORD = 'password123';

const ACCOUNTS: { label: string; email: string; icon: IconName }[] = [
  { label: 'Patient', email: 'arjun@example.com', icon: 'person-outline' },
  { label: 'Practitioner', email: 'arpan@example.com', icon: 'medkit-outline' },
  { label: 'Admin', email: 'admin@example.com', icon: 'shield-checkmark-outline' },
];

/**
 * One-tap sign-in to the seeded demo accounts. Renders only in dev builds or
 * when EXPO_PUBLIC_DEMO_ACCOUNTS=1 (test deployments) — never in production.
 */
export function DemoQuickLogin({
  busy,
  onPick,
}: {
  busy?: boolean;
  onPick: (email: string, password: string) => void;
}) {
  if (!(__DEV__ || Config.demoAccounts)) return null;
  return (
    <View style={styles.wrap}>
      <Text style={[TkText.meta, { color: Tk.muted }]}>Demo accounts (test & local only)</Text>
      <View style={styles.row}>
        {ACCOUNTS.map((a) => (
          <PillButton
            key={a.email}
            label={a.label}
            tone="light"
            icon={a.icon}
            loading={busy}
            onPress={() => onPick(a.email, DEMO_PASSWORD)}
          />
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: Tk.s8 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: Tk.s8 },
});
