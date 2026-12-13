import Ionicons from '@expo/vector-icons/Ionicons';
import type { ComponentProps, ReactNode } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

import { shadow, Tk, TkText } from '@/theme/tokens';
import { useLayout } from '@/theme/use-layout';

export type IconName = ComponentProps<typeof Ionicons>['name'];

/** Scrollable page body: centred, max width, responsive gutter. */
export function Screen({ children }: { children: ReactNode }) {
  const { gutter } = useLayout();
  return (
    <ScrollView
      style={styles.flex}
      contentContainerStyle={[styles.screen, { padding: gutter, paddingTop: Tk.s8 }]}>
      <View style={styles.screenInner}>{children}</View>
    </ScrollView>
  );
}

export type CardTone = 'neutral' | 'accent' | 'dark';

/** Borderless radius-24 card. Max one `accent` per viewport; `dark` = AI only. */
export function Card({
  children,
  tone = 'neutral',
  style,
  onPress,
}: {
  children: ReactNode;
  tone?: CardTone;
  style?: StyleProp<ViewStyle>;
  onPress?: () => void;
}) {
  const bg = tone === 'accent' ? Tk.accent : tone === 'dark' ? Tk.dark : Tk.card;
  const body = <View style={[styles.card, { backgroundColor: bg }, style]}>{children}</View>;
  if (!onPress) return body;
  return (
    <Pressable onPress={onPress} style={({ pressed }) => pressed && styles.pressed}>
      {body}
    </Pressable>
  );
}

export type PillTone = 'dark' | 'accent' | 'light';

export function PillButton({
  label,
  onPress,
  tone = 'dark',
  icon,
  arrow,
  loading,
  block,
}: {
  label: string;
  onPress?: () => void;
  tone?: PillTone;
  icon?: IconName;
  arrow?: boolean;
  loading?: boolean;
  block?: boolean;
}) {
  const bg = tone === 'accent' ? Tk.accent : tone === 'light' ? Tk.card : Tk.ink;
  const fg = tone === 'light' ? Tk.ink : Tk.onDark;
  return (
    <Pressable
      accessibilityRole="button"
      onPress={loading ? undefined : onPress}
      disabled={!onPress}
      style={({ pressed }) => [
        styles.pill,
        { backgroundColor: bg, alignSelf: block ? 'stretch' : 'flex-start' },
        (pressed || !onPress) && styles.pressed,
      ]}>
      {loading ? (
        <ActivityIndicator color={fg} />
      ) : (
        <>
          {icon && <Ionicons name={icon} size={16} color={fg} />}
          <Text style={[TkText.bodyMedium, { color: fg }]}>{label}</Text>
          {arrow && <Ionicons name="arrow-forward" size={16} color={fg} />}
        </>
      )}
    </Pressable>
  );
}

export type StatusTone = 'success' | 'warning' | 'critical' | 'info' | 'neutral' | 'accent';

const toneColors: Record<StatusTone, [string, string]> = {
  success: [Tk.successTint, Tk.success],
  warning: [Tk.warningTint, Tk.warning],
  critical: [Tk.criticalTint, Tk.critical],
  info: [Tk.infoTint, Tk.info],
  accent: [Tk.accentTint, Tk.accent],
  neutral: [Tk.chip, Tk.ink2],
};

export function StatusPill({ label, tone = 'neutral' }: { label: string; tone?: StatusTone }) {
  const [bg, fg] = toneColors[tone];
  return (
    <View style={[styles.status, { backgroundColor: bg }]}>
      <View style={[styles.dot, { backgroundColor: fg }]} />
      <Text style={[TkText.label, { color: fg }]}>{label}</Text>
    </View>
  );
}

/** Small FHIR resource tag, e.g. "Observation". */
export function ResourceTag({ name, onDark }: { name: string; onDark?: boolean }) {
  return (
    <Text style={[TkText.label, { color: onDark ? Tk.onAccent : Tk.muted, opacity: onDark ? 0.8 : 1 }]}>
      {name}
    </Text>
  );
}

export function SectionHeader({
  title,
  action,
  onAction,
}: {
  title: string;
  action?: string;
  onAction?: () => void;
}) {
  return (
    <View style={styles.section}>
      <Text style={[TkText.title, styles.flex]}>{title}</Text>
      {action && (
        <Pressable onPress={onAction} hitSlop={8}>
          <Text style={[TkText.meta, { color: Tk.ink }]}>{action} →</Text>
        </Pressable>
      )}
    </View>
  );
}

export function IconCircle({
  icon,
  onPress,
  badge,
  label,
}: {
  icon: IconName;
  onPress?: () => void;
  badge?: boolean;
  label: string;
}) {
  return (
    <Pressable
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => [styles.iconCircle, pressed && styles.pressed]}>
      <Ionicons name={icon} size={18} color={Tk.ink} />
      {badge && <View style={styles.badge} />}
    </Pressable>
  );
}

export function Avatar({ name, size = 36 }: { name: string; size?: number }) {
  const initials = name
    .split(' ')
    .map((p) => p[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();
  return (
    <View style={[styles.avatar, { width: size, height: size, borderRadius: size / 2 }]}>
      <Text style={[TkText.label, { color: Tk.ink }]}>{initials}</Text>
    </View>
  );
}

export function EmptyState({ icon, title, body }: { icon: IconName; title: string; body?: string }) {
  return (
    <Card style={styles.empty}>
      <Ionicons name={icon} size={28} color={Tk.muted} />
      <Text style={TkText.subtitle}>{title}</Text>
      {body && <Text style={[TkText.meta, styles.center]}>{body}</Text>}
    </Card>
  );
}

/** Loading state for data-driven screens. */
export function LoadingState({ label = 'Loading…' }: { label?: string }) {
  return (
    <View style={styles.loading}>
      <ActivityIndicator color={Tk.accent} />
      <Text style={TkText.meta}>{label}</Text>
    </View>
  );
}

/** Error state with an optional retry. */
export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <Card style={styles.empty}>
      <Ionicons name="alert-circle-outline" size={28} color={Tk.critical} />
      <Text style={[TkText.subtitle, styles.center]}>{message}</Text>
      {onRetry && <PillButton label="Try again" tone="light" onPress={onRetry} />}
    </Card>
  );
}

/** Wraps children in a row on wide screens, a column on phones. */
export function ResponsiveRow({ children, gap = Tk.s16 }: { children: ReactNode; gap?: number }) {
  const { compact } = useLayout();
  return <View style={{ flexDirection: compact ? 'column' : 'row', gap }}>{children}</View>;
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  center: { textAlign: 'center' },
  screen: { flexGrow: 1, alignItems: 'center' },
  screenInner: { width: '100%', maxWidth: Tk.maxContent, gap: Tk.s24 },
  card: { borderRadius: Tk.r24, padding: Tk.s24, ...shadow },
  pressed: { opacity: 0.7 },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Tk.s8,
    paddingHorizontal: 20,
    paddingVertical: 12,
    minHeight: 44,
    borderRadius: Tk.rPill,
  },
  status: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: Tk.rPill,
  },
  dot: { width: 5, height: 5, borderRadius: 3 },
  section: { flexDirection: 'row', alignItems: 'center', gap: Tk.s12 },
  iconCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: Tk.card,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badge: {
    position: 'absolute',
    top: 9,
    right: 10,
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: Tk.accent,
  },
  avatar: { backgroundColor: Tk.chip, alignItems: 'center', justifyContent: 'center' },
  empty: { alignItems: 'center', gap: Tk.s8, paddingVertical: Tk.s48 },
  loading: { alignItems: 'center', gap: Tk.s8, paddingVertical: Tk.s48 },
});
