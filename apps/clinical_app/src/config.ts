/**
 * App configuration from EXPO_PUBLIC_* env vars (see .env.example).
 * Values are inlined at build time; never put secrets here.
 */
export const Config = {
  medplumUrl: process.env.EXPO_PUBLIC_MEDPLUM_URL ?? 'http://localhost:8103',
  clientId: process.env.EXPO_PUBLIC_CLIENT_ID ?? '',
} as const;