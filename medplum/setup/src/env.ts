import { fail } from './log';

export interface Env {
  /** Docker-internal API URL, e.g. http://medplum-server:8103/ */
  serverUrl: string;
  /** Browser-facing API URL, e.g. http://localhost:8103/ */
  appMedplumUrl: string;
  /** Browser-facing web app URL (redirect URI), e.g. http://localhost:8080/ */
  appWebUrl: string;
  /** Expo dev server URL (redirect URI), e.g. http://localhost:8081/ */
  appDevWebUrl: string;
  superAdminClientId: string;
  superAdminClientSecret: string;
  demoPassword: string;
  aiApiKey: string;
  khaltiSecretKey: string;
  esewaSecretKey: string;
}

function required(name: string): string {
  const value = process.env[name];
  if (!value) fail(`Missing required environment variable ${name}`);
  return value as string;
}

export function loadEnv(): Env {
  return {
    serverUrl: required('MEDPLUM_BASE_URL'),
    appMedplumUrl: process.env.APP_MEDPLUM_URL ?? 'http://localhost:8103/',
    appWebUrl: process.env.APP_WEB_URL ?? 'http://localhost:8080/',
    appDevWebUrl: process.env.APP_DEV_WEB_URL ?? 'http://localhost:8081/',
    superAdminClientId: required('MEDPLUM_SUPER_ADMIN_CLIENT_ID'),
    superAdminClientSecret: required('MEDPLUM_SUPER_ADMIN_CLIENT_SECRET'),
    demoPassword: process.env.DEMO_PASSWORD ?? 'password123',
    aiApiKey: process.env.AI_API_KEY ?? '',
    khaltiSecretKey: process.env.KHALTI_SECRET_KEY ?? '',
    esewaSecretKey: process.env.ESEWA_SECRET_KEY ?? '',
  };
}