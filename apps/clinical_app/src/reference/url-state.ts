import { useEffect, useRef } from 'react';
import { Platform } from 'react-native';

import type { Locale } from '@/i18n/labels.generated';

export type RefLocale = Locale;

const WEB = Platform.OS === 'web';

export function readUrlParams(): URLSearchParams {
  if (!WEB || typeof window === 'undefined') return new URLSearchParams();
  return new URLSearchParams(window.location.search);
}

export function readLocale(): RefLocale {
  return readUrlParams().get('locale') === 'ne' ? 'ne' : 'en';
}

export function updateUrlParams(
  patch: Record<string, string | undefined>,
  options: { replace?: boolean } = {},
): void {
  if (!WEB || typeof window === 'undefined') return;
  const next = new URLSearchParams(window.location.search);
  for (const [key, value] of Object.entries(patch)) {
    if (value === undefined || value === '') next.delete(key);
    else next.set(key, value);
  }
  const query = next.toString();
  const url = `${window.location.pathname}${query ? `?${query}` : ''}`;
  if (options.replace) window.history.replaceState({}, '', url);
  else window.history.pushState({}, '', url);
}

export function usePopState(handler: (params: URLSearchParams) => void): void {
  const ref = useRef(handler);
  useEffect(() => {
    ref.current = handler;
  }, [handler]);
  useEffect(() => {
    if (!WEB || typeof window === 'undefined') return;
    const listener = () => ref.current(new URLSearchParams(window.location.search));
    window.addEventListener('popstate', listener);
    return () => window.removeEventListener('popstate', listener);
  }, []);
}
