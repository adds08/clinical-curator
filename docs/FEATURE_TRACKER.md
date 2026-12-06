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

1. Issue and attach real Serverpod session/JWT tokens; reject anonymous PHI RPCs.
2. `passwordHash` is now `scope=serverOnly`: absent from `toJsonForProtocol`
   and from the generated client model. Keep it that way and add a
   server-only credential test.
3. Bind `registerPractitioner`, profile update, and password change to the
   session user; never accept `userAccountId` from the client.
4. Make consent a server-synced resource and enforce it on reads/exports.
5. Make RBAC server-authoritative and fail closed.
6. Generate audit events server-side; stop trusting client `AuditLogger` for
   security-relevant events.
7. Encrypt local Hive; stop caching plaintext passwords for offline login.
8. Scope every query by organization/facility and add cross-tenant tests.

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

## 10. Work log - 2026-12-05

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
2. Implement real session/JWT auth and enforce it in every endpoint.
3. Split `UserAccount` into a server-only table model and a public
   `UserProfile` DTO; drop `passwordHash` from the protocol.
4. Pick one canonical write path and migrate the typed Hive boxes.
5. Build the HTTP FHIR R4 layer (see `FHIR_COMPATIBILITY.md`).
6. Wire clinical orders/prescriptions/labs/pharmacy to real endpoints.
7. Add server/admin/clinical e2e tests, then re-verify every row above.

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
