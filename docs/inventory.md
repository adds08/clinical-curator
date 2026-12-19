# F01 — Baseline inventory and protection record

Captured 2026-12-16 before any implementation changes. Synthetic/demo identifiers only; no secrets, credentials, resolved Compose output or patient records are reproduced here.

## 1. Working tree protected

`git status --short` shows pre-existing work that must be preserved and carried forward:

- **Tracked modified (28):** `Makefile`, `README.md`, `apps/clinical_app/Caddyfile`, `apps/clinical_app/Dockerfile`, `docker-compose.yml`, `medplum/setup/Dockerfile`, `medplum/setup/src/index.ts`, `medplum/seed/01-people.json`, `medplum/seed/02-clinical.json`, `medplum/seed/04-services.json`, 19 app route/feature/fhir/ui files.
- **Untracked (36):** delivery docs (`docs/DEEPSEEK_START.md`, `application-plan.md`, `implementation-backlog.md`, `implementation-contracts.md`, `implementation-journal.md`, `mcp-layer.md`, `navigation.md`, `product-design.md`, `production-budget.md`), `tooling/plan-next.mjs`, `tooling/plan-next.test.mjs`, `tooling/screenshots/probe-book.mjs`, `.kilo/`, `services/platform/` (whole service), `medplum/setup/src/conformance.ts`, `np-core-check.ts`, `medplum/profiles/`, app additions (`app.config.ts`, `eas.json`, `src/app-surface.ts`, `src/fhir/np-core.ts`, `src/fhir/platform.ts`, new routes `more.tsx`, `queue.tsx`, `results.tsx`, `ward.tsx`, `dispatch.tsx`, `pharmacy.tsx`, `billing.tsx`, `connect.tsx`, `devices.tsx`, `admin/tenants.tsx`, `admin/interop.tsx`, `admin/conformance.tsx`, patient chart sub-routes).

Rule applied: no reset, no `make reset`, no destructive git operations, no blanket staging, no printing `.env`. Root `.env` and `.env.example` exist; neither is reproduced.

## 2. Tool, lock and Compose baseline

| Item | Observed |
|---|---|
| Node / npm | v26.14.0 / 11.21.3 (CI and docs target Node 22) |
| Docker / Compose | Engine 29.8.0, Compose v5.5.1 |
| Package locks | `apps/clinical_app/package-lock.json`, `medplum/setup/package-lock.json`, `services/platform/package-lock.json` |
| Compose config | `docker compose config -q` exit 0 |
| Running containers | None (`docker compose ps` empty); no live runtime baseline available this session |
| Compose services (9) | `postgres` (16.16), `redis` (valkey 8.1.11), `medplum-server` (5.2.19), `medplum-app` (5.2.19), `platform`, `platform-worker`, `binary-init` (one-shot), `setup` (one-shot), `web` (Caddy) |
| App surfaces | `EXPO_PUBLIC_APP_SURFACE`: `all` (default), `phr`, `emr`, `practitioner`, `ops` via `app.config.ts`/`eas.json` |
| CI | `.github/workflows/ci.yml`: app tsc/lint, setup build, compose config + web/setup image build, gitleaks. No platform tests, no discovered test runner, no integration/visual/E2E jobs |
| Make targets | `help up down reset logs setup web-dev check` (`check` = app tsc+lint, setup build, platform build + fixed 4-file test list, compose config) |

Gap vs target five always-running roles: current stack has `platform-worker` as an extra persistent service, retains public `medplum-app`, and lacks the target checked-in service contract (tracked in Q01/Q04).

## 3. Baseline commands and results

All pre-existing checks passed; **no baseline failures** were observed. These are static/unit baselines only — no live stack was started, so README-recorded live verification was not independently repeated in this session and remains unverified runtime evidence.

| Command | Result |
|---|---|
| `node tooling/plan-next.mjs` | Exit 0; selected F01 |
| `node --test tooling/plan-next.test.mjs` | 4 pass, 0 fail |
| `cd apps/clinical_app && npx tsc --noEmit` | Exit 0 |
| `cd apps/clinical_app && npx expo lint` | Exit 0 |
| `cd medplum/setup && npm run build` | Exit 0 |
| `cd services/platform && npm run build` | Exit 0 |
| `cd services/platform && npm test` | 21 tests pass, 0 fail (4 files: validation, tenancy, authorization, interop) |
| `docker compose config -q` | Exit 0 |
| `docker compose ps` | Empty (daemon reachable, stack stopped) |

Baseline gaps (not regressions): no app tests, no setup tests, fixed platform test list (no discovery), no integration/E2E/visual/conformance/recovery suites, no benchmark command.

## 4. Feature classification (README §8, §11, source)

Legend — **Verified**: code exists plus prior automated test or README-recorded live check; **Partial**: implemented but known deviation/stub/untested; **Missing**: absent; **Superseded**: legacy behavior to retire or re-express per new docs.

| Area | Features | State | Notes / successor |
|---|---|---|---|
| Auth/session | Medplum PKCE login, session restore, role by profile type, demo accounts | Verified (README, no app test) | Replace/extend with real lifecycle, tenant selection, invitations, MFA, OTP in I01–I02, U02 |
| PHR records | Home, appointments, booking via `book-slot`, records, vitals, medications, allergies, alerts, health ID QR, consent, profile | Partial | UI redesign D01–D03/U05; phone OTP I02; dependents I05; consent enforcement I06; records/preferences U05–U06 |
| PHR services | Directory hospitals, lab booking, pharmacy refill, insurance claim, ambulance SOS, telemedicine placeholder, external FHIR connect, devices | Partial | Directory/bookings X06/U07; lab C04; pharmacy C05; finance B01–B03; emergency C11 (simulated dispatch only); telemedicine C12; connect X02–X03/U06; devices V05–V06 |
| EMR clinical | Patients list/new/chart, pre-visit brief, encounters/consent/notes/sign, orders lab/imaging/rx/dispense, schedule/slots, NCD program, verification submit | Partial | Chart/notes/order states C02–C03; scheduling replace generated slots X05 U07; programs C07; assisted workspace C13; identity/duplicates I03–I04 U08 |
| EMR hospital depts | Queue/check-in, results inbox, ward/ADT, emergency dispatch, pharmacy/MAR, billing/claims, immunization/problem/vitals entry | Partial | Front desk/OPD C01; diagnostics C04; pharmacy/inventory C05; ADT/nursing C09–C10; emergency C11; billing B01–B02; claims B04 |
| Ops | Verification queue, facilities, users/invites, analytics MeasureReport, audit, tenants, interop connectors, NP Core conformance | Partial | Tenant/staff admin U03; operations U04; observability P04; RBAC/tenant routing P08; conformance catalog P06–P07; deployment Q01 |
| Bots | `book-slot`, `on-appointment-change`, `generate-slots`, `payment-khalti`, `payment-esewa`, `ambulance-dispatch`, `notify`, `ai-brief`, `ai-transcribe` (in setup?), `analytics` | Partial | Inventory in §7. Refactor/retire per P03, X05, X06, B03, C06, C11, C13; one writer per event |
| Platform service | Tenancy/domains, directory sync, device enroll/ingest validation, emergency SOS, FHIR import + observation mapping, interop connections, FHIR/auth/storage proxy, job queue + placeholder worker, audit index | Partial | Versioned migrations P02, restartable jobs P03, observability P04, connectors X01–X04/V01, consent I06, identity I03, finance B01, MCP adapter M01–M05 |
| FHIR/NP Core | Official NP Core IG v1.0.0 artifacts, conformance checker/report, profile validation on seeded data, NP Core vitals/lab mapping | Partial | Catalog/drift P06; validators/terminology P07; declared capabilities F04–F07; seeded/demo identity policy separation P05 |
| MCP / action layer | None in repo | Missing | Mandatory M01–M05, P01 contracts, D03 destinations |
| Design system | Old MediSense/Outfit orange theme + partial v2 tokens; three `.dc.html` canvases + Penpot tokens; screenshots under `tooling/screenshots` | Superseded (visual) | New tokens packages/tokens, PHR/EMR/Ops redesign D01–D04, U01–U02 |
| Legacy apps | Serverpod/Flutter removed in Phase 5 | Superseded / retired | Already retired; verify no residue (Q03) |

## 5. Route inventory → future owner

All routes under `apps/clinical_app/src/app`. Old app remains runnable during migration; canonical destinations follow `docs/navigation.md` and will be registered in the typed destination registry (D03/M04/U02).

### Auth / shared
| Current route | Future surface / owner | Backlog |
|---|---|---|
| `/login` | Shared auth (PHR/EMR/Ops session UI) | I01, I02, U02 |
| `/register` | PHR onboarding (currently honest "no OSS register"; phone onboarding) | I02, U02 |

### PHR (patient)
| Current route | Canonical destination / owner | Backlog |
|---|---|---|
| `/(app)/index` | PHR Home (patient) | D03, U05 |
| `/appointments`, `/appointments/[id]` | PHR Appointments / visit detail | U07 |
| `/book` | PHR booking flow (via task-first Book appointment) | D03, U07, X06 |
| `/records`, `/records/[type]/[id]` | PHR Records / record + result detail | U05 |
| `/alerts` | PHR Messages / notices | C06 |
| `/profile` | PHR Account menu | U02, U05 |
| `/health-id` | PHR Account → Identity card | U05 |
| `/consent` | PHR Records & Account → Manage access (one underlying screen) | I06, U06 |
| `/vitals` | PHR Records → Vitals | U05, V05 |
| `/services` | Retire catch-all hub; entry points from Home/Records | Q03 |
| `/services/hospitals` | PHR care discovery | U07, X06 |
| `/services/pharmacy` | PHR Medicines → refill request | C05, C06 |
| `/services/lab` | PHR Appointments/Records lab booking | U07, C04 |
| `/services/insurance` | PHR Account → Payments & insurance | B01, B02, U06 |
| `/services/ambulance` | PHR Emergency options (no auto-dispatch) | C11 |
| `/telemedicine` | PHR appointment join/video visit | C12 |
| `/connect` | PHR Records → Connect a hospital | X02, X03, U06 |
| `/devices` | PHR Account/Vitals → Connected devices | V05, V06, U06 |
| `/more` (untracked) | Retire catch-all module hub | Q03 |

### EMR (practitioner / staff)
| Current route | Future workspace / destination | Backlog |
|---|---|---|
| `/admin`-free `(app)` root role dispatch | Role landing work queue (practitioner Today, front desk Arrivals, etc.) | U02, D03 |
| `/patients`, `/patients/new` | Patients / Registration (role-scoped selection) | U08, I03, I04 |
| `/patients/[id]` | Patient chart (Summary context) | U08, C02 |
| `/patients/[id]/brief` | Chart Summary pre-visit brief | C02, C13 |
| `/patients/[id]/vitals` | Chart Vitals / results trending | C02, V05 |
| `/patients/[id]/problem` | Chart Summary problems | C02 |
| `/patients/[id]/immunization` | Chart immunizations / programs | C07 |
| `/encounters/new`, `/encounters/[id]` | Encounter & notes (Visit) | C02, C13 |
| `/orders/new` | Orders within selected patient chart | C03 |
| `/results` | Results worklist / result review | D03, C04 |
| `/queue` | Front desk Arrivals / OPD queue | C01 |
| `/ward` | Ward coordinator Bed board / ADT | C09, C10 |
| `/dispatch` | Emergency dispatch board (simulator) | C11 |
| `/pharmacy` | Pharmacy prescriptions / dispensing / MAR | C05, C10 |
| `/billing` | Cashier Billing / payments / claims | B02, B03, B04 |
| `/ncd` | Clinical programs (reachable from Patients) | C07 |
| `/schedule` | Practitioner Schedule / availability editor | X05, U07 |
| `/verify` | Staff profile credential verification | U03 |
| `/more` | Retire catch-all | Q03 |

### Ops (admin / platform)
| Current route | Future ops destination | Backlog |
|---|---|---|
| `/admin/verification` | Ops Work queue → People → Verification | U03, D03 |
| `/admin/facilities` | Ops Facilities (tenant admin) | U03 |
| `/admin/users` | Ops People / staff roles | U03, I01 |
| `/admin/analytics` | Ops Reports | B04 |
| `/admin/audit` | Ops Audit (read-only) | U04 |
| `/admin/tenants` | Ops Organizations / provisioning | U03, Q01 |
| `/admin/interop` | Ops Connections / connectors | U04, X01 |
| `/admin/conformance` | Ops Conformance monitoring | P06, P07, U04 |
| `/more` | Retire catch-all | Q03 |

### Backend / platform routes
| Current endpoint group | Future owner | Backlog |
|---|---|---|
| `GET /health`, `/platform/health`, `/api/conformance` | Modular platform health/readiness + conformance | P04, P06 |
| `GET/POST /api/tenants`, `POST /api/tenants/:slug/domains` | Tenant lifecycle/provisioning | P05, U03 |
| `/api/interop/connections` | Connector registry/custody | X01, X04, V01 |
| `/api/directory`, `/api/directory/entries`, `/api/directory/sync` | Public directory sync/read model | X06, U07 |
| `/api/devices/enroll`, `/enrollments`, `/devices/ingest` | Device enrollment/ingestion | V05, V06 |
| `/api/interop/fhir/import` | SMART connect + reliable import/reconciliation | X02, X03, V01 |
| `/api/emergency/sos` | Controlled emergency request/dispatch | C11, I07 |
| `/fhir/R4/*`, `/t/:slug/fhir/R4/*`, `/fhir/*` gateway proxy | Tenant-resolved FHIR gateway with policies | P08 |
| `/oauth2/*`, `/auth/*`, `/storage/*` proxy | Auth/storage edge (keep, harden) | P08, Q01 |
| `platform_job` + worker | Restartable bounded jobs | P03 |

## 6. Designs and tooling inventory

- `designs/PHR and EMR app design/Clinical Curator PHR.dc.html`, `Clinical Curator EMR.dc.html`, `Clinical Curator Admin.dc.html` — feature reference only (D01).
- `designs/PHR and EMR app design/penpot/design-tokens.tokens.json` — token input (D02).
- `tooling/screenshots/`: `capture.mjs`, `config.mjs`, `probe.mjs`, `probe2.mjs`, `probe-book.mjs`, `shot-dashboard.mjs`, `proxy.mjs`, `run.ps1`, `run.sh`, `dribbble-fetch.mjs`, `jsprobe.mjs`. Existing tooling lacks deterministic fixture/time/locale pinning and visual diffing (D04).
- Current app visual system: Outfit + orange `#E8603C` MediSense tokens in `src/theme/tokens.ts`, generic pill nav/shell in `src/ui/app-shell.tsx` with `More` catch-all. Superseded by docs/product-design.md and docs/navigation.md.

## 7. Bots and event-writer inventory

| Bot | Trigger | Current role | Successor owner |
|---|---|---|---|
| `book-slot` | `$execute` | Atomic Slot→Appointment | X05/X06 (replace generated slots/booking) |
| `on-appointment-change` | Subscription Appointment | Free/occupy slot, notify | X05/X06, C06 |
| `generate-slots` | Subscription Schedule | Creates Slots from availability | Retire/replace in X05 |
| `payment-khalti` | `$execute` | Verify Khalti receipt | B03 (provider contract wrapping) |
| `payment-esewa` | `$execute` | Verify eSewa signature | B03 |
| `ambulance-dispatch` | Subscription ServiceRequest(ambulance) | Create Task, update Location | C11 (keep simulated, governed) |
| `notify` | Subscription Communication | Push/SMS | C06 (simulator; no live sends) |
| `ai-brief` | `$execute` | Optional AI summary, honest off state | C13 (provider port, disabled by default) |
| `ai-transcribe` | `$execute` | Transcription stub | C13 |
| `analytics` | Manual/`$execute` (no cron runner) | MeasureReport summary | B04/Q04 |

## 8. Crosswalk: README §8/§11 and original plan §§1–16 → backlog

| Source | Successor packages |
|---|---|
| README §8.1 P0–P11 | I01–I06, U02, U05, U06, U07, X05–X06, C04–C06, C11–C12, B02–B03 |
| README §8.2 C1–C10 | U08, C01–C05, C07, C13, X05, U07 |
| README §8.3 A1–A5 | U03–U04, B04, C07, P08 |
| README §8.4 Bots (9) | P03, X05–X06, B03, C06, C11, C13, B04 |
| README §8.5 non-FHIR migrations | Already superseded; verify parity in Q03 |
| README §11.1–11.2 products/architecture | P01, P05, P08, U01–U02, Q01 |
| README §11.2.1 NP Core conformance | P06, P07, X03, V01, V04 |
| README §11.3 tenancy/identity | P05, I01–I05, P08 |
| README §11.4 interoperability engine | X01–X04, V01–V04, P09 |
| README §11.5 devices/vitals | V05, V06 |
| README §11.6 scheduling/emergency/labs/telemedicine | X05–X06, C11, C04, C12 |
| README §11.7 EMR completion | U08, C01–C10, B01–B04 |
| README §11.8 security/consent/compliance | I06–I07, P08, Q01, R01–R03 |
| README §11.9 surfaces/navigation/design | D01–D04, U01–U02, Q03 |
| README §11.10 layout/migration | U01, Q02, Q03, Q05 |
| README §11.11 phases 6–14 | F04–F07, P01–P10, I01–I07, X01–X07, V01–V06, C01–C13, B01–B04, Q01–Q05, R01–R04 |
| Original plan §1 requirements/decisions | P01 decision register, docs/decisions |
| §2–§3 architecture/stack | P01, P04, Q01 |
| §4 Medplum use | F04–F07, P05, P08 |
| §5 EMR | C01–C13, U07–U08 |
| §6 PHR | U05–U07, V03, V05–V06, C06, C11–C12 |
| §7 Ops/Admin | U03–U04, B04 |
| §8 platform backend design | P02–P04, P08, X01, V01 |
| §9 multi-tenancy/provisioning/identity | P05, P08, I01–I05 |
| §10 interop & NP Core | P06–P07, X01–X04, V01–V04 |
| §11 security/privacy/operations | I06–I07, P10, Q01, R01–R03 |
| §12 target layout/migration | U01, Q02, Q03 |
| §13 phases/tasks | Full backlog (F/D/M/I/X/U/C/B/V/Q/R) |
| §14 validation/test plan | F02–F03, D04, Q04–Q05 |
| §15 open decisions | P01 decision register, R01–R04 |
| §16 non-goals | Preserved in docs/application-plan.md decisions, Q05 |

## 9. Known gaps carried into the backlog

1. No MCP/action catalog, destination registry, typed contracts, or shared action layer (P01, M01–M05).
2. No tenant split (single demo project), no real policy parity/consent enforcement; practitioner project-wide reads remain a documented leak mitigated only in gateway audit/enforce mode (P05, P08, I06).
3. Legacy free-slot scheduler still drives booking; generated slots and booking triggers must be replaced with migration (X05, X06).
4. Platform DB uses ad-hoc `CREATE TABLE IF NOT EXISTS`, placeholder worker, no leases/retries/outbox, no migrations (P02, P03).
5. No phone OTP identity, provisional identity, duplicate review, dependencies/caregiver model (I02–I05).
6. Exchange is a token-based scripted FHIR import only; no SMART PKCE, consent decisions, hospital exchange, withdrawal (X02–X04, I06).
7. No conformance validator suite for every profile/invariant, no declared CapabilityStatements (P06–P07).
8. UI does not meet the new navigation/design/accessibility/i18n requirements; `More` catch-all and generic dashboards remain (D01–D04, U01–U02, Q03).
9. No automated UI tests, visual regression, accessibility checks, integration stack harness, recovery or performance benchmarks (F02–F03, D04, P10, Q04–Q05).
10. Deployment has extra persistent services and public Medplum console; production hardening/TLS/backups not done (Q01, P10).
11. External providers remain simulated/unconfigured; no live dispatch/payment/SMS (R01–R04).

## 10. Next action

F01 accepted as evidenced by this record. Next eligible package per the queue: **F02 — Build an isolated test harness** (requires Docker; if unavailable, record blocker and continue independent work F03/D01/P01).
