import { randomUUID } from 'node:crypto';
import { MedplumClient } from '@medplum/core';
import type { BotEvent } from '@medplum/core';
import type { Schedule, Slot } from '@medplum/fhirtypes';

/**
 * generate-slots — creates free 30-minute Slots from Schedules.
 *
 * Input, either:
 *  - JSON { scheduleId?, days = 7, startHour = 9, endHour = 17, slotMinutes = 30,
 *    utcOffsetMinutes = 345 } (all optional; no scheduleId = every active Schedule), or
 *  - a Schedule resource, as delivered by the Schedule Subscription.
 *
 * Hours are local clinic time (default Nepal, UTC+05:45); Saturdays are skipped
 * (Sun–Fri, matching the seeded service hours). Slots in the past are never
 * created. Existing Slots are looked up across ALL result pages (not just the
 * first page) and never duplicated, so re-running is safe. New Slots are
 * created in transaction-bundle batches.
 */

interface GenerateSlotsInput {
  scheduleId?: string;
  days?: number;
  startHour?: number;
  endHour?: number;
  slotMinutes?: number;
  utcOffsetMinutes?: number;
}

const BATCH_SIZE = 200;
const NEPAL_OFFSET_MINUTES = 345;
const MINUTE_MS = 60_000;

function scheduleIdFromInput(input: GenerateSlotsInput | Schedule): string | undefined {
  if ((input as Schedule).resourceType === 'Schedule') return (input as Schedule).id;
  return (input as GenerateSlotsInput).scheduleId;
}

/** Start times (ISO) of every Slot of this Schedule from `fromIso` on, across all pages. */
async function existingStarts(medplum: MedplumClient, scheduleRef: string, fromIso: string): Promise<Set<string>> {
  const starts = new Set<string>();
  for await (const page of medplum.searchResourcePages('Slot', {
    schedule: scheduleRef,
    start: `ge${fromIso}`,
    _count: 1000,
    _elements: 'start',
  })) {
    for (const slot of page) {
      if (slot.start) starts.add(new Date(slot.start).toISOString());
    }
  }
  return starts;
}

export async function handler(
  medplum: MedplumClient,
  event: BotEvent<GenerateSlotsInput | Schedule | undefined>
): Promise<unknown> {
  const raw = (event.input ?? {}) as GenerateSlotsInput | Schedule;
  const options = (raw as Schedule).resourceType === 'Schedule' ? {} : (raw as GenerateSlotsInput);
  const days = Math.max(1, Math.min(options.days ?? 7, 60));
  const startHour = options.startHour ?? 9;
  const endHour = options.endHour ?? 17;
  const slotMinutes = options.slotMinutes ?? 30;
  const offsetMs = (options.utcOffsetMinutes ?? NEPAL_OFFSET_MINUTES) * MINUTE_MS;

  const scheduleId = scheduleIdFromInput(raw);
  const schedules: Schedule[] = [];
  if (scheduleId) {
    schedules.push(await medplum.readResource('Schedule', scheduleId));
  } else {
    for await (const page of medplum.searchResourcePages('Schedule', { active: 'true', _count: 100 })) {
      schedules.push(...page);
    }
  }

  const nowMs = Date.now();
  // "Today" in clinic-local time, expressed as a UTC calendar date.
  const local = new Date(nowMs + offsetMs);
  const baseY = local.getUTCFullYear();
  const baseM = local.getUTCMonth();
  const baseD = local.getUTCDate();

  let created = 0;
  let skippedExisting = 0;

  for (const schedule of schedules) {
    if (!schedule.id || schedule.active === false) continue;
    const scheduleRef = `Schedule/${schedule.id}`;
    const covered = await existingStarts(medplum, scheduleRef, new Date(nowMs).toISOString());

    const pending: Slot[] = [];
    for (let d = 0; d < days; d++) {
      const dayUtc = Date.UTC(baseY, baseM, baseD + d); // local midnight, as if UTC
      if (new Date(dayUtc).getUTCDay() === 6) continue; // Saturday off.
      for (let minutes = startHour * 60; minutes + slotMinutes <= endHour * 60; minutes += slotMinutes) {
        const startMs = dayUtc + minutes * MINUTE_MS - offsetMs;
        if (startMs < nowMs) continue;
        const startIso = new Date(startMs).toISOString();
        if (covered.has(startIso)) {
          skippedExisting += 1;
          continue;
        }
        covered.add(startIso);
        pending.push({
          resourceType: 'Slot',
          schedule: { reference: scheduleRef },
          status: 'free',
          start: startIso,
          end: new Date(startMs + slotMinutes * MINUTE_MS).toISOString(),
          serviceType: schedule.serviceType?.[0] ? [schedule.serviceType[0]] : undefined,
        });
      }
    }

    for (let i = 0; i < pending.length; i += BATCH_SIZE) {
      const batch = pending.slice(i, i + BATCH_SIZE);
      await medplum.post(medplum.fhirUrl().toString(), {
        resourceType: 'Bundle',
        type: 'transaction',
        entry: batch.map((slot) => ({
          fullUrl: `urn:uuid:${randomUUID()}`,
          resource: slot,
          request: { method: 'POST', url: 'Slot' },
        })),
      });
      created += batch.length;
    }
  }

  return { schedules: schedules.length, created, skippedExisting };
}
