# Clinical Curator - Architecture (as built)

**Last verified:** 2026-12-05
**Status source:** [FEATURE_TRACKER.md](FEATURE_TRACKER.md)

This document describes the code that exists. It deliberately omits planned
FHIR REST, SMART, Bulk Export, tenancy, and federation features because they
are not implemented.

## 1. Repository map

```text
clinical-curator/
  apps/
    clinical/                 Flutter patient + clinician app
      lib/core/               router, network, constants
      lib/domain/             auth, role, patient, encounter providers/services
      lib/features/           26 feature folders (some orphaned)
    admin/                    Flutter admin console (Serverpod only)
  clinical_curator_server/    Serverpod 3.4.5 server
    lib/src/endpoints/        19 registered endpoint groups
    lib/src/generated/        Serverpod generated protocol
    migrations/               3 migration folders
    bin/seed.dart             reference and mock seed runners
  clinical_curator_client/    generated Serverpod client SDK
  packages/
    core/       cc_core        theme, AppConfig, route names, auth primitives
    data/       cc_data        Hive DatabaseService, seeds, providers, audit logger
    fhir_models/cc_fhir_models Hive collections + domain models
    rbac/       cc_rbac        Can widget / canProvider (UI-only)
  docs/                       status, architecture, guides, superseded plans
  docker-compose.yaml         Postgres + Redis dev services
```

## 2. Runtime topology

```text
Clinical app (Flutter)
  UI -> Riverpod providers -> Hive CE boxes (primary local write path)
                            -> Serverpod client (RPC; no auth token attached)

Admin app (Flutter)
  UI -> Riverpod providers -> Serverpod client (RPC; no auth token attached)

Serverpod server (Dart)
  RPC endpoints -> Serverpod ORM -> PostgreSQL 16
  Redis 6.2.6 for Serverpod infrastructure
  fhir_resources table: text jsonData, no JSONB/GIN, no history
```

There is no HTTP FHIR REST server in the current build. The only FHIR-shaped
transports are the `fhirResource` and `fhirSync` RPC endpoints.

## 3. State management and routing

- Riverpod `StateNotifierProvider` / `Provider` / `FutureProvider` throughout.
- `go_router` with two `StatefulShellRoute.indexedStack` shells (patient and
  clinician) in the clinical app; a flat router in the admin app.
- Unauthenticated clinical users are redirected to `/login`.
- The clinical router treats `UserRole.admin` as an admin-console account and
  the clinical login now rejects admin accounts instead of looping through
  `/login`.
- Startup restores the saved session and role. Clinicians get the clinician
  shell on first login unless they explicitly chose the patient role.

## 4. Local store (clinical app)

`packages/data/lib/database/isar_service.dart` (despite the name) opens Hive CE
boxes. About 25 typed boxes exist, including encounters, conditions,
procedures, serviceRequests, medicationRequests, carePlans, immunizations,
allergyIntolerances, appointments, pharmacyOrders, labBookings,
insuranceClaims, notificationRecords, and scheduleSlots.

This is a known correctness gap: most UI clinical writes go to typed boxes, not
to `fhir_resources`, so they never reach the server. `fhir_resources` is the
intended canonical store but is not the only writable one yet.

Hive is unencrypted, and offline auth stores a plaintext password hash in the
local `UserAccount` row. This must be replaced before production use.

## 5. FHIR

- Model package: `fhir ^0.12.1` (discontinued on pub.dev).
- Target standard: FHIR R4 4.0.1.
- Actual conformance: L1 partial. See [FHIR_COMPATIBILITY.md](FHIR_COMPATIBILITY.md).
- Server storage: `fhir_resources` with `fhirId`, `resourceType`, text
  `jsonData`, patient/practitioner references, category, `syncVersion`,
  `lastUpdated`, `createdAt`.
- Sync: `apps/clinical/lib/domain/services/fhir_sync_service.dart` is the only
  engine; the legacy `SyncNotifier` was removed. Supported types are Patient,
  Practitioner, Observation, MedicationRequest, AllergyIntolerance,
  Immunization, Encounter, Condition, DiagnosticReport, Consent, Appointment.
- Deletes: the client sends an explicit delete; the server does not publish
  tombstones to other clients.

## 6. Auth, authorization, consent, audit (current reality)

- Serverpod EmailIdp/JWT is initialized in `server.dart`, but no application
  endpoint consumes it and clients do not attach a key provider.
- `auth.login` returns a `UserAccount`; it does not issue a session token.
- `UserAccount.passwordHash` is `scope=serverOnly`: retained in the server
  table/class, excluded from protocol serialization and from the generated
  client model.
- `updateProfile` only writes `displayName`, `avatarUrl`, and `healthId`.
- Admin authentication is a client-side gate on `accountType == 'admin'`.
- Consent is a FHIR resource in Hive, not enforced by the server.
- RBAC (`cc_rbac`) is UI-only and defaults to deny.
- Audit events are written by the client; they are not tamper-evident.

## 7. Build, config, and deployment

- Runtime configuration precedence: `--dart-define` > optional `.env` >
  development defaults. `.env` is not a bundled asset.
- Server reads DB/Redis credentials from `config/passwords.yaml`; the container
  entrypoint generates it from environment variables.
- Server image builds from the repo root with `dart:3.9`, runs non-root, and
  applies migrations on start.
- The repo does not yet define app/server services in compose, TLS, backups, or
  a federation path.

## 8. Known structural issues

1. Typed Hive boxes vs `fhir_resources`: two writable representations of the
   same clinical facts.
2. No endpoint-level authz/tenant/consent checks.
3. No HTTP FHIR R4 layer or server history/versioning.
4. Orphaned screens/routes and hardcoded demo content remain.
5. Generated code is currently out of sync with `.spy.yaml` sources; codegen
   must be rerun and committed.
6. `fhir 0.12.1` is discontinued; the R4 vs R4B model decision is unresolved.
