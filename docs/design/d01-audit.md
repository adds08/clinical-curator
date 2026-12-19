# D01 — Visual and navigation audit (2026-12-16)

Synthetic fixtures only. This audit precedes any styling of the new visual system.

## 1. Sources inspected

- `docs/navigation.md`, `docs/product-design.md`
- Design canvases (feature inventory only): `designs/PHR and EMR app design/Clinical Curator PHR.dc.html` (9 screens: Patient Home, Login, Sign up/Profile setup, Appointments, Medical Records, Health Tips, Emergency, Pharmacy, Profile & Settings), `Clinical Curator EMR.dc.html` (4 screens: Doctor Dashboard, Patient Chart, Encounter Workspace, Schedule), `Clinical Curator Admin.dc.html` (Admin Dashboard).
- Penpot tokens: `designs/PHR and EMR app design/penpot/design-tokens.tokens.json` (blue `#004ac6`, surface `#f8fafc`, spacing 4–32, radius 8–36).
- Current implementation: `apps/clinical_app/src/ui/app-shell.tsx`, `src/ui/kit.tsx`, `src/theme/tokens.ts`, `src/app/(app)/more.tsx`, app route files under `src/app/`, package manifests, `services/platform/src/server.ts` route groups.

Discrepancies observed: the canvases use blue `#004AC6`/slate tokens; the live app still uses MediSense orange `#E8603C`, Outfit type and black pill nav. The canvases use placeholder personas (e.g., "Sarah"), extra screens not in the task-first scope (Health Tips), and a 5-tab PHR bar with Services/More or Pharmacy; `docs/navigation.md` supersedes those structures with four labeled tabs (Home, Appointments, Records, Messages).

## 2. Screenshot availability (explicit record)

Current live screenshots of sign-in, booking, chart, queue, verification and billing are **unavailable** in this session:

- The pre-existing `clinical-curator-*` Compose stack containers are `Exited (0)` (stopped ~3h before this session) and `http://localhost:8080/config.json` is unreachable.
- The legacy screenshot harness (`tooling/screenshots/config.mjs`) still points at deleted Flutter routes (`/patient/home`, `/clinician/home`, `/admin/dashboard`) and Playwright is not installed locally.
- Per instructions the existing stack was not started, reset or modified for this audit.

Stand-in before gallery: `designs/d01/fixture-gallery.html` is a clearly labeled **local fixture reconstruction** built from the current tokens (`Tk`) and current `More` list; it is not a live screenshot. Rendered captures of the fixture gallery and low-fi prototypes are saved under `designs/d01/screens/` via headless Edge. Live before/after screenshots remain required when the test stack/runtime milestone (D03/D04) is ready.

## 3. Every current `More` item and its future owner

All 30 entries in `apps/clinical_app/src/app/(app)/more.tsx`, with the canonical destination that replaces the catch-all list (see also `docs/inventory.md` §5).

| # | Current label | Current href | Roles | Future canonical destination / owner | Backlog |
|---|---|---|---|---|---|
| 1 | Front desk queue | `/queue` | practitioner, admin | EMR Front desk → Arrivals / check-in | C01 |
| 2 | Ward & ADT | `/ward` | practitioner, admin | EMR Ward coordinator → Beds / Admissions / Transfers / Discharge | C09, C10 |
| 3 | Results inbox | `/results` | practitioner, admin | EMR Lab & imaging / Results → review & release | C04 |
| 4 | Emergency dispatch | `/dispatch` | practitioner, admin | EMR Emergency → Dispatch board | C11 |
| 5 | Pharmacy & MAR | `/pharmacy` | practitioner, admin | EMR Pharmacy → Prescriptions / Dispensing / Stock / Returns | C05, C10 |
| 6 | Billing & insurance | `/billing` | practitioner, admin | EMR Cashier → Billing / Payments / Claims / Shift close | B02, B03, B04 |
| 7 | New order | `/orders/new` | practitioner, admin | Selected patient chart → Orders (no subjectless shortcut) | C03 |
| 8 | Start encounter | `/encounters/new` | practitioner, admin | Selected patient chart → Start visit / Add note | C02 |
| 9 | NCD program | `/ncd` | practitioner, admin | EMR Programs reachable from Patients | C07 |
| 10 | Telemedicine | `/telemedicine` | patient, practitioner, admin | PHR/EMR Appointments → video visit | C12 |
| 11 | Council verification | `/verify` | practitioner, admin | EMR Staff profile credential verification; Ops verification | U03 |
| 12 | Connect health records | `/connect` | patient, practitioner, admin | PHR Records → Connect a hospital | X02, X03, U06 |
| 13 | Connected devices | `/devices` | patient, practitioner, admin | PHR Account/Vitals → Connected devices | V05, V06, U06 |
| 14 | Tenants | `/admin/tenants` | admin | Ops Platform → Organizations / provisioning | U03, Q01 |
| 15 | Interop & connectors | `/admin/interop` | admin | Ops Connections / connector run details | X01, U04 |
| 16 | Vitals | `/vitals` | patient, practitioner, admin | PHR Records → Vitals; EMR chart Vitals | U05, V05 |
| 17 | Lab tests | `/services/lab` | patient, practitioner, admin | PHR Appointments/Records → lab booking & results | U07, C04 |
| 18 | Pharmacy | `/services/pharmacy` | patient, practitioner, admin | PHR Medicines → refill request | C05, C06 |
| 19 | Ambulance | `/services/ambulance` | patient, practitioner, admin | PHR Emergency options (no auto-dispatch) | C11 |
| 20 | Hospitals | `/services/hospitals` | patient, practitioner, admin | PHR Find care / Appointments discovery | U07, X06 |
| 21 | Insurance | `/services/insurance` | patient, practitioner, admin | PHR Account / visit → Payments & insurance | B01, B02, U06 |
| 22 | Health ID | `/health-id` | patient, practitioner, admin | PHR Account → Identity card | U05 |
| 23 | Consent | `/consent` | patient, practitioner, admin | PHR Records & Account → Manage access (one screen) | I06, U06 |
| 24 | Verification queue | `/admin/verification` | admin | Ops Work queue → People → Verification | U03 |
| 25 | Facilities | `/admin/facilities` | admin | Ops Facilities (tenant admin) | U03 |
| 26 | Users | `/admin/users` | admin | Ops People / staff & roles | U03, I01 |
| 27 | NP Core conformance | `/admin/conformance` | admin | Ops Connections → Conformance monitoring | P06, P07, U04 |
| 28 | Analytics | `/admin/analytics` | admin | Ops Reports | B04 |
| 29 | Audit log | `/admin/audit` | admin | Ops Audit (read-only) | U04 |
| 30 | Alerts | `/alerts` | patient | PHR Messages / notices | C06 |

Extra duplicated entry points not in More: `services.tsx` hub, `patients/[id]/vitals` vs `/vitals`, `services/pharmacy` vs `/pharmacy`, `services/hospitals` vs directory. The catch-all `More` and `Services` hubs are retired in Q03 once canonical destinations exist.

## 4. Current route inventory summary

Full route-to-owner table: `docs/inventory.md` §5. Current navigable shell per role:

- Patient: tabs Home, Appointments, Records, Services, More (5 items; `More` has 20 permitted patient links incl. Alerts, Connect, Devices, Consent, Health ID, Pharmacy, Lab, Insurance, Ambulance, Hospitals).
- Practitioner: tabs Overview, Queue, Patients, Results, More (Overview is a KPI/dashboard-style landing; no explicit role/facility workspace switch; `More` adds Ward, Dispatch, Pharmacy, Billing, Orders, Encounters, NCD, Verification, Admin links).
- Admin: tabs Overview, Verification, Facilities, Users, More (Ops workflows Tenants, Interop, Conformance, Analytics, Audit are hidden in `More`).

## 5. Task friction list (ranked by frequency × discovery cost)

1. **PHR emergency action buried** — ambulance is under `More`/`Services`; no labeled header emergency action; no offline card/help options. Target is 1 choice.
2. **PHR catch-all navigation** — no Messages tab; refills, connect, devices, consent, health ID, insurance are scattered between `More` and `Services` with duplicate screens.
3. **EMR practitioner landing is a dashboard, not a work queue** — "Today" appointments/notes are split across Overview cards; reaching the next waiting patient takes 2–3 hops and loses queue context.
4. **EMR role ambiguity** — practitioner/admin share the same pill nav; front desk, nurse, lab, pharmacy, cashier, ward and dispatch roles have no role-specific landing or workspace switch.
5. **Ops work hidden in More** — failed imports/connectors, conformance failures, tenants, analytics and audit are all behind the catch-all; no severity-ordered work queue or connection run detail.
6. **Patient context not persistent** — chart identity/facility/encounter/allergy status are not pinned; patient switches risk stale context; no Back to Today with preserved filters.
7. **Unexplained icon-only actions** — notification bell/avatar chip have icon/glyph labels without visible text; legacy placeholder labels (FHIR resource tags such as "Observation") leak into patient-facing UI.
8. **Visual system mismatch** — orange MediSense tokens/Outfit versus blue/slate target; black pills, radius-24 cards, gradient hero and generic KPI tiles; no Nepali typography/strings; inconsistent focus/loading/empty states.
9. **Search/command palette absent** — no global patient/task search or keyboard shortcuts for staff; every lookup requires tab + filter + scroll.
10. **Redundant card wrappers and scrolling** — PHR home and EMR dashboard use disconnected cards/large hero panels rather than dense rows with dividers.

## 6. Two low-fidelity structures and first-choice testing

Prototypes: `designs/d01/prototype-a.html` (A: legacy/catch-all/dashboard-first) and `designs/d01/prototype-b.html` (B: task-first/queue-first from `docs/navigation.md`). Both are clickable with synthetic fixture data and EN/NE labels for ordinary actions ("Book appointment"/"अपोइन्टमेन्ट बुक गर्नुहोस्", "Lab results"/"प्रयोगशाला परिणाम").

Structure A (baseline):
- PHR: Home, Appointments, Records, Services, More; emergency/consent/refills only in hubs; icon-only alerts.
- EMR: Overview dashboard (schedule/stat-first), Queue, Patients, Results, More; same nav for every staff role.
- Ops: Overview, Verification, Facilities, Users, More (connections/jobs/conformance/audit hidden).

Structure B (selected):
- PHR: 4 labeled tabs Home, Appointments, Records, Messages; header shows current person switcher and labeled Emergency; Account menu with family/identity/payments/devices/language; Records exposes Connect, Upload, Add reading, Share, Manage access, Vitals, Medicines, Visits, Documents; no `More` or `Services` hub.
- EMR: 216–240px left rail (collapsible 64px) with role work queue landing; practitioner primary destinations Today, Schedule, Patients, Results, Inbox; queue-first "Today's patients" table with time/patient/MRN/visit/status/next action; facility picker + patient/task search in top bar; patient chart preserves Back to Today/filters/focus; other roles get their own landings (Arrivals, My patients/Tasks, Orders, Prescriptions, Billing, Beds, Triage).
- Ops: dark rail, light content, environment badge, organization scope; Work queue is the entry point; tenant admin sees People, Facilities, Connections, Reports, Audit; platform operator sees Organizations, Connections, Jobs, System health, Audit; verification lives under People with a direct queue link; connection failure opens run detail with return path.

First-choice path results (`designs/d01/first-use-paths.json`, validated by `tooling/d01.test.mjs`):

| Goal | Target max choices | A | B | Selected path (B) |
|---|---|---|---|---|
| See a doctor next week | 1 | 2 (Services → Hospitals, booking not explicit) | 1 | Home → Book appointment |
| Change tomorrow's visit | 2 to visit detail | 2 | 2 | View appointment → visit detail |
| Find latest blood test | 2 to report list | 2 | 1 (Home new lab report) / 2 via Records | Home update or Records → Results |
| Stop sharing with a hospital | 2 to manage access | 2 (More → Consent) | 2 | Records → Manage access |
| Read a clinic message | 1 | 2 (More → Alerts) | 1 | Messages tab |
| Get emergency help | 1 to options | 2 (Services → Ambulance) | 1 | Header Emergency |
| See next waiting patient | 1 to chart | 2 (Overview → Queue → row) | 1 | Today worklist row |
| Review a corrected result | 2 to report | 2 | 2 | Results → report |
| Check in an arrival | 1 to start | 2 (More → Front desk queue) | 1 | Arrivals → Check in |
| Find a failed import | 2 to run detail | 3 (More → Interop → run) | 2 | Work queue → failed import run |

B meets every target; A fails six. This is an automated/self-reviewed walkthrough with synthetic data, **not** observed user testing — real first-time bilingual participants remain required in R03. Queue-first practitioner landing was selected over schedule-first because "see next waiting patient" and "check in arrival" drop to 1 choice while schedule remains a primary destination.

## 7. Design decisions recorded for D02–D04

1. Adopt task-first navigation from `docs/navigation.md`; retire `More` and `Services` catch-alls in Q03 after parity.
2. Use the typed destination registry (D03/M04) as the single source for tabs, search, deep links and future MCP suggestions; one canonical destination per task.
3. PHR keeps labeled Emergency in the shared header (opens options, never dispatches), person switcher with visible selected name, and four labeled tabs (Home, Appointments, Records, Messages).
4. EMR is a role workspace: derive landing from verified role/facility, remember last valid choice, show explicit workspace switcher, and keep patient identity/facility/encounter/alerts visible while scrolling.
5. Ops leads with Work queue; separate hospital administration from platform operations; keep audit read-only and operational metadata separate from clinical charts.
6. Visual direction switches from MediSense orange to the blue/slate semantic tokens, Inter/Noto Sans Devanagari, 4/8/12/16/24/32/48 spacing, 8px inputs/10px buttons, bordered staff tables, visible 2px focus, 44px touch targets, reduced-motion support; bundle fonts locally in D02.
7. Provide loading, empty, filtered-empty, partial, offline, stale, error, restricted and success states for every screen; never use fabricated metrics or placeholder rows on live screens.
8. Test EN/NE labels for primary actions before styling propagation; R03 validates translations.

## 8. Evidence

- Local before-fixture gallery: `designs/d01/fixture-gallery.html` → `designs/d01/screens/fixture-gallery-1440x1100.png`
- Low-fi prototypes: `designs/d01/prototype-a.html` → `designs/d01/screens/prototype-a-1440x1100.png`; `designs/d01/prototype-b.html` → `designs/d01/screens/prototype-b-1440x1200.png` (first capture exposed horizontal clipping of the 3-column wrapper; layout fixed to a phone column + stacked staff panels and recaptured; inspected)
- Live current screenshots (sign-in, booking, chart, queue, verification, billing): unavailable because the existing Compose stack was already stopped and legacy harness routes are stale; fixture gallery used as explicit stand-in. Not marked as live verification.
- Path fixture: `designs/d01/first-use-paths.json`; automated check: `tooling/d01.test.mjs` (5/5 pass, included in the discovered tooling suite)
