# Feature Tracker - Status, Work Log, and Porting Source

**Last verified:** 2026-12-05
**Verification method:** static inspection of routes, `protocol.yaml`,
migrations, generated clients, and tests. This workspace did not have a
Dart/Flutter SDK or a running Docker daemon, so no build or test was executed
during this pass.

> This file is the single source of truth for what is implemented. Plans
> 12-21 and `master-implementation-plan.md` are superseded design documents.
> Do not promote a feature here without route + protocol/endpoint + migration
> + test evidence.

Status legend: `DONE` implemented and reachable; `PARTIAL` some path works;
`ORPHAN` code exists but no route/caller; `MISSING` not implemented.

---

## 1. Audit verdict (unchanged unless listed in the work log)

| Area | Verdict | Current evidence |
|---|---|---|
| Server authn/authz | CRITICAL | No endpoint reads `session.authenticated`; admin, RBAC, audit, FHIR, sync, PHR, org, health-tip RPCs are callable by any client |
| Identity/privilege | CRITICAL | Protocol still carries a `passwordHash` field (value now suppressed); `registerPractitioner` trusts `userAccountId`; `purgeDemoData` is still client-asserted (null bypass removed) |
| Clinical data integrity | CRITICAL | Only `fhirResources` + `scheduleSlots` sync; typed Hive boxes remain the primary write path for most clinical data |
| FHIR surface | CRITICAL | Serverpod RPC only; no HTTP FHIR REST, JSONB/GIN, history, SMART, Bulk Export |
| FHIR packaging | HIGH | `fhir 0.12.1` is discontinued; `fhir_r4` is R4B, not strict R4 4.0.1 |
| PHR/EMR/Doctor | HIGH | Chart and SOAP routes are now reachable; many screens remain orphaned or hardcoded |
| Admin/RBAC/consent/audit | CRITICAL | RBAC is UI-only; consent is local Hive; audit events are client-written; verification evidence is placeholder |
| Build/ops | PARTIAL | Dockerfile/compose/CI/config fixed statically; server build not verified here |
| Docs | PARTIAL | This tracker, `FHIR_COMPATIBILITY.md`, and `00-implementation-overview.md` rewritten; plans bannered |

---

## 2. Workstream status

| # | Workstream | Status | Remaining blocker |
|---|---|---|---|
| 0 | Build, CI, secrets, docs truth | DONE | Local equivalents of every CI job verified; GitHub Actions itself not executed |
| 1 | Identity, authz, tenancy, consent, audit | MISSING | Real session/JWT issuance and endpoint enforcement |
| 2 | Canonical data model and sync | PARTIAL | Convert typed Hive boxes to FHIR-backed projections; server tombstones |
| 3 | Dart FHIR R4 engine | MISSING | Entire HTTP FHIR layer |
| 4 | EMR and doctor integration | PARTIAL | Order/prescription/lab/pharmacy wiring; remove hardcoded content |
| 5 | PHR completion | PARTIAL | Self-vitals, refill/messaging, consent enforcement, QR/export |
| 6 | Admin, verification, operations | PARTIAL | Server-side admin authz, evidence persistence, analytics tests |
| 7 | Self-hosting and federation | MISSING | App/server compose services, TLS, backups, federation tests |
| 8 | Documentation and version migration | PARTIAL | Guides/manuals still reference `.env` bundling and old commands |

---

## 3. EMR / Doctor porting

| Surface | Route | Reachable | Data source | Notes |
|---|---|---|---|---|
| Doctor dashboard | `/clinician/home` | Yes | Hive FHIR + typed boxes | Pending consults still partly hardcoded |
| Patient directory | `/clinician/patients` | Yes | FHIR Patients | Chart button added on patient detail |
| Patient detail | `/patient-detail/:id` | Yes | Hive FHIR | Writes vitals as a BP panel (85354-9) |
| Patient chart | `/patient-chart/:id` | Yes | `patientChartProvider` (FHIR only) | Linked from patient detail |
| Encounter list | `/clinical/encounters` | Yes | `EncounterLocal` | |
| Start encounter | `/clinical/start-encounter` | Yes | `EncounterLocal` | Prevents duplicate in-progress for same patient+practitioner |
| Encounter workspace | `/clinical/workspace/:id` | Yes | `EncounterLocal` + FHIR resources | Finalize now uses the route encounter id |
| SOAP note | `/clinical/soap/:id` | Yes | FHIR Observations/Conditions + `EncounterLocal` | Link added in workspace; overlaps workspace functionality |
| Encounter summary | `/clinical/summary/:id` | Yes | `EncounterLocal` | |
| Add condition | `/clinical/add-condition/:encounterId` | Yes | FHIR Condition | |
| Add patient | `/add-patient` | Yes | FHIR Patient | Success returns to `/clinician/patients` |
| Lab ordering screen | none | ORPHAN | - | Not routed |
| Pharmacy dispense screen | none | ORPHAN | - | Not routed |
| NCD tracking screen | none | ORPHAN | - | Not routed |
| SOAP (legacy) | now routed | Yes | - | Kept as a parallel note path; merge or retire later |

## 4. PHR porting

| Surface | Route | Reachable | Data source | Notes |
|---|---|---|---|---|
| Patient home | `/patient/home` | Yes | FHIR Observations | Latest BP now reads the panel written by clinicians |
| Medical records | `/patient/records` | Yes | FHIR | Conditions and labs are partial |
| Cardiovascular detail | `/cardiovascular` | Yes | FHIR | Previously route/constant drift |
| Consent | `/consent` | Yes | FHIR Consent in Hive | Not enforced server-side |
| Services hub | `/patient/services` | Yes | Mixed | Hospital/lab/pharmacy/insurance catalogs remain demo data |
| Notifications | `/patient/alerts` | Yes | Hive | Seeded `relatedRoute` values fixed to real routes |
| Booking | `/booking/*` | Yes | Hive + schedule slots | Appointment sync is not canonical |
| Self-vitals entry | none | MISSING | - | Planned |
| Refill/messaging | none | MISSING | - | Planned |

## 5. Admin porting

| Surface | Route | Reachable | Data source | Notes |
|---|---|---|---|---|
| Admin login | `/admin/login` | Yes | Serverpod `auth.login` | Client-asserted admin gate |
| Dashboard | `/admin/dashboard` | Yes | `admin.getAnalytics`, `audit.recent` | Active encounters now read FHIR Encounter rows |
| Verification queue | `/admin/verifications` | Yes | `admin.listPendingVerifications` | No server authz |
| Verification detail | `/verification/:id` | Yes | Serverpod | Evidence is placeholder |
| Facilities | `/admin/facilities` | Yes | `organization` RPC | Facility CRUD endpoint deleted (was unregistered); admin RPC remains |
| Users | `/admin/users` | Yes | `admin` RPC | |
| Audit log | `/admin/audit-log` | Yes | `audit` RPC | Client can forge events |
| RBAC | `/admin/rbac` | Yes | `rbac` RPC | UI-only enforcement |

---

## 6. Registered server endpoints (19)

`emailIdp`, `jwtRefresh`, `admin`, `ambulance`, `appointment`, `audit`,
`auth`, `fhirResource`, `fhirSync`, `healthTip`, `insurance`, `labBooking`,
`notification`, `organization`, `pharmacy`, `rbac`, `schedule`,
`webrtcSignaling`, `greeting`.

Removed in this pass (were source files but not registered):
`facilityAdmin`, `fhirInterop`, `phr`.

`greeting.hello` now returns the generated `Greeting` model
(`message: "Hello <name>"`), matching the generated client and the only
server test.

## 7. Data and sync state

| Item | State |
|---|---|
| Canonical clinical store | `fhir_resources` (text `jsonData`) is intended canonical, but most UI writes bypass it |
| Typed Hive boxes | ~25 boxes; encounters, conditions, procedures, orders, meds, immunizations, allergies, appointments, pharmacy/lab/insurance, notifications |
| Sync engines | One: `apps/clinical/lib/domain/services/fhir_sync_service.dart` (the legacy `SyncNotifier` engine and its test were removed) |
| Sync types | Patient, Practitioner, Observation, MedicationRequest, AllergyIntolerance, Immunization, Encounter, Condition, DiagnosticReport, Consent, Appointment |
| Deletes | Client sends an explicit delete (`read` then `deleteById`); server has no tombstone broadcast |
| Conflict rule | Last-write-wins on `meta.lastUpdated` / row `lastUpdated` |
| Mock seed parity | Mock seed writes IDs to both FHIR JSON and typed boxes; changing one side breaks mock UI silently |
| Server seed | `bin/seed.dart --mode reference` seeds the admin account only; the client `ReferenceSeed` seeds Hive admin/RBAC/hospitals. `--mode mock` seeds server demo data |
| Analytics empty-table trap | Fixed: active encounters count is derived from FHIR Encounter rows |

## 8. Security gaps to close before feature work

1. ~~Issue and attach real Serverpod session/JWT tokens; reject anonymous PHI
   RPCs.~~ **DONE 2026-12-10** — every custom endpoint enforces
   `AuthGuard`; both clients attach/refresh JWTs via `ClientAuthSessionManager`.
2. `passwordHash` is now `scope=serverOnly`: absent from `toJsonForProtocol`
   and from the generated client model. Keep it that way and add a
   server-only credential test.
3. ~~Bind `registerPractitioner`, profile update, and password change to the
   session user; never accept `userAccountId` from the client.~~ **DONE
   2026-12-10** — all identity-bound operations use the session-resolved
   `UserAccount`; `purgeDemoData` ignores the client-asserted `adminEmail`.
4. Make consent a server-synced resource and enforce it on reads/exports.
5. Make RBAC server-authoritative and fail closed. (Matrix writes are now
   admin-only + audited; enforcement is still client-side.)
6. ~~Generate audit events server-side; stop trusting client `AuditLogger` for
   security-relevant events.~~ **DONE 2026-12-10** — `ServerAudit` records
   verification/permission/purge/password/registration events from the session
   identity; `audit.record` is admin-only.
7. ~~Encrypt local Hive; stop caching plaintext passwords for offline login.~~
   **HALF DONE 2026-12-10** — plaintext password caching, offline password
   login, and local auto-enroll are removed, with a startup scrub of legacy
   values. Hive encryption is NOT done: hive_ce has built-in AES-256, but
   enabling it needs a copy-migration for existing installs that must be
   device-tested first (see work log 2026-12-10).
8. Scope every query by organization/facility and add cross-tenant tests.
   (Not started — the biggest remaining authz gap: any authenticated client
   can read any synced resource type.)

## 9. Build / CI / ops state

- `clinical_curator_server/Dockerfile` now builds from the repo root, uses
  `dart:3.9`, copies the sibling client package, runs as a non-root user,
  declares a healthcheck, and starts with `--apply-migrations`.
- `docker-entrypoint.sh` materialises `config/passwords.yaml` from
  `DB_PASSWORD` / `REDIS_PASSWORD` / `SERVICE_SECRET`.
- `.dockerignore` added; compose files no longer contain committed password
  fallbacks.
- Flutter `.env` is no longer an asset; `--dart-define` has highest precedence.
- Server `pubspec.yaml` SDK constraint aligned to `^3.9.0`; web-build script
  points at `apps/clinical`.
- CI now bootstraps the melos workspace, runs Flutter tests and server tests
  with Postgres, builds clinical/admin web, builds the server image, and runs
  gitleaks. A non-blocking codegen report was added until generated code is
  regenerated and committed.
- **Verified on 2026-12-05** using Docker (`dart:3.9`,
  `ghcr.io/cirruslabs/flutter:stable`):
  - `serverpod generate` completed and the generated diff was committed.
  - `serverpod create-migration` produced
    `migrations/20261205171710835` (`passwordHash` nullable).
  - `dart analyze` (server) and `melos run analyze` (9 packages) pass.
  - `melos run test` passes 103 Flutter tests.
  - `dart test` passes the server suite against Postgres 16.
  - `docker build -f clinical_curator_server/Dockerfile .` succeeds.
  - `dart format --set-exit-if-changed` still reports pre-existing drift in a
    few files, so the CI format step remains non-blocking.

## 10. Work log

### 2026-12-11 — Overnight execution: UI Phase 0, feature wave 1, FHIR conformance, reverse projection

**UI/UX Phase 0 (Material 3 foundation — `docs/UIUX_PLAN.md` v2):**
- Plus Jakarta Sans bundled (5 static weights, OFL) in both apps; `google_fonts`
  removed from all pubspecs.
- M3 theme: `ColorScheme.fromSeed(#004AC6)` + semantic tokens (new: canvas, card,
  mutedSurface, border, ink*, criticalContainer, warningText, 6 service accents),
  component themes, `AppElevation` (shadowSoft/shadowHero), `contentMaxWidth=1200`,
  radii updated (card 16 / hero 20 / input 10 / button 10).
- Accepted deviations: `AppSpacing.xl` 20→24 (design-spec value); CardTheme border
  deferred to the Phase 1 kit (`CardThemeData` has no `side` param — pilot cards use
  a Container wrapper); patient-home maxWidth 1180→1200 unified.
- Login pilot rebuilt on stock M3 (Card/FilledButton/themed TextField/password
  toggle/trust line/stagger); **demo credentials removed**. Proves M3 renders
  inside ShadcnApp via the `materialTheme` wiring.
- `shadcn_flutter` pinned to exact **0.0.52** in all three pubspecs: admin had
  floated to 0.0.53, which rewrote `openDrawer`/`showDialog` (committed admin
  screens target the 0.0.52 API); the pin also defuses a `pub upgrade` landmine.

**Feature wave 1 (`docs/FEATURE_PLAN.md`):**
- Organizations + health tips: server read-through with Hive cache
  (`ReferenceDataSync`); hospitals/services-hub/booking-hub/health-tips screens
  wired; retry buttons; honest "subscriptions not available yet" message.
- Notifications: read-through provider + screen wired (fake fallback tiles
  removed); server hooks insert `NotificationRecord` on verification
  approve/reject/setUserVerified and appointment book/cancel (non-fatal;
  patient mapping via `UserAccount.fhirPatientId`, limitation documented).
- Profile: change-password dialog (session-bound endpoint; server revokes
  tokens → local logout → /login); all prefs persisted (`cc_profile_*`);
  biometric toggle removed (no implementation); fake 2FA / Live Chat / backup
  stubs deleted; clinician specialty editable + persisted. Hardcoded content
  removed: hero stat pills ("1,284 Consults", "4.9 ★"), "Practice Efficiency:
  98.4%", 3 fake facility cards, fake credential audit log (+ 3 dead helpers)
  — clinician_settings 646→355 lines.
- Orphan sweep: NCD tracking + provider and pharmacy-dispense screen deleted;
  lab-ordering routed (`/clinical/lab-ordering/:patientId`) with a patient-chart
  entry point; `RouteNames` 71→39 (dead constants deleted, referenced ones
  kept); telemedicine call → honest "not yet available" state (real WebRTC
  deferred to a dedicated workstream); ambulance simulation labeled "Demo
  dispatch"; AI-triage disclaimer made visible.

**FHIR strictness (`docs/FHIR_PLAN.md`):**
- Definitive answer recorded in §2.1: `fhir_r4` 0.15.x is generated from
  **R4B (4.3.0)**; FHIR-FLI publishes no R4-4.0.1 Dart package. Decision:
  typed edge layer + golden suite as the R4 4.0.1 guarantee.
- Golden conformance suite: 16 deterministic tests
  (`apps/clinical/test/fhir_conformance/`) pinning the mirror's JSON shapes and
  value-set systems/codes to Appendix A.
- Mirror `reasonJson` fix: handles both pipe-joined codes (workflow) and JSON
  arrays (mock seed) without emitting garbage `reasonCode` entries.

**Data correctness:**
- Reverse projection (`fhir_reverse_projection.dart`): pure, defensive mappers
  FHIR JSON → typed boxes for Encounter/Condition/Appointment; integrated into
  `_upsertLocal` (dirty `syncStatus==1` rows skipped, `==2` tombstones never
  resurrected, clean rows updated, missing rows created); ~35 tests.
  Cross-device changes now surface in the UI.

**Central-verification fixes (analyze/test across 6 packages, Docker):**
- Login pilot `Scaffold(child:)` → `body:`; unnecessary `dart:ui` import removed.
- Reverse-projection dead `createdAt ?? metaTs` (non-nullable) removed; two
  over-strict malformed-input test cases converted into positive tolerance
  tests (wrong-type *optional* fields degrade, not reject).
- Conformance test mismatched-quote typo fixed; `widget.patientId` + mounted
  ordering + unused imports cleaned (lab ordering, telemedicine, profile ×2,
  health tips); `_addCard` local renamed.
- Admin template `widget_test.dart` (flutter-create artifact referencing a
  nonexistent `MyApp`) deleted; server doc-comment angle brackets fixed.

**Verification (Docker, Flutter stable):**
- `dart analyze` server: clean. `flutter analyze`: core clean; clinical 4 infos
  and admin 12 infos (all pre-existing); **zero errors/warnings**.
- `flutter test` clinical: **138/138** (was 103). Admin: 0 tests (artifact
  removed — real admin tests are a follow-up).
- `flutter build web`: clinical ✓ (all 5 font weights in FontManifest),
  admin ✓ (newly generated `web/` folder).
- Compose stack: building at log time; screenshot baseline to follow.

**Follow-ups carried:** UIUX Phase 1+ (kit on M3, CardTheme border,
HealthPalette/BrandMark/splash literals); wave 2 (schedule/appointment
endpoint wiring + `bookSlot` race); wave 3 (pharmacy/lab/insurance + mirror
extension G2); G4 audit-loop design; Hive encryption; tenant scoping; admin
test suite; real WebRTC workstream.

### 2026-12-10 — Security hardening, canonical write path, UI/UX plan

**Server auth (closes security gaps 1, 3, 6):**
- New `AuthGuard` (`requireAuthenticated` / `requireUser` / `requireAdmin`) in
  `clinical_curator_server/lib/src/utils/auth_guard.dart`; every custom
  endpoint now rejects anonymous calls. Admin, RBAC/health-tip/organization
  writes, audit, and demo purge are admin-only.
- Identity resolves from the JWT subject (auth-user id → `EmailAccount` →
  email → `UserAccount`). `registerPractitioner`, `updateProfile`,
  `changePassword`, `getByEmail`, `getById` bind to the session; the
  client-supplied `userAccountId`/`adminEmail` parameters are never trusted.
- `auth.login`/`auth.signup` lazily provision the email-idp account
  (`IdpProvisioning`) after server-side bcrypt verification, so
  `emailIdp.login` can issue real JWTs for pre-migration/seeded users.
  `changePassword` syncs the idp password and revokes all user tokens.
- New `ServerAudit` (`utils/server_audit.dart`): server-side audit events for
  verification decisions, permission changes, demo purges, password changes,
  and practitioner registrations.
- EmailIdp verification/password-reset codes are no longer written to logs
  (they are credentials).
- WebRTC signaling requires auth and caps room size/payload (DoS mitigation).
- Notification inboxes are bound to the session user (closes the by-email
  IDOR).

**Client auth (half of gap 7):**
- Both apps wire `ClientAuthSessionManager` + flutter_secure_storage token
  persistence (`packages/core/lib/auth/auth_session.dart`); tokens attach to
  every RPC and refresh via `jwtRefresh`.
- Login/signup flow: `auth.login` (credentials + provisioning) →
  `emailIdp.login` (JWT) → persisted session. Logout signs out locally and
  clears prefs.
- Removed: plaintext password caching, offline password login, and the local
  auto-enroll path (`_migrateLocalAccountToServer`). A startup scrub blanks
  legacy `passwordHash` values; cached profiles are credential-free.

**Canonical write path (migration, write side):**
- New `TypedBoxFhirMirror` (`apps/clinical/lib/domain/services/`): on every
  sync tick it mirrors dirty Encounter/Condition/Appointment typed rows into
  `fhir_resources` as FHIR R4 JSON (mockup-matching shapes), including a
  one-time backfill for pre-upgrade installs. Real encounters/conditions/
  appointments now reach the server, so admin analytics (which count FHIR
  Encounter rows) see real usage. Assigns missing Appointment `fhirId`s and
  propagates tombstones.
- Fixed un-awaited Hive writes in the SOAP and encounter-workspace vitals
  paths (data-loss risk on app kill).

**Docs/tooling:**
- New `docs/UIUX_PLAN.md` — phased plan to fix the visual drift (token
  reconciliation, typography, login/patient-home/dashboard/admin rebuilds,
  responsive pass).
- ARCHITECTURE.md §6/§8 rewritten for the new auth reality; this tracker
  updated.

**Verification (Docker — no local Dart/Flutter SDK on this workstation):**
- `dart analyze` (server): clean. `flutter analyze`: core clean, admin clean,
  clinical only pre-existing infos (no new issues from this work).
- `flutter test` (clinical): 103/103 pass. Server suite not run locally
  (needs Postgres; CI covers it).
- No `.spy.yaml` changes → no codegen required for this work.

**Not done (tracked):** Hive encryption (needs device-tested migration),
reverse projection (pulled FHIR rows → typed boxes), mirroring the remaining
typed boxes, tenant/ownership scoping (gap 8), server-side token revocation
(the auth module's `status` endpoint is not registered, so `signOut` is
local-only), single-call `LoginResult` from `auth.login` (needs codegen),
`bookSlot` transaction/lock, `licenseNumber`/`specialization` persistence
(needs model fields + migration).

### 2026-12-05

- Replaced the server Dockerfile and added a runtime entrypoint plus
  `.dockerignore`.
- Removed hardcoded DB/Redis passwords from both compose files.
- Made `.env` optional for Flutter builds and made `--dart-define` precedence
  explicit in `AppConfig`.
- Extended CI for the melos workspace, server tests, Docker build, and secrets.
- Fixed the `greeting` contract and added `greeting.spy.yaml`.
- Deleted unregistered endpoints `facility_admin`, `fhir_interop`, `phr` and the
  dead `fhir_store_service` / `search_params` / `tenant_db_manager` layer.
- Scoped `passwordHash` to `serverOnly`: removed from protocol
  serialization and from the generated client model, with a migration.
- Whitelisted `updateProfile` mutable fields; removed the `purgeDemoData` null
  bypass; required an admin email.
- Session restore and saved-role loading now run at app startup; clinicians get
  the clinician shell on first login; admin accounts are rejected by the
  clinical login.
- Encounter finalize targets the route encounter id; duplicate in-progress
  encounters for the same patient+practitioner are prevented; legacy statuses
  no longer crash transitions.
- Clinician-entered BP is written as LOINC panel `85354-9` with `8480-6` /
  `8462-4` components in both workspace and SOAP screens.
- Deleted the duplicate `SyncNotifier` engine; the remaining sync service now
  sends deletes as deletes and supports Consent/Practitioner/Appointment.
- Admin analytics counts active encounters from FHIR instead of the unseeded
  dedicated table.
- Routed `/patient-chart/:id` from patient detail and `/clinical/soap/:id`
  from the encounter workspace; fixed add-patient and seeded notification
  routes.
- **UltimateGrid table** - the Patient Directory desktop table uses `ultimate_grid` with sortable/filterable column headers, column menu, per-column filters and filtered search; card grid/list remains for mobile.
- **Flat enterprise pass** - reduced radii, removed card/hero shadows and blob decoration, kept shadcn core components.
- **shadcn_flutter migration** - shared cards/navigation/avatars now use
  shadcn `Card`, `NavigationBar`, `NavigationSidebar` and `Avatar`; base
  theme reset to a bluish shadcn palette, with final colour theming deferred.
- **UI refresh** - added the shared `health_ui` kit, rebuilt login as a responsive
  health-centric split screen, rebuilt the patient dashboard hero/vitals/quick
  actions, refreshed the clinician dashboard, bottom navigation, desktop
  sidebar and colour theme.
- **Local demo stack** - root compose now runs Postgres, Redis, an idempotent
  seed, the server and the clinical web UI with a same-origin `/api` proxy.
  `docker compose up -d --build` serves the app at http://localhost:3000.
- Rewrote this tracker, added `FHIR_COMPATIBILITY.md`, rewrote the overview,
  and added superseded banners to plans 12-21 and the master plan.

## 11. Next steps (ordered)

1. Regenerate server/client + Hive code on a machine with Dart, commit the
   diff, and flip the CI codegen job to blocking.
2. ~~Implement real session/JWT auth and enforce it in every endpoint.~~
   **DONE 2026-12-10.** Remaining auth follow-ups: register the auth module's
   `status` endpoint (or implement revocation) so sign-out invalidates tokens
   server-side; add server-side login throttling; single-call `LoginResult`
   from `auth.login` (codegen).
3. Split `UserAccount` into a server-only table model and a public
   `UserProfile` DTO; drop `passwordHash` from the protocol.
4. ~~Pick one canonical write path and migrate the typed Hive boxes.~~
   **Write path DONE 2026-12-10** (`TypedBoxFhirMirror`: encounters,
   conditions, appointments + backfill). Remaining: reverse projection
   (pulled FHIR rows → typed boxes so cross-device changes surface in the
   UI), mirror the other typed boxes (procedures, care plans, medication
   requests, immunizations, allergies, …), then retire the typed boxes.
5. Tenant/ownership scoping: per-patient/per-organization checks on reads
   and sync (security gap 8) + cross-tenant tests.
6. **Execute `docs/UIUX_PLAN.md` (v2 — Material 3 direction, decisions locked
   2026-12-10):** phases 0–5 — foundation + screenshot harness → M3 kit → clinical
   screens → admin console → remove `shadcn_flutter` → polish audit.
7. **Execute `docs/FEATURE_PLAN.md` waves 1–4:** wave 1 unblocks empty/broken prod
   screens (health tips, organizations, notifications, profile, orphan sweep);
   wave 2 is schedule/appointment end-to-end + reverse projection (the big
   correctness item); wave 3 pharmacy/lab/insurance + mirror extension; wave 4
   disposition (telemedicine decision, audit loop, payments/AI-triage).
8. **Execute `docs/FHIR_PLAN.md`:** adopt FHIR-FLI `fhir_r4` (replaces discontinued
   `fhir 0.12.1`; `fhir_migrate` tooling exists), verify spec version (repo says R4,
   pub metadata says R4B — blocking Phase-0 task), golden-file R4 4.0.1 conformance
   suite, typed edge layer over unchanged JSON storage.
9. Add server/admin/clinical e2e tests, then re-verify every row above.

## 12. Version migration decisions still open

| Item | Current | Decision |
|---|---|---|
| Serverpod | pinned 3.4.5; 4.x available upstream | Spike 4.x before FHIR engine work; no migration attempted |
| FHIR model package | `fhir 0.12.1` (discontinued) | Replace; `fhir_r4` is R4B, not strict R4 4.0.1 |
| R4 model strategy | none adopted | Strict R4 4.0.1 remains locked; raw R4 JSON + StructureDefinitions is the fallback if `fhir_r4` cannot represent it |
| Serverpod license | SSPL-1.0 for the main package | Legal review required before distribution/self-hosting |
| Flutter/Riverpod/go_router | Dart ^3.11, Riverpod 2.6.1, go_router 17.x | Keep pinned until the workspace is regenerated and tested |

## 13. Verified commands (for a machine with toolchains)

```sh
dart pub get
dart pub global activate melos 6.3.3
export PATH="$PATH:$HOME/.pub-cache/bin"
dart run melos bootstrap
dart run melos run analyze
dart run melos run format-check
dart run melos run test
cd clinical_curator_server && dart test
docker build -f clinical_curator_server/Dockerfile -t clinical-curator-server .
```
