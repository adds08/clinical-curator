import type { UserRole } from '@/auth/auth-context';

export type AppSurface = 'all' | 'phr' | 'emr' | 'practitioner' | 'ops';

export const APP_SURFACE: AppSurface = (() => {
  const value = process.env.EXPO_PUBLIC_APP_SURFACE ?? 'all';
  return value === 'phr' || value === 'emr' || value === 'practitioner' || value === 'ops' ? value : 'all';
})();

const ALLOWED: Record<AppSurface, UserRole[]> = {
  all: ['patient', 'practitioner', 'admin'],
  phr: ['patient'],
  emr: ['practitioner', 'admin'],
  practitioner: ['practitioner'],
  ops: ['admin'],
};

const LABELS: Record<AppSurface, string> = {
  all: 'Clinical Curator',
  phr: 'Clinical Curator PHR',
  emr: 'Clinical Curator EMR',
  practitioner: 'Clinical Curator Practitioner',
  ops: 'Clinical Curator Ops',
};

export function surfaceLabel(surface: AppSurface = APP_SURFACE): string {
  return LABELS[surface];
}

export function isRoleAllowed(role: UserRole | undefined, surface: AppSurface = APP_SURFACE): boolean {
  if (!role) return false;
  return ALLOWED[surface].includes(role);
}

export function allowedRolesLabel(surface: AppSurface = APP_SURFACE): string {
  return ALLOWED[surface].join(', ');
}
