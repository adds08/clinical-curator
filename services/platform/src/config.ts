export interface PlatformConfig {
  port: number;
  host: string;
  databaseUrl: string;
  medplumBaseUrl: string;
  platformAdminKey: string;
  configPath: string;
  conformancePath: string;
  defaultTenantSlug: string;
  defaultTenantName: string;
  gatewayPolicyMode: 'audit' | 'enforce';
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): PlatformConfig {
  const databaseUrl = env.PLATFORM_DATABASE_URL ?? env.DATABASE_URL;
  if (!databaseUrl) {
    throw new Error('PLATFORM_DATABASE_URL (or DATABASE_URL) is required');
  }
  return {
    port: Number(env.PLATFORM_PORT ?? env.PORT ?? 4000),
    host: env.PLATFORM_HOST ?? '0.0.0.0',
    databaseUrl,
    medplumBaseUrl: ensureTrailingSlash(env.MEDPLUM_BASE_URL ?? 'http://medplum-server:8103/'),
    platformAdminKey: env.PLATFORM_ADMIN_KEY ?? 'local-demo-platform-key',
    configPath: env.CONFIG_PATH ?? '/config/config.json',
    conformancePath: env.NP_CORE_CONFORMANCE_PATH ?? '/config/np-core-conformance.json',
    defaultTenantSlug: env.DEFAULT_TENANT_SLUG ?? 'demo',
    defaultTenantName: env.DEFAULT_TENANT_NAME ?? 'Clinical Curator Demo Hospital',
    gatewayPolicyMode: env.GATEWAY_POLICY_MODE === 'enforce' ? 'enforce' : 'audit',
  };
}

export function ensureTrailingSlash(value: string): string {
  return value.endsWith('/') ? value : `${value}/`;
}
