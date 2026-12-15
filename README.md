# Clinical Curator — the one file

FHIR R4 (4.0.1) EMR + personal health record for Nepal. One Expo app (patient +
practitioner, iOS/Android/web), an admin console, and a self-hosted **Medplum**
FHIR server. **This file is the only plan, spec and instruction set.** If code and
this file disagree, fix one of them in the same change.

> **Status (2026-12-15):** Phases 0–5 done. The whole system runs from
> `make up` (or `docker compose up -d --build`): Medplum 5.2.19 (server + admin app), Postgres 16,
> Valkey, an idempotent `setup` job (project, users, AccessPolicies, seed, bots) and the
> Expo web app on Caddy. Sign in at http://localhost:8080 as `arjun@example.com`
> (patient), `arpan@example.com` (practitioner) or `admin@example.com` (admin),
> password `password123`. Patient app (P1–P11), practitioner app (C1–C10) and the admin
> console (A1–A5 + payments) are live on Medplum; the patient AccessPolicy is verified
> (cross-patient reads denied). Phase 5 (cutover) is done: the legacy Serverpod server,
> Flutter clients/admin, Dart packages, melos/pubspec files and old compose/Makefile are
> deleted; the Makefile now wraps `docker compose` (`up`/`down`/`reset`/`logs`/`setup`/
> `web-dev`/`check`). A clean `make reset` → `setup complete` rebuild was verified.

---

## 1. Decisions (locked)

| Topic | Decision | Why |
|---|---|---|
| Client | **Expo** (SDK 58, Expo Router, TypeScript) — one codebase for iOS, Android, web | One team, mobile + web |
| Backend | **Medplum**, self-hosted (Docker: Medplum server + app, Postgres, Redis/Valkey) | Full FHIR R4 REST/search/history, OAuth2/SMART, AccessPolicy, Subscriptions, Bots — no hand-built FHIR server |
| Custom logic | **Medplum Bots** (TypeScript, `vmcontext` runtime on self-host) | Payments, ambulance, notifications, AI calls, analytics without a second server |
| Non-FHIR data | FHIR `Basic` / `DocumentReference` / `Binary` inside Medplum | Keeps a single datastore |
| Video calls | External provider (LiveKit/Jitsi/Daily), later | Medplum is not a media server |
| Runtime | **Everything in one Docker Compose project `clinical-curator`** (root `docker-compose.yml`): Postgres, Redis, Medplum server, Medplum admin app, one-shot `setup` job (project, users, AccessPolicies, Bots, seed data), and `web` (Expo web export served by Caddy). `docker compose up -d --build` = full working system | One command, reproducible |
| Not chosen | Go custom server, Serverpod FHIR, HAPI FHIR | No mature Go FHIR server; Dart client only; Java + extra auth. HAPI + Keycloak is the fallback if Phase 1 fails |
| Standard | FHIR **R4 4.0.1**, codes: LOINC, SNOMED CT, ICD-10, RxNorm, CVX | Interop |
| Look | MediSense (orange accent, Outfit light type, radius-24 borderless cards, black active pills) | Reference shot |
| Features | Veyra (day-at-a-glance, pre-visit brief, live encounter, review & sign) | Reference shot |

## 2. Architecture

```
 Expo app (patient + practitioner)      Admin console (Expo web, same kit)
            │  @medplum/core + @medplum/expo-polyfills (OAuth2 / SMART)
            └──────────────────────┬──────────────────────┘
                     Medplum server  (FHIR R4 REST, /fhir/R4/…)
          AccessPolicy · Subscriptions (WebSocket) · Bots · AuditEvent
                  │                                   │
             PostgreSQL                          Redis / Valkey
 Bots call out to: Khalti/eSewa · Expo Push · AI provider · SMS
```

- One **Medplum Project per facility** = tenancy.
- Roles via **AccessPolicy**: `patient` (own compartment), `practitioner`
  (patients with active Consent or care-team membership), `nurse`, `facility-admin`,
  `super-admin`.
- **AuditEvent** is written by the server, never by clients.
- Offline (mobile): cached reads + queued writes with `If-Match` (no last-write-wins).

## 3. Repo layout (target)

```
docker-compose.yml        THE system: name: clinical-curator (all services below)
.env.example              all settings/secrets (copy to .env; .env is git-ignored)
apps/clinical_app/        Expo app (src/app = routes, src/ui = kit, src/theme = tokens,
                          src/fhir = data access, src/auth = session)
  Dockerfile              build stage: npx expo export -p web → Caddy serves dist/ (SPA fallback)
  AGENTS.md               Expo agent rules (generated; keep)
medplum/
  medplum.config.json     bot mapping (id → source/dist) consumed by the setup job.
                          Server settings are MEDPLUM_* env vars in docker-compose.yml
                          (the image runs `command: ['env']`, per Medplum's official
                          full-stack file — it does not read a config file).
  setup/                  TS one-shot job (Dockerfile): wait for server → create Project,
                          ClientApplication, users, AccessPolicies, deploy Bots, load seed.
                          Idempotent (safe to re-run).
  bots/                   one folder per Bot (TypeScript, compiled to CJS for vmcontext)
  access-policies/        AccessPolicy JSON per role
  seed/                   FHIR transaction Bundles (demo data; {{ID:…}}/__REL:… tokens)
  profiles/               Nepal StructureDefinitions / ValueSets (Phase 6)
```
Legacy deleted in Phase 5 (done, T5.1): `clinical_curator_server/`,
`clinical_curator_client/`, `apps/admin/` + `apps/clinical_legacy/` (Flutter),
`packages/*` (Dart), `melos.yaml`, `pubspec.*`, `analysis_options.yaml`,
`.metadata`, `docker-compose.legacy.yaml`, and the old Dart-only `Makefile`
(replaced by Compose targets). `tooling/` (design screenshot scripts) and
`designs/` are kept.

## 4. Run it

```bash
make up                         # creates .env from .env.example if missing, builds, starts everything
docker compose logs -f setup    # wait for "setup complete"
```

Make targets: `up`, `down`, `reset` (wipe volumes + rebuild), `logs`
(`SERVICE=medplum-server make logs`), `setup` (re-run provisioning),
`web-dev` (Expo hot reload on http://localhost:8081), `check`
(tsc + expo lint + setup build + compose validation). `make help` lists all.
Without make, plain Docker works too:

```bash
cp .env.example .env            # first time only
docker compose up -d --build    # whole system
```

| Service (container) | URL | What |
|---|---|---|
| `web` | http://localhost:8080 | Clinical Curator app (patient, practitioner, admin) |
| `medplum-server` | http://localhost:8103 | FHIR R4 API `/fhir/R4`, OAuth |
| `medplum-app` | http://localhost:3000 | Medplum's built-in admin console |
| `postgres` | localhost:5432 | database (volume `cc_postgres_data`) |
| `redis` | localhost:6379 | Valkey — cache / job queue (volume-less, like Medplum's file) |
| `binary-init` | — | one-shot: fixes uid 1000 ownership of the binary-storage volume |
| `setup` | — | one-shot provisioning, exits 0 |

The `web` container also serves `/config.json` (from volume `cc_web_config`, written by
`setup`): `{ medplumUrl, clientId }`. The app prefers the build-time
`EXPO_PUBLIC_CLIENT_ID` and falls back to this at runtime, so a fresh
`docker compose up -d --build` works without a second build step.

Reset everything: `make reset` (or `docker compose down -v && docker compose up -d --build`).

Developing the app with hot reload (backend still in Docker):
`cd apps/clinical_app && npm install && npx expo start` (w = web, QR = phone). Never set
`CI=1` (disables reload); use `--clear` if the bundle looks stale. Dev mode needs
`EXPO_PUBLIC_CLIENT_ID` in `apps/clinical_app/.env` (printed by `docker compose logs setup`,
or the Medplum app under ClientApplications) because `/config.json` is not served by the
dev server.

Demo logins: `arjun@example.com` (patient), `arpan@example.com` (practitioner),
`admin@example.com` (facility admin) — password `password123`. Medplum super-admin
credentials come from `.env`.

## 5. Rules for anyone (human or AI) writing code

1. **Read this file first.** Build **one full feature at a time**, finish and verify it, then
   continue to the next without waiting. The goal is the complete system running via
   `docker compose up -d --build`.
2. **Expo APIs change every SDK** — check `~/.expo/agent-cli/docs` (`npx @expo/agent-cli docs:sync`)
   or docs.expo.dev for SDK 58 before using an API. Install with `npx expo install`.
3. **FHIR terms in the UI** (Appointment, Observation, MedicationRequest, `status` codes as
    in R4). Never invent resource fields; use the R4 types from `@medplum/fhirtypes`
    (same R4 model as `fhir/r4`, but structurally compatible with what the Medplum SDK
    returns — see §10).
4. **Every screen works at 390px and 1280px.** Use `useLayout()` (`compact` < 768px).
5. **Tokens only** in features: `Tk`, `TkText`, kit components. No raw colours/sizes.
   One `accent` card per screen; `dark` card only for AI.
6. Screens ≤ ~300 lines; split into section components.
7. Expo Router `asChild` slots reject style arrays — pass `StyleSheet.flatten(...)`.
8. Clinical writes = FHIR resources via `medplum.createResource/updateResource`. No side tables.
9. Done = `npx tsc --noEmit` + `npx expo lint` + `npx expo-doctor` clean,
   `docker compose up -d --build` healthy, feature works in the `web` container at 390px and
   1280px, this file's checklist ticked, committed.
10. No secrets in the app. Gateway keys live in Bot secrets.

## 6. Design system (src/theme, src/ui)

| Token | Value |
|---|---|
| canvas / card / ink / ink2 / muted | `#F3F3F1` / `#FFFFFF` / `#111111` / `#6B6B6B` / `#A3A3A3` |
| accent / accentTint / dark | `#E8603C` / `#FDEDE7` / `#161616` |
| status (fg/tint) | success `#2E7D5B/#E8F4EE` · warning `#B7791F/#FDF3E1` · critical `#C2362B/#FCE9E7` · info `#3B6E91/#E8F0F6` |
| radius | 10 · 16 · 24 · pill |
| spacing | 4 · 8 · 12 · 16 · 24 · 32 · 48 |
| type (Outfit) | display 44/32 · numberXl 56 light · numberL 40 light · title 20 · subtitle 16 · body 14 · meta 12 · label 11 |
| breakpoints | compact < 768 · wide ≥ 1180 · max content 1360 |

Kit (`src/ui/kit.tsx`): `Screen`, `Card(tone)`, `PillButton`, `StatusPill`, `ResourceTag`,
`SectionHeader`, `IconCircle`, `Avatar`, `EmptyState`, `LoadingState`, `ErrorState`,
`ResponsiveRow`. Shell (`src/ui/app-shell.tsx`): ≥768 logo · centred pill nav · actions;
<768 top bar + bottom tabs.

## 7. Data access pattern (as built)

```ts
// src/fhir/client.ts — one client for the whole app (created in _layout.tsx once
// resolveClientId() found the ClientApplication id: build-time env, else /config.json)
polyfillMedplumWebAPIs({ location: false });            // Expo Router needs the real location
const medplum = new MedplumClient({ baseUrl, clientId, storage: new ExpoClientStorage() });
initWebSocketManager(medplum);                          // FHIR subscriptions
<MedplumProvider medplum={medplum}>                     // @medplum/react-hooks

// sign in — embedded login (PKCE authorization_code) via the web ClientApplication
const resp = await medplum.startLogin({ email, password, clientId });
if (resp.code) await medplum.processCode(resp.code, { clientId });
// role: profile.resourceType (Patient → patient, Practitioner → practitioner);
// admin = own ProjectMembership.admin readable (only admins can read memberships;
// Forbidden simply means "not admin"). Session user = { email, displayName, role, fhirRef, profile }.

// read — hooks from @medplum/react-hooks
const [appts, loading, outcome] = useSearchResources('Appointment', {});
// No explicit subject filter: each role's AccessPolicy scopes searches
// (patient policy: own compartment; practitioner: all clinical data).

// write (optimistic concurrency — updateResource sends If-Match: W/"versionId")
await medplum.updateResource({ ...appt, status: 'cancelled' });

// live updates
useSubscription('Appointment?patient=Patient/123', () => refetch());

// bots (server-side): POST Bot/<id>/$execute with the JSON input as the body.
// NOTE (Medplum 5.2.19): use medplum.post(url, body) — the 3rd argument is a
// content-type string, not a headers object (the docs' headers example is stale).
```

Feature hooks live in `src/fhir/` (e.g. `usePatientData()` returns
`{ appointments, nextAppointment, observations, medicationRequests, allergyIntolerances,
practitioners, practitionerRoles, loading, error }`). Every screen renders
`LoadingState` / `ErrorState` (with retry via remount) / `EmptyState`. The old mock
store (`src/fhir/mock-data.ts`) is deleted.

## 8. Features (spec + pseudo code)

Legend: ✅ done · 🟡 partial · ⬜ todo. Each row is one deliverable feature.

### 8.1 Patient app

| # | Feature | FHIR | Status |
|---|---|---|---|
| P0 | Sign in / sign out / session restore | Patient (profile) | ✅ Medplum embedded login (PKCE), session restore via ExpoClientStorage |
| P1 | Home: next Appointment, vitals, meds, allergies, quick actions | Appointment, Observation(vital-signs), MedicationRequest, AllergyIntolerance | ✅ live (compartment-scoped searches, loading/error/empty states) |
| P2 | Appointments: Upcoming / Past / Cancelled, detail, cancel, reschedule | Appointment, Slot | ✅ live lists (paged), detail, cancel with reason; reschedule entry opens P3 (not built yet) |
| P3 | Booking: search practitioner → pick Slot → confirm (type, reason) → success | PractitionerRole, Schedule, Slot, Appointment | ✅ practitioner search → day/Slot → confirm (type, reason) → success via `book-slot` Bot; reschedule = book new then cancel old |
| P4 | Records: Condition, Encounter, DiagnosticReport + lab Observations, Immunization, CarePlan; PDF export | as listed, DocumentReference | ✅ 5 record lists + detail (DiagnosticReport shows its Observations), PDF via system print dialog (`expo-print`) |
| P5 | Consent: grant/revoke practitioner access | Consent | ✅ grant/revoke Consent (active ↔ inactive). **Not enforced yet**: the practitioner AccessPolicy does not check Consent (Medplum policies cannot query Consent); needs a follow-up design |
| P6 | Health ID card + QR share | Patient.identifier | ✅ Health ID card + QR (payload: health ID + Patient reference only) |
| P7 | Self-reported vitals | Observation (performer = Patient) | ✅ 6 vitals (LOINC/UCUM), range-checked, performer = Patient |
| P8 | Services: hospitals, pharmacy orders, lab booking, insurance, ambulance | Organization, HealthcareService, MedicationRequest, ServiceRequest, Coverage, Claim, Task | ✅ hub, hospitals, pharmacy (refill = CommunicationRequest), lab booking (ServiceRequest, intent proposal), insurance (Coverage/Claim + submit), ambulance (ServiceRequest → `ambulance-dispatch` Task, live) |
| P9 | Alerts & messages, refill request | Communication, CommunicationRequest | ✅ alerts list, mark read (`received`), unread badge in shell; refill lives in Pharmacy; `notify` Bot (push only if the Patient has an Expo token — token registration in the app is **not built**) |
| P10 | Telemedicine: honest "not available" until video provider | Encounter(class=VR) | ✅ honest "not available yet" + virtual Encounters (class VR) |
| P11 | Profile & settings (language, notifications) | Patient, user preferences | ✅ edit phone/address/language on Patient; notification preferences stored on device; sign out |

```ts
// P2 cancel
if (!['proposed','pending','booked'].includes(appt.status)) disable
await medplum.updateResource({ ...appt, status: 'cancelled', cancelationReason: { text: reason } })
// Bot 'on-appointment-cancelled' frees the Slot (Slot.status = 'free')

// P3 book — atomic in a Bot to prevent double booking
POST Bot book-slot { slotId, serviceType, appointmentType, comment }
  bot: slot = read Slot; if slot.status !== 'free' → OperationOutcome 409
       transaction Bundle [ update Slot(status=busy, If-Match), create Appointment(status=booked,
         slot=[Slot/id], participant=[Patient, Practitioner], start/end from slot) ]
// P5 consent
create Consent { status:'active', scope: patient-privacy, patient, provision: { actor:[Practitioner], period } }
revoke → status = 'inactive'   // AccessPolicy denies practitioner reads without active Consent
// P7 self-vitals
create Observation { status:'final', category: vital-signs, code: LOINC, subject: Patient, performer:[Patient], valueQuantity }
```

### 8.2 Practitioner app

| # | Feature | FHIR | Status |
|---|---|---|---|
| C1 | Overview: today's Appointments, notes awaiting signature (accent), time saved, encounters chart, AI daily summary (dark card) | Appointment, Encounter, Composition | ✅ live role-based shell + board: today's Appointments (`Appointment?actor=Practitioner`), 7-day Encounter trend (custom bar chart), notes awaiting signature (`Composition?author&status≠final`, accent), scheduled time this week, AI summary card (honest "not connected" until T3.5). "Time saved" shown as **Scheduled this week** (derived from `Appointment.minutesDuration`) — no fabricated savings metric |
| C2 | Patients list (search/filter) + add Patient | Patient | ✅ live: search + gender filter list (`patients.tsx`), add-Patient form (`patients/new.tsx`). List is **not consent-scoped yet** (§10a 30) |
| C3 | Patient chart: Overview / Encounters / Vitals / Labs / Meds / Immunizations / Imaging | Observation, Encounter, MedicationRequest, Immunization, DiagnosticReport, ImagingStudy | ✅ live: 7 tabs, all `subject=Patient/<id>` scoped; Encounter rows open `encounters/[id]` so in-progress encounters can be resumed; loading/empty/error per tab |
| C4 | Pre-visit brief: reason, history, meds, allergies, **conflict flags**, Ask-AI (labelled) | AllergyIntolerance × MedicationRequest | ✅ live: reason from last Encounter, conditions/meds/allergies, RxNorm↔allergy heuristic conflict flags (labelled "review, not authoritative"), Ask-AI panel → `ai-brief` Bot (dark, labelled AI draft) |
| C5 | Live encounter: Ready → Recording → Review → Signed; consent marker; transcript | Encounter, Consent, Media | ✅ live: `in-progress` → consent-gated Recording stage (`Consent` must be active, purpose-tagged `recording`) → finish → `finished` + `period.end`. Audio capture + transcript are honest stubs (§10a 27) — Media/Binary storage path implemented, recorder needs a native build |
| C6 | Review & sign SOAP with evidence; sign creates Provenance | Composition, Provenance | ✅ live: SOAP editor with evidence entry refs (Observation/Condition/MedicationRequest); Sign → `Composition status:'final'` (LOINC 11506-3) + `Provenance` with `Signature.when` |
| C7 | Orders: lab, prescription, dispense | ServiceRequest, MedicationRequest, MedicationDispense | ✅ live: lab `ServiceRequest` (real LOINC) + prescription `MedicationRequest` (RxNorm) + `MedicationDispense` with error states; imaging codes use the local system `urn:clinical-curator:imaging` (§10a 28) |
| C8 | Schedule: availability → Slots, week view | Schedule, Slot | ✅ live: week view (prev/next) over `Slot`s of the practitioner `Schedule`; availability hours → `generate-slots` Bot regenerate (14 days, Saturdays skipped) |
| C9 | NCD tracking | CarePlan, Goal, Observation | ✅ live: active CarePlans → Goals (`lifecycleStatus`, targets) + vital-sign sparklines; CarePlan list **not consent-scoped yet** (§10a 30) |
| C10 | Registration + NMC verification request | Practitioner, PractitionerRole, Task, DocumentReference | ✅ live: `/verify` submits NMC licence as a text `Binary` → `DocumentReference` (LOINC 42411-6) → admin-review `Task` (`requested`/`order`, `requester=Practitioner`), with submitted status. `/register` self sign-up is **unavailable on Medplum OSS** — no `/auth/register` (verified 404, §10a 26) — so the screen routes new practitioners to admin invites (A3). Licence file upload needs a native document picker (§10a 26) |

```ts
// C4 conflict flags (client or Bot)
for med of activeMedicationRequests
  for allergy of activeAllergyIntolerances
    if sameSubstance(med.medicationCodeableConcept, allergy.code)   // RxNorm ↔ SNOMED map
      flag(critical, `${med} conflicts with allergy ${allergy}`)
// C5 encounter lifecycle
create Encounter { status:'in-progress', class: AMB, subject, participant:[Practitioner], period.start }
require Consent(recording) before 'Recording'
finish → Encounter.status = 'finished', period.end
// C6 sign
create Composition { status:'final', type: LOINC 11506-3 (progress note), subject, encounter,
  section: [S, O, A, P] with entry refs to Observation/Condition/MedicationRequest }
create Provenance { target:[Composition], agent:[Practitioner], recorded: now, signature }
// C8 slots
Schedule { actor:[Practitioner], planningHorizon } → Bot 'generate-slots' creates Slot rows (15/30 min)
```

### 8.3 Admin console (Expo web, same kit)

| # | Feature | FHIR / Medplum | Status |
|---|---|---|---|
| A1 | Practitioner verification queue → approve/reject | Task, PractitionerRole.active | ✅ live: queue of `Task?status=requested&intent=order` with the submitted licence (Binary text via DocumentReference); Approve → `Task completed` + `PractitionerRole.active=true` (upserted), Reject → `rejected` + role deactivated; every decision writes an AuditEvent (verified against the server) |
| A2 | Facilities | Organization, Location, HealthcareService | ✅ live: create/archive Organization (local type system), Locations and HealthcareServices per org with activate/deactivate (verified against the server). Medplum's Organization uses `active` (not R4 `status`) — §10a 33 |
| A3 | Users & roles | ProjectMembership + AccessPolicy | ✅ live: membership list with resolved profile names, invite (creates User+membership via `/admin/projects/:id/invite` — Medplum OSS has **no** `/admin/projects/:id/user`, §10a 31), switch patient/practitioner AccessPolicy, deactivate. Password provisioning needs SMTP or the Medplum admin console (§10a 32) |
| A4 | Audit log (read-only) | AuditEvent | ✅ live: `AuditEvent?_sort=-date` feed with purpose, agent, entities, outcome; A1 decisions are the first writers (verified) |
| A5 | Analytics | Bot aggregates → MeasureReport | ✅ live: `analytics` bot → `MeasureReport type:'summary'` with per-metric count extensions (verified: 6 metrics incl. 11 booked appointments, 13 vitals). No cron container in compose → manual "Run analytics" (§10a 34) |

### 8.4 Bots (server-side TypeScript)

| Bot | Trigger | Does |
|---|---|---|
| `book-slot` | `$execute` from app | Atomic Slot → Appointment (P3) |
| `on-appointment-change` | Subscription `Appointment` | Free/occupy Slot, notify (Communication + Expo push) |
| `generate-slots` | Subscription `Schedule` | Create Slots from availability |
| `payment-khalti` / `payment-esewa` | `$execute` from the pay panels | Verify the gateway receipt server-side (Khalti verify API / eSewa HMAC signature, §10a 35) → `PaymentReconciliation` + `PaymentNotice`. Without keys: `payments not configured` |
| `ambulance-dispatch` | Subscription `ServiceRequest?code=ambulance` | Create `Task`, update `Location` positions |
| `notify` | Subscription `Communication` | Expo push / SMS |
| `ai-brief` / `ai-transcribe` | `$execute` | Call AI provider; return draft — saved only after clinician confirms |
| `analytics` | Cron | Write `MeasureReport` |

### 8.5 What happens to things we built that are not FHIR

| Old (Serverpod / Flutter) | New home |
|---|---|
| `auth`, `rbac` endpoints | Medplum login + AccessPolicy |
| `fhirResource`, `fhirSync` | Gone — Medplum is the FHIR API |
| `appointment`, `schedule`, `bookSlot` | FHIR + `book-slot` Bot |
| `organization` | Organization / Location / HealthcareService |
| `audit` | Medplum AuditEvent |
| `admin` (verification, users, analytics) | Task + ProjectMembership + `analytics` Bot |
| `notification` | Communication + `notify` Bot |
| `pharmacy`, `lab_booking` | MedicationRequest/Dispense, ServiceRequest |
| `insurance` | Coverage, Claim, ClaimResponse |
| `ambulance` | ServiceRequest + Task + `ambulance-dispatch` Bot |
| `health_tip` | DocumentReference (category = education) |
| payments (Khalti/eSewa) | payment Bots |
| `webrtc_signaling` | External video provider (later) |
| user preferences, onboarding | App storage (`AsyncStorage`) + Patient/Practitioner extension if needed |
| `mock_seed.dart` demo data | `medplum/seed/*.json` transaction Bundles |

## 9. Phases (checklist)

- **Phase 0 — Expo foundations** ✅ scaffold, tokens, kit, responsive shell, mock auth, Patient Home,
  error boundary (SDK 58 `screenErrorBoundary`), `src/config.ts` (EXPO_PUBLIC_MEDPLUM_URL /
  EXPO_PUBLIC_CLIENT_ID).
- **Phase 1 — Platform in Docker** ✅ root `docker-compose.yml` (project `clinical-curator`)
  with postgres 16.16, Valkey 8.1.11, medplum-server/app 5.2.19 (Medplum's official
  full-stack file; `command: ['env']`, vmcontext bots enabled), `setup` job (Project,
  ClientApplication, users, AccessPolicies, Bots, seed Bundles — idempotent, exits 0),
  `web` (Expo export + Caddy, SPA fallback, runtime `/config.json`). Expo sign-in via
  Medplum embedded login (PKCE); Patient Home live; patient AccessPolicy verified
  (arjun reading Patient/sunita → denied). Native sign-in **not verified** (no
  device/emulator in this environment) — web verified in headless Edge.
  Deviations found along the way are recorded in §10.
- **Phase 2 — Patient app** ✅ P2 → P11 built on live Medplum data (typecheck + lint clean).
  **Nothing in Phase 2 has been run against the stack** — see §10a items 17–21 for what is unverified.
- **Phase 3 — Practitioner app** ✅ C1 → C10 built on live Medplum data (typecheck + lint clean;
  ai-brief Bot, DocumentReference/Task verification flow and the requester search verified against
  the running server; honest stubs and leaks recorded in §10a 25–30).
- **Phase 4 — Admin console** ✅ A1 → A5 + payments (T4.1–T4.7) inside the same app. Verified
  against the live stack: approve/reject + AuditEvent, facilities CRUD, invite + policy switch +
  deactivate, analytics MeasureReport, honest `payments not configured`. Deviations §10a 31–35.
- **Phase 5 — Cutover** ✅ deleted `clinical_curator_server/`, `clinical_curator_client/`,
  `apps/admin/`, `apps/clinical_legacy/`, `packages/`, Dart tooling, `docker-compose.legacy.yaml`,
  `melos.yaml`, `pubspec.*`, `analysis_options.yaml`, `.metadata`; `Makefile` replaced with Compose
  targets (`up`, `down`, `reset`, `logs`, `setup`, `web-dev`, `check`); CI workflow now builds the
  Expo app + setup job instead of Flutter; full clean rebuild verified (`make reset` → `setup
  complete`, web + healthcheck 200). Demo data lives only in `medplum/seed/`.
- **Phase 6 — Conformance**: Nepal profiles (health ID, NMC licence), terminology bindings,
  SMART app launch, `$export`, Inferno test run.
- **Phase 7 — Production**: `docker-compose.prod.yml` override (TLS via Caddy, no exposed
  DB ports, resource limits), `backup` service (scheduled pg_dump) + restore script,
  health checks on every service, security review, EAS config for store builds, user
  guides as a README section.

## 10. Open questions

1. Hosting: cloud region vs on-prem per facility (Nepal data residency).
2. AI provider + data-processing terms (pre-visit brief, transcription).
3. Video provider for telemedicine.

## 10a. Phase 1 decisions & deviations (verified against Medplum 5.2.19 / Expo SDK 58)

1. **Sign-in flow**: embedded login — `startLogin({email, password, clientId})` +
   `processCode(code)` (OAuth2 authorization_code + PKCE through the web
   ClientApplication). The plain password grant does not exist; `/auth/login` without a
   `clientId` cannot resolve project-scoped users.
2. **Resource ids are UUIDs**: Medplum's `id` columns are Postgres `uuid`. Semantic ids
   like `Patient/patient-arjun` are impossible, so seed resources carry a deterministic
   UUIDv5 derived from their name (`{{ID:name}}` tokens, expanded by setup) and a
   `urn:clinical-curator:seed|<name>` identifier used for idempotent `ifNoneExist`
   conditional creates and lookups.
3. **Seed idempotency**: all seed entries load as ONE transaction bundle with
   `ifNoneExist` searches — re-runs resolve to existing resources ("All OK") instead of
   duplicating; cross-file references resolve through `urn:uuid:` placeholders. Booked
   appointments whose day has passed get their dates rolled forward by setup so the demo
   always has upcoming appointments (user changes are never overwritten).
4. **Goal.target.dueDate rejects full timestamps** (Medplum `due[x]` choice validation
   bug: `2027-03-12T00:00:00Z` → "Invalid date format"; `2027-03-12` works). Seeds use
   the `__RELD:<days>` date-only token for due dates. Goal also has no `goalDetail` in
   Medplum's profile — targets use `measure` + `detailString`.
5. **`@medplum/expo-polyfills@4.3.6`** (latest) declares a peer dep on
   `@medplum/core@4.3.6`, but the app runs core 5.2.19 to match the server. Its use of
   core (`ClientStorage`, `OperationOutcomeError`, types) is backward-compatible, so
   `apps/clinical_app/.npmrc` sets `legacy-peer-deps=true`.
6. **Types**: app code uses `@medplum/fhirtypes` (R4) instead of `fhir/r4`
   (`@types/fhir`) — the two packages are structurally incompatible at the leaves
   (e.g. `Extension.valueDataRequirement.type`), and the Medplum SDK returns
   fhirtypes. Rule §5.3 updated accordingly.
7. **`medplum.post(url, body, contentType?, options?)`** in core 5.2.19 — the 3rd arg is
   a content-type string. The docs' `post(url, body, { headers: … })` example sets a
   broken Content-Type and the server then sees an empty body (bots receive `input: {}`).
   Always use the 2-arg form.
8. **Bot deployment**: `Bot $init` (project admin) creates the Bot **and** its
   ProjectMembership (bots cannot execute without one) and deploys `executableCode`
   (`valueAttachment` with base64 CJS). vmcontext executes CommonJS with `require`
   available, so bots are compiled to CJS at image build time and listed in
   `medplum/medplum.config.json`.
9. **Server configuration is env-based** (`command: ['env']` + `MEDPLUM_*`, per the
   official full-stack file); array-valued settings (e.g. `MEDPLUM_DEFAULT_PROJECT_FEATURES`)
   must be JSON. `medplum.config.json` is the bot mapping for the setup job, not server
   config.
10. **`binary-init` service**: the medplum-server image runs as uid 1000 but Docker
    creates named-volume mount points as root; a one-shot chown keeps Binary storage
    (bot code, uploads) writable and persistent.
11. **Super-admin headless auth**: the server creates the super-admin user **and** a
    ClientApplication from `MEDPLUM_DEFAULT_SUPER_ADMIN_CLIENT_ID/SECRET`; the setup job
    uses OAuth2 client credentials with that pair. `GET/POST /admin/projects/:id` and
    `/secrets` operate on the *token's* project (they ignore `:id`); only
    `/client`, `/bot`, `/invite` honour the path id.
12. **Windows dev note**: `npx expo install` fails on this machine (an extension-less
    `npm` shim earlier on PATH breaks cross-spawn). Packages were installed with
    `npm.cmd` at exact versions (core/fhirtypes/react-hooks 5.2.19, expo-polyfills
    4.3.6, expo-crypto 58.0.9, expo-standard-web-crypto 58.0.7) and verified with
    `npx expo install --check` ("Dependencies are up to date").

13. **Bot caller identity**: `BotEvent.requester` is the authenticated caller. `book-slot`
    takes the patient from it (Patient → self; Practitioner/Bot → `patientId` input; anyone
    else 403) and never trusts `patientId` from a Patient caller.
14. **Optimistic locking**: `updateResource` does not send `If-Match` by itself. `book-slot`
    passes `{ headers: { 'If-Match': 'W/"<versionId>"' } }`; 412/409 → 409 "just booked",
    other errors are rethrown. **Not yet verified against a running server** (no concurrent
    booking test has been run).
15. **Pagination**: searches return 20 results by default. App lists pass `_count`;
    `generate-slots` reads existing Slots with `searchResourcePages` (all pages).
    `patient-data.ts` (Home) still uses default page size.
16. **Slot times** are generated in clinic time (Asia/Kathmandu, UTC+05:45); setup creates
    Subscriptions Appointment → `on-appointment-change`, Schedule → `generate-slots` and runs
    `generate-slots` once per Schedule (14 days). Patient AccessPolicy no longer allows
    creating/deleting Appointments (booking goes through the bot).

17. **Typed routes**: new routes are navigated with `go()` (`src/ui/nav.ts`) because Expo
    Router's generated route types only update when the dev server/export runs.
18. **Bot calls from the patient app** look the Bot up by name (patient policy: `Bot` read-only
    with code fields hidden), then `$execute`. Unverified: that Medplum lets a Patient execute
    a Bot under that policy, and that `event.requester` is the Patient (book-slot depends on it).
19. **Subscriptions** added: ServiceRequest (ambulance code) → `ambulance-dispatch`; Communication
    (create only, via the `subscription-supported-interaction` extension) → `notify`.
    Unverified against the server.
20. **Seed 04-services.json**: Coverage, two Claims, Insurance Organization and two
    Communications for arjun. Claim/Coverage shapes are unvalidated until setup runs.
21. **Local code system** `urn:clinical-curator:service|ambulance` marks ambulance
    ServiceRequests (no standard code was used for this).
22. Profile edits do not refresh the cached session profile (the client's refresh is private);
    other screens see the new values after the next sign-in.
23. **Role-based shell**: `AppShell` picks the nav array from `useAuth().user.role`
    (`patient` → patient tabs, `practitioner`/`admin` → practitioner tabs); `app/(app)/index.tsx`
    dispatches the home screen by role. Admin currently reuses the practitioner shell — the
    dedicated admin console arrives in Phase 4 (T4.1). Practitioner tabs list only existing
    routes (Overview, Profile); more are added as C2 → C10 land.
24. **C1 Overview** searches are explicitly scoped (`actor` / `participant` / `author`) because
    the practitioner AccessPolicy is read-only project-wide, so the server returns everything.
    Today's appointments match local-midnight boundaries via `Date` (seed `__REL:0` expands in
    server-local time). Seed adds three today-booked Appointments for arpan so the board is
    populated. The "time saved" spec metric is rendered as **Scheduled this week** (summed
    `minutesDuration`) — a real derived figure, not an invented savings number.
25. **C5 consent gate**: `hasRecordingConsent` requires the consent purpose coding to be
    `code === 'recording'` **within** `urn:clinical-curator:consent-purpose` (an earlier version
    accepted any coding of that system regardless of code). The consent marker is surfaced as the
    Recording-stage status pill; the consent `Consent` resource itself is not re-rendered on the
    encounter card.
26. **C10 registration**: Medplum 5.2.19 OSS exposes **no `/auth/register`** (verified: 404, and no
    registration route in the server image), so `/register` cannot create accounts — it explains
    this and points to admin invites (A3, Phase 4). NMC verification itself is live: text `Binary`
    → `DocumentReference` (LOINC 42411-6, `date` set) → admin-review `Task` (`requested` + `order`).
    Licence image/file upload needs a native document picker (`expo-document-picker`), so the
    licence is stored as a text `Binary`; the screen states this. `Task` has no `for` search
    parameter on this server — the submitted list searches `requester=Practitioner/<id>` (verified).
27. **C5 audio capture is web-stubbed**: `expo-audio` is not installed (web build; native-only), so
    the Recording stage performs the real consent gate and shows an honest unavailable note; the
    `Binary` + `Media` (LOINC 74447-9) storage path in `fhir/encounters.ts` is what a native build
    calls. Transcript needs a speech-to-text provider (§10 open questions).
28. **C7 imaging codes**: chest X-ray / ultrasound / CT / ECG are ordered under the local system
    `urn:clinical-curator:imaging` (with SNOMED category codings). Real LOINC imaging codes were
    not used to avoid inventing identifiers (rule §5); Phase 6 terminology bindings will replace
    these.
29. **ai-brief Bot verified against the running server**: `Bot?name=ai-brief` → `$execute` as
    arpan returns `{connected:false, text:'AI not connected…'}` with no `AI_API_KEY` project secret
    (honest degradation); with the secret it calls an OpenAI-compatible endpoint and returns the
    draft. The runtime `/config.json` now also carries `projectId` (for the register screen).
30. **Known practitioner read-leak (accepted, like P5)**: the practitioner AccessPolicy is `'*'`
    read-only, so the unscoped `Patient?` (patients list, patient picker) and `CarePlan?status=active`
    (NCD) searches return every project patient. Alerts are now scoped (`Communication?recipient=Patient/<me>`
    for the patient role only). Proper care-team/consent scoping is a single follow-up for P5 + C2 + C9.
31. **Medplum OSS admin API surface**: the 5.2.19 server has `POST admin/projects/:id/invite`,
    `client`, `bot`, `members/:membershipId` (GET/POST/delete/resetpassword), `settings`,
    `secrets` — but **no** `POST admin/projects/:id/user`. The Users panel therefore invites via
    `/invite` (creates User + ProjectMembership + profile) instead of "create user".
32. **Password provisioning**: with `sendEmail:false` (no SMTP on this stack) an invitee has no
    usable password until it is set via the Medplum admin console or a delivered reset email. The
    invite message says this instead of pretending otherwise.
33. **Organization active flag**: Medplum's 5.2 model uses `active: boolean` on Organization (not
    R4 `status`); `Location.status` keeps the code. Facilities UI uses whichever the types define.
34. **Analytics has no cron runner**: the compose stack ships no cron container, so the A5 screen
    invokes the `analytics` bot manually ("Run analytics"); set `Bot.cron` for hosted deployments.
    `MeasureReport` uses `type:'summary'` because FHIR invariant mrp-1 forbids `group` on
    `data-collection` reports (verified — the server rejects it).
35. **Payments**: verification is server-side only (client sends the gateway receipt + expected
    amount, never a success claim). Khalti uses the v2 verify API; eSewa uses the v1 signed
    payload `total_amount,item_name,merchant_code,merchant_tax_amount` with HMAC-SHA256/base64 and
    an amount-equality check. `PaymentNotice`/`PaymentReconciliation` shapes follow Medplum's 5.2
    model (`created`, `paymentAmount`, `recipient` required; status codes are the Medplum subset,
    not R4 `done`). With no keys configured the bots answer `payments not configured` and the
    panels display exactly that. **Not exercised against real gateways** (no sandbox keys here).
36. **Practitioner AccessPolicy no longer `'*'` readonly**: after the Phase 4 review the policy
    enumerates clinical resources explicitly (+ Bot/Subscription/ValueSet read). `ProjectMembership`,
    `AuditEvent`, `MeasureReport` and `AccessPolicy` are **denied to practitioners** — verified:
    arpan gets 403 on all three, and the admin screens are therefore gated server-side, not just by
    the client-side tab list.
37. **Search params verified against the running server**: `Task` sorts on `authored-on` (plain
    `authored` and `lastModified` are 400), `MedicationRequest` on `authoredon` (plain `authored`
    400), `ProjectMembership` searches by `profile` or `user` (not `member`/`name` — 400). The
    analytics bot's caller check and setup's bot-membership step use `profile`.
38. **Analytics bot is admin-gated**: setup sets the analytics bot's own membership to project
    admin (so it can read ProjectMembership) and the handler rejects any caller whose membership
    is not admin. Verified: admin → `MeasureReport`, non-admin practitioner → `forbidden`, patient →
    `restricted to console users`.
39. **Payments hardening** (from the independent review): replay guards (`PaymentNotice?identifier`
    per gateway code / `reference_id`), Khalti fails closed when the gateway omits `amount`, eSewa
    omits the tax segment when zero (matching the v1 signed-payload format), constant-time HMAC
    compare, and `serviceReference` is validated to `ServiceRequest|MedicationRequest`.

## 11. References
- Medplum docs: https://www.medplum.com/docs — full stack in Docker:
  https://www.medplum.com/docs/self-hosting/running-full-medplum-stack-in-docker —
  VM context Bots: https://www.medplum.com/docs/bots/vm-context-bots
- Expo + Medplum: https://www.npmjs.com/package/@medplum/expo-polyfills ,
  https://github.com/medplum/medplum-react-native-example
- FHIR R4: https://hl7.org/fhir/R4/
- Expo SDK 58: https://docs.expo.dev/versions/v58.0.0/
