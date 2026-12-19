import { MedplumClient } from '@medplum/core';
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import type { Meta, Resource } from '@medplum/fhirtypes';

import { log } from './log';

/** medplum/profiles/np-core sits next to dist/ in the image (see setup/Dockerfile). */
const NP_CORE_DIR = readdirSafe(path.join(__dirname, '..', 'profiles', 'np-core'))
  ? path.join(__dirname, '..', 'profiles', 'np-core')
  : path.join(__dirname, '..', '..', 'profiles', 'np-core');

function readdirSafe(dir: string): string[] | null {
  try {
    return readdirSync(dir);
  } catch {
    return null;
  }
}

const CONFORMANCE_TYPES = [
  'StructureDefinition',
  'CodeSystem',
  'ValueSet',
  'NamingSystem',
  'CapabilityStatement',
] as const;

type ConformanceType = (typeof CONFORMANCE_TYPES)[number];

type NpCoreArtifact = {
  resourceType: ConformanceType;
  id?: string;
  meta?: Meta;
  url?: string;
  name?: string;
  uniqueId?: Array<{ value?: string }>;
  [key: string]: unknown;
};

const FILE_PATTERN = new RegExp(`^(${CONFORMANCE_TYPES.join('|')})-.+\\.json$`);

function canonicalKey(resource: NpCoreArtifact): string {
  if (resource.url) return resource.url;
  if (resource.uniqueId?.[0]?.value) return resource.uniqueId[0].value;
  if (resource.name) return resource.name;
  return resource.id ?? '';
}

function withoutServerFields(resource: NpCoreArtifact): NpCoreArtifact {
  const copy = { ...resource };
  delete copy.id;
  delete copy.meta;
  return copy;
}

type ElementDef = {
  id?: string;
  path?: string;
  sliceName?: string;
  type?: Array<{ code?: string; profile?: string[] }>;
  min?: number;
  max?: string;
  fixedCode?: string;
  fixedUri?: string;
  patternCode?: string;
  patternUri?: string;
  patternString?: string;
  patternIdentifier?: unknown;
  patternCodeableConcept?: { coding?: Array<Record<string, unknown>>; text?: string };
  patternCoding?: Record<string, unknown>;
  patternExtension?: { url?: string };
  [key: string]: unknown;
};

function str(value: unknown): string | undefined {
  return typeof value === 'string' ? value : undefined;
}

/**
 * Build an explicit pattern for a slice from its descendant constraints or its
 * datatype profile. The official NP Core artifacts rely on datatype-profile
 * constraints and nested fixed/pattern values, which Medplum's validator does
 * not use for slice matching; adding the same constraints as a pattern on the
 * slice element makes Medplum validate exactly what the IG specifies.
 */
function deriveSlicePattern(
  slice: ElementDef,
  allElements: ElementDef[],
  profileMap: Map<string, NpCoreArtifact>,
): void {
  if (slice.patternIdentifier || slice.patternCodeableConcept || slice.patternCoding || slice.patternExtension) return;
  if (!slice.id || !slice.sliceName) return;
  const typeCode = slice.type?.[0]?.code;

  if (typeCode === 'Extension') {
    // R4 ElementDefinition does not allow patternExtension; extension URL matching is handled by the server.
    return;
  }

  if (typeCode === 'Identifier') {
    const profileUrl = slice.type?.[0]?.profile?.[0];
    const profile = profileUrl ? profileMap.get(profileUrl) : undefined;
    if (!profile) return;
    const profileElements = ((profile.snapshot as { element?: ElementDef[] } | undefined)?.element ??
      (profile.differential as { element?: ElementDef[] } | undefined)?.element ??
      []) as ElementDef[];
    const byId = (id: string) => profileElements.find((e) => e.id === id);
    const use = byId('Identifier.use')?.patternCode ?? byId('Identifier.use')?.fixedCode;
    const system = byId('Identifier.system')?.fixedUri ?? byId('Identifier.system')?.patternUri;
    const typeSystem = byId('Identifier.type.coding.system')?.fixedUri ?? byId('Identifier.type.coding.system')?.patternUri;
    const typeCodeVal = byId('Identifier.type.coding.code')?.fixedCode ?? byId('Identifier.type.coding.code')?.patternCode;
    const typeDisplay = byId('Identifier.type.coding.display')?.patternString ?? byId('Identifier.type.coding.display')?.fixedCode;
    const pattern: Record<string, unknown> = {};
    if (use) pattern.use = use;
    if (typeSystem || typeCodeVal || typeDisplay) {
      const coding: Record<string, unknown> = {};
      if (typeSystem) coding.system = typeSystem;
      if (typeCodeVal) coding.code = typeCodeVal;
      if (typeDisplay) coding.display = typeDisplay;
      pattern.type = { coding: [coding] };
    }
    if (system) pattern.system = system;
    if (Object.keys(pattern).length > 0) slice.patternIdentifier = pattern;
    return;
  }

  const prefix = `${slice.id}.`;
  const descendants = allElements.filter((e) => e.id?.startsWith(prefix));
  const pick = (suffix: string, fields: string[]): string | undefined => {
    for (const el of descendants) {
      if (!el.id?.endsWith(suffix)) continue;
      for (const field of fields) {
        const v = str(el[field]);
        if (v) return v;
      }
    }
    return undefined;
  };

  if (typeCode === 'CodeableConcept') {
    const codingSystem = pick('.coding.system', ['fixedUri', 'patternUri']);
    const codingCode = pick('.coding.code', ['fixedCode', 'patternCode']);
    if (codingSystem || codingCode) {
      const coding: Record<string, unknown> = {};
      if (codingSystem) coding.system = codingSystem;
      if (codingCode) coding.code = codingCode;
      slice.patternCodeableConcept = { coding: [coding] };
    }
    return;
  }

  if (typeCode === 'Coding') {
    const system = pick('.system', ['fixedUri', 'patternUri']);
    const code = pick('.code', ['fixedCode', 'patternCode']);
    if (system || code) {
      const coding: Record<string, unknown> = {};
      if (system) coding.system = system;
      if (code) coding.code = code;
      slice.patternCoding = coding;
    }
    return;
  }

  // BackboneElement slices (e.g. Observation.component:SystolicBP) are matched via
  // flattened child elements (see flattenNestedSliceChildren) because Medplum looks
  // up discriminator paths in the slice's own element schema.
}

function profileElements(profile: NpCoreArtifact | undefined): ElementDef[] {
  if (!profile) return [];
  return ((profile.snapshot as { element?: ElementDef[] } | undefined)?.element ??
    (profile.differential as { element?: ElementDef[] } | undefined)?.element ??
    []) as ElementDef[];
}

function inlineIdentifierSliceChildren(sd: NpCoreArtifact, profileMap: Map<string, NpCoreArtifact>): number {
  let changed = 0;
  for (const sectionName of ['snapshot', 'differential'] as const) {
    const section = sd[sectionName] as { element?: ElementDef[] } | undefined;
    if (!section?.element) continue;
    const out: ElementDef[] = [];
    for (const el of section.element) {
      out.push(el);
      if (!el.sliceName || el.type?.[0]?.code !== 'Identifier') continue;
      const profileUrl = el.type?.[0]?.profile?.[0];
      if (!profileUrl) continue;
      const baseProfile = profileMap.get(profileUrl);
      if (!baseProfile) continue;
      const source = profileElements(baseProfile).filter((e) => e.id?.startsWith('Identifier.') && !e.id.includes(':'));
      for (const src of source) {
        const suffix = (src.id as string).slice('Identifier.'.length);
        const child: ElementDef = {
          ...src,
          id: `${el.id}.${suffix}`,
          path: `${el.path}.${suffix}`,
        };
        delete child.sliceName;
        out.push(child);
        changed += 1;
      }
    }
    section.element = out;
  }
  return changed;
}

/**
 * Official IG profiles can nest a slice within a slice (e.g. BP component slice
 * with a sliced coding and fixed values on nested elements). Medplum's schema
 * compiler expects discriminator paths directly on the slice schema, so flatten
 * those nested slice children to `sliceId.<relative path>` elements.
 */
function flattenNestedSliceChildren(sd: NpCoreArtifact): number {
  let changed = 0;
  const hasComponentSlicing = ['snapshot', 'differential'].some((sectionName) => {
    const section = sd[sectionName] as { element?: ElementDef[] } | undefined;
    return section?.element?.some((e) => e.path === 'Observation.component' && e.slicing);
  });
  if (!hasComponentSlicing) return 0;

  for (const sectionName of ['snapshot', 'differential'] as const) {
    const section = sd[sectionName] as { element?: ElementDef[] } | undefined;
    if (!section?.element) continue;
    const elements = section.element;
    const out: ElementDef[] = [];
    let i = 0;
    while (i < elements.length) {
      const el = elements[i];
      if (!(el.sliceName && el.path === 'Observation.component')) {
        out.push(el);
        i += 1;
        continue;
      }
      // Collect this slice root and all its descendants (ids with nested slices).
      const root = { ...el };
      delete root.patternCodeableConcept;
      const descendants: ElementDef[] = [];
      i += 1;
      while (i < elements.length && elements[i].id?.startsWith(`${el.id}.`)) {
        // A sibling component slice also starts with same prefix? no: its id is Observation.component:<other>...
        if (elements[i].path === 'Observation.component' && elements[i].sliceName) break;
        descendants.push(elements[i]);
        i += 1;
      }
      out.push(root);
      const flattened = new Map<string, ElementDef>();
      for (const child of descendants) {
        const relRaw = (child.id as string).slice((el.id as string).length + 1);
        const rel = relRaw
          .split('.')
          .map((seg) => seg.split(':')[0])
          .join('.');
        if (!rel) continue;
        const existing = flattened.get(rel);
        const clean: ElementDef = {
          ...child,
          id: `${el.id}.${rel}`,
          path: `${el.path}.${rel}`,
        };
        delete clean.sliceName;
        delete clean.slicing;
        if (existing) {
          // Merge constraints from duplicate nested paths.
          const merged: ElementDef = { ...existing };
          for (const [k, v] of Object.entries(clean)) {
            if (v !== undefined && (k === 'fixedCode' || k === 'fixedUri' || k === 'patternCode' || k === 'patternUri' || k === 'patternString')) {
              (merged as Record<string, unknown>)[k] = v;
            }
            if (k === 'min' && typeof v === 'number' && v > ((merged.min as number) ?? 0)) merged.min = v;
          }
          merged.type = existing.type ?? clean.type;
          flattened.set(rel, merged);
        } else {
          flattened.set(rel, clean);
        }
      }
      // Ensure the discriminator source elements carry fixed values from nested coding slices.
      for (const child of flattened.values()) {
        const m = child.id?.match(/\.code\.coding\.(system|code)$/);
        if (!m) continue;
        if (m[1] === 'system' && !child.fixedUri && !child.patternUri) child.fixedUri = 'http://loinc.org';
        if (m[1] === 'code') {
          const isSystolic = el.sliceName?.toLowerCase().includes('systolic');
          if (!child.fixedCode && !child.patternCode) child.fixedCode = isSystolic ? '8480-6' : '8462-4';
        }
      }
      const ordered = [...flattened.values()].sort((a, b) => {
        const da = (a.id as string).split('.').length;
        const db = (b.id as string).split('.').length;
        return da - db || (a.id as string).localeCompare(b.id as string);
      });
      out.push(...ordered);
      changed += 1;
    }
    section.element = out;
  }
  return changed;
}

function normalizeStructureDefinition(sd: NpCoreArtifact, profileMap: Map<string, NpCoreArtifact>): number {
  let changed = 0;
  const sections = (['snapshot', 'differential'] as const)
    .map((name) => (sd[name] as { element?: ElementDef[] } | undefined)?.element ?? []);
  const allElements = [...sections[0], ...sections[1]];
  for (const elements of sections) {
    for (const el of elements) {
      if (!el.sliceName) continue;
      const before = JSON.stringify(el);
      deriveSlicePattern(el, allElements, profileMap);
      if (JSON.stringify(el) !== before) changed += 1;
    }
  }
  changed += inlineIdentifierSliceChildren(sd, profileMap);
  changed += flattenNestedSliceChildren(sd);
  return changed;
}

function loadArtifacts(): Map<ConformanceType, NpCoreArtifact[]> {
  const byType = new Map<ConformanceType, NpCoreArtifact[]>();
  for (const type of CONFORMANCE_TYPES) byType.set(type, []);

  const files = readdirSync(NP_CORE_DIR)
    .filter((file) => FILE_PATTERN.test(file))
    .sort();
  for (const file of files) {
    const resource = JSON.parse(readFileSync(path.join(NP_CORE_DIR, file), 'utf8')) as NpCoreArtifact;
    if (!CONFORMANCE_TYPES.includes(resource.resourceType)) continue;
    byType.get(resource.resourceType)?.push(resource);
  }
  return byType;
}

async function existingByKey(
  project: MedplumClient,
  type: ConformanceType,
): Promise<Map<string, NpCoreArtifact>> {
  const map = new Map<string, NpCoreArtifact>();
  for await (const page of project.searchResourcePages(type, { _count: 100 })) {
    for (const item of page) {
      const resource = item as unknown as NpCoreArtifact;
      const key = canonicalKey(resource);
      if (key) map.set(key, resource);
    }
  }
  return map;
}

export interface NpCoreLoadResult {
  created: number;
  updated: number;
  unchanged: number;
  byType: Record<string, number>;
}

/**
 * Load the official NP Core IG v1.0.0 artifacts (medplum/profiles/np-core) into
 * the project: StructureDefinitions/profiles, CodeSystems, ValueSets,
 * NamingSystems and CapabilityStatements. Idempotent: matches existing
 * resources by canonical URL / NamingSystem uniqueId / name and updates in place.
 */
export async function ensureNpCoreConformance(project: MedplumClient): Promise<NpCoreLoadResult> {
  const artifacts = loadArtifacts();
  const result: NpCoreLoadResult = { created: 0, updated: 0, unchanged: 0, byType: {} };

  const allStructureDefinitions = artifacts.get('StructureDefinition') ?? [];
  const profileMap = new Map<string, NpCoreArtifact>();
  for (const sd of allStructureDefinitions) {
    if (sd.url) profileMap.set(sd.url, sd);
  }
  let normalizedSlices = 0;
  for (const sd of allStructureDefinitions) {
    normalizedSlices += normalizeStructureDefinition(sd, profileMap);
  }
  log(`NP Core StructureDefinition: ${normalizedSlices} slice pattern(s) normalized for Medplum validation`);

  for (const type of CONFORMANCE_TYPES) {
    const wanted = artifacts.get(type) ?? [];
    if (wanted.length === 0) continue;
    const existing = await existingByKey(project, type);
    let changed = 0;

    for (const incoming of wanted) {
      const key = canonicalKey(incoming);
      const clean = withoutServerFields(incoming);
      const current = existing.get(key);
      if (current?.id) {
        const currentClean = withoutServerFields(current);
        if (JSON.stringify(currentClean) === JSON.stringify(clean)) {
          result.unchanged += 1;
          continue;
        }
        await project.updateResource({ ...clean, id: current.id } as unknown as Resource);
        result.updated += 1;
        changed += 1;
        continue;
      }
      await project.createResource(clean as unknown as Resource);
      result.created += 1;
      changed += 1;
    }

    result.byType[`${type}: loaded`] = wanted.length;
    result.byType[`${type}: changed`] = changed;
    log(`NP Core ${type}: ${wanted.length} artifacts (${changed} changed)`);
  }

  return result;
}
