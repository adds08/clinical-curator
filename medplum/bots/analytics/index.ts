import { MedplumClient } from '@medplum/core';
import type { BotEvent } from '@medplum/core';
import type { MeasureReport, ResourceType } from '@medplum/fhirtypes';

/**
 * analytics — aggregates project activity into a MeasureReport (A5).
 *
 * The compose stack has no cron runner container, so the admin console invokes
 * this bot manually (A5 screen "Run analytics"); set Bot.cron for a hosted
 * deployment. Counts are stored as `urn:clinical-curator:count` extensions on
 * each MeasureReport group (R4 has no numeric group measure).
 */
const COUNT_URL = 'urn:clinical-curator:count';

interface Metric {
  code: string;
  display: string;
  resourceType: ResourceType;
  params: Record<string, string>;
}

async function count(medplum: MedplumClient, metric: Metric): Promise<number> {
  const bundle = await medplum.search(metric.resourceType, metric.params);
  return bundle.total ?? (bundle.entry?.length ?? 0);
}

export async function handler(medplum: MedplumClient, event: BotEvent): Promise<unknown> {
  // Only the admin console may generate reports: the caller must be a
  // Practitioner whose membership is an admin. If the bot's own membership
  // cannot read ProjectMembership the Practitioner gate still blocks patients.
  const requester = event.requester?.reference;
  if (!requester || !requester.startsWith('Practitioner/')) {
    return { error: 'forbidden', message: 'analytics is restricted to console users' };
  }
  try {
    // `profile` is the supported ProjectMembership search param on this server
    // (`member` returns 400 — verified).
    const memberships = await medplum.searchResources('ProjectMembership', { profile: requester, active: 'true' });
    if (!memberships.some((m) => m.admin)) {
      return { error: 'forbidden', message: 'analytics requires a project admin' };
    }
  } catch {
    // ProjectMembership not readable by the bot: keep the Practitioner gate.
  }

  const end = new Date();
  const start = new Date(end.getTime() - 7 * 24 * 3600 * 1000);

  const metrics: Metric[] = [
    { code: 'encounters-finished', display: 'Finished encounters (7d)', resourceType: 'Encounter', params: { status: 'finished', date: `ge${start.toISOString()}` } },
    { code: 'appointments-booked', display: 'Booked appointments (7d)', resourceType: 'Appointment', params: { status: 'booked', date: `ge${start.toISOString()}` } },
    { code: 'servicerequests-active', display: 'Active orders', resourceType: 'ServiceRequest', params: { status: 'active' } },
    { code: 'medicationrequests-active', display: 'Active prescriptions', resourceType: 'MedicationRequest', params: { status: 'active' } },
    { code: 'tasks-pending', display: 'Pending verifications', resourceType: 'Task', params: { status: 'requested', intent: 'order' } },
    { code: 'observations-vitals', display: 'Vital signs (7d)', resourceType: 'Observation', params: { category: 'vital-signs', date: `ge${start.toISOString()}` } },
  ];

  const groups = [];
  for (const metric of metrics) {
    groups.push({
      code: { coding: [{ system: 'urn:clinical-curator:metric', code: metric.code, display: metric.display }], text: metric.display },
      extension: [{ url: COUNT_URL, valueInteger: await count(medplum, metric) }],
    });
  }

  const report = await medplum.createResource<MeasureReport>({
    resourceType: 'MeasureReport',
    status: 'complete',
    // type 'summary' (not 'data-collection'): FHIR invariant mrp-1 forbids
    // group/score info on data-collection reports; verified against the server.
    type: 'summary',
    measure: 'Measure/clinical-curator-activity',
    date: end.toISOString(),
    period: { start: start.toISOString(), end: end.toISOString() },
    group: groups,
  });

  return {
    id: report.id,
    groups: groups.map((g) => ({ label: g.code?.text, count: (g.extension?.[0] as { valueInteger?: number } | undefined)?.valueInteger })),
  };
}
