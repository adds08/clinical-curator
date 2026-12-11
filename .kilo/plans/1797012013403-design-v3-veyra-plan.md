# Design v3 — Veyra-calm rebuild, page-by-page (mock-first)

**Status:** Phase 1 template page BUILT + goldens verified (2026-12-12): Veyra tokens
applied app-wide, doctor_dashboard_screen rebuilt to the MediSense signature on
mock data, phone+desktop goldens pass in `apps/clinical/test/features/goldens/`,
pine rail restyled; shell iteration (light grouped panel + badges) delegated to the
design agent per board coordination. Phase 2 kit extraction + Phase 3 pages pending
agent completions (scheduling, pharmacy/lab/insurance, SOAP review UI landed; FHIR
conformance hardened). Live-server login automation remains flaky (Flutter web
semantics not exposed to Playwright); visual QA uses widget goldens meanwhile.
**Stack unchanged:** Flutter + Serverpod (no migration). Presentation-only plan.
**Workflow:** mock UI per page → screenshots at 4 viewports → user approval → kit extraction → parallel page builds → wiring per approved page.

## 1. Locked design rules

- **Source split (locked 2026-12-11): FEATURES & UTILITY = Veyra** (pre-visit brief with conflict flags, evidence-linked SOAP review & sign, timeline schedule, attention queue, time-to-sign metrics, Ask-AI with cited sources, note templates, recording & consent). **VISUAL DESIGN = MediSense** (editorial two-line greeting, oversized stat cards with exactly one warm-filled card, dark AI-summary card, floating pill sub-navs, big rounded cards, pill CTAs, generous whitespace). **MIX** — Veyra-calm tokens carry the MediSense styling: pine primary `#0C3A31`, sage `#C7CEB5`, **bronze `#BC783D` fills MediSense's orange slot — orange NOT imported**; Halden contributes the grouped nav panel with counts, tables with pale status pills, calendar mini-widget.
- **One accent per surface.** Semantic colors only for status. No page-local colors, radii, or shadows — tokens/kit only.
- **Tokens** (`packages/core/lib/constants/app_colors.dart`, `theme/app_theme.dart`):
  canvas `#F6F7F6` · card `#FFFFFF` · muted `#EEF1F0` · border `#DDE3E1` · borderStrong `#C8D0D0` ·
  ink `#040B0C` · inkSecondary `#4F5A5C` · inkMuted `#8C9795` ·
  primary `#0C3A31` · onPrimary `#FFF` · primaryContainer `#DCEAE4` ·
  accentSage `#C7CEB5` · accentBronze `#BC783D` ·
  success `#2F7D5C`/`#E9F5EE` · warning `#B45309`/`#FEF6E7` · critical `#B42318`/`#FDECEA` · info `#3E6B8C`
- **Type:** Plus Jakarta Sans (bundled). Title 20–24 w700 ls −0.3 · section 13–15 w700 · body 13–14 w500 · meta 11–12 muted · micro-label 10–11 w700 uppercase · hero stat 28–34 w700.
- **Surfaces:** white cards, radius card 14–16 / button 10 / input 10 / chip 8, 1px `#DDE3E1` border, no heavy shadows (max `0 1px 2px rgba(4,11,12,.04)`).
- **Status:** pale tint + colored text + optional 3px left border. (Completed sage · In progress amber · Up next dark outline · Upcoming neutral · Critical red.)
- **Shell:** pine icon rail (56–64px, white icons, sage-tinted active tile) + light grouped nav panel with count badges (Halden grouping); top bar = breadcrumbs, ⌘K search pill, bell, avatar.
- **Charts:** fl_chart; hairline axes, sage bars, bronze current-bar, sparkline with today dot.

## 2. Approval loop (operational)

- Dev server: `flutter run -d web-server --web-port 51888` (native SDK `C:\SDK\flutter\bin\flutter.bat`).
- Screenshots: `powershell tooling/screenshots/run.ps1 -ClinicalBaseUrl "http://host.docker.internal:51888" -Only "<app-set>"` → artifacts in `build/screenshots/<app>/` (390×852, 768×1024, 1280×800, 1920×1080).
- **Review checklist (per page):** token compliance (no rogue colors/radii/shadows) · one hero moment · hierarchy readable at a glance · pale status pills · ≥1 empty state + ≥1 loading skeleton · composes on 390 and 1920 (no stretched single column on desktop, no overflow on mobile) · muted meta legible · motion consistent · mock content plausible and non-repeating · dashboard signature present where applicable (editorial two-line greeting, exactly ONE warm-filled stat card, dark AI card, floating pill toggle) · never more than one accent moment per viewport.
- Approval = user sign-off on the screenshot set; iterate the SAME page until it passes. Record approvals in the FEATURE_TRACKER worklog.
- A page is wired to real data only after its approval, in a separate pass.

## 3. Mock conventions

- Identities from seeds: patients Arjun/Sunita/Ram/…, practitioners Arpan/Elena/…; no invented patient names.
- Single `MockClock` constant (e.g. "today 10:18") so screenshots are deterministic; all relative labels ("in 5 min") derive from it.
- Numbers plausible and internally consistent (8 appointments, 1 of 8 completed, 6 notes awaiting, 1.2 h avg sign time, 2.6 h saved).
- Mock files live next to the page (e.g. `doctor_dashboard_mock.dart`); deleted or gated behind `AppConfig.isDev` when the page is wired.

## 4. Phase 1 — Template page: clinician Overview (mock-only)

Candidate exists from the in-flight design-v3 agent; review against §1, iterate until approved.

Layout (MediSense dashboard structure, Veyra-calm tokens, pine + bronze):
1. Editorial greeting: two-line heading — "Good evening, Dr. {name}" (w700 ~36, tight tracking) + muted second line "here's today at a glance." Meta row (date · N appointments · M notes awaiting); right side: pine pill CTA "Start rounds →" + small calendar chip.
2. Stat row: 4 cards — Appointments today / Notes awaiting / Follow-ups due / Slots open — hero numbers (28–34 w700), ↑/↓ deltas with tone; exactly ONE warm-filled bronze card, reserved for the attention metric (MediSense orange-card slot); optional mini sparkline in the first card.
3. Chart card: "Encounters this week" — minimal bar/dot chart (sage bars, bronze current bar, one callout value) with a floating pill range toggle (Week / Month).
4. Today's schedule (Veyra timeline): hour rail 08:00–16:00 with hairlines, appointment tiles with pale status pills, pine "Start →" pill on the current tile, "View all".
5. Needs your attention: segmented stacked bar + icon rows (Notes to review 4 / Notes to sign 2 / Follow-ups due 5 / Incomplete encounters 1) + "View all pending".
6. Right column — dark AI Daily Summary card (ink `#040B0C` surface, white text): big count "03 patients need your attention", numbered insight rows with source labels, pill primary "Review with AI →" + ghost "View report"; below it, "Time to sign" light card with hero stat, delta, dot/sparkline chart, open-note row + Review link.
7. Weekly saved widget: "2.6 h saved" + sage bars with bronze current + footnote.
Floating pill pattern: used for ALL in-page toggles on this page (chart range now; reused for schedule Week/Calendar in page E, patient filters in page C). Shell: pine rail + grouped nav panel (Home / Today's schedule / Actions / All patients / Productivity · Setup) with counts.

Acceptance: analyze 0 errors/warnings (native), clinical tests green, screenshots delivered, user approval recorded.

## 5. Phase 2 — Kit extraction (after Phase 1 approval)

Location: `packages/core/lib/widgets/design_v3/` + barrel `design_v3.dart`. Parallel page agents may READ it; only the template owner changes it.

API sketch (names/props stable):
- `StatCard({required IconData icon, required String label, required String value, String? delta, StatusTone? deltaTone, Widget? trailing})`
- `StatRow({required List<Widget> cards})` — wraps responsively (1/2/4 columns)
- `StatusPill({required String label, required StatusTone tone})` — tones: success, warning, next, neutral, critical
- `TimelineSchedule({required List<TimelineItem> items, required TimeRange window, void Function(TimelineItem)? onStart, Widget? header})`
- `AttentionQueue({required String title, required List<AttentionItem> items, required List<double> segments, VoidCallback? onViewAll})`
- `MetricCard({required String label, required String value, String? delta, List<double>? sparkline, String? footnote, Widget? action})`
- `AiSummaryCard({required String title, required List<AiInsight> insights, int? count, VoidCallback? onPrimary, bool dark = true})`
- `SectionHeader({required String title, String? subtitle, Widget? trailing})`
- `GroupedNavPanel({required List<NavGroup> groups, String? activeId, required ValueChanged<String> onSelect})`
- `EmptyStateV3({required IconData icon, required String title, String? message, Widget? action})`
- `SkeletonBox({double? width, double? height, double radius})`
- `HeroGreeting({required String title, required String subtitle, String? meta, Widget? action, Widget? trailing})` — MediSense editorial two-line heading
- `PillTabBar({required List<String> labels, required int selectedIndex, required ValueChanged<int> onChanged})` — floating pill group for in-page filters/toggles
- `DotBarChart({required List<double> values, String? callout})` — sage bars with bronze current bar, hairline baseline
- `StatCard` gains `StatCardTone { neutral, warm, dark }` — exactly one `warm` per viewport

Rule: later pages compose ONLY from kit + tokens; page-specific compositions allowed, new primitives go through the kit owner.

## 6. Phase 3 — Pages (parallel after Phase 2, disjoint files)

Each page combines **Veyra utility** (clinical workflow patterns, evidence-first data) with the **MediSense visual signature** (editorial headers, stat cards, dark AI surfaces, floating pills) under pine/bronze tokens. Each page: mock UI → screenshots → approval → (later) wiring.

| # | Page | File boundary | Content spec |
|---|---|---|---|
| A | Pre-visit brief / patient chart | `features/patient_detail/**`, `features/patient_chart/**` | Patient header (avatar, tag pill "Follow-up", meta, pine "Start encounter") · Pre-visit brief card ("Prepared from N records", section rows: Reason / Open follow-ups / History / Medications / Allergies / Sources with date chips) · critical conflict rows (allergy/med warnings) · Ask-AI panel with suggested-question chips + source links · tabbed chart (Overview/Encounters/Vitals/Labs/Meds/Imaging/Immunizations) |
| B | SOAP review & sign | `features/clinical/screens/soap_encounter_screen.dart` + `features/clinical/widgets/review/**` (new) | **Full AI-draft experience, mock-only** (recording/evidence/consent are mock data): Status stepper (Ready→Recording→In review→Signed) · header (draft saved, Save draft, pine "Sign and save") · review summary strip (sections reviewed / needs review / missing info / verify against source) · SOAP section tabs 01–04 · note lines with timestamps and "Differs from source" amber tags · evidence column (note vs source quote, "Edit statement" / "Keep as written") · consent marker ("Recording consent on file") · mock transcript drawer |
| C | Patient home + booking + telemedicine | `features/patient_home/**`, `features/booking/**`, `features/telemedicine/**` | Calm bento home (greeting, next appointment hero, vitals tiles in pale pastels, services grid in muted tiles) · timeline booking (doctor search, slots as time tiles) · telemedicine honest states (no fake call UI) |
| D | Admin console | `apps/admin/lib/**` | Pine-dark sidebar variant · Halden tables (uppercase 11px muted headers, hairline separators, pale status pills) · MediSense stat row (users/practitioners/pending verifications/active today) · branded splash · icon-rail collapse <1024 |
| E | Schedule polish | `features/doctor_schedule/**` | Fold day-filtered slot list into the timeline language (hour rail, status pills, segmented capacity bar); keep "Today" jump and week navigation |

Parallelization rules: kit/tokens read-only · no cross-boundary edits · shared shell changes only via template owner · each agent runs native analyze + its tests before reporting.

Backpressure: SOAP **wiring** (draft/sign model, evidence segments, consent, ServerAudit) is a separate implementation task with its own plan; page B ships design-only first.

## 7. Phase 4 — Wiring (per approved page, separate passes)

- Overview/Schedule → `schedule.*` + `appointment.*` (wave 2; fix `bookSlot` race)
- Chart/pre-visit → `fhir_resources` reads + reverse projection (shipped); conflict flags derived from AllergyIntolerance/MedicationRequest
- Notifications/orgs/tips → already wired (read-through)
- SOAP → existing persistence now; draft/sign/evidence later (FEATURE_PLAN §3.5)
- AI features → backlog; need consent flow + server model + provider decision

## 8. Phase 5 — Cleanup & release gate

- Remove shadcn (root swap to `MaterialApp.router`) after all touched screens are M3/kit
- Root-cause web **release** locale `RangeError` (debug fine) — blocks release screenshots only
- Keep harness artifacts + analyze/tests green; commit plan-aligned worklog entries

## 9. Definition of done (per page)

Analyze 0 errors (native SDK) · tests green · screenshots at 4 viewports saved · checklist passed · user approval recorded · mock file isolated/gated · no token/kit violations.

## 10. Risks

- Parallel divergence → template + kit + token lock; screenshots re-reviewed per page
- In-flight design agent output may need iteration → iterate the same page; never restyle other pages first
- shadcn coexistence → untouched screens keep shadcn until rebuilt; root swap last
- Mock realism drift → §3 conventions; deterministic MockClock

## 11. Resolved & deferred decisions

- **Resolved (2026-12-11):** SOAP page B mocks the FULL AI-draft experience (recording stepper, evidence column, source quotes, consent marker) with mock data; the layout is locked now, backend wiring deferred.
- **Resolved (2026-12-11):** clinician dashboard (template) adopts the MediSense dashboard structure/styling with pine primary and bronze in the warm-accent slot; orange not imported. Patient home and admin borrow the same signature (editorial greeting, single warm card, pill toggles).
- **Resolved (2026-12-11):** source split locked — features & utility derive from Veyra; visual design derives from MediSense; the mix runs on pine/sage/bronze tokens. Applies to every new page unless explicitly overridden.
- **Deferred (out of scope for this plan):** AI provider/model choice for SOAP drafting and Ask-AI; consent + evidence storage schema; note draft/sign server model. Needed only when Phase 4 AI wiring starts (FEATURE_PLAN §3.5).
