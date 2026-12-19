import { Platform } from 'react-native';

import { designTokens } from '@/theme/tokens.generated';

export const tokens = designTokens;
export const lightColors = designTokens.color.light;
export const darkColors = designTokens.color.dark;
export const lightNav = designTokens.nav.light;
export const darkNav = designTokens.nav.dark;
export const spacing = designTokens.spacing;
export const radius = designTokens.radius;

export function px(value: string): number {
  return Number.parseFloat(value.replace('px', ''));
}

export const webSans = Platform.select({
  web: { fontFamily: designTokens.typography.families.sans },
  default: {},
});

export const webDevanagari = Platform.select({
  web: { fontFamily: designTokens.typography.families.devanagari },
  default: {},
});
