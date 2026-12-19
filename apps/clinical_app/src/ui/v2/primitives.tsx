import Ionicons from '@expo/vector-icons/Ionicons';
import { useState, type ComponentProps, type ReactNode } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
  type StyleProp,
  type TextStyle,
  type ViewStyle,
} from 'react-native';

import { labels, type LabelKey } from '@/i18n/labels.generated';
import { designTokens } from '@/theme/tokens.generated';
import { lightColors, px, radius, spacing, tokens, webDevanagari, webSans } from './theme';

export type TextVariant = keyof typeof designTokens.typography.scale;
export type Tone = 'success' | 'warning' | 'critical' | 'info' | 'neutral';

export function AppText({
  variant = 'body',
  color = lightColors.textPrimary,
  children,
  style,
  ne,
  numberOfLines,
  accessibilityRole,
  testID,
}: {
  variant?: TextVariant;
  color?: string;
  children: ReactNode;
  style?: StyleProp<TextStyle>;
  ne?: boolean;
  numberOfLines?: number;
  accessibilityRole?: 'header' | 'text' | 'alert';
  testID?: string;
}) {
  const scale = designTokens.typography.scale[variant];
  return (
    <Text
      testID={testID}
      accessibilityRole={accessibilityRole}
      numberOfLines={numberOfLines}
      style={[
        webSans,
        ne ? webDevanagari : undefined,
        {
          fontSize: px(scale.size),
          lineHeight: px(scale.lineHeight),
          fontWeight: String(scale.weight) as TextStyle['fontWeight'],
          letterSpacing: scale.letterSpacing === '0' ? 0 : Number.parseFloat(scale.letterSpacing.replace('em', '')) || 0,
          color,
        },
        style,
      ]}>
      {children}
    </Text>
  );
}

export function useLabel(locale: keyof typeof labels = 'en') {
  return (key: LabelKey) => labels[locale][key];
}

export function useFocusRing() {
  const [focused, setFocused] = useState(false);
  return {
    focused,
    focusProps: {
      onFocus: () => setFocused(true),
      onBlur: () => setFocused(false),
    },
    focusStyle: focused
      ? ({ outlineStyle: 'solid', outlineWidth: 2, outlineColor: lightColors.primaryBg, outlineOffset: 2 } as ViewStyle)
      : undefined,
  };
}

export function Button({
  label,
  onPress,
  variant = 'primary',
  disabled,
  testID,
  accessibilityLabel,
  icon,
  compact,
  fullWidth,
}: {
  label: string;
  onPress?: () => void;
  variant?: 'primary' | 'secondary' | 'danger' | 'ghost';
  disabled?: boolean;
  testID?: string;
  accessibilityLabel?: string;
  icon?: ComponentProps<typeof Ionicons>['name'];
  compact?: boolean;
  fullWidth?: boolean;
}) {
  const { focusProps, focusStyle } = useFocusRing();
  const bg = disabled
    ? lightColors.neutralBg
    : variant === 'primary'
      ? lightColors.primaryBg
      : variant === 'danger'
        ? lightColors.criticalText
        : variant === 'secondary'
          ? lightColors.bgSurface
          : 'transparent';
  const fg = disabled
    ? lightColors.textTertiary
    : variant === 'primary' || variant === 'danger'
      ? lightColors.primaryText
      : lightColors.textPrimary;
  const height = compact ? px(designTokens.density.compact.controlHeight) : px(designTokens.density.comfortable.controlHeight);
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled || !onPress}
      onPress={onPress}
      {...focusProps}
      style={({ pressed }) => [
        styles.button,
        {
          backgroundColor: bg,
          borderColor: variant === 'secondary' ? lightColors.borderStrong : bg,
          minHeight: height,
          opacity: pressed ? 0.85 : 1,
          alignSelf: fullWidth ? 'stretch' : 'flex-start',
        },
        disabled ? undefined : focusStyle,
      ]}>
      {icon && <Ionicons name={icon} size={16} color={fg} />}
      <AppText variant="label" color={fg} style={{ fontSize: 13 }}>
        {label}
      </AppText>
    </Pressable>
  );
}

export function Surface({
  children,
  style,
  tone = 'surface',
  testID,
  accessibilityLabel,
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  tone?: 'surface' | 'subtle' | 'canvas';
  testID?: string;
  accessibilityLabel?: string;
}) {
  return (
    <View
      testID={testID}
      accessibilityLabel={accessibilityLabel}
      style={[
        {
          backgroundColor:
            tone === 'subtle' ? lightColors.bgSubtle : tone === 'canvas' ? lightColors.bgCanvas : lightColors.bgSurface,
          borderWidth: 1,
          borderColor: lightColors.borderDefault,
          borderRadius: px(radius.xl),
          padding: px(spacing[5]),
        },
        style,
      ]}>
      {children}
    </View>
  );
}

export function PageHeader({
  title,
  subtitle,
  actions,
  backAction,
}: {
  title: string;
  subtitle?: string;
  actions?: ReactNode;
  backAction?: ReactNode;
}) {
  const narrow = useIsNarrow();
  return (
    <View style={[styles.pageHeader, narrow && { flexDirection: 'column', alignItems: 'stretch' }]}>
      <View style={{ flex: 1, gap: 4, minWidth: 0 }}>
        {backAction}
        <AppText variant="h1" accessibilityRole="header">
          {title}
        </AppText>
        {subtitle ? (
          <AppText variant="small" color={lightColors.textSecondary}>
            {subtitle}
          </AppText>
        ) : null}
      </View>
      {actions ? <View style={[styles.headerActions, narrow && { width: '100%' }]}>{actions}</View> : null}
    </View>
  );
}

export function StatusBadge({ label, tone = 'neutral' }: { label: string; tone?: Tone }) {
  const map: Record<Tone, [string, string]> = {
    success: [lightColors.successBg, lightColors.successText],
    warning: [lightColors.warningBg, lightColors.warningText],
    critical: [lightColors.criticalBg, lightColors.criticalText],
    info: [lightColors.infoBg, lightColors.infoText],
    neutral: [lightColors.neutralBg, lightColors.neutralText],
  };
  const [bg, fg] = map[tone];
  return (
    <View style={[styles.badge, { backgroundColor: bg }]}>
      <AppText variant="caption" color={fg} style={{ fontWeight: '600' }}>
        {label}
      </AppText>
    </View>
  );
}

export function NoticeBanner({
  tone = 'info',
  message,
  action,
  testID,
}: {
  tone?: Tone;
  message: string;
  action?: ReactNode;
  testID?: string;
}) {
  const map: Record<Tone, [string, string]> = {
    success: [lightColors.successBg, lightColors.successText],
    warning: [lightColors.warningBg, lightColors.warningText],
    critical: [lightColors.criticalBg, lightColors.criticalText],
    info: [lightColors.infoBg, lightColors.infoText],
    neutral: [lightColors.neutralBg, lightColors.neutralText],
  };
  const [bg, fg] = map[tone];
  return (
    <View
      testID={testID}
      accessibilityRole={tone === 'critical' || tone === 'warning' ? 'alert' : 'text'}
      style={[styles.banner, { backgroundColor: bg, borderColor: fg }]}>
      <AppText variant="small" color={fg} style={{ flex: 1 }}>
        {message}
      </AppText>
      {action}
    </View>
  );
}

export function TextField({
  label,
  value,
  onChangeText,
  placeholder,
  error,
  multiline,
  testID,
  compact,
}: {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  placeholder?: string;
  error?: string;
  multiline?: boolean;
  testID?: string;
  compact?: boolean;
}) {
  const { focusProps, focusStyle } = useFocusRing();
  return (
    <View style={{ gap: 4 }}>
      <AppText variant="label">{label}</AppText>
      <TextInput
        testID={testID}
        accessibilityLabel={label}
        accessibilityState={{ disabled: false }}
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={lightColors.textTertiary}
        multiline={multiline}
        {...focusProps}
        style={[
          webSans,
          styles.input,
          {
            borderColor: error ? lightColors.criticalText : lightColors.borderStrong,
            minHeight: compact ? 32 : multiline ? 96 : 40,
            textAlignVertical: multiline ? 'top' : 'center',
          },
          focusStyle,
        ]}
      />
      {error ? (
        <AppText variant="small" color={lightColors.criticalText} accessibilityRole="alert">
          {error}
        </AppText>
      ) : null}
    </View>
  );
}

export function Screen({
  children,
  maxWidth = 1280,
  testID,
}: {
  children: ReactNode;
  maxWidth?: number;
  testID?: string;
}) {
  const { width } = useWindowDimensions();
  const gutter = width < 768 ? 16 : 24;
  return (
    <ScrollView
      testID={testID}
      style={{ flex: 1, backgroundColor: lightColors.bgCanvas }}
      contentContainerStyle={{ alignItems: 'center', paddingVertical: 16 }}>
      <View style={{ width: '100%', maxWidth, paddingHorizontal: gutter, gap: 16 }}>{children}</View>
    </ScrollView>
  );
}

export function Skeleton({ width = '100%' as const }: { width?: number | `${number}%` }) {
  return <View style={{ height: 14, borderRadius: 6, backgroundColor: lightColors.bgSubtle, width }} />;
}

export function IconBadge({ icon, color = lightColors.textSecondary }: { icon: ComponentProps<typeof Ionicons>['name']; color?: string }) {
  return <Ionicons name={icon} size={18} color={color} accessibilityElementsHidden />;
}

export function useIsNarrow(): boolean {
  const { width } = useWindowDimensions();
  return width < 768;
}

export const monoStyle = webSans;

const styles = StyleSheet.create({
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: px(spacing[5]),
    borderRadius: px(radius.lg),
    borderWidth: 1,
  },
  badge: {
    alignSelf: 'flex-start',
    borderRadius: px(radius.pill),
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderRadius: px(radius.md),
    padding: px(spacing[4]),
  },
  input: {
    backgroundColor: lightColors.bgSurface,
    borderWidth: 1,
    borderRadius: px(radius.md),
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontSize: 14,
    lineHeight: 20,
    color: lightColors.textPrimary,
  },
  pageHeader: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 12,
  },
  headerActions: { flexDirection: 'row', gap: 8, flexWrap: 'wrap', alignItems: 'center' },
});

void tokens;
