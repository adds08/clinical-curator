/** RFC 4122 version 5 UUID (SHA-1), deterministic — no external dependency. */
import { createHash } from 'node:crypto';

const NIL = '00000000-0000-0000-0000-000000000000';

function uuidV5(namespace: string, name: string): string {
  const nsBytes = Buffer.from(namespace.replaceAll('-', ''), 'hex');
  const hash = createHash('sha1').update(Buffer.concat([nsBytes, Buffer.from(name, 'utf8')])).digest();
  const b = hash.subarray(0, 16);
  // Set version (5) and variant (RFC 4122) per RFC 4122 §4.1.3/4.4.
  b[6] = (b[6] & 0x0f) | 0x50;
  b[8] = (b[8] & 0x3f) | 0x80;
  const hex = b.toString('hex');
  return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join('-');
}

/**
 * Stable UUID for a seed resource name, e.g. stableId('patient-arjun').
 * Medplum resource ids are UUID columns, so demo resources get deterministic
 * UUIDs instead of semantic string ids.
 */
export function stableId(name: string): string {
  return uuidV5(NIL, `clinical-curator:${name}`);
}