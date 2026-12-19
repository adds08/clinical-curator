// Generates typed native values and web CSS variables from one token source,
// and checks contrast + drift.
// Usage: node tooling/design-tokens.mjs --write | --check
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
export const SOURCE_PATH = resolve(ROOT, 'designs/tokens/design-tokens.json');
export const TS_OUTPUT = resolve(ROOT, 'apps/clinical_app/src/theme/tokens.generated.ts');
export const CSS_OUTPUT = resolve(ROOT, 'designs/tokens/clinical-curator.css');
export const LABELS_OUTPUT = resolve(ROOT, 'apps/clinical_app/src/i18n/labels.generated.ts');

function hexToRgb(hex) {
  const clean = hex.replace('#', '');
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean;
  if (!/^[0-9a-fA-F]{6}$/.test(full)) throw new Error(`Invalid hex color: ${hex}`);
  return [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16));
}

function relativeLuminance(hex) {
  const [r, g, b] = hexToRgb(hex).map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrastRatio(a, b) {
  const l1 = relativeLuminance(a);
  const l2 = relativeLuminance(b);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

const TEXT_PAIRS = [
  ['textPrimary', 'bgCanvas'],
  ['textPrimary', 'bgSurface'],
  ['textPrimary', 'bgSubtle'],
  ['textSecondary', 'bgCanvas'],
  ['textSecondary', 'bgSurface'],
  ['textTertiary', 'bgSurface'],
  ['textTertiary', 'bgSubtle'],
  ['primaryText', 'primaryBg'],
  ['primaryText', 'primaryHoverBg'],
  ['primarySubtleText', 'primarySubtleBg'],
  ['link', 'bgCanvas'],
  ['link', 'bgSurface'],
  ['successText', 'successBg'],
  ['warningText', 'warningBg'],
  ['criticalText', 'criticalBg'],
  ['infoText', 'infoBg'],
  ['neutralText', 'neutralBg'],
];
const NAV_PAIRS = [
  ['navText', 'navSurface'],
  ['navMuted', 'navSurface'],
  ['navActiveText', 'navActiveBg'],
  ['navBadgeText', 'navBadgeBg'],
];

export function checkContrast(source) {
  const failures = [];
  for (const theme of ['light', 'dark']) {
    const colors = source.color[theme];
    for (const [fg, bg] of TEXT_PAIRS) {
      const ratio = contrastRatio(colors[fg], colors[bg]);
      if (ratio < 4.5) failures.push(`${theme}: ${fg} on ${bg} = ${ratio.toFixed(2)} (< 4.5)`);
    }
    const nav = source.nav[theme];
    for (const [fg, bg] of NAV_PAIRS) {
      const ratio = contrastRatio(nav[fg], nav[bg]);
      if (ratio < 4.5) failures.push(`${theme}: ${fg} on ${bg} = ${ratio.toFixed(2)} (< 4.5)`);
    }
    const focus = source.focus[theme];
    for (const bg of ['bgCanvas', 'bgSurface', 'navSurface']) {
      const actualBg = bg === 'navSurface' ? nav.navSurface : colors[bg];
      const ratio = contrastRatio(focus.ring, actualBg);
      if (ratio < 3) failures.push(`${theme}: focus ring on ${bg} = ${ratio.toFixed(2)} (< 3.0)`);
    }
    // chart colors must be distinguishable from the surface (3:1 non-text)
    for (let i = 0; i < source.chartPalette[theme].length; i += 1) {
      const ratio = contrastRatio(source.chartPalette[theme][i], colors.bgSurface);
      if (ratio < 3) failures.push(`${theme}: chartPalette[${i}] on bgSurface = ${ratio.toFixed(2)} (< 3.0)`);
    }
  }
  return failures;
}

export function checkTokenShape(source) {
  const errors = [];
  const required = [
    'version', 'color', 'nav', 'focus', 'chartPalette', 'spacing', 'radius',
    'typography', 'density', 'icons', 'breakpoints', 'locales',
  ];
  for (const key of required) if (!(key in source)) errors.push(`missing token group: ${key}`);
  for (const theme of ['light', 'dark']) {
    for (const group of ['color', 'nav', 'focus']) {
      if (!source[group]?.[theme]) errors.push(`missing group ${group}.${theme}`);
    }
    if (!Array.isArray(source.chartPalette?.[theme]) || source.chartPalette[theme].length < 8) {
      errors.push(`chartPalette.${theme} must have at least 8 colors`);
    }
  }
  for (const locale of ['en', 'ne']) {
    const labels = source.locales?.[locale] ?? {};
    if (Object.keys(labels).length < 20) errors.push(`locales.${locale} has too few labels`);
    for (const key of Object.keys(source.locales?.en ?? {})) {
      if (!labels[key]) errors.push(`locales.${locale} missing key ${key}`);
    }
  }
  const fontStack = source.typography?.families?.sans ?? '';
  if (!fontStack.includes('Inter')) errors.push('sans font stack must start with Inter');
  if (!fontStack.includes('Noto Sans Devanagari')) errors.push('sans font stack must include Noto Sans Devanagari fallback');
  for (const density of ['comfortable', 'compact', 'touch']) {
    if (!source.density?.[density]) errors.push(`missing density mode: ${density}`);
  }
  return errors;
}

function kebab(name) {
  return name.replace(/[A-Z]/g, (char) => `-${char.toLowerCase()}`);
}

function navVarName(key) {
  const withoutPrefix = key.replace(/^nav/, '');
  return `--cc-nav-${kebab(withoutPrefix.replace(/^./, (char) => char.toLowerCase()))}`;
}



export function generateCss(source) {
  const lines = [
    '/* AUTO-GENERATED by tooling/design-tokens.mjs from designs/tokens/design-tokens.json. Do not edit by hand. */',
    `/* ${source.name} v${source.version} */`,
    ':root {',
    '  --cc-type-scale: 1;',
  ];
  for (const [key, value] of Object.entries(source.color.light)) {
    lines.push(`  --cc-color-${kebab(key)}: ${value};`);
  }
  for (const [key, value] of Object.entries(source.nav.light)) {
    lines.push(`  ${navVarName(key)}: ${value};`);
  }
  lines.push(`  --cc-focus-ring: ${source.focus.light.ring};`);
  lines.push(`  --cc-focus-offset: ${source.focus.light.offset};`);
  lines.push('}');
  lines.push('[data-theme="dark"] {');
  for (const [key, value] of Object.entries(source.color.dark)) {
    lines.push(`  --cc-color-${kebab(key)}: ${value};`);
  }
  for (const [key, value] of Object.entries(source.nav.dark)) {
    lines.push(`  ${navVarName(key)}: ${value};`);
  }
  lines.push(`  --cc-focus-ring: ${source.focus.dark.ring};`);
  lines.push(`  --cc-focus-offset: ${source.focus.dark.offset};`);
  lines.push('}');
  lines.push(':root {');
  for (let i = 0; i < source.chartPalette.light.length; i += 1) {
    lines.push(`  --cc-chart-light-${i + 1}: ${source.chartPalette.light[i]};`);
    lines.push(`  --cc-chart-dark-${i + 1}: ${source.chartPalette.dark[i]};`);
  }
  lines.push('}');
  lines.push('[data-theme="dark"] {');
  for (let i = 0; i < source.chartPalette.dark.length; i += 1) {
    lines.push(`  --cc-chart-${i + 1}: var(--cc-chart-dark-${i + 1});`);
  }
  lines.push('}');
  lines.push(':root {');
  for (let i = 0; i < source.chartPalette.light.length; i += 1) {
    lines.push(`  --cc-chart-${i + 1}: var(--cc-chart-light-${i + 1});`);
  }
  for (const [key, value] of Object.entries(source.spacing)) {
    lines.push(`  --cc-space-${key}: ${value};`);
  }
  for (const [key, value] of Object.entries(source.radius)) {
    lines.push(`  --cc-radius-${key}: ${value};`);
  }
  for (const [key, value] of Object.entries(source.typography.families)) {
    lines.push(`  --cc-font-${key}: ${value};`);
  }
  for (const [key, value] of Object.entries(source.typography.scale)) {
    const prefix = `--cc-type-${kebab(key)}`;
    lines.push(`  ${prefix}-size: calc(${value.size} * var(--cc-type-scale));`);
    if (value.lineHeight) lines.push(`  ${prefix}-line-height: calc(${value.lineHeight} * var(--cc-type-scale));`);
    if (value.weight) lines.push(`  ${prefix}-weight: ${value.weight};`);
    if (value.letterSpacing) lines.push(`  ${prefix}-letter-spacing: ${value.letterSpacing};`);
    if (value.fontVariantNumeric) lines.push(`  ${prefix}-numeric: ${value.fontVariantNumeric};`);
  }
  for (const [key, value] of Object.entries(source.icons.sizes)) {
    lines.push(`  --cc-icon-${key}: ${value};`);
  }
  lines.push(`  --cc-icon-stroke: ${source.icons.strokeWidth};`);
  for (const [key, value] of Object.entries(source.breakpoints)) {
    lines.push(`  --cc-bp-${kebab(key)}: ${value};`);
  }
  lines.push('}');
  for (const [mode, values] of Object.entries(source.density)) {
    lines.push(`[data-density="${mode}"] {`);
    for (const [key, value] of Object.entries(values)) {
      lines.push(`  --cc-density-${kebab(key)}: ${value};`);
    }
    lines.push('}');
  }
  return `${lines.join('\n')}\n`;
}

function jsonLiteral(value, indent = 0) {
  const pad = '  '.repeat(indent);
  const inner = '  '.repeat(indent + 1);
  if (Array.isArray(value)) return `[${value.map((v) => JSON.stringify(v)).join(', ')}]`;
  if (value && typeof value === 'object') {
    const entries = Object.entries(value).map(([k, v]) => `${inner}${JSON.stringify(k)}: ${jsonLiteral(v, indent + 1)}`);
    return `{\n${entries.join(',\n')}\n${pad}}`;
  }
  return JSON.stringify(value);
}

export function generateTs(source) {
  return [
    '/* AUTO-GENERATED by tooling/design-tokens.mjs from designs/tokens/design-tokens.json. Do not edit by hand. */',
    `export const tokenMeta = ${jsonLiteral({ name: source.name, version: source.version })} as const;`,
    `export const designTokens = ${jsonLiteral(source)} as const;`,
    `export type DesignTokens = typeof designTokens;`,
    `export const color = designTokens.color;`,
    `export const navSurfaces = designTokens.nav;`,
    `export const focus = designTokens.focus;`,
    `export const chartPalette = designTokens.chartPalette;`,
    `export const spacing = designTokens.spacing;`,
    `export const radius = designTokens.radius;`,
    `export const typography = designTokens.typography;`,
    `export const density = designTokens.density;`,
    `export const icons = designTokens.icons;`,
    `export const breakpoints = designTokens.breakpoints;`,
    `export const labels = designTokens.locales;`,
    `export type Locale = keyof typeof labels;`,
    '',
  ].join('\n');
}

export function generateLabels(source) {
  return [
    '/* AUTO-GENERATED by tooling/design-tokens.mjs from designs/tokens/design-tokens.json. Do not edit by hand. */',
    `export const labels = ${jsonLiteral(source.locales)} as const;`,
    `export type Locale = keyof typeof labels;`,
    `export type LabelKey = keyof typeof labels.en;`,
    '',
  ].join('\n');
}

export function buildArtifacts(source) {
  return {
    ts: generateTs(source),
    css: generateCss(source),
    labels: generateLabels(source),
  };
}

export function checkDrift(source, paths = { ts: TS_OUTPUT, css: CSS_OUTPUT, labels: LABELS_OUTPUT }) {
  const artifacts = buildArtifacts(source);
  const errors = [];
  for (const [kind, path] of Object.entries(paths)) {
    if (!existsSync(path)) {
      errors.push(`missing generated artifact: ${path}`);
      continue;
    }
    const expected = artifacts[kind];
    const actual = readFileSync(path, 'utf8');
    if (actual !== expected) errors.push(`drift detected: ${path} is out of sync with source tokens (run node tooling/design-tokens.mjs --write)`);
  }
  return errors;
}

export function loadSource() {
  return JSON.parse(readFileSync(SOURCE_PATH, 'utf8'));
}

export function validateAll(source = loadSource()) {
  return [...checkTokenShape(source), ...checkContrast(source)];
}

export function runCheck(source = loadSource()) {
  const errors = [...validateAll(source), ...checkDrift(source)];
  return { ok: errors.length === 0, errors };
}

function writeAll() {
  const source = loadSource();
  const errors = validateAll(source);
  if (errors.length) {
    for (const error of errors) console.error(`[tokens] ${error}`);
    process.exit(1);
  }
  const artifacts = buildArtifacts(source);
  for (const [path, content] of [[TS_OUTPUT, artifacts.ts], [CSS_OUTPUT, artifacts.css], [LABELS_OUTPUT, artifacts.labels]]) {
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, content, 'utf8');
    console.log(`[tokens] wrote ${path}`);
  }
  console.log(`[tokens] contrast checks passed for light and dark; ${Object.keys(source.locales.en).length} labels × ${Object.keys(source.locales).length} locales`);
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url))) {
  const mode = process.argv.includes('--write') ? 'write' : 'check';
  if (mode === 'write') writeAll();
  else {
    const result = runCheck();
    if (!result.ok) {
      for (const error of result.errors) console.error(`[tokens] ${error}`);
      process.exit(1);
    }
    console.log('[tokens] source shape, contrast and generated artifacts are in sync');
  }
}

