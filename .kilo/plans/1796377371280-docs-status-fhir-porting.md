# Clinical Curator Master Plan: Correctness Audit, Dart FHIR R4, PHR/EMR/Doctor, Self-Hosting, and Docs

## Goal

Turn the current broad but unsafe prototype into a coherent, self-hostable, FHIR R4 system with one shared clinical core and separate PHR, EMR/Doctor, and Admin surfaces. This plan starts with a correctness audit, then sequences remediation so security and data integrity are fixed before conformance and feature work.

This plan covers the entire system. It replaces the earlier docs-only plan; documentation refresh is now Workstream 8.

## Locked Decisions

- **All application code is Dart.** Flutter clients + Serverpod backend + Dart FHIR engine. No HAPI, Medplum, Firely, or other application runtime.
- **Database:** PostgreSQL 16 (`pgvector/pgvector:pg16`) is the system of record. Redis 6.2.6 is Serverpod cache/session infrastructure. Target FHIR storage is JSONB + GIN indexes + history; current text `jsonData` is a gap.
- **One shared FHIR-native core:** PHR, EMR/Doctor, and Admin are surfaces over the same data. Clinical facts have one owner; non-FHIR workflow tables reference FHIR IDs and must not duplicate clinical data.
- **FHIR target:** full FHIR R4 4.0.1, including HTTP REST conformance, SMART on FHIR, Bulk Export, validation, and direct instance-to-instance federation. R4B is not a silent substitute.
- **Deployment:** one PostgreSQL database per instance, with organization/facility scoping inside the instance. Hospitals can self-host. Independent instances exchange FHIR directly through the server-side gateway; no shared database, central hub, or mandatory cloud.
- **Gateway:** Flutter apps call only their local Serverpod instance. The Dart gateway owns external-system credentials, consent, RBAC, audit, TLS/CORS, normalization, and caching. No direct app-to-external FHIR calls.
- **Security first:** authentication, authorization, tenancy, consent, and sync integrity are prerequisites, not follow-up work.

## Audit Verdict

The system is **not correct or safe end-to-end** today. The UI surface is broad, but the server trusts clients, and many clinical writes never reach the server.

| Area | Verdict | Key evidence |
|---|---|---|
| Server authn/authz | 🔴 Critical | No endpoint uses session identity, role, consent, or org scope. `admin`, `rbac`, `audit`, FHIR, sync, PHR, org, health-tip endpoints are public. |
| Identity/privilege | 🔴 Critical | `UserAccount.toJsonForProtocol` leaks `passwordHash`; `updateProfile` mass-assigns `accountType/isVerified/passwordHash`; `registerPractitioner` trusts `userAccountId`; `purgeDemoData` has a null-email bypass; admin session is SharedPreferences boolean. |
| Clinical data integrity | 🔴 Critical | Only `fhirResources` + `scheduleSlots` sync. Encounters, conditions, procedures, orders, meds, appointments, pharmacy/lab/insurance, notifications are written to typed Hive boxes and never reach the server. Two sync engines run; deletes are pushed as upserts and resurrected. |
| FHIR surface | 🔴 Critical | Server exposes Serverpod RPC only; no `/fhir` HTTP routes. `fhir_resources.jsonData` is text, no JSONB/GIN/history. No SMART, Bulk Export, validation, CapabilityStatement route, OperationOutcome, or `_history`. |
| FHIR packaging | 🔴 High | `fhir 0.12.1` is discontinued and replaced by `fhir_r4` (R4B). 30+ imports. `fhir_r4` is not strict R4 4.0.1. |
| PHR/EMR/Doctor | 🔴 High | Patient chart is routed but unreachable; SOAP, lab ordering, pharmacy dispense, and NCD screens are orphaned. Patient home shows hardcoded vitals; dashboard shows hardcoded pending consults. Role startup can land clinicians in the patient shell. |
| Admin/RBAC/consent/audit | 🔴 Critical | RBAC is UI-only; consent is local Hive and never enforced; audit events are client-forged or local-only; verification evidence is placeholder. |
| Build/ops | 🔴 High | Committed server Dockerfile has the wrong context/version and no migrations; no app web image; CI exists but only runs Flutter analyze/test/build, not server/FHIR tests; hardcoded DB/Redis passwords; no `.dockerignore`. |
| Docs | 🟡 Stale | Plans claim features and FHIR REST that do not exist; versions, seed counts, screen counts, and statuses are inconsistent. |

## Target Architecture

```text
PHR surface          Doctor/EMR surface        Admin surface
(patient)            (clinician)               (ops/verification)
     \                     |                       /
      +--------- Serverpod backend (Dart) --------+
      |  auth, authz, consent, audit, gateway     |
      +------------------+------------------------+
                         |
                 FHIR R4 core (Postgres)
                 JSONB + GIN + history
                         |
              optional direct FHIR exchange
              with independent instances
```

Rules:

- One owner per clinical fact. FHIR resources are canonical for clinical data.
- Workflow tables (`payments`, `inventory`, `notifications`, `queues`, `claims`, `RBAC`, `audit`) store references + workflow fields only.
- Client Hive is a cache, never a second source of truth.
- Every server call is authenticated and authorized; every FHIR read/write is scoped by organization/facility and consent.
- External systems are reached only through the gateway, with source attribution and Provenance/AuditEvent.
- No external FHIR engine. If Dart conformance is not met, the plan stops and records the gap; it does not silently substitute another stack.

## Workstream 0 — Build, CI, Secrets, and Documentation Truth

1. Fix `clinical_curator_server/Dockerfile`: build from the repo root or copy `clinical_curator_client`; use Dart >=3.9 (align with lock/apps); add `--apply-migrations`; run non-root; add healthcheck.
2. Add `.dockerignore`; remove hardcoded Postgres/Redis passwords from both compose files; document `config/passwords.yaml` or switch to env secrets.
3. Make `.env` optional for Flutter assets; make `--dart-define` precedence explicit for `ENV`, `SERVERPOD_*`, and payment keys.
4. Extend CI: analyze/format, `dart test` in server with Postgres/Redis, Flutter/admin/package tests, codegen drift, migration drift, Docker build, secret scan.
5. Fix generated-client drift: greeting contract, orphan endpoints, stale test tools. Register or delete `facilityAdmin`, `fhirInterop`, `phr`.
6. Documentation truth reset: add audit banners to `master-implementation-plan.md` and plans 12–21; update `FEATURE_TRACKER.md` with the audit verdict; remove claims of FHIR REST/SMART/Bulk until implemented.

**Acceptance:** clean checkout builds; server containers apply migrations; CI runs server tests; no committed secrets; docs no longer claim unimplemented FHIR features.

## Workstream 1 — Identity, Authorization, Tenancy, Consent, Audit

1. Replace client-asserted auth with real Serverpod session/JWT (or cryptographically verified custom tokens). Clients attach tokens; admin session is token-based, not a SharedPreferences boolean.
2. Remove `passwordHash` from protocol DTOs and every response; add safe profile projections. Use bcrypt only; remove plaintext password caching; encrypt local Hive.
3. Whitelist mutable fields in `updateProfile`; bind profile, password, and practitioner registration to the authenticated user; prevent `accountType/isVerified` self-assignment; add rate limiting/lockout.
4. Remove the `purgeDemoData` null bypass; require an authenticated admin; generate the audit event server-side.
5. Add an authz matrix and enforce it in every endpoint: anonymous, patient, practitioner, verified practitioner, admin, superadmin. Re-check permissions inside handlers, not just `Can` widgets.
6. Add organization/facility columns to FHIR resources and operational tables; scope every query by session organization/facility. Add cross-tenant tests.
7. Make Consent a server-side synced resource; enforce before clinician reads, PHR sharing, exports, interop, and QR shares. Wire real grant/revoke.
8. Make RBAC server-authoritative; unify permission names; fail closed; remove UI-only gating where the server does not enforce.
9. Make audit server-generated and complete: logins, verification, FHIR access/writes, consent changes, RBAC/org changes, exports, sync conflicts; add tamper evidence.

**Acceptance:** anonymous PHI/admin calls rejected; privilege-escalation and IDOR tests pass; cross-tenant access blocked; consent denial blocks access; audit cannot be forged by clients.

## Workstream 2 — Canonical Data Model and Sync

1. Declare the FHIR store canonical. Convert or remove duplicate clinical tables (`conditions`, `encounters`, `medication_requests`, `immunizations`, `allergy_intolerances`, etc.) or make them workflow projections referencing FHIR IDs.
2. Use PostgreSQL JSONB + GIN for FHIR JSON; add `versionId`, `meta.lastUpdated`, soft delete/tombstone, and history.
3. Remove the duplicate sync engine; keep one. Route every clinical write through the canonical FHIR store.
4. Server-generate IDs, versions, and timestamps; enforce resource-type allowlists; make push transactional; scope `_since`; paginate by `(lastUpdated, id)`.
5. Client sync: dirty queue, delete tombstones, conflict resolution, retry/backoff, and all required resource types (including Consent, Practitioner, Appointment). Never resurrect deletes.
6. Align seed behavior: server reference seed creates admin/RBAC/orgs; mock seed IDs match across stores; no fake dual representations.

**Acceptance:** offline create/update/delete → sync → second device matches; no clinical write stays local-only; no duplicate clinical fact; delete and conflict tests pass.

## Workstream 3 — Dart FHIR R4 Engine

1. Build HTTP FHIR R4 routes under a dedicated web server: `/fhir/metadata`, CRUD, `_search`, `_history`, `_since`, `_include`/`_revinclude`, `_sort`, `_count`, pagination, Bundle, OperationOutcome, conditional create/update, ETag/If-Match.
2. Publish an accurate CapabilityStatement. Do not advertise interactions that are not routed.
3. Validation: R4 4.0.1 StructureDefinitions, cardinality, bindings, references, Nepal profiles/extensions; return OperationOutcome issues.
4. Terminology: LOINC, SNOMED CT, ICD-10, RxNorm, CVX, NMC/NHSS/EPI; `$validate`, `$validate-code`, `$expand`.
5. SMART on FHIR: `/.well-known/smart-configuration`, OAuth2/OIDC, scopes, launch context, backend services, token validation.
6. Bulk Export: `$export`, async status, NDJSON, Patient/Group scopes, attachment handling.
7. Server-side gateway: external-system registry, credentials, consent/RBAC, TLS/timeouts, normalization, read-through cache, `$everything`, patient matching, Provenance/AuditEvent, air-gapped import/export.
8. Remove or replace dead `fhir_store_service.dart`, `search_params.dart`, and `tenant_db_manager.dart`; do not leave a second broken store layer.
9. Resolve the R4 model strategy: the active `fhir_r4` package is R4B, not strict R4 4.0.1. Use R4 StructureDefinitions + JSON models as needed; do not claim R4B is R4.

**Acceptance:** FHIR R4 conformance suite passes for the supported resources; SMART and Bulk tests pass; two independent instances exchange patient data with consent; no HTTP route is advertised without implementation.

## Workstream 4 — EMR and Doctor Integration

1. Make the patient chart reachable from patient management/dashboard; route SOAP and retire or merge the older encounter workspace.
2. Ensure chart, SOAP, workspace, and patient detail read/write the same canonical FHIR store.
3. Fix finalize to target the specific encounter ID; enforce one active encounter per clinician/patient context.
4. Standardize vitals to one LOINC representation (BP panel vs components); fix PHR/Doctor inconsistencies.
5. Wire lab ordering, pharmacy dispense, results, orders, prescriptions, and immunizations to real endpoints and FHIR resources.
6. Remove hardcoded clinical content (pending consults, patient-home vitals, catalogs) or gate it explicitly as demo-only.
7. Fix role initialization so clinicians land in the clinician shell; remove route/constant drift; delete unreachable screens or wire them.

**Acceptance:** dashboard → patient → chart → SOAP → finalize → order/prescription works end-to-end and persists/syncs.

## Workstream 5 — PHR Completion

1. Medical records must include conditions/diagnoses and laboratory Observations, not just DiagnosticReports.
2. Add patient self-vitals entry → FHIR Observation; use the same LOINC conventions as clinicians.
3. Implement refill requests from MedicationRequest and patient messaging via Communication.
4. Implement consent grant/revoke and signed, expiring QR/export sharing; enforce consent server-side.
5. Sync bookings/appointments; replace hardcoded pharmacy/lab/insurance catalogs with server data or explicitly demo-only data.
6. Remove hardcoded patient-home metrics, alerts, and profile completion.

**Acceptance:** patient login → records → self-vitals → booking/refill/consent works; clinician sees the same data; consent gates access.

## Workstream 6 — Admin, Verification, and Operations

1. Authenticate/admin-authorize every admin action; remove public list/approve/verify/RBAC/audit endpoints.
2. Persist verification evidence (license documents, checklist, notes); record approve/reject with server-side audit.
3. Wire facility/org CRUD through a registered endpoint; add module toggles and superadmin bootstrap.
4. Make analytics use canonical FHIR/operational data; surface errors instead of returning zero.
5. Unify RBAC names and propagate server permissions to clients.
6. Add admin tests and audit export/view controls.

**Acceptance:** admin e2e works with server-side auth, evidence, and audit; no public admin surface remains.

## Workstream 7 — Self-Hosting and Federation

1. Build server + Flutter web/admin images; compose Postgres, Redis, server, and web. Apply migrations, health checks, TLS, backups, and upgrade/rollback runbook.
2. Document self-hosted install with no cloud dependency; inventory optional cloud services (public HAPI, Google Drive, maps, payments, push, AI) and provide local/disabled paths.
3. Per-instance FHIR base URL and external-system registry; gateway credentials; no compile-time hardcoded FHIR URL.
4. Direct instance-to-instance exchange: patient match, consent, `$everything`, Bulk Export/Import, Provenance/AuditEvent, conflict/reconciliation, air-gapped export.
5. Add two-instance federation tests and a standalone offline smoke test.

**Acceptance:** hospital can install and run standalone; two independent instances exchange a patient summary with consent; no shared DB or central hub.

## Workstream 8 — Documentation and Version Migration

1. Rewrite `docs/FEATURE_TRACKER.md` as the status/work-log/porting source; add `docs/FHIR_COMPATIBILITY.md` with the L0–L6 conformance matrix.
2. Rewrite `docs/plan/00-implementation-overview.md`; mark master plan and plans 12–21 as superseded/reference with banners.
3. Update `ARCHITECTURE.md`, `README.md`, `CHANGELOG.md`, guides/manuals, versions, counts, seed contents, and local/self-host instructions.
4. Record the audit findings and this plan; keep one source of truth for status.
5. Version migration: spike Serverpod 4.x; migrate off discontinued `fhir`; document strict R4 vs R4B decision; add license review for Serverpod SSPL.

**Acceptance:** docs match code; no unimplemented FHIR claims; EMR/PHR/Doctor porting tables show true stages; versions and counts are correct.

## Cross-Cutting

- **Tests:** authz/IDOR, consent, tenant isolation, FHIR CRUD/search/history, sync conflicts/deletes, SMART, Bulk, EMR/PHR/Doctor e2e, federation, backup restore.
- **CI gates:** format/analyze, server tests, codegen diff, migration diff, Docker build, secret scan, conformance suite.
- **Security:** no secrets in repo; encrypted local storage; token expiry/refresh; rate limiting; least-privilege DB user.
- **Maintenance:** remove dead screens/endpoints/services and duplicate sync engine; fix cross-platform Makefile; add LICENSE.
- **Data governance:** one clinical fact owner; workflow tables reference, never duplicate; audit/provenance at every boundary.

## Validation Plan

- Fresh database → migrations → seed → server boots with health check.
- Anonymous and cross-tenant requests are rejected; privilege-escalation/purge/IDOR tests fail closed.
- Offline EMR/PHR writes sync to a second device; deletes propagate; conflicts resolve.
- FHIR R4 conformance: metadata, CRUD, search, `_history`/`_since`, Bundle, OperationOutcome, validation, SMART, Bulk.
- E2E: patient records/self-vitals/booking/consent; doctor chart/SOAP/finalize/orders; admin verification/audit.
- Self-host: compose up on clean host; two independent instances exchange a consented patient summary; air-gapped export/import.
- Docs: no stale statuses or impossible commands; every “done” row has route/protocol/migration/test evidence.

## Open Decisions

- Serverpod 3.4.5 → 4.x upgrade timing (recommend a spike in Workstream 0 before FHIR engine work).
- Strict R4 model strategy in Dart given `fhir_r4` is R4B (strict R4 is locked; implementation approach remains).
- Federation trust model: SMART backend services, mTLS, or partner allowlist.
- Cross-instance patient matching identifiers/thresholds.
- Whether any external non-FHIR system needs an adapter.
- Backup target and retention for self-hosted sites.

## Out of Scope

- Implementing any of the above in this planning task.
- External FHIR engines (excluded by the all-Dart decision).
- Rewriting design HTML/prototypes.
- Final trust model, patient-matching algorithm, and backup vendor selection.

## Notes

- Previous docs refresh details remain valid but are subordinate to this plan; status is owned by the tracker and must be updated as phases complete.
- If the Dart-only FHIR engine cannot meet R4 conformance, stop and record the gap; do not silently substitute another runtime.
