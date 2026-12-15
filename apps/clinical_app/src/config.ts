import { Platform } from 'react-native';

/**
 * App configuration from EXPO_PUBLIC_* env vars (see .env.example).
 * Values are inlined at build time; never put secrets here.
 */
export const Config = {
  medplumUrl: process.env.EXPO_PUBLIC_MEDPLUM_URL ?? 'http://localhost:8103',
  clientId: process.env.EXPO_PUBLIC_CLIENT_ID ?? '',
  projectId: process.env.EXPO_PUBLIC_PROJECT_ID ?? '',
  /** Show one-tap demo account buttons on the login screen (test deployments). */
  demoAccounts: process.env.EXPO_PUBLIC_DEMO_ACCOUNTS === '1',
} as const;

/**
 * Resolves the ClientApplication id used for embedded login.
 * Priority: build-time EXPO_PUBLIC_CLIENT_ID, else the runtime /config.json
 * written by the `setup` job (web only — the Docker web container serves it
 * from a shared volume so a fresh `docker compose up` works without a
 * rebuild), else '' (callers show a configuration error).
 */
export async function resolveClientId(attempts = 12): Promise<string> {
  if (Config.clientId) return Config.clientId;
  if (Platform.OS !== 'web') return '';
  for (let i = 0; i < attempts; i++) {
    try {
      const res = await fetch('/config.json', { cache: 'no-store' });
      if (res.ok) {
        const cfg = (await res.json()) as { clientId?: string };
        if (cfg.clientId) return cfg.clientId;
      }
    } catch {
      // The setup job may still be running; retry.
    }
    await new Promise((resolve) => setTimeout(resolve, 2500));
  }
  return '';
}

/**
 * The Clinical Curator project id, used by practitioner self-registration.
 * Build-time EXPO_PUBLIC_PROJECT_ID, else the runtime /config.json written by
 * `setup` (web only), else '' (registration is disabled with guidance).
 */
export async function resolveProjectId(): Promise<string> {
  if (Config.projectId) return Config.projectId;
  if (Platform.OS !== 'web') return '';
  try {
    const res = await fetch('/config.json', { cache: 'no-store' });
    if (res.ok) {
      const cfg = (await res.json()) as { projectId?: string };
      if (cfg.projectId) return cfg.projectId;
    }
  } catch {
    // No runtime config available.
  }
  return '';
}