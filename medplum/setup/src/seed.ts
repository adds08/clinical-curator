import { MedplumClient } from '@medplum/core';
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import type { Appointment, Bundle, BundleEntry, OperationOutcome, Resource } from '@medplum/fhirtypes';

import { expandTokens } from './expand';
import { log } from './log';

const SEED_DIR = path.join(__dirname, '..', 'seed');
export const SEED_IDENTIFIER_SYSTEM = 'urn:clinical-curator:seed';

interface SeedFile extends Bundle {
  entry?: BundleEntry[];
}

function seedIdentifier(resource: Resource): string | undefined {
  const identifier = (resource as { identifier?: Array<{ system?: string; value?: string }> }).identifier;
  return identifier?.find((i) => i.system === SEED_IDENTIFIER_SYSTEM)?.value;
}

/**
 * Booked appointments whose day has passed get their dates moved forward to the
 * seed template's relative dates, so the demo always has upcoming appointments.
 * Cancelled/completed appointments and same-day/future ones are left alone
 * (user changes are never overwritten).
 */
async function refreshStaleAppointments(project: MedplumClient, templates: Resource[]): Promise<void> {
  const midnight = new Date();
  midnight.setHours(0, 0, 0, 0);
  for (const template of templates) {
    if (template.resourceType !== 'Appointment') continue;
    const name = seedIdentifier(template);
    if (!name) continue;
    const found = await project.searchResources('Appointment', {
      identifier: `${SEED_IDENTIFIER_SYSTEM}|${name}`,
    });
    const existing = found[0];
    if (!existing?.id || existing.status !== 'booked') continue;
    const start = existing.start ? Date.parse(existing.start) : Number.NaN;
    if (!Number.isNaN(start) && start >= midnight.getTime()) continue;
    await project.updateResource<Appointment>({
      ...existing,
      start: (template as Appointment).start,
      end: (template as Appointment).end,
    });
    log(`refreshed stale appointment "${name}"`);
  }
}

/**
 * Load every medplum/seed/*.json file. Each file is a Bundle of entries with
 * {{ID:name}} / __REL:d:h:m placeholders (see expand.ts). All entries from all
 * files are merged into ONE transaction bundle, so cross-file references
 * resolve through fullUrl placeholders, and every entry carries an
 * `ifNoneExist` conditional-create search (by seed identifier) making the whole
 * load idempotent: re-runs resolve to the existing resources ("All OK")
 * instead of duplicating.
 */
export async function loadSeedData(project: MedplumClient): Promise<void> {
  const files = readdirSync(SEED_DIR).filter((f) => f.endsWith('.json')).sort();
  if (files.length === 0) {
    log('no seed files found');
    return;
  }

  const entries: BundleEntry[] = [];
  const templates: Resource[] = [];
  for (const file of files) {
    const raw = JSON.parse(readFileSync(path.join(SEED_DIR, file), 'utf8')) as SeedFile;
    const bundle = expandTokens(raw);
    const fileEntries = bundle.entry ?? [];
    entries.push(...fileEntries);
    for (const entry of fileEntries) {
      if (entry.resource) templates.push(entry.resource);
    }
    log(`prepared ${fileEntries.length} entries from ${file}`);
  }

  const transaction: Bundle = { resourceType: 'Bundle', type: 'transaction', entry: entries };
  const response = (await project.post(project.fhirUrl().toString(), transaction)) as Bundle;
  const errors = (response.entry ?? [])
    .map((e) => e.response?.outcome)
    .filter((o): o is OperationOutcome => (o?.issue ?? []).some((i) => i.severity === 'error'));
  if (response.type !== 'transaction-response' || errors.length > 0) {
    const detail = errors
      .flatMap((o) =>
        (o.issue ?? [])
          .filter((i) => i.severity === 'error')
          .map((i) => `${i.expression?.join('.') ?? '?'}: ${i.diagnostics ?? i.details?.text ?? 'error'}`),
      )
      .join('; ');
    throw new Error(`seed load failed: ${detail || `unexpected response type ${response.type}`}`);
  }
  log(`loaded ${entries.length} seed entries`);

  await refreshStaleAppointments(project, templates);
}