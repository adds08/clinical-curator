import { Platform, type TextStyle } from 'react-native';

/** MediSense tokens. Features use these only — no raw colours/sizes. */
export const Tk = {
  canvas: '#F3F3F1',
  card: '#FFFFFF',
  ink: '#111111',
  ink2: '#6B6B6B',
  muted: '#A3A3A3',
  hairline: '#ECECEC',
  chip: '#F5F5F3',
  accent: '#E8603C',
  accentTint: '#FDEDE7',
  onAccent: '#FFFFFF',
  dark: '#161616',
  onDark: '#FFFFFF',
  success: '#2E7D5B',
  successTint: '#E8F4EE',
  warning: '#B7791F',
  warningTint: '#FDF3E1',
  critical: '#C2362B',
  criticalTint: '#FCE9E7',
  info: '#3B6E91',
  infoTint: '#E8F0F6',

  r10: 10,
  r16: 16,
  r24: 24,
  rPill: 999,

  s4: 4,
  s8: 8,
  s12: 12,
  s16: 16,
  s24: 24,
  s32: 32,
  s48: 48,

  /** Below this width: phone layout (bottom tabs, single column). */
  bpCompact: 768,
  bpWide: 1180,
  maxContent: 1360,
} as const;

export const shadow = Platform.select({
  web: { boxShadow: '0px 8px 24px rgba(0,0,0,0.04)' },
  default: {
    shadowColor: '#000',
    shadowOpacity: 0.04,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 8 },
    elevation: 1,
  },
}) as object;

/** Outfit weights, loaded in the root layout. */
export const Font = {
  light: 'Outfit_300Light',
  regular: 'Outfit_400Regular',
  medium: 'Outfit_500Medium',
  semibold: 'Outfit_600SemiBold',
} as const;

const t = (fontFamily: string, fontSize: number, extra: TextStyle = {}): TextStyle => ({
  fontFamily,
  fontSize,
  color: Tk.ink,
  ...extra,
});

/** Type scale. `compact` variants shrink display sizes on phones. */
export const TkText = {
  display: t(Font.regular, 44, { lineHeight: 50, letterSpacing: -0.8 }),
  displayCompact: t(Font.regular, 32, { lineHeight: 38, letterSpacing: -0.5 }),
  numberXl: t(Font.light, 56, { lineHeight: 60, letterSpacing: -1 }),
  numberL: t(Font.light, 40, { lineHeight: 44, letterSpacing: -0.6 }),
  title: t(Font.medium, 20, { lineHeight: 26 }),
  subtitle: t(Font.medium, 16, { lineHeight: 22 }),
  body: t(Font.regular, 14, { lineHeight: 20 }),
  bodyMedium: t(Font.medium, 14, { lineHeight: 20 }),
  meta: t(Font.regular, 12, { lineHeight: 16, color: Tk.ink2 }),
  label: t(Font.medium, 11, { lineHeight: 14, letterSpacing: 0.2 }),
} as const;
