import { useWindowDimensions } from 'react-native';

import { Tk } from './tokens';

/** Responsive helpers shared by every screen. */
export function useLayout() {
  const { width } = useWindowDimensions();
  const compact = width < Tk.bpCompact;
  return {
    width,
    compact,
    wide: width >= Tk.bpWide,
    gutter: compact ? Tk.s16 : Tk.s32,
  };
}
