import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { surfaceLabel } from '@/app-surface';
import { DemoQuickLogin } from '@/auth/demo-quick-login';
import { useAuth } from '@/auth/auth-context';
import { shadow, Tk, TkText } from '@/theme/tokens';
import { useLayout } from '@/theme/use-layout';
import { PillButton } from '@/ui/kit';

/** MediSense split login: orange brand panel + form (panel hidden on phones). */
export default function LoginScreen() {
  const { signIn } = useAuth();
  const { compact, gutter } = useLayout();
  // Dev builds prefill the seeded demo patient (mock data only).
  const [email, setEmail] = useState(__DEV__ ? 'arjun@example.com' : '');
  const [password, setPassword] = useState(__DEV__ ? 'password123' : '');
  const [showPw, setShowPw] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const signInWith = async (mail: string, pass: string) => {
    setBusy(true);
    setError(await signIn(mail, pass));
    setBusy(false);
  };

  const submit = () => signInWith(email, password);

  const form = (
    <View style={[styles.form, compact && styles.formCompact]}>
      <View style={styles.brandRow}>
        <View style={styles.logo}>
          <Ionicons name="pulse" size={18} color={Tk.onAccent} />
        </View>
        <Text style={TkText.subtitle}>{surfaceLabel()}</Text>
      </View>
      <View style={{ gap: Tk.s8 }}>
        <Text style={compact ? TkText.displayCompact : TkText.display}>Welcome back</Text>
        <Text style={TkText.meta}>Sign in to continue.</Text>
      </View>
      <TextInput
        style={styles.input}
        value={email}
        onChangeText={setEmail}
        placeholder="Email"
        placeholderTextColor={Tk.muted}
        autoCapitalize="none"
        autoComplete="email"
        keyboardType="email-address"
      />
      <View>
        <TextInput
          style={[styles.input, styles.inputPw]}
          value={password}
          onChangeText={setPassword}
          placeholder="Password"
          placeholderTextColor={Tk.muted}
          secureTextEntry={!showPw}
          onSubmitEditing={submit}
        />
        <Pressable
          accessibilityLabel={showPw ? 'Hide password' : 'Show password'}
          onPress={() => setShowPw((v) => !v)}
          style={styles.eye}
          hitSlop={8}>
          <Ionicons name={showPw ? 'eye-off-outline' : 'eye-outline'} size={18} color={Tk.ink2} />
        </Pressable>
      </View>
      {error && (
        <View style={styles.error}>
          <Text style={[TkText.meta, { color: Tk.critical }]}>{error}</Text>
        </View>
      )}
      <PillButton label="Sign in" onPress={submit} loading={busy} block />
      <PillButton label="Practitioner sign up" tone="light" onPress={() => router.push('/register' as never)} block />
      <DemoQuickLogin
        busy={busy}
        onPick={(mail, pass) => {
          setEmail(mail);
          setPassword(pass);
          void signInWith(mail, pass);
        }}
      />
    </View>
  );

  return (
    <KeyboardAvoidingView
      style={styles.flex}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView
        contentContainerStyle={[styles.page, { padding: gutter }]}
        keyboardShouldPersistTaps="handled">
        <View style={[styles.split, compact && styles.splitCompact]}>
          {!compact && (
            <View style={styles.brandPanel}>
              <Ionicons name="sparkles" size={28} color={Tk.onAccent} />
              <View style={{ gap: Tk.s16 }}>
                <Text style={[TkText.display, { color: Tk.onAccent }]}>
                  Spend your day on patients, not paperwork.
                </Text>
                <Text style={[TkText.body, { color: Tk.onAccent, opacity: 0.85 }]}>
                  Pre-visit briefs, evidence-linked notes and a calm schedule.
                </Text>
              </View>
            </View>
          )}
          <View style={compact ? undefined : styles.formCol}>{form}</View>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: Tk.canvas },
  page: { flexGrow: 1, justifyContent: 'center', alignItems: 'center' },
  split: { flexDirection: 'row', gap: Tk.s48, width: '100%', maxWidth: 1240, minHeight: 540 },
  splitCompact: { flexDirection: 'column', minHeight: 0, maxWidth: 480 },
  brandPanel: {
    flex: 1,
    backgroundColor: Tk.accent,
    borderRadius: Tk.r24,
    padding: Tk.s48,
    justifyContent: 'space-between',
  },
  formCol: { flex: 1, justifyContent: 'center' },
  form: {
    backgroundColor: Tk.card,
    borderRadius: Tk.r24,
    padding: Tk.s48,
    gap: Tk.s16,
    ...shadow,
  },
  formCompact: { padding: Tk.s24 },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: Tk.s8, marginBottom: Tk.s16 },
  logo: {
    width: 32,
    height: 32,
    borderRadius: Tk.r10,
    backgroundColor: Tk.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  input: {
    ...TkText.body,
    backgroundColor: Tk.chip,
    borderRadius: Tk.r16,
    paddingHorizontal: Tk.s24,
    height: 56,
  },
  inputPw: { paddingRight: 56 },
  eye: { position: 'absolute', right: Tk.s24, top: 19 },
  error: {
    backgroundColor: Tk.criticalTint,
    borderRadius: Tk.rPill,
    paddingHorizontal: Tk.s12,
    paddingVertical: 6,
    alignSelf: 'flex-start',
  },
});
