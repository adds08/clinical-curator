import { Platform } from 'react-native';

/** Platform service base URL (same-origin on the Docker web app). */
export function platformBaseUrl(): string {
  if (process.env.EXPO_PUBLIC_PLATFORM_URL) return process.env.EXPO_PUBLIC_PLATFORM_URL.replace(/\/$/, '');
  if (Platform.OS === 'web') {
    if (typeof window !== 'undefined' && window.location.port === '8080') return '';
    return 'http://localhost:4000';
  }
  return 'http://localhost:4000';
}

export function platformUrl(path: string): string {
  return `${platformBaseUrl()}${path.startsWith('/') ? path : `/${path}`}`;
}

export interface DirectoryEntry {
  id: string;
  tenant_slug: string;
  resource_type: string;
  resource_ref: string;
  name: string;
  category?: string | null;
  city?: string | null;
  district?: string | null;
  province?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  emergency: boolean;
}

export async function fetchDirectory(query?: string): Promise<DirectoryEntry[]> {
  const params = query?.trim() ? `?q=${encodeURIComponent(query.trim())}` : '';
  const res = await fetch(platformUrl(`/api/directory${params}`));
  if (!res.ok) throw new Error(`Directory request failed (${res.status})`);
  const data = (await res.json()) as { entries?: DirectoryEntry[] };
  return data.entries ?? [];
}
