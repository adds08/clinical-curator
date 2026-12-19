# D04 — Automated visual review, accessibility and reference-flow performance (2026-12-16)

All checks run against the isolated fixture web export (`build/d03-reference`, built with `EXPO_PUBLIC_REFERENCE_FLOWS=1`). Synthetic data only.

## Deterministic review harness

- **Engine**: Playwright 1.66.0 (installed as an app devDependency) launching system Edge via channel `msedge`; no browser download required. Diffing uses `pngjs` + `pixelmatch`; accessibility uses `axe-core` with WCAG 2A/AA tags.
- **Determinism**: fixture export served on a random localhost port; fixed fixture time (`2026-05-12T09:41:00+05:45`), timezone `Asia/Kathmandu`, reduced motion, animations/transitions/caret disabled, fonts awaited (`document.fonts.ready`), fixed device scale 1, deterministic locales (`en-US` / `ne-NP`), and direct-link routes for every state. The clock API is intentionally not installed because it hides resource-timing entries needed for performance capture; fixture strings are static.
- **Page state inventory**: `designs/d04/page-states.json` (24 states across PHR/EMR/Ops, desktop 1440×1000 + narrow 390×844, `en` + `ne`; 10 failure/interaction states via explicit fixture actions; every state has a direct link).
- **Baselines & traceability**: `designs/d04/baselines/<state>.png` with `designs/d04/baseline-manifest.json` recording route, surface, viewport, width/height, locale, SHA-256 hash, capture time and update reason. Originals are never edited by comparison.
- **No blind baseline updates**: `visual.mjs` refuses `--update-baseline` without `--confirm --reason "<why>"`; comparison detects missing baselines and hash tampering; changed images/diffs go to `build/d04/...` and review runs under `designs/d04/review/<timestamp>/` with a manifest.
- **Accessibility assertions**: every state runs axe-core; **0 violations across 24/24 states**. Fixes driven by the audit:
  - added missing `tablist` parents for fixture surface tabs, staff rail tabs and chart tabs;
  - supplied `aria-checked` on the corrected-result acknowledgement checkbox;
  - removed nested-interactive rows on narrow EMR/Ops lists (row is the primary target; sibling action buttons are not nested inside it);
  - darkened light `textTertiary` to `#5b6779` and extended token contrast checks to tertiary text on `bgSubtle` (4.34 → passing).
- **Horizontal overflow assertion**: every state checked for document overflow; 0px on all states.

## Perturbation proof (test branch)

1. Temporarily changed the primary `Button` background in `apps/clinical_app/src/ui/v2/primitives.tsx` from token `lightColors.primaryBg` to `#b91c1c`, rebuilt the fixture export and ran the comparison.
2. Comparison **failed** (exit 1): 19/24 states changed, e.g. `phr-home` 11,061 px (0.768%), `phr-home-narrow` 11,062 px (3.361%), `ops-list-narrow` 10,845 px (3.295%). Reviewable changed images, pixel diffs and manifest were stored at `designs/d04/evidence/perturbation/`; full report preserved at `designs/d04/visual-report-perturbation.json`.
3. Reverted the source, rebuilt, re-ran comparison: **PASS 24/24 states, 0 axe violations, 0 changed px** (`designs/d04/visual-report.json`).

## Path, link, history and locale automation

`tooling/screenshots/paths-and-perf.mjs` → `designs/d04/paths-report.json` (PASS):

- **First-use budgets 7/7** against `designs/d01/first-use-paths.json`: PHR emergency 1/1, PHR book 1/1 (receipt code `SYN-REF-1042` verified), PHR messages 1/1, EMR next waiting patient 1/1, EMR check-in 1/1, EMR corrected result 2/2, Ops verification row→evidence 1/2.
- **Direct links 5/5**: PHR receipt (`slot-1`), EMR chart Results tab, EMR result review, Ops evidence (`v-1`), Ops decision (`intent=changes`).
- **Browser Back & context**: PHR Home→Book→Receipt → Back restores Book with `slot-1` selected → Back restores Home; EMR Back to Today preserves footer patient context (`Maya Tamang`), browser Back from result review restores chart Results tab; Ops Back restores evidence then verification list.
- **Locale**: `?locale=ne` shows Nepali primary nav/actions (`गृह`, `सन्देश`, `आपतकालीन`, `अपोइन्टमेन्ट बुक गर्नुहोस्`); locale toggle restores English and updates the URL.
- URL state and `popstate` handling live in `apps/clinical_app/src/reference/url-state.ts` and each flow; flow transitions use `pushState`, selection refinements use `replaceState`.

## Performance and bundle capture

`designs/d04/performance.json` — local headless Edge, fixture build:

| Flow | Initial load | JS resources | Initial JS transfer | Shared flow chunk |
|---|---|---|---|---|
| PHR | 874 ms | 5 files | 2,437,101 B | 131,007 B raw / 35,969 B gzip |
| EMR | 827 ms | 5 files | 2,437,101 B | same shared route chunk |
| Ops | 774 ms | 5 files | 2,437,101 B | same shared route chunk |

- Interaction timings (click → next state visible): 6 measurements, max 336 ms, p50 307 ms (PHR open book / confirm receipt, EMR open chart / corrected result, Ops open evidence / choose decision).
- All three reference flows share the dedicated `reference-*.js` fixture chunk (131 KB raw / 36 KB gzip). Total fixture JS across all routes/shared chunks: 2,807,572 B raw / 840,342 B gzip (56 files). Production build without the fixture flag contains only the 25,243 B fallback reference chunk; fixture code/data absent (`designs/d03/production-isolation.json`).

## Commands

```sh
# build fixture export (from apps/clinical_app)
EXPO_PUBLIC_REFERENCE_FLOWS=1 npx expo export --platform web --output-dir ../../build/d03-reference
# explicit baseline update (never automatic)
node tooling/screenshots/visual.mjs --update-baseline --confirm --reason "why"
# compare + accessibility assertions
node tooling/screenshots/visual.mjs
# path budgets, direct links, Back, selection context, locale, performance
node tooling/screenshots/paths-and-perf.mjs
```
