import { MedplumClient } from '@medplum/core';
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import type { AccessPolicy } from '@medplum/fhirtypes';

import { log } from './log';

const POLICY_DIR = path.join(__dirname, '..', 'access-policies');

/**
 * Create or refresh each AccessPolicy from medplum/access-policies/*.json.
 * Existing policies whose resource rules differ from the file are updated
 * (policies are configuration, not user data). Returns policy name -> policy id.
 * Runs with a project token (project admin membership).
 */
export async function ensureAccessPolicies(project: MedplumClient): Promise<Record<string, string>> {
  const files = readdirSync(POLICY_DIR).filter((f) => f.endsWith('.json')).sort();
  const ids: Record<string, string> = {};
  for (const file of files) {
    const policy = JSON.parse(readFileSync(path.join(POLICY_DIR, file), 'utf8')) as AccessPolicy;
    if (!policy.name) throw new Error(`${file}: AccessPolicy needs a name`);
    const existing = (await project.searchResources('AccessPolicy', { name: policy.name })).find(
      (p) => p.name === policy.name,
    );
    if (existing?.id) {
      const same = JSON.stringify(existing.resource) === JSON.stringify(policy.resource);
      if (!same) {
        await project.updateResource<AccessPolicy>({ ...existing, resource: policy.resource });
        log(`updated AccessPolicy "${policy.name}"`);
      }
      ids[policy.name] = existing.id;
      continue;
    }
    const created = await project.createResource<AccessPolicy>(policy);
    log(`created AccessPolicy "${policy.name}"`);
    ids[policy.name] = created.id as string;
  }
  return ids;
}