# Clinical Curator

A Flutter + Serverpod clinical health application prototype for Nepal's
healthcare ecosystem, targeting FHIR R4 4.0.1.

> **Status:** the app is UI-broad but not yet FHIR R4-compliant or safe for
> production. There is no HTTP FHIR REST API, no server-side authorization or
> tenancy, and most clinical writes still go to local Hive boxes. See
> [docs/FEATURE_TRACKER.md](docs/FEATURE_TRACKER.md) and
> [docs/FHIR_COMPATIBILITY.md](docs/FHIR_COMPATIBILITY.md) before relying on
> any feature.

## Design language

The UI is built on **shadcn_flutter** core components — `Card`, `Button`,
`Badge`, `Avatar`, `Alert`, `TextField`, `NavigationBar`, `NavigationSidebar`,
`Scaffold`, `Alert` and the shadcn `ThemeData`/`ColorScheme` — with a temporary
bluish base palette (`#2563EB` primary, slate surfaces). Final colour/theming is
deferred.

`packages/core/lib/widgets/health_ui.dart` is a thin composition layer over
those primitives: `HealthCard` wraps shadcn `Card`, headers use shadcn tokens,
and the remaining custom pieces (hero, sparkline, icon badge) are
composition-only. The clinician Patient Directory table uses `ultimate_grid`
(`UltimateTable`) for sortable/filterable column headers, column menus and
per-column filters. The tone is deliberately flat: no card shadows, no
decorative blobs, small radii, thin borders. Plus Jakarta Sans is applied
through shadcn typography; Lucide icons are used throughout. The same Flutter
code drives mobile and web.

## Run the demo

Everything (Postgres, Redis, seeded server, clinical web UI) is defined in the
root compose file:

```bash
docker compose up -d --build
```

Open **http://localhost:3000** (hard refresh once to clear an old cached
bundle). The clinical app reaches the API through the same-origin `/api/`
proxy, so there is no CORS setup.

| Account | Email | Password |
| --- | --- | --- |
| Patient | `arjun@example.com` | `password123` |
| Clinician | `arpan@example.com` | `password123` |

Other URLs: API `http://localhost:8080`, Serverpod web `http://localhost:8082`,
Postgres `localhost:8090`, Redis `localhost:8091`.

Rebuild only the UI after Flutter changes:

```bash
docker compose up -d --build web
```

Stop everything with `docker compose down` (add `-v` to wipe demo data).

## Test Credentials

These accounts exist in the `ENV=mock` demo seed. `dev`/`staging`/`prod` only
create the admin account locally (plus Hive reference data).

| Email | Password | Role | Description |
|-------|----------|------|-------------|
| `arjun@example.com` | `password123` | Patient | Regular patient with vitals, lab reports, prescriptions, immunizations |
| `sunita@example.com` | `password123` | Patient | Patient with critical vitals and penicillin allergy |
| `arpan@example.com` | `password123` | Doctor (verified) | Can toggle between Doctor View and Patient View |
| `elena@example.com` | `password123` | Doctor (verified) | Internal Medicine specialist |
| `anjali@example.com` | `password123` | Nurse (verified) | ICU nurse, can toggle to practitioner view |
| `bikesh@example.com` | `password123` | Doctor (pending) | Submitted for admin verification, NOT yet approved |
| `admin@example.com` | `admin123` | Admin | Dedicated admin account for practitioner verification |

## Configuration

Runtime configuration precedence is:

1. `--dart-define=KEY=value` (highest)
2. optional `.env` loaded through `flutter_dotenv`
3. development defaults

`.env` is **not** a bundled Flutter asset, so a clean checkout without the
gitignored file still builds. Use `--dart-define` for anything beyond local
defaults:

```bash
flutter run -d chrome --dart-define=ENV=mock \
  --dart-define=SERVERPOD_URL=http://localhost:8080/
```

Keys consumed by the Flutter apps (via
`package:cc_core/config/app_config.dart`):

| Key | Default | Used by |
| --- | ------- | ------- |
| `ENV` | `dev` | Seed picker + debug banner (mock/dev/staging/prod) |
| `SERVERPOD_URL` | `http://localhost:8080/` | Clinical + admin Serverpod `Client(...)` - must match |
| `SERVERPOD_HOST` / `SERVERPOD_PORT` | `localhost` / `8080` | Reserved for tooling |
| `GOOGLE_CLIENT_ID` | (empty) | Drive backup (feature disabled when blank) |
| `KHALTI_PUBLIC_KEY`, `ESEWA_PUBLIC_KEY` | (empty) | Payment gateways |

Docker Compose reads `DB_PASSWORD`, `DB_TEST_PASSWORD`, `REDIS_PASSWORD`, and
`REDIS_TEST_PASSWORD` from the environment or repo-root `.env`. There are no
committed password fallbacks; copy `.env.example` to `.env` and set them before
`docker compose up`.

The server reads `clinical_curator_server/config/passwords.yaml`, which is
gitignored. The container entrypoint generates it from `DB_PASSWORD`,
`REDIS_PASSWORD`, and `SERVICE_SECRET`. For local `dart bin/main.dart`, copy
`clinical_curator_server/config/passwords.example.yaml` to
`config/passwords.yaml` and fill it in.

Server image (build from the repo root because the server depends on the
sibling client package):

```bash
docker build -f clinical_curator_server/Dockerfile -t clinical-curator-server .
```

## Quick Start

All day-to-day commands run through the top-level `Makefile`. Run `make help` for the full list.

### ENV values (`--dart-define=ENV=<value>`)

| Value | Client seed | Server seed | Typical use |
| ----- | ----------- | ----------- | ----------- |
| `mock` | Full `MockSeed` — Arjun, Sunita, 60+ FHIR resources | `--mode mock` via `make seed-mock` | Demos / screenshots |
| `dev` *(default)* | `ReferenceSeed` Hive data: admin + RBAC + 5 hospitals (server: admin only) | `--mode reference` via `make seed` (admin only) | Local dev |
| `staging` | `ReferenceSeed` Hive data | `--mode reference` (admin only) | Pre-prod QA |
| `prod` | `ReferenceSeed` Hive data | `--mode reference` (admin only) | Production |

`dev`, `staging`, and `prod` never create phantom patients / practitioners / observations.

```bash
# First-time setup: install deps across the workspace
make setup

# Start PostgreSQL + Redis
make db-up

# Generate Serverpod + Hive adapters
make codegen

# Start the Serverpod backend (applies migrations)
make server

# Run the clinical app in Chrome (dev env)
make app-web

# Run on a connected device
make app                # ENV=dev by default
make app ENV=mock       # full demo data (Arjun, Sunita, fake FHIR)
make app ENV=staging    # staging
make app ENV=prod       # production
make app DEVICE=chrome  # pick a device

# Admin app
make admin-web

# Seed server reference data (admin only; client Hive seed adds RBAC/hospitals)
make server-stop && make seed

# Seed the full mock/demo dataset
make server-stop && make seed-mock

# One-shot: install, start DB, seed, start server
make all
```

### Serverpod migrations

When you change a protocol YAML, create a migration before restarting the server:

```bash
make server-migrate   # serverpod create-migration
make server           # applies on startup
make server-repair    # dev escape hatch — forces DB to match target
```

## Tech Stack

| Layer | Technology |
|-------|-----------|
| UI Framework | Flutter + shadcn_flutter ^0.0.52 |
| State Management | flutter_riverpod ^2.6.1 |
| Local Database | Hive CE (unencrypted; typed boxes) |
| Backend | Serverpod 3.4.5 (Dart ^3.9.0) |
| Server Database | PostgreSQL 16 + Redis 6.2.6 |
| FHIR models | fhir ^0.12.1 (discontinued; R4 target, L1 partial) |
| Routing | go_router ^17.0.0 with role-based redirects |
| Charts | fl_chart |
| Maps | flutter_map + latlong2 |
| Persistence | shared_preferences (role/theme) |

## Architecture

```
lib/
  main.dart                    -- App entry, Hive init, mock seed
  app.dart                     -- ShadcnApp.router with theme

  core/
    constants/                 -- Colors, typography, spacing, radius, FHIR URIs
    theme/                     -- Light/dark themes, surface hierarchy, glassmorphism
    router/                    -- GoRouter with auth guard, role-based shells
    database/                  -- Hive CE database service
    utils/                     -- Responsive, FHIR helpers, validators, formatters

  data/
    collections/               -- Hive TypeAdapters (UserAccount, FhirResource)
    mock/                      -- Mock seed data (7 users, 20+ FHIR resources)

  domain/
    models/                    -- UserRole, AppUser, RoleState
    providers/                 -- Auth, role, theme, connectivity, FHIR data providers

  features/
    auth/                      -- Login, signup, practitioner registration
    patient_home/              -- Patient dashboard with health summary
    doctor_dashboard/          -- Doctor dashboard with stats, queue, tools
    medical_records/           -- Records bento grid + cardiovascular detail
    patient_detail/            -- Patient profile, vitals chart, labs, timeline
    patient_management/        -- Patient directory + add patient form
    doctor_schedule/           -- Timesheet + schedule entry
    ambulance/                 -- Request form, confirmation, tracking
    health_tips/               -- Article library with search
    telemedicine/              -- Specialist search + video call shell
    profile/                   -- Settings with role toggle + clinician settings
    consent/                   -- FHIR Consent management + QR sharing
    admin/                     -- Verification queue + detail review
    shared/                    -- Scaffold, bottom nav, services hub
```

## Screens

The app contains roughly two dozen screen files, but not all are reachable.
See the porting tables in the feature tracker for which routes are live,
which are orphaned, and which read/write canonical data.

### Auth (3)
- **Login** -- Email/password with HIPAA notice
- **Signup** -- Patient account creation
- **Practitioner Registration** -- License upload, specialization, admin review

### Patient View (4 tabs: Home, Records, Services, Profile)
- **Patient Home** -- Health summary (HR/BP from FHIR), profile completion, public health alerts, 8 medical services
- **Medical Records** -- Bento grid with filter tabs (All/Prescriptions/Labs/Imaging/Immunizations), reads from FHIR providers
- **Cardiovascular Detail** -- Glassmorphic bottom sheet with HRV/BPM metrics
- **Services Hub** -- Grid of Ambulance, Telemedicine, Health Tips, Lab Booking, Pharmacy, Insurance

### Doctor View (5 tabs: Dashboard, Patients, Schedule, Services, Profile)
- **Doctor Dashboard** -- Stats, schedule timeline, patient queue, pending consults, quick tools
- **Patient Management** -- Directory with search/filter, vitals snapshots, ward stats
- **Add Patient** -- Registration form that creates FHIR Patient resource in Hive
- **Patient Detail** -- Profile, allergy alerts, vitals trendline chart, labs, medications, visit timeline
- **Schedule Timesheet** -- Date picker, hours summary, agenda blocks
- **Schedule Entry** -- Availability form with slot duration, buffer time, live preview

### Shared Services
- **Ambulance Request Form** -- Pickup location, emergency type
- **Ambulance Confirmation** -- ETA, driver details, instructions
- **Ambulance Tracking** -- Map view with route, driver info
- **Health Tips Library** -- Articles, alerts, newsletter signup
- **Telemedicine Search** -- Specialist cards with booking
- **Video Call** -- UI shell with controls

### Profile & Settings
- **Profile Settings** -- Role toggle (Doctor/Patient), theme, language, security, notifications, logout
- **Clinician Settings** -- License management, facilities, notification toggles, audit log
- **Consent Management** -- FHIR Consent list, grant/revoke access, QR sharing

### Admin Panel
- **Admin Dashboard** -- Stats, verification queue with Pending/Approved/Rejected tabs
- **Verification Detail** -- License review, checklist, approve/reject/request info

## Role System

- **All doctors are users, but not all users are doctors**
- Practitioner type field: `doctor` or `nurse` (expandable)
- Role toggle only visible for verified practitioners
- Toggle persists across app restarts (SharedPreferences)
- Admin accounts are separate dedicated accounts

## FHIR Resources Used

| Resource | Usage |
|----------|-------|
| Patient | User health profiles |
| Practitioner | Doctor/nurse credentials |
| Observation | Vital signs (HR, BP, SpO2, temp) |
| DiagnosticReport | Lab results (lipid panel) |
| MedicationRequest | Prescriptions (Amoxicillin) |
| Immunization | Vaccines (influenza) |
| AllergyIntolerance | Drug allergies (penicillin) |
| Consent | Record sharing permissions |

## Design System

- **Primary:** #004ac6 | **Secondary:** #545f73 | **Error:** #ba1a1a
- **Font:** Plus Jakarta Sans
- **"No-Line" Rule:** Tonal surface shifts instead of borders
- **Radius:** 8-12px sharp geometry
- **Glassmorphism** for floating/premium elements
- **Dark mode** supported via theme toggle

## Documentation

- [Feature Tracker](docs/FEATURE_TRACKER.md) -- Verified status, work log, porting stages
- [FHIR Compatibility](docs/FHIR_COMPATIBILITY.md) -- L0-L6 conformance matrix
- [Implementation Overview](docs/plan/00-implementation-overview.md) -- Current architecture and gaps
- [User Guide](docs/USER_GUIDE.md) -- Patient and doctor workflows
- [Admin Guide](docs/ADMIN_GUIDE.md) -- Practitioner verification
- [Architecture](docs/ARCHITECTURE.md) -- Technical deep dive

## Offline Support

All data is stored locally in Hive CE. The app works fully offline. FHIR resources are cached as JSON and can be downloaded for offline access.

### Offline sync

The clinical app ships a **FHIR `_since` sync service** (`apps/clinical/lib/domain/services/fhir_sync_service.dart`):
- **Per-resource watermarks** — `lastSyncTimestamp_<ResourceType>` lives in `SharedPreferences`. On each tick the client pulls resources with `lastUpdated > since` from `FhirSyncEndpoint.since(...)` in 500-row batches (`hasMore`/`nextSince`) and pushes local rows with `syncStatus == 1` via `FhirSyncEndpoint.push(...)`. Rows with `syncStatus == 2` are deleted explicitly and are never pushed as upserts.
- **Conflict resolution** — `meta.lastUpdated` wins. Server keeps the newer copy; if the local row is newer it is kept and a `dataConflict` AuditEvent is written.
- **Triggers** — 5-minute timer, `AppLifecycleState.resumed`, online-transition via `connectivity_plus`. 30-second debounce prevents thrashing.
- **Status UI** — shadcn `SyncChip` (AppBar pill) shows `Offline` / `Syncing…` / `Synced Xm ago`; tap → drawer with per-type counts and a "Sync now" button.
- **Supported types** - `Patient`, `Practitioner`, `Observation`, `MedicationRequest`, `AllergyIntolerance`, `Immunization`, `Encounter`, `Condition`, `DiagnosticReport`, `Consent`, `Appointment`.
- **Not synced** - the typed Hive boxes (appointment workflow rows, pharmacy orders, lab bookings, claims, notifications, schedule slots). These still stay local-only.
- **Deletes** - the server hard-deletes; other clients only learn about a delete if they re-pull the missing row. Tombstones are still missing.

### Backups

Profile → **Backup & Restore** gives the patient four paths, all backed by `BackupService` (`apps/clinical/lib/domain/services/backup_service.dart`):

| Path | Scope | Notes |
| --- | --- | --- |
| Export backup (local) | every Hive `FhirResource` | Writes `clinical_curator_backup_<ts>.json` to app-documents then triggers the system share sheet via `share_plus`. |
| Import backup (local) | same | `file_picker` → shadcn confirm → upsert into Hive (last-write-wins on `lastUpdated`). |
| Back up to Google Drive | same | Uploads the JSON to the Drive **app-data** folder (`drive.appdata` scope) via `google_sign_in` + `googleapis`. |
| Restore from Google Drive | same | Lists timestamped backups and downloads + imports the chosen one. |

Google Drive backup requires an OAuth Client ID at build time. If `GOOGLE_CLIENT_ID` is not defined, the Drive rows stay visible but disabled with a shadcn info toast.

```
flutter run -d macos \
  --dart-define=ENV=mock \
  --dart-define=GOOGLE_CLIENT_ID=123-abc.apps.googleusercontent.com
```

Every backup/restore writes an `AuditEvent` (`dataExported` / `dataImported`).

## License

Private project. All rights reserved.
