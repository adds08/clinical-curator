# UI/UX Improvement Plan — v2 (Material 3 direction)

**Status:** Phase 0 COMPLETE (2026-12-11) — M3 theme foundation, bundled Plus
Jakarta Sans, login pilot, shadcn pinned to 0.0.52; verified by analyze/tests/web
build (see FEATURE_TRACKER work log). Phase 1 carry-overs discovered during Phase 0:
CardTheme border (no `side` param — kit must own bordered card surfaces),
HealthPalette/BrandMark/splash legacy literals, shadcn `radius: 0.5` comment.
Phases 1–5 not yet implemented.
**Supersedes:** the 2026-12-10 v1 of this document (shadcn-based direction).
**Scope:** `apps/clinical` (patient + clinician), `apps/admin`, shared theme/kit in `packages/core`.

---

## 0. v3 addendum (2026-12-11) — Veyra design language + page-by-page mock loop

The team adopted the **"Veyra Health | Clinical AI Dashboard"** language (Dribbble
27833435, Kadir Mercan) as the new design bar, replacing the blue Phase-0 brand:
off-white `#F6F7F6` canvas, near-black `#040B0C` ink, deep-pine `#0C3A31` primary
(sidebar/buttons), sage `#C7CEB5` + bronze `#BC783D` accents, hairline `#DDE3E1`
borders, pale status tints (no saturated blocks), timeline-scaled schedule,
minimal shadows. Phase 0's M3 structure and bundled Plus Jakarta Sans stay; the
token VALUES move (cheap by design — that is what tokens are for).

**Workflow (user-mandated): mock-first, page-by-page approval loop.**
1. Build a page UI-only with rich mock data (no endpoint wiring).
2. Screenshot it (Playwright harness) and review with the team.
3. An approved page becomes the TEMPLATE: its components/widgets are extracted
   into `packages/core` kit widgets and reused by the next page.
4. Only after a page's design is approved does it get wired to real data
   (FEATURE_PLAN waves), one page at a time.
5. After the template page is approved, remaining pages may be built in
   PARALLEL by separate agents on disjoint file sets.

**Page order (template first):**
1. Clinician **Overview/home dashboard** (Veyra home screen) — template.
2. Clinician **pre-visit brief / patient chart** (Veyra pre-visit screen:
   conflict flags, source chips, Ask-AI panel).
3. **SOAP review & sign** (Veyra review screen: evidence-linked lines, stepper).
4. **Patient home** (bento → Veyra-calm variant) + booking/telemedicine patient
   flows.
5. **Admin console** (Veyra-calm tables + dark-pine sidebar variant).
6. Schedule/slots polish (already partially fixed 2026-12-11) aligned to the
   timeline language.

**Veyra feature backlog** (from the reference; tracked in FEATURE_PLAN §3.5):
AI-drafted SOAP with consent + evidence-linked sign-off, pre-visit brief with
medication/allergy conflict flags, timeline-scaled schedule, "time saved"
metrics, Ask-AI panel with source links, note templates, recording & consent
screen.

## 1. Locked decisions (from the 2026-12-10 design discussion)

| Decision | Choice | Consequence |
|---|---|---|
| Visual direction | **Mockups, refreshed** | Keep the three `.dc.html` mockup layouts; calm the skin: fewer gradients, more whitespace, softer saturation |
| Brand color | **`#004AC6` deep blue** | Replaces `#2563EB` everywhere; `#2563EB` survives only as `primaryContainer`/gradient end |
| Typography | **Plus Jakarta Sans** (bundled) | Replaces Geist + runtime `google_fonts`; Noto Sans Devanagari fallback kept for Nepali |
| Surfaces | **Borders + soft shadows** | 1px `#E2E8F0` borders + two shadow tokens; radii 16 card / 20 hero / 10 input |
| Density | **Per-role** | Airy consumer PHR · dense clinical EMR · medium-density admin tables |
| Dark mode | **Light now, dark-ready** | Every color is a semantic token; a dark `ColorScheme` is a later drop-in |
| Component kit | **Full Material 3 — remove shadcn** | Stock Flutter M3 widgets + a small custom kit; `shadcn_flutter` dependency deleted at the end |

**Strict constraints that survive:** FHIR correctness everywhere (see `FHIR_PLAN.md`); no
behavioral regressions; `melos run analyze` + tests stay green at every step.
**Constraints explicitly dropped:** the old "never import flutter/material" rule and the
"shadcn only" component rule — both were shadcn-era artifacts.

## 2. Why Material 3 (and how the migration is safe)

Stock M3 is first-party, ships real web + mobile support, and gives us the "standard
professional" look the brief asks for with zero library risk. The migration is staged so
the app runs at every commit:

- `ShadcnApp` (0.0.52) wraps `WidgetsApp` with Material theming — and the app **already
  renders Material widgets inside it today** (`InkWell`, `SelectionArea`, `Icons` in
  `health_ui.dart`, `app_scaffold.dart`). So M3 widgets coexist with shadcn widgets during
  the transition; no big-bang required.
- Migration order: **theme foundation → pilot screen (proves M3-inside-ShadcnApp) → kit
  rewrite → shells → screen-by-screen → root swap to `MaterialApp.router` → delete the
  `shadcn_flutter` dependency.**
- 101 files import shadcn today (72 clinical, 17 core, 12 admin) — all migrate
  screen-by-screen; the count shrinks monotonically.

## 3. Theme foundation (`packages/core/lib/theme/`)

### 3.1 Color scheme
- `ColorScheme.fromSeed(seedColor: Color(0xFF004AC6))` with `useMaterial3: true`,
  dynamic color **off** (fixed brand scheme), light + dark schemes defined from day one
  (dark not shipped in UI until the toggle lands).
- Semantic layer (the only colors widgets may use): `canvas #F8FAFC`, `card #FFFFFF`,
  `mutedSurface #F1F5F9`, `border #E2E8F0`, `ink #191C1E`, `inkSecondary #64748B`,
  `inkMuted #94A3B8`, `success #16A34A` (+container `#F0FDF4`), `warning #F59E0B`
  (+text `#D97706`, container `#FFFBEB`), `critical #BA1A1A` (+container `#FEF2F2`),
  six service accents (`accentBlue/Teal/Violet/Indigo/Amber/Rose`).
- Critical becomes `#BA1A1A` (was `#DC2626`); ink `#191C1E` (was `#0F172A`).

### 3.2 Typography
- **Bundle Plus Jakarta Sans** (variable TTF, OFL) into `assets/fonts/` (directory is
  empty today) and declare in pubspec `fonts:` with weight variances 400/500/600/700/800.
  Delete `google_fonts` (runtime fetch is not offline-safe).
- Scale: page title 22–26/w800/ls−0.3 · section 15–16/w700 · body 13–14/w500 ·
  caption 10–12/w600 · micro-label 10/w700 uppercase ls0.9 · bento stat 33/w800.
- One `TextTheme` built from the scale; Geist references removed.

### 3.3 Component theming (M3 `ThemeData` overrides)
- `CardTheme`: elevation 0, `side: border`, shape `RRect(16)`, soft-shadow token via
  `elevation`/`shadowColor` where the design wants float.
- `FilledButtonTheme`/`OutlinedButtonTheme`/`TextButtonTheme`: radius 10, brand colors.
- `NavigationBarTheme` (mobile) + `NavigationRailTheme` (tablet/desktop): active
  indicator `#004AC6` @ 12% alpha, labels 10–11px.
- `InputDecorationTheme`: filled `#F1F5F9`, radius 10, no underline.
- `TabBarTheme`: indicator 2px `#004AC6`, label 13/w600. `DialogTheme`/`AlertDialogTheme`:
  radius 20. `SnackBarTheme`: radius 12, ink surface. `BadgeTheme`/`ChipTheme`: radius 8.
- Elevation tokens: `shadowSoft 0 2px 10px rgba(0,0,0,.06)` (cards/sheets),
  `shadowHero 0 8px 28px rgba(0,74,198,.28)` (heroes — see 3.4).
- Single `contentMaxWidth = 1200` token replacing 1180/1200/1440 drift.
- Spacing: keep `AppSpacing` 4/8/12/16/20/24/32/40.

### 3.4 "Refreshed" vs the mockups (the deliberate deltas)
- **Heroes:** solid `#004AC6` with `shadowHero` instead of full-surface gradients; the
  blue→`#2563EB` gradient survives only on the login brand panel.
- **Whitespace:** section gaps 24–32 (mockups use 22–28); bento tiles keep pastel bgs but
  at 60% saturation.
- **Service tiles:** `#F1F5F9` tile + accent icon (mockup default); the six accent colors
  are tokens, used one-per-screen as the "accent moment".
- Shadows allowed per §3.3 (relaxes old spec §1.4 — mockups use shadows).

## 4. Component kit: shadcn → M3 mapping

| Today (shadcn/custom) | Target | Notes |
|---|---|---|
| `ShadcnApp.router` | `MaterialApp.router` | Final step, after all screens migrate |
| `SurfaceCard`, `Card` | stock `Card` + `CardTheme` | |
| `PrimaryButton` | stock `FilledButton` | |
| outline/ghost buttons | `OutlinedButton` / `TextButton` / `Button.styleFrom(text)` | |
| `NavigationBar` (bottom) | stock M3 `NavigationBar` | |
| `NavigationRail` | stock M3 `NavigationRail` | |
| `NavigationSidebar` (240px) | stock scaffold + `ListTile` sidebar (or `NavigationRail.extended`) | persisted collapse state stays |
| `Avatar` | stock `CircleAvatar` | |
| `AlertDialog` | stock `AlertDialog` | |
| `showToast` / `AppToast` | stock `ScaffoldMessenger` + `SnackBar` (themed) | deletes ~56 legacy call sites + custom toast |
| `Basic` | stock `ListTile` | |
| `Tabs`/chips | stock `TabBar`/`Chip`/`Badge` | |
| inputs | stock `TextField` + `InputDecorationTheme` | |
| `HealthCard`/`HealthHero` | custom kit on stock `Card`/`Container` | radii 16/20 |
| `PageHeader`, `SectionCard`, `EmptyState`, `BrandMark`, `StepHeader` | custom kit, rebuilt on M3 tokens | keep names/APIs where cheap |
| command palette | custom, rebuilt on M3 (Dialog + search) | keep Ctrl/Cmd+K |
| sheet transition (≥600px) | keep custom route transition | already Material-agnostic |
| **NEW** `Skeleton` | custom shimmer (~40 lines, no dep) | dashboards/chart/records |
| **NEW** `BentoTile` / `StatCard` | custom on Card | big-number stat 33/w800 |
| **NEW** `VitalsTile` | custom | pastel bg per vital, existing `clinical_colors` semantics |
| **NEW** `StatusBadge` | stock `Badge`/`Chip` restyled | 10%-alpha tint + 10px w700 text |
| **NEW** `HeroCard` | custom Container | solid primary + shadowHero |
| **NEW** `ChartHeaderBand` | custom | `#EFF6FF` band, avatar, allergy badge, condition chips |

**Library changes:** remove `shadcn_flutter` (end), remove `google_fonts` (fonts bundled),
add `fl_chart` (vitals trend charts in the chart screen — the standard active Flutter
charts lib), prune dead deps (`image_picker`, `share_plus`, `file_picker`, `http` — zero
imports per audit; re-check `share_plus` when PDF sharing is wired). Keep: Riverpod,
go_router, `ultimate_grid` (desktop patient directory only — mobile gets M3 card lists),
hive_ce, serverpod stack.

## 5. Screen plan (per-role density; each screen = UI rebuild + data wiring)

Data-wiring gaps per screen are tracked in `FEATURE_PLAN.md`; the UI phases consume it.

1. **Login/Signup** — centered card, micro-labels, filled inputs r10, full-width
   `#004AC6` `FilledButton`, outline practitioner-registration, trust line; brand panel =
   the one surviving gradient; **remove prefilled demo credentials** (gate behind
   `ENV=mock`); password visibility toggle; staggered fade-up.
2. **Patient home** — `PageBody`/`pagePadding`; bento: solid hero + avatar card, pastel
   `VitalsTile`s (real Observation data, skeleton while loading, `EmptyState` when
   absent), amber tip banner, 4-col services grid (accent tokens). Kill `'--'` literals.
3. **Clinician dashboard** — keep PageHeader/SectionCard structure; hero text on tokens;
   schedule list vertical on compact / 2-col grid ≥1024; `_PendingConsults` → real
   appointment data + `EmptyState`.
4. **Patient detail + chart** — merge into one **tabbed chart** (Overview/Encounters/
   Vitals/Labs/Meds/Imaging/Immunizations): `ChartHeaderBand` + `TabBar`; vitals trends
   via `fl_chart`; six inline empty-states → shared `EmptyState`; skeleton loading.
5. **Records / services / booking / hospitals / pharmacy / lab / insurance / ambulance**
   — M3 cards/lists, token accents, real endpoint data (FEATURE_PLAN), empty/loading states.
6. **Telemedicine** — call surface tokenized (dark call scope via theme, not raw hexes);
   signaling already authed (2026-12-10).
7. **Admin console** — dark sidebar `#111827` (custom scaffold + ListTile nav, uppercase
   section labels, amber count pill), `#F8FAFC` content, stock `DataTable`-based tables
   (11px uppercase headers, `#F1F5F9` separators), branded splash replacing the spinner,
   icon-rail collapse <1024.
8. **Web/responsive pass** — dashboards reflow multi-column ≥1024; `ultimate_grid` only
   ≥600px; one max-width; hover/focus states everywhere; verify web font rendering.

## 6. Verification: the screenshot loop (per user requirement)

- **Stack:** root `docker-compose.yaml` (Postgres, Redis, seed, server, clinical web at
  `:3000`). Add an **admin-web service** (build + serve `apps/admin` web) to compose so
  both apps are screenshot-able.
- **Harness:** Playwright in Docker (`mcr.microsoft.com/playwright`), script under
  `tooling/screenshots/`: for each app × route × viewport (**390×852** phone,
  **768×1024** tablet, **1280×800** laptop, **1920×1080** desktop): sign in with seeded
  creds, wait for network-idle + skeletons to settle, capture PNG to
  `build/screenshots/<app>/<route>__<viewport>.png`.
- **Loop:** every phase ends with a full screenshot pass; diffs reviewed against the
  mockups; artifact classes to catch: text overflow/clipping, contrast fails, font
  fallback rendering on web, broken dark surfaces, spacing drift, missing empty/loading
  states.
- **Gates per phase:** `melos run analyze` clean · `flutter test` green · screenshot pass
  committed as artifacts · no new hardcoded hexes in touched files.

## 7. Phases

| Phase | Content | Est. | Acceptance |
|---|---|---|---|
| **0 — Foundation + harness** | Bundle fonts; M3 theme + tokens (§3); screenshot harness + compose admin service; **pilot screen** (login) migrated inside ShadcnApp to prove coexistence | 1–2 d | Pilot renders identically on web+mobile sizes; harness produces artifacts; analyze/tests green |
| **1 — Kit** | health_ui v2 on M3 (§4 mapping); new components (Skeleton, BentoTile, VitalsTile, StatusBadge, HeroCard, ChartHeaderBand); shells (clinical nav + admin nav) on M3; AppToast→SnackBar | 2–3 d | Kit widgets used by ≥3 screens; shadcn import count drops; pilot+shells screenshot-clean |
| **2 — Clinical screens** | §5 items 1–6, screen-by-screen, each = UI rebuild + FEATURE_PLAN wiring for that screen | 5–8 d | Every clinical screen M3 + real data; zero hardcoded demo content in touched screens |
| **3 — Admin console** | §5 item 7 (dark sidebar, DataTables, splash, responsive) | 2–3 d | Admin matches mockup at 1280; usable at 1024 |
| **4 — Remove shadcn** | Root swap to `MaterialApp.router`; delete `shadcn_flutter` + `google_fonts`; lint rule banning new shadcn imports until removed | 1 d | Zero shadcn imports; app builds web+mobile; tests green |
| **5 — Polish audit** | Color sweep to tokens; skeletons everywhere; motion audit; a11y (contrast AA, focus order, 48px targets); dark-scheme dry run; full screenshot regression | 2 d | No non-exempt hardcoded hexes; a11y pass; dark theme compiles+renders (unshipped) |

Total: ~13–19 working days of focused implementation.

## 8. Risks & mitigations

- **M3-inside-ShadcnApp unknowns** → Phase 0 pilot proves it before any scale-up; if
  broken, move the root swap earlier (still incremental: MaterialApp.router + shadcn
  widgets kept until screens migrate — shadcn widgets render fine under MaterialApp too).
- **101-file migration** → screen-by-screen, monotonically shrinking import count; never
  a big-bang diff.
- **Font bundling** → variable TTF (~1 MB) committed once; offline-safe by design; if
  size is a concern, ship static 500/700 only.
- **`fl_chart` on web** → verify in the Phase 0 pilot (chart screen comes in Phase 2;
  add a smoke render to the harness early).
- **Admin web in compose** → new service; if image build is slow, serve a static build
  via a tiny nginx container instead.
- **Screenshot harness drift** → commit expected-artifact list; review diffs manually
  (no golden-image CI gating yet — too flaky across font rendering).