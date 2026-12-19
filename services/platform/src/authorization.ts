/** Pure helpers for the gateway's consent/care-team patient access checks. */

export interface GatewayActor {
  profileRef: string;
  resourceType: string;
  isAdmin: boolean;
}

export interface GatewayAccessContext {
  mode: 'audit' | 'enforce';
  actor?: GatewayActor;
  /** Patient ids (uuid) the practitioner has a care relationship with. */
  accessiblePatientIds?: Set<string>;
  purpose?: string;
  breakGlassReason?: string;
}

export interface AccessDecision {
  allowed: boolean;
  reason: string;
  breakGlass: boolean;
}

export function parseFhirTarget(rest: string): { resourceType?: string; resourceId?: string } {
  const clean = rest.split('?')[0].replace(/^\/+/, '');
  if (!clean) return {};
  const parts = clean.split('/');
  return { resourceType: parts[0] || undefined, resourceId: parts[1] || undefined };
}

/** Extract patient ids from resources returned by care-relationship searches. */
export function extractAccessiblePatientIds(resources: Array<Record<string, any>>): Set<string> {
  const ids = new Set<string>();
  const add = (ref: unknown) => {
    if (typeof ref === 'string' && ref.startsWith('Patient/')) ids.add(ref.slice('Patient/'.length));
  };
  for (const resource of resources) {
    if (resource.resourceType === 'Encounter') {
      add(resource.subject?.reference);
    } else if (resource.resourceType === 'Appointment') {
      for (const participant of resource.participant ?? []) add(participant?.actor?.reference);
    } else if (resource.resourceType === 'CareTeam') {
      add(resource.subject?.reference);
    } else if (resource.resourceType === 'Consent') {
      if (resource.status === 'active') add(resource.patient?.reference);
    }
  }
  return ids;
}

/** Extract patient ids from a Consent resource only when the actor is a grantee/performer. */
export function consentGrantsActor(consent: Record<string, any>, practitionerRef: string): boolean {
  if (consent.status !== 'active') return false;
  if (consent.performer?.some((p: any) => p?.reference === practitionerRef)) return true;
  const actor = consent.provision?.actor?.[0]?.reference;
  if (actor === practitionerRef) return true;
  const actors: any[] = consent.provision?.provision ?? [];
  return actors.some((p) => p?.actor?.some((a: any) => a?.reference === practitionerRef));
}

/** Decide whether a Patient read/search is allowed for the context. */
export function decidePatientAccess(
  target: { resourceType?: string; resourceId?: string },
  ctx: GatewayAccessContext,
): AccessDecision {
  if (target.resourceType !== 'Patient') return { allowed: true, reason: 'not-patient-resource', breakGlass: false };
  if (!ctx.actor) return { allowed: true, reason: 'unauthenticated-passthrough', breakGlass: false };
  if (ctx.actor.resourceType === 'Patient' || ctx.actor.isAdmin) {
    return { allowed: true, reason: ctx.actor.isAdmin ? 'admin' : 'patient-self-compartment', breakGlass: false };
  }
  if (ctx.actor.resourceType !== 'Practitioner') return { allowed: true, reason: 'non-practitioner-passthrough', breakGlass: false };
  if (ctx.purpose === 'emergency' && ctx.breakGlassReason?.trim()) {
    return { allowed: true, reason: 'break-glass-emergency', breakGlass: true };
  }
  if (!ctx.accessiblePatientIds || ctx.accessiblePatientIds.size === 0) {
    return { allowed: false, reason: 'no-care-relationship', breakGlass: false };
  }
  if (target.resourceId) {
    const ok = ctx.accessiblePatientIds.has(target.resourceId);
    return { allowed: ok, reason: ok ? 'care-relationship' : 'patient-outside-care-scope', breakGlass: false };
  }
  return { allowed: true, reason: 'filter-search-results', breakGlass: false };
}

/** Filter a Patient searchset Bundle down to patients in scope (used in enforce mode). */
export function filterPatientBundle(bundle: Record<string, any>, accessible: Set<string>): Record<string, any> {
  if (!Array.isArray(bundle.entry)) return bundle;
  return {
    ...bundle,
    entry: bundle.entry.filter((e: any) => {
      if (e?.resource?.resourceType !== 'Patient') return false;
      return typeof e.resource.id === 'string' && accessible.has(e.resource.id);
    }),
  };
}
