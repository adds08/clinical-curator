import type { ComponentProps } from 'react';
import type Ionicons from '@expo/vector-icons/Ionicons';

import type { LabelKey } from '@/i18n/labels.generated';

export type IconName = ComponentProps<typeof Ionicons>['name'];

export type ProductSurface = 'phr' | 'emr' | 'ops';

export type ProductRole =
  | 'patient'
  | 'practitioner'
  | 'nurse'
  | 'front_desk'
  | 'lab'
  | 'pharmacist'
  | 'cashier'
  | 'ward'
  | 'emergency'
  | 'hospital_admin'
  | 'platform_operator';

export type DestinationId =
  | 'phr.home'
  | 'phr.appointments'
  | 'phr.records'
  | 'phr.messages'
  | 'phr.emergency'
  | 'phr.account'
  | 'emr.today'
  | 'emr.schedule'
  | 'emr.patients'
  | 'emr.results'
  | 'emr.inbox'
  | 'emr.arrivals'
  | 'emr.pharmacy'
  | 'emr.billing'
  | 'emr.ward'
  | 'emr.emergency'
  | 'ops.workQueue'
  | 'ops.people'
  | 'ops.facilities'
  | 'ops.connections'
  | 'ops.reports'
  | 'ops.audit'
  | 'ops.organizations'
  | 'ops.jobs'
  | 'ops.systemHealth';

export type Destination = {
  id: DestinationId;
  surface: ProductSurface;
  /** Canonical app path used by router links, search, deep links and future MCP actions. */
  path: string;
  labelKey: LabelKey;
  icon: IconName;
  roles: readonly ProductRole[];
  /** Primary navigation destinations for the role; others are contextual/secondary. */
  primary?: boolean;
  /** Hide from primary navigation even if reachable by URL. */
  hiddenInNav?: boolean;
};

export const DESTINATIONS: Readonly<Record<DestinationId, Destination>> = {
  'phr.home': { id: 'phr.home', surface: 'phr', path: '/', labelKey: 'nav.home', icon: 'home-outline', roles: ['patient'], primary: true },
  'phr.appointments': { id: 'phr.appointments', surface: 'phr', path: '/appointments', labelKey: 'nav.appointments', icon: 'calendar-outline', roles: ['patient'], primary: true },
  'phr.records': { id: 'phr.records', surface: 'phr', path: '/records', labelKey: 'nav.records', icon: 'folder-open-outline', roles: ['patient'], primary: true },
  'phr.messages': { id: 'phr.messages', surface: 'phr', path: '/messages', labelKey: 'nav.messages', icon: 'chatbubble-ellipses-outline', roles: ['patient'], primary: true },
  'phr.emergency': { id: 'phr.emergency', surface: 'phr', path: '/emergency', labelKey: 'action.emergency', icon: 'alert-circle-outline', roles: ['patient'], hiddenInNav: true },
  'phr.account': { id: 'phr.account', surface: 'phr', path: '/account', labelKey: 'nav.people', icon: 'person-circle-outline', roles: ['patient'], hiddenInNav: true },

  'emr.today': {
    id: 'emr.today',
    surface: 'emr',
    path: '/today',
    labelKey: 'nav.today',
    icon: 'today-outline',
    roles: ['practitioner', 'nurse'],
    primary: true,
  },
  'emr.schedule': { id: 'emr.schedule', surface: 'emr', path: '/schedule', labelKey: 'nav.schedule', icon: 'calendar-outline', roles: ['practitioner'], primary: true },
  'emr.patients': { id: 'emr.patients', surface: 'emr', path: '/patients', labelKey: 'nav.patients', icon: 'people-outline', roles: ['practitioner', 'nurse', 'front_desk', 'lab', 'pharmacist', 'cashier', 'ward', 'emergency', 'hospital_admin'], primary: true },
  'emr.results': { id: 'emr.results', surface: 'emr', path: '/results', labelKey: 'nav.results', icon: 'flask-outline', roles: ['practitioner', 'nurse', 'lab'], primary: true },
  'emr.inbox': { id: 'emr.inbox', surface: 'emr', path: '/inbox', labelKey: 'nav.inbox', icon: 'mail-unread-outline', roles: ['practitioner', 'nurse', 'hospital_admin'], primary: true },
  'emr.arrivals': { id: 'emr.arrivals', surface: 'emr', path: '/arrivals', labelKey: 'nav.people', icon: 'enter-outline', roles: ['front_desk'], primary: true },
  'emr.pharmacy': { id: 'emr.pharmacy', surface: 'emr', path: '/pharmacy', labelKey: 'nav.records', icon: 'medkit-outline', roles: ['pharmacist'], primary: true },
  'emr.billing': { id: 'emr.billing', surface: 'emr', path: '/billing', labelKey: 'nav.reports', icon: 'receipt-outline', roles: ['cashier'], primary: true },
  'emr.ward': { id: 'emr.ward', surface: 'emr', path: '/ward', labelKey: 'nav.today', icon: 'bed-outline', roles: ['ward'], primary: true },
  'emr.emergency': { id: 'emr.emergency', surface: 'emr', path: '/emergency', labelKey: 'action.emergency', icon: 'pulse-outline', roles: ['emergency'], primary: true },

  'ops.workQueue': { id: 'ops.workQueue', surface: 'ops', path: '/admin/work-queue', labelKey: 'nav.workQueue', icon: 'list-outline', roles: ['hospital_admin', 'platform_operator'], primary: true },
  'ops.people': { id: 'ops.people', surface: 'ops', path: '/admin/people', labelKey: 'nav.people', icon: 'people-outline', roles: ['hospital_admin'], primary: true },
  'ops.facilities': { id: 'ops.facilities', surface: 'ops', path: '/admin/facilities', labelKey: 'nav.facilities', icon: 'business-outline', roles: ['hospital_admin'], primary: true },
  'ops.connections': { id: 'ops.connections', surface: 'ops', path: '/admin/connections', labelKey: 'nav.connections', icon: 'git-network-outline', roles: ['hospital_admin', 'platform_operator'], primary: true },
  'ops.reports': { id: 'ops.reports', surface: 'ops', path: '/admin/reports', labelKey: 'nav.reports', icon: 'bar-chart-outline', roles: ['hospital_admin', 'platform_operator'], primary: true },
  'ops.audit': { id: 'ops.audit', surface: 'ops', path: '/admin/audit', labelKey: 'nav.audit', icon: 'shield-checkmark-outline', roles: ['hospital_admin', 'platform_operator'], primary: true },
  'ops.organizations': { id: 'ops.organizations', surface: 'ops', path: '/admin/organizations', labelKey: 'nav.facilities', icon: 'storefront-outline', roles: ['platform_operator'], primary: true },
  'ops.jobs': { id: 'ops.jobs', surface: 'ops', path: '/admin/jobs', labelKey: 'nav.inbox', icon: 'sync-outline', roles: ['platform_operator'], primary: true },
  'ops.systemHealth': { id: 'ops.systemHealth', surface: 'ops', path: '/admin/system-health', labelKey: 'state.loading', icon: 'pulse-outline', roles: ['platform_operator'], primary: true },
};

export const NAV_ORDER: Record<ProductSurface, readonly DestinationId[]> = {
  phr: ['phr.home', 'phr.appointments', 'phr.records', 'phr.messages'],
  emr: ['emr.today', 'emr.schedule', 'emr.patients', 'emr.results', 'emr.inbox'],
  ops: ['ops.workQueue', 'ops.people', 'ops.facilities', 'ops.connections', 'ops.reports', 'ops.audit'],
};

export function findDestination(id: DestinationId): Destination {
  const destination = DESTINATIONS[id];
  if (!destination) throw new Error(`Unknown destination: ${id}`);
  return destination;
}

export function surfaceForRole(role: ProductRole): ProductSurface {
  if (role === 'patient') return 'phr';
  if (role === 'hospital_admin' || role === 'platform_operator') return 'ops';
  return 'emr';
}

/** Primary navigation for a role, ordered by the surface's task-first navigation spec. */
export function primaryNavigation(role: ProductRole): Destination[] {
  const surface = surfaceForRole(role);
  const eligible = Object.values(DESTINATIONS).filter(
    (destination) => destination.roles.includes(role) && destination.primary,
  );
  if (surface === 'ops') {
    const order = role === 'platform_operator'
      ? (['ops.workQueue', 'ops.organizations', 'ops.connections', 'ops.jobs', 'ops.systemHealth', 'ops.reports', 'ops.audit'] as DestinationId[])
      : (['ops.workQueue', 'ops.people', 'ops.facilities', 'ops.connections', 'ops.reports', 'ops.audit'] as DestinationId[]);
    return order.map(findDestination).filter(Boolean);
  }
  const order = NAV_ORDER[surface];
  const ordered = order.map((id) => DESTINATIONS[id]).filter((d) => d && eligible.some((e) => e.id === d.id));
  const rest = eligible.filter((e) => !ordered.some((d) => d.id === e.id));
  return [...ordered, ...rest];
}

export function contextActions(role: ProductRole): Destination[] {
  if (role === 'patient') return [findDestination('phr.emergency')];
  return [];
}

export function destinationHref(id: DestinationId): string {
  return findDestination(id).path;
}
