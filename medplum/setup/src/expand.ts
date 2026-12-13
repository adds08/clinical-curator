import { stableId } from './uuid5';

/**
 * Seed files use placeholder tokens, expanded at load time so the demo data is
 * always relative to "now":
 *
 *   {{ID:name}}      deterministic UUIDv5 for the named resource (Medplum ids
 *                    are UUID columns, so semantic names become stable UUIDs)
 *   __REL:d:h:m      ISO timestamp d days from now at h:m (server-local time)
 *   __RELD:d         date-only ISO timestamp (YYYY-MM-DD) d days from now.
 *                    Needed for Goal.target.dueDate: Medplum's due[x] choice
 *                    validation rejects full timestamps there (see README §10).
 */
const ID_TOKEN = /\{\{ID:([a-z0-9-]+)\}\}/g;
const REL_DATE_TOKEN = /^__RELD:(-?\d+)$/;

export function relativeIso(days: number, hour: number, minute: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  d.setHours(hour, minute, 0, 0);
  return d.toISOString();
}

export function relativeDateOnly(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

function expandString(value: string): string {
  return value
    .replace(ID_TOKEN, (_match, name: string) => stableId(name))
    .replace(REL_DATE_TOKEN, (_m, d: string) => relativeDateOnly(Number(d)))
    .replace(/^__REL:(-?\d+):(\d{1,2}):(\d{1,2})$/, (_m, d: string, h: string, mi: string) =>
      relativeIso(Number(d), Number(h), Number(mi)),
    );
}

/** Recursively expand both token kinds in a parsed JSON value. */
export function expandTokens<T>(value: T): T {
  if (typeof value === 'string') return expandString(value) as T;
  if (Array.isArray(value)) return value.map((v) => expandTokens(v)) as T;
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      out[k] = expandTokens(v);
    }
    return out as T;
  }
  return value;
}