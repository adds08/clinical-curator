import type { ExpoConfig, ConfigContext } from 'expo/config';

import appJson from './app.json';

type Surface = 'all' | 'phr' | 'emr' | 'practitioner' | 'ops';

const SURFACES: Record<Surface, { name: string; slug: string; scheme: string }> = {
  all: { name: 'Clinical Curator', slug: 'clinical-curator', scheme: 'clinicalcurator' },
  phr: { name: 'Clinical Curator PHR', slug: 'clinical-curator-phr', scheme: 'clinicalcurator-phr' },
  emr: { name: 'Clinical Curator EMR', slug: 'clinical-curator-emr', scheme: 'clinicalcurator-emr' },
  practitioner: { name: 'Clinical Curator Practitioner', slug: 'clinical-curator-practitioner', scheme: 'clinicalcurator-practitioner' },
  ops: { name: 'Clinical Curator Ops', slug: 'clinical-curator-ops', scheme: 'clinicalcurator-ops' },
};

export default ({ config }: ConfigContext): ExpoConfig => {
  const requested = (process.env.APP_SURFACE ?? process.env.EXPO_PUBLIC_APP_SURFACE ?? 'all') as Surface;
  const surface: Surface = requested in SURFACES ? requested : 'all';
  const base = (appJson as { expo?: Partial<ExpoConfig> }).expo ?? (appJson as Partial<ExpoConfig>);
  const meta = SURFACES[surface];
  return {
    ...(base as ExpoConfig),
    ...config,
    name: meta.name,
    slug: meta.slug,
    scheme: meta.scheme,
    extra: {
      ...(base.extra ?? {}),
      ...(config.extra ?? {}),
      appSurface: surface,
    },
  };
};
