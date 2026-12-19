# Clinical Curator — the one file

FHIR R4 (4.0.1) EMR + personal health record for Nepal. One Expo app (patient +
practitioner, iOS/Android/web), an admin console, and a self-hosted **Medplum**
FHIR server. **This file is the only plan, spec and instruction set.** If code and
this file disagree, fix one of them in the same change.

> **Status (2026-12-15):** Phases 0–5 done; **Phase 6 NP Core IG v1.0.0** imported and
> validating live (official package, 151 seeded NP Core-profiled resources, Ops conformance
> dashboard via `/api/conformance`); **Phase 7 platform spine** running in Docker
> (`services/platform`: Fastify gateway/tenancy, consent/care-team policy engine with
> audit/enforce modes, directory sync, device vitals enroll/ingest validation, emergency
> SOS, FHIR import/mapping, interop connections, Postgres job queue + worker). Product
> surfaces are split by role shell and buildable as separate app variants (`phr`, `emr`,
> `practitioner`, `ops`): **PHR** (patient: records now include Observations, Medications,
> Allergies, Documents; Connected devices; Connect health records; directory Hospitals; NP
> Core vitals), **EMR** (Front-desk Queue, Results inbox, Ward & ADT, Emergency dispatch,
> Pharmacy & MAR, Billing & insurance, chart vitals/ICD-11 problem/immunization entry) and
> **Ops** (admin: tenants, interop connectors, conformance, facilities, users, analytics),
> plus a module hub. The whole system runs from `make up` (or
> `docker compose up -d --build`): Medplum 5.2.19 (server + admin app), Postgres 16, Valkey,
> `setup`, `platform`, `platform-worker` and the Expo web app on Caddy. Sign in at
> http://localhost:8080 as `arjun@example.com` (patient), `arpan@example.com`
> (practitioner) or `admin@example.com` (admin), password `password123`. A clean
> `make reset` → `setup complete` rebuild was verified (including platform/conformance
> endpoints), as were live device ingest, FHIR import with discrete observation mapping,
> directory sync and the FHIR gateway.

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
| Standard | FHIR **R4 4.0.1** + **NP Core IG v1.0.0** (`http://fhir.digitalhealth.gov.np/core`, MoHFS). Bindings: ICD-11 on `Condition.code`, SNOMED CT on procedures/referrals/vaccines, LOINC on labs/observations/reports, Nepal Drug (interim DDA placeholder) on medications; RxNorm/CVX only via `ConceptMap` where NP Core has no equivalent | National conformance + interop |
| Look | MediSense (orange accent, Outfit light type, radius-24 borderless cards, black active pills) | Reference shot |
| Features | Veyra (day-at-a-glance, pre-visit brief, live encounter, review & sign) | Reference shot |
| v2 platform | Tenant control plane + consent-aware FHIR gateway + interop/device services around Medplum; one Expo app with PHR / EMR / Ops route groups | Multi-tenant, vendor-agnostic, see §11 |

> **v2 plan:** §11 is the authoritative roadmap for the multi-tenant, vendor-agnostic
> platform (hospitals/clinics EMR + consumer PHR + interoperability + devices + emergency).
> It builds on the Phases 0–5 code and keeps Medplum and Expo.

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

- One **Medplum Project per legal care organization** (clinic, hospital, hospital group)
  = tenancy; facilities and departments are Organization/Location rows inside it (§11.3).
  The consumer PHR is its own project; a per-region control plane maps tenants and
  connectors without storing PHI.
- Roles via **AccessPolicy**: `patient` (own compartment), `practitioner`
  (patients with active Consent or care-team membership), `nurse`, `facility-admin`,
  `super-admin`. Consent/care-team enforcement lives in the v2 gateway (§11.8).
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
  profiles/np-core/       official NP Core IG v1.0.0 package artifacts (np.core#1.0.0),
                          imported with dependencies — never hand-authored copies (Phase 6)
services/platform/        v2 platform service (Fastify modular monolith + BullMQ worker):
                          tenancy, FHIR gateway/ABAC, interop connectors, device ingest,
                          emergency/directory, sync jobs. Own DB schema `platform` (no PHI).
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
    returns — see §10). Clinical resources exchanged in Nepal conform to **NP Core IG
    v1.0.0** (§11.2.1): canonical `meta.profile`, NP Core identifier system URIs, required
    terminology bindings, and validation against the official package before write.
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

**v2 design direction:** the three files in `designs/PHR and EMR app design/`
(`*.dc.html`) are the canonical v2 visual reference — blue accent `#004AC6`, slate
typography/neutrals, consumer PHR bento/bottom-nav, dense EMR sidebar workspace, dark-sidebar
Ops console. Shared spacing/type/radius/status tokens stay; accent, navigation and density
become surface-scoped (`phr`, `emr`, `ops`) and accessible (WCAG 2.2 AA). Details in §11.9.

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
- **Phase 6 — Conformance**: **NP Core IG v1.0.0** (official package import, all profiles,
  identifiers, extensions/BS dates, terminology bindings, actor CapabilityStatements and
  validation), plus platform SMART launch, `$export`, Inferno test run. **Detailed tasks
  are now in §11.11 (T6.1–T6.6).**
- **Phase 7 — Production**: `docker-compose.prod.yml` override (TLS via Caddy, no exposed
  DB ports, resource limits), `backup` service (scheduled pg_dump) + restore script,
  health checks on every service, security review, EAS config for store builds, user
  guides as a README section. **In the v2 roadmap this is Phase 14 (§11.11); Phases 7–13
  are the multi-tenant platform, gateway, interop, devices, emergency and EMR work.**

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

## 11. v2 — multi-tenant FHIR platform (authoritative next roadmap)

**Goal:** one fully FHIR R4–compliant platform that runs clinics and hospitals (EMR),
serves a consumer/caregiver PHR, connects to *any* standards-capable vendor, is multi-tenant
by construction, and covers scheduling, booking, emergency, device vitals, lab reports and
care delivery. Phases 6–14 below are the complete plan.

### 11.1 Products, one platform

| Product | Who | Core jobs |
|---|---|---|
| **PHR** (`(phr)`) | Patients, caregivers/proxies | Longitudinal personal record, connect any hospital/vendor, device vitals, booking/discovery, emergency, labs & documents, share/consent, family profiles |
| **EMR** (`(emr)`) | Clinician, nurse, front desk, lab tech, pharmacist, ER/ambulance, facility admin | Registration/queue, scheduling, encounters/SOAP, CPOE, results, pharmacy/MAR, ADT/inpatient, ED, billing, worklists, pre-visit brief |
| **Ops** (`(ops)`) | Tenant/facility admin, platform ops, developer | Tenant onboarding, users/roles, verification, facilities, interop connections & DLQ, device fleet, analytics, audit, SMART app registry, FHIR conformance dashboard |

**Non-goals (locked):** no custom FHIR server (Medplum is the system of record); no Electron
desktop app (PWA covers desktop); no per-vendor code forks; no PHI in the control DB, queue
payloads, logs or analytics; no invented codes/codesystems (bind exactly as NP Core IG
v1.0.0: ICD-11 conditions, SNOMED CT procedures/referrals/vaccines, LOINC labs/observations/
reports, Nepal Drug medications; all non-NP codes via `ConceptMap`).

### 11.2 Locked architecture decisions

| Topic | Decision | Why |
|---|---|---|
| Tenancy | **One Medplum Project per legal care organization** (clinic, hospital, network). Facilities/departments = Organization/Location inside it. **PHR = one Medplum Project per region/deployment.** Control plane (`platform` DB) stores tenant metadata/links only — no PHI. | Project is Medplum's hard auth/data boundary; facility hierarchy avoids project sprawl; PHR spans organizations without weakening isolation |
| Platform service | **`services/platform`**: one Fastify + TypeScript modular monolith (`tenancy`, `gateway`, `interop`, `devices`, `directory`, `emergency`, `sync`) and a BullMQ worker from the same image (`services/platform-worker` command). Postgres schema `platform` (Drizzle migrations) + Valkey queues/cache. | One deployable, clear module seams; heavy connectors need real Node (not vmcontext bots); scale workers independently |
| FHIR front door | Gateway exposes **`/fhir/R4` per tenant** (subdomain or tenant path) and proxies to that tenant's Medplum project. It validates auth/SMART scopes, evaluates consent/care-team ABAC + break-glass, injects nothing undocumented, returns standard `OperationOutcome`, and ensures an `AuditEvent` per access. | Single standards-compliant policy enforcement point; fixes the §10a-30 care-team/Consent leak; external vendors/SMART apps get one stable base URL |
| Authorization server | Medplum OAuth2/SMART per project stays the token issuer; gateway validates and forwards the user's token. PHR has its own project login; connecting a hospital uses OAuth2 (same project → account link, external vendor → SMART patient access token). Keycloak/SAML federation is an optional module only when a hospital requires LDAP/SAML SSO. | No second auth server now; keeps Medplum audit identity; SSO added only on demand |
| National baseline | **NP Core IG v1.0.0 is mandatory** for all tenants and PHR data exchanged in Nepal. Every produced resource carries its NP Core `meta.profile`; CapabilityStatements `instantiates` the NP Core actor CS; validation against NP Core (in addition to base R4) happens in the gateway/ingest path. Our custom profiles only layer constraints on top of NP Core, never replace it. | National interoperability directive (MoHFS); venders/HMIS can consume us without custom mapping |
| Interop | **FHIR-first adapter framework**: generic FHIR R4 client (patient/backend SMART), Bulk Data `$export`, HL7 v2 MLLP (ADT/SIU/ORM/ORU/MDM), C-CDA, CSV/PDF, DICOMweb links, webhooks/subscriptions, IPS. All inbound/outbound clinical resources are mapped to and validated against NP Core profiles. Terminology adapter (`TX_SERVER_URL`, e.g. Ontoserver/Snowstorm) with cached `$expand`/`$translate` and local fallback for the NP Core CodeSystems/ValueSets. | Covers modern vendors via standard APIs and legacy hospital systems via adapters while staying NP Core conformant |
| Device data | Mobile normalizes HealthKit/Health Connect/BLE/manual readings into NP Core-profiled FHIR `Observation` transaction `Bundle`s → platform `/devices/ingest` (device token) → validate against NP Core, unit/timezone normalize, dedup, `Provenance`, store in PHR project; explicit consent pushes/shares with a tenant. Offline outbox in `expo-sqlite`. | Device-friendly edge, one canonical national FHIR model, no duplicate vitals |
| Cross-tenant sharing | Explicit `Consent` grant; connector pushes normalized resources with `Provenance` + source identifier into the tenant project; gateway enforces revocation (deny further reads of resources tagged with the revoked grant) and break-glass. | FHIR references cannot cross projects; clinical records remain immutable with clear provenance |
| Apps | **One Expo SDK 58 app** (`apps/clinical_app`) with role route groups `(phr)`, `(emr)`, `(ops)` and surface shells; PHR native iOS/Android + web PWA; EMR/Ops responsive web (desktop-first) + tablet PWA. No separate native desktop app. | Reuses existing code/kit; device APIs need native PHR; desktop EMR works best as PWA; split into `apps/phr`/`apps/emr`/`apps/ops` later only if scale demands |
| Design | `designs/…/*.dc.html` is canonical v2 reference: blue `#004AC6` accent, slate neutrals, dense EMR sidebar, consumer PHR bento, dark-sidebar Ops. Shared spacing/radius/status tokens; per-surface accent/density; WCAG 2.2 AA, keyboard-first EMR, 390/768/1280 breakpoints. | Intuitive per audience without splitting the codebase |
| Emergency | PHR offline emergency card + one-tap SOS (`ServiceRequest`/`CommunicationRequest` → dispatch `Task`), geo directory read-model of `Location`/`HealthcareService`, ER pre-arrival IPS bundle, break-glass access audited + patient notified. | Real emergency flow with consent/safety guardrails |
| Data residency | One self-contained regional stack (Nepal primary): Postgres, Valkey, Medplum, platform, web. External connectors are outbound-only. | Nepal data-residency expectation; no shared cross-region PHI store |

### 11.2.1 NP Core IG v1.0.0 — binding national conformance

Source of truth: **Nepal Core FHIR Implementation Guide (NP Core IG) v1.0.0**, published by
MoHFS, active 2026-10-14 — canonical
`http://fhir.digitalhealth.gov.np/core/ImplementationGuide/np.core`, FHIR R4 4.0.1
(R4B-compatible), Simplifier package `np.core#1.0.0` with R4/R4B packages (dependencies:
`hl7.fhir.uv.extensions.r4`, `hl7.terminology.r4`). Import the official published artifacts
(StructureDefinitions, extensions, NamingSystems, CodeSystems, ValueSets, ActorDefinitions,
CapabilityStatements); never re-author them by hand. NP Core's own scope excludes SMART on
FHIR/OAuth2, full national drug coding and HMIS aggregate reporting — our gateway/OAuth and
interop layers are additional platform capabilities, not replacements for NP Core.

**Actors and conformance claims**

- We declare all three NP Core actors where applicable: **Server** (each tenant Medplum
  project and the PHR project, via the gateway), **Creator** (EMR, PHR, bots, ingest), and
  **Consumer** (PHR, analytics, Ops).
- Each exposed `CapabilityStatement` SHALL `instantiates` the matching NP Core actor
  CapabilityStatement (`np-core-server-capabilitystatement`, `-creator-`, `-consumer-`) and
  declare `rest.resource.supportedProfile`. A Server SHALL support all NP Core profiles.
- Every resource claiming conformance SHALL carry its canonical in `meta.profile`, e.g.
  `http://fhir.digitalhealth.gov.np/core/StructureDefinition/np-core-patient`.
- Validate against base R4 **and** NP Core on every write/exchange. Handle Must Support with
  the obligation tiers (Required / Recommended / Populate-if-known / Optional: Creator
  `SHALL:able-to-populate` / `SHALL:populate-if-known` / `SHOULD` / `MAY`; Consumer and
  Server `SHALL:handle`). Omit unavailable MS elements or use Data Absent Reason where
  clinically required; narrative is recommended.

**Profiles to implement (all NP Core profiles)**

| Domain | NP Core profiles | Our use |
|---|---|---|
| Administrative | `NPCorePatient`, `NPCorePractitioner`, `NPCorePractitionerRole`, `NPCoreOrganization`, `NPCoreHealthFacility`, `NPCoreLocation`, `NPCoreHealthcareService`, `NPCoreRelatedPerson`, `NPCoreAddress` | Registration/MPI, workforce, facilities/wards, caregiver proxy, directory, addresses |
| Encounters | `NPCoreEncounter`, `NPCoreCondition`, `NPCoreProcedure` | Encounters/ADT, problem list, procedures |
| Observations & diagnostics | `NPCoreObservation`, `NPCoreBloodPressureObservation`, `NPCoreBodyWeightObservation`, `NPCoreBodyHeightObservation`, `NPCoreOxygenSaturationObservation`, `NPCoreBodyTemperatureObservation`, `NPCoreHeartRateObservation`, `NPCoreVitalSignsPanel`, `NPCoreLabResultObservation`, `NPCoreLabPanelObservation`, `NPCoreLabReport`, `NPCoreRadiologyReport`, `NPCoreSpecimen`, `NPCoreDevice` | Vitals/devices, lab/radiology orders-results, specimen tracking |
| Medications | `NPCoreMedication`, `NPCoreMedicationRequest`, `NPCoreMedicationDispense`, `NPCoreMedicationAdministration`, `NPCoreMedicationStatement` | Prescribing, dispensing, MAR, medication history |
| Immunization | `NPCoreImmunization` | EPI/routine immunization; `lotNumber`, `primarySource`, `protocolApplied.doseNumberPositiveInt` MS |
| Referrals & requests | `NPCoreServiceRequest`, `NPCoreReferralRequest` | Lab/imaging orders, referrals (fixed SNOMED `3457005`, intent `directive`, performer = `NPCoreHealthFacility`) |
| Allergy | `NPCoreAllergyIntolerance` | Allergy list, interaction checks |
| Documents | `NPCoreClinicalDocumentReference` | Discharge summaries, referral letters, operative notes, uploaded documents; `type` extensible to `ClinicalDocumentTypeVS` |

**Identifiers (exact systems/slices; `value` validated per IG)**

| Holder | Slice / requirement | System URI (and type code) |
|---|---|---|
| Patient | `identifier[healthId]` — **1..1 mandatory** | `http://fhir.digitalhealth.gov.np/core/NamingSystem/nepal-health-id`; type `health-id` from `.../CodeSystem/np-core-identifier-type` |
| Patient | `identifier[nationalId]` — 0..1 recommended | `http://donidcr.gov.np`; type `NI` |
| Patient | `identifier[citizenshipNumber]` | `http://moha.gov.np`; type `citizenship-number` |
| Patient | `identifier[healthInsuranceId]` | `http://hib.gov.np`; type `health-insurance-id` |
| Patient | `identifier[passportNumber]` | `http://nepalpassport.gov.np`; type `PPN` |
| Patient | `identifier[ssfNumber]` | `http://ssf.gov.np`; type `ssf-number` |
| Practitioner | `np-prac-1`: at least one of `identifier[nhwr]` / `[nmc]` / `[nnc]` / `[namc]` / `[nhpc]` / `[npc]` | `http://nhwr.digitalhealth.gov.np` (NPI), `http://nmc.org.np`, `http://nnc.org.np`, `http://namc.org.np`, `http://nhpc.org.np`, `http://nepalpharmacycouncil.org.np` |
| Health facility | `NPCoreHealthFacility` `identifier[nhfrCode]` — **required** | `http://nhfr.digitalhealth.gov.np`; type `FI`; registered facilities SHALL use `NPCoreHealthFacility`, not base Organization |
| Encounter | `np-enc-1`: at least one identifier namespaced to the assigning facility | `http://nhfr.digitalhealth.gov.np/{nhfrCode}` |
| RelatedPerson | Citizenship / insurance / passport / SSF slices | Same NamingSystems as above |

Registration rule: a patient draft without a verified Nepal Health ID is stored locally
**without** `meta.profile` and blocked from NP Core exchange until the health ID is
captured/verified; emergency registration queues lookup/assignment rather than inventing a
value. Facility `type` slices: `organizationType` fixed `prov`, plus `facilityAuthority`,
`authorityLevel` (`federal|provincial|local`), `ownership`, `facilityType` bound to the NP
Core ValueSets. Practitioner council verification must accept all six identifier families.

**Extensions, dates and invariants**

- `NPCoreAddress`: `country` 1..1 bound to ISO 3166-1 alpha-2 (`NP` for Nepal); coded
  `province` (7) / `district` (77) / `localLevel` (753) extensions paired with
  `state` / `district` / `city` from `NepalAdministrativeLocation`; invariant `np-addr-1`
  forbids these three extensions unless `country = "NP"`; optional `geolocation`.
- Optional `NPCoreCasteEthnicity` (`NepalCasteEthnicityVS`, broad groupings): sensitive
  special-category data — collect only with lawful basis, self-identified, restricted
  access + audit, never required for conformance.
- **Calendar:** all FHIR dates/times SHALL be Gregorian (AD). Capture in Bikram Sambat is
  converted before exchange; original BS preserved only when genuinely captured via
  `http://fhir.digitalhealth.gov.np/core/StructureDefinition/np-core-bikram-sambat-date`
  (`valueString`, precision-matched `YYYY`/`YYYY-MM`/`YYYY-MM-DD`), on date/dateTime
  elements (not `instant`); on Encounter `period.start`/`period.end` attach to each dateTime
  individually, BS date corresponding to the Asia/Kathmandu local date. Never store BS
  years in Gregorian fields; UI shows BS and/or AD from the stored Gregorian value.
- Invariants: `np-pat-1` (each name has family or given, or Data Absent Reason, not both;
  single-name patients conformant), `np-prac-1`, `np-enc-1`, `np-addr-1`.

**Terminology bindings (use these, not our own)**

| Concept | Binding / code system |
|---|---|
| `Condition.code` | **required** `ICD11VS` — ICD-11 `http://id.who.int/icd/release/11/mms` (not ICD-10) |
| `Procedure.code` | **required** `NPCoreProcedureVS` — SNOMED CT descendants of `71388002` |
| `NPCoreReferralRequest` | `code` fixed SNOMED `3457005`; `performer` = `NPCoreHealthFacility` |
| `Immunization.vaccineCode` | **extensible** `NPCoreVaccineVS` — SNOMED CT descendants of `787859002` (EPI vaccines) |
| `NPCoreLabReport` | `category` lab slice fixed `LAB`; `code` extensible LOINC `report-codes` (e.g. `11502-2`, panel `58410-2`); `result` refs LabResult/LabPanel Observations; `subject`/`encounter`/`issued`/`performer` mandatory |
| `NPCoreRadiologyReport` | `category` rad slice fixed `RAD`; `code` LOINC (e.g. `36643-5`, `24627-2`, fallback `18748-4`); `imagingStudy`, `resultsInterpreter`, `conclusion`, `presentedForm` |
| Vital signs | `NPCoreVitalSignsPanel` fixes LOINC `85353-1` and `hasMember` 1..*; specific BP/weight/height/HR/SpO2/temperature profiles; `NPCoreBodyHeightObservation` fixes `8302-2` (cm or `[in_i]`), `NPCoreHeartRateObservation` fixes `8867-4` (`/min`) |
| Medications | `NepalDrugVS` preferred binding (`http://fhir.digitalhealth.gov.np/core/CodeSystem/nepal-drug`, interim DDA placeholder — authoritative national coding out of scope in v1.0.0); other systems (e.g. SNOMED) allowed where no suitable concept; `MedicationRequest.medicationReference` restricted to `NPCoreMedication` |
| Nepal-local CodeSystems | FacilityAuthority, FacilityAuthorityLevel, FacilityOwnership, HealthFacilityType, NepalAdministrativeLocation, NepalCasteEthnicity, NepalDrug, NPCoreIdentifierTypeCS; ValueSets listed on the IG terminology page incl. ClinicalDocumentTypeVS, ICD11VS, NPCoreProcedureVS, NPCoreVaccineVS, NepalDrugVS |
| Legacy local codes | `urn:clinical-curator:imaging` / ambulance service codes are replaced or mapped via `ConceptMap` to NP Core/SNOMED bindings during Phase 6; never emitted where NP Core requires a binding |

```text
                    ┌─────────────── Expo app (PHR · EMR · Ops) ───────────────┐
                    │  PHR (native + PWA)   EMR (web PWA, tablet)   Ops (web) │
                    └───────────────┬──────────────────────────────┬────────────┘
                                    │ OAuth2 / SMART tokens        │ Ops API
                          ┌─────────▼──────────┐        ┌──────────▼───────────┐
                          │  services/platform │◄──────►│  platform DB         │
                          │  gateway · tenancy │        │  (no PHI)            │
                          │  interop · devices │        └──────────────────────┘
                          │  directory · sync  │        ┌──────────────────────┐
                          │  worker (BullMQ)   │◄──────►│  Valkey (queues/cache)│
                          └───┬────────────┬───┘        └──────────────────────┘
              tenant FHIR API │            │ outbound connectors (FHIR/SMART,
                              ▼            ▼ HL7v2 MLLP, C-CDA, CSV, DICOMweb, devices)
              ┌────────────────────────┐   ┌──────────────────────────────────────┐
              │ Medplum Project        │   │ External vendor EHR / lab / device   │
              │ (one per organization) │   │ cloud (any FHIR-capable or adapter)  │
              │ FHIR R4 · AccessPolicy │   └──────────────────────────────────────┘
              │ Bots · Subscriptions   │
              └────────────────────────┘
              ┌────────────────────────┐
              │ PHR Medplum Project    │  own-compartment patient data, links,
              │ (per region)           │  device observations, imported mirrors
              └────────────────────────┘
```

### 11.3 Tenancy, identity and provisioning

- **Tenant resolution:** `{slug}.clinicalcurator.app` / custom domain or `/t/{slug}` →
  gateway looks up `tenant` in platform DB → project id + region + feature flags. Unknown
  host/tenant is rejected before touching Medplum. The demo stack runs as tenant `demo`.
- **Legal org vs facility:** one tenant = one legal care organization. Inside its Medplum
  project: `Organization` (health system) → `Organization`/`OrganizationAffiliation`
  (facilities) → `Location` (buildings/wards/rooms) and `HealthcareService` (services,
  booking flags, emergency capability). Multi-facility staff use `PractitionerRole` per
  facility; access is still narrowed by the gateway to care-team/consent.
- **PHR identity:** one login against the PHR project. “Connect hospital” links a patient
  to a tenant (OAuth consent) or external vendor (SMART patient access). No PHI is copied
  into the platform DB; connector links store only opaque references + encrypted tokens.
- **Platform DB tables (no PHI):** `tenant`, `tenant_domain`, `tenant_client`,
  `tenant_feature`, `connection` (type/endpoint/credential_ref/mapping/cursor/status),
  `phr_link` (patient ref ↔ source, scopes, grant ref, sync cursor), `device_enrollment`,
  `directory_index` (public facility/service/geo data synced from FHIR),
  `job_run`/`dlq`, `oauth_client` (SMART apps), `audit_index` (references only, not PHI).
- **Provisioning:** `pnpm --filter platform provision-tenant` (and an Ops UI wizard) is
  idempotent: create Project + features → AccessPolicies → ClientApplications (web/mobile/
  backend) → terminology/conformance profiles → tenant admin invite → default facility →
  webhooks/connectors → seed demo data only when requested. Re-running never duplicates.
  Deactivation suspends client apps; deletion follows retention/legal-hold policy.
- **Isolation tests (CI gate):** token from tenant A must receive 403/404 for every read,
  search, history and `$export` against tenant B; PHR patient token must never read another
  patient's compartment; platform DB must contain no clinical resource content.

### 11.4 Interoperability engine — connect any vendor

`services/platform/interop` is a connector host: config in platform DB, secrets encrypted
(envelope/AES-GCM via `SECRETS_KEY` or Docker secret), per-connection BullMQ schedules,
idempotency keys, retry/backoff, dead-letter queue with replay in Ops.

| Connector | Direction | Standard / transport | Mapping to FHIR |
|---|---|---|---|
| **FHIR R4 patient access (PHR)** | pull/push | SMART App Launch (`/.well-known/smart-configuration`, OAuth2 auth code + PKCE, `offline_access`), `Patient/$everything` and/or per-resource search with `_lastUpdated` / `_since`; webhook `Subscription` if offered | Mirror resources into PHR project: subject = PHR Patient, keep source `identifier`, `Provenance` (agent = source org, activity = import), `meta.tag` = source; dedup by source id/hash |
| **FHIR R4 backend services** | both | OAuth2 client credentials / SMART backend services; system/group scopes | Direct FHIR transaction; provider drives sync from tenant |
| **Bulk Data** | both | `$export` (system/group/patient) → NDJSON → async job | Import/export through worker; PHI stays inside region |
| **HL7 v2 MLLP** | both | ADT^A01/A04/A08, SIU^S12–S26, ORM^O01, ORU^R01, MDM^T02; ACK/NAK, retries | ADT → Patient/Encounter/Location/Organization; SIU → Appointment/Slot/Schedule; ORM → ServiceRequest; ORU → DiagnosticReport/Observation/Specimen; MDM → DocumentReference/Binary |
| **C-CDA** | both | XML documents (CDA R2) | Patient/Condition/Medication*/AllergyIntolerance/Immunization/Observation/Procedure/DocumentReference |
| **CSV / PDF lab & records** | inbound | Admin upload + parser; optional OCR/AI extraction | Rows → Observation/DiagnosticReport; PDF → Binary + DocumentReference; AI outputs are drafts with human confirmation |
| **DICOMweb / image links** | links | `ImagingStudy` + `DocumentReference` with endpoint URLs; not a PACS replacement | Store studies/references, no pixel storage unless needed |
| **Outbound FHIR / webhooks** | both | Tenant FHIR API via gateway, `Subscription` rest-hook with HMAC signing, IPS `Composition`/`$document` | External apps/vendors subscribe to changes; delivery logs in Ops |
| **Terminology** | both | `$lookup`, `$expand`, `$translate`, `$validate-code` against configured tx server + NP Core ValueSets/CodeSystems (ICD-11, SNOMED CT, LOINC, Nepal Drug, Nepal-local systems) | UI pickers and ingestion validation; vendor/legacy codes (RxNorm/CVX/local) mapped via `ConceptMap` to NP Core-bound concepts; source codes kept in `coding` only where binding strength permits |

**NP Core gate on every connector:** imported or exported clinical resources SHALL validate
against the NP Core StructureDefinitions (with `meta.profile` set); required bindings that
cannot be translated are quarantined with an `OperationOutcome`/DLQ entry, never written as
`NPCore*`-profiled resources. Identifiers are normalized to the NP Core NamingSystem URIs
(health ID mandatory for `NPCorePatient` exchange; NHFR code for facilities; council/NHWR
for practitioners; encounter identifier under the facility NHFR namespace). Dates captured
in Bikram Sambat are converted to Gregorian with the `np-core-bikram-sambat-date` extension.

**PHR “Connect your hospital” flow:** search organization → discovery → redirect login →
consent scopes → pick patient → backfill sync → review imported records (source badges,
conflicts highlighted) → incremental sync → unlink/revoke. If a vendor does not expose any
standard API, fall back to C-CDA/PDF upload or a configured HL7 feed — there is no magic
connector; Ops publishes the compatibility matrix and “request a connector” flow.

**Connector acceptance:** a simulated external vendor FHIR server (HAPI test container or
mock in Docker) plus HL7v2/C-CDA fixtures run in CI; every connector must prove idempotent
re-sync, cursor resume, dead-letter replay and tenant isolation.

### 11.5 Device vitals & personal health data

| Source | Capture | Notes |
|---|---|---|
| Smartphone | Manual vitals, HealthKit (iOS), Health Connect (Android) | Native modules via Expo config plugins; dev build/EAS required |
| Wearables | Watches via HealthKit/Health Connect | Steps, HR, SpO2, sleep, ECG where exposed; map only validated metrics |
| Medical equipment | BLE GATT profiles (BP `0x1810`, HR `0x180D`, thermometer `0x1809`, pulse oximeter `0x1822`, glucose `0x1808`, weight scale `0x181D`), IEEE 11073 where applicable | Device pairing + enrollment screen; raw payloads never leave device unnormalized |
| Vendor device clouds | Connection adapter (FHIR/device API) | Through interop framework; per-vendor mapping |
| Labs/records | Imported `Observation`/`DiagnosticReport` | Read-only mirrors with provenance |

**Canonical mapping (NP Core profiles + LOINC/UCUM):** each reading is written to its NP
Core profile with the profile canonical in `meta.profile` — BP `NPCoreBloodPressureObservation`,
heart rate `NPCoreHeartRateObservation` (LOINC `8867-4`, `/min`), SpO2
`NPCoreOxygenSaturationObservation`, temperature `NPCoreBodyTemperatureObservation`, weight
`NPCoreBodyWeightObservation`, height `NPCoreBodyHeightObservation` (LOINC `8302-2`, cm or
`[in_i]`), grouped by `NPCoreVitalSignsPanel` (LOINC `85353-1`, `hasMember` 1..*; vital
signs NP Core does not yet profile, e.g. respiratory rate/BMI, use base FHIR vital-signs
profiles as the IG allows). Blood glucose and other lab analytes use
`NPCoreLabResultObservation`/`NPCoreLabPanelObservation` inside `NPCoreLabReport`, not vital
signs. Device metadata uses `NPCoreDevice` (patient/owner/location constrained); every
reading carries `status=final`, category per profile, `subject=NPCorePatient`,
`effectiveDateTime` with Asia/Kathmandu offset, `valueQuantity` in UCUM, `device` reference,
`performer=[Patient, Device]`, `identifier` (device id + reading timestamp) for idempotent
conditional create, and `Provenance`. Panels use `component`/`hasMember`, never invented
flat codes; NP Core constraints override any base-profile defaults. Range sanity checks +
unit normalization happen server-side; anomalies flagged for review, not silently dropped.
The NP Core StructureDefinitions are the source of truth for fixed codes/cardinalities —
verify against the imported package, do not hard-code from memory.

**Ingest pipeline:** device/app → `POST /devices/ingest` (device enrollment token, per-device
scopes) → validate → dedup → store in PHR project → queue share push for active consents →
return per-entry `OperationOutcome`. Offline: `expo-sqlite` outbox with retry/backoff and
`If-Match` conflict rules. Sharing: per-category/per-observation `Consent` grant to a
practitioner/tenant; EMR shows device badge + provenance; revocation enforced by gateway.

### 11.6 Scheduling, emergency, labs, telemedicine

- **Scheduling/booking:** `HealthcareService` + `PractitionerRole` + `Schedule` + `Slot` +
  `Appointment`/`AppointmentResponse`, atomic booking via `book-slot`-style transaction
  (If-Match) in each tenant. Gateway/directory aggregates **public bookable services across
  connected tenants** and external FHIR scheduling endpoints; PHR searches by specialty/
  location/date/telehealth, books, pays via existing Khalti/eSewa bots (PaymentNotice/
  PaymentReconciliation), reschedules (book new + cancel old), waitlist (`Communication`),
  reminders and cancellation notices via `Communication` + `notify` bot. External vendors
  that support FHIR scheduling use their `Slot`/`Appointment`; others get a deep link and
  are marked "call to book".
- **Emergency:** offline emergency card (health ID, allergies, meds, conditions, contacts)
  + one-tap SOS with location → `NPCoreServiceRequest`/`NPCoreProcedure` with SNOMED codes
  from `NPCoreProcedureVS` (legacy local service codes mapped via `ConceptMap`) /
  `CommunicationRequest` → `Task` to dispatch console; nearest facilities from
  `directory_index` (`NPCoreHealthFacility`/`NPCoreLocation`/`NPCoreHealthcareService`
  synced, geo via `Location.position`/geolocation extension); live status via
  `Subscription`. ER pre-arrival summary = IPS `Composition`/`$document` using NP Core
  profiles. Break-glass: ER clinician requests time-boxed access with reason → gateway
  grants scoped read, writes `AuditEvent`, notifies patient/facility admin, auto-expires.
- **Labs/diagnostics loop:** order (`NPCoreServiceRequest`) → outbound ORM/FHIR → specimen/
  report inbound (ORU/FHIR) → `NPCoreSpecimen` + `NPCoreLabReport` (category `lab`)
  referencing `NPCoreLabResultObservation`/`NPCoreLabPanelObservation`, or
  `NPCoreRadiologyReport` (category `rad`, `ImagingStudy` link) → clinician review/release
  → PHR receives via link/import. PDF upload → `NPCoreClinicalDocumentReference` +
  `Binary`, optional extraction draft with confirmation. Imaging → `ImagingStudy`
  links/DICOMweb.
- **Telemedicine:** `Encounter.class=VR`; scheduling already supports virtual slots; add
  external video provider (LiveKit/Jitsi/Daily) behind a `VirtualVisit` interface with
  room tokens issued server-side; no PHI in URLs.

### 11.7 EMR feature completion (clinics & hospitals)

| Module | FHIR resources (NP Core profiles) | Scope |
|---|---|---|
| Registration & MPI | `NPCorePatient`, `NPCoreRelatedPerson`, `NPCoreHealthFacility`, `Coverage`, `Consent` | Search/dedupe (`Patient/$match`), mandatory Nepal Health ID + national ID/insurance/passport/SSF identifiers, family/caregiver proxy, facility NHFR code, verification |
| Appointments & queue | Schedule, Slot, Appointment, AppointmentResponse, `Communication` | OPD/IPD/telehealth scheduling, check-in queue, waitlist, no-shows, calendar view |
| Clinical chart & notes | `NPCoreEncounter`, `Composition`, `NPCoreClinicalDocumentReference`, `Provenance`, `NPCoreCondition` (ICD-11), `NPCoreObservation`, `NPCoreAllergyIntolerance`, `NPCoreImmunization`, `NPCoreProcedure` (SNOMED), FamilyMemberHistory, `NPCoreMedicationStatement` | Problem list, history, SOAP with evidence links, sign/lock + addendum, versioning, attachments, encounter identifier under facility NHFR namespace |
| CPOE & orders | `NPCoreServiceRequest`, `NPCoreReferralRequest` (SNOMED `3457005`), `NPCoreMedicationRequest`, `NPCoreMedicationDispense`, ServiceRequest | Labs, imaging, meds, referrals, bundles/sets, order sets, cancellation, results inbox |
| Pharmacy / MAR | `NPCoreMedicationRequest`, `NPCoreMedicationDispense`, `NPCoreMedicationAdministration`, `NPCoreMedication`, `NPCoreMedicationStatement` | Dispense, stock link, administration record, interactions/allergy checks (labelled heuristics), Nepal Drug preferred + ConceptMap |
| ADT / inpatient | `NPCoreEncounter`, `NPCoreLocation`, CareTeam, Task | Admission/transfer/discharge, ward/bed board, handover, nursing tasks, length of stay |
| Emergency | `NPCoreEncounter`, `NPCoreServiceRequest`, `NPCoreProcedure`, Task, `NPCoreLocation`, `NPCoreHealthFacility`, Composition | Triage, ED board, ambulance dispatch, pre-arrival summary, break-glass |
| Billing & insurance | Coverage, Claim, ClaimResponse, PaymentNotice, PaymentReconciliation, Invoice | Claims/insurance (Nepal HIB/local insurers), self-pay, payments, receipts; HIB identifier on Patient |
| Labs & radiology | `NPCoreServiceRequest`, `NPCoreSpecimen`, `NPCoreLabReport`, `NPCoreLabResultObservation`, `NPCoreLabPanelObservation`, `NPCoreRadiologyReport`, `NPCoreObservation`, `ImagingStudy`, `NPCoreClinicalDocumentReference` | Order → results worklists, release gating, external lab connectors, LOINC reports |
| Programs & public health | `NPCoreCarePlan`-compatible CarePlan, Goal, `NPCoreObservation`, `NPCoreImmunization`, Questionnaire/QuestionnaireResponse | NCD tracking, EPI/MCH schedules (SNOMED vaccine VS), screening programs, reports |
| Analytics & ops | MeasureReport, AuditEvent, Task, Communication | Dashboards, audit, verification queues, operational reports (no PHI in platform DB) |

Nepal specifics (NP Core): mandatory Health ID (`NPCorePatient`); NHFR code on every
`NPCoreHealthFacility`; all six practitioner registries (NHWR, NMC, NNC, NAMC, NHPC, NPC)
with `np-prac-1`; federal address extensions (`NepalProvinceVS` 7 / `NepalDistrictVS` 77 /
`NepalLocalLevelVS` 753, country `NP`); optional sensitive caste/ethnicity extension with
lawful-basis controls; `BikramSambatDate` extension with Gregorian values of record;
ICD-11 conditions, SNOMED procedures/referrals/vaccines, LOINC labs/observations, Nepal Drug
interim medication coding; Nepali/English UI, AD/BS display, low-bandwidth/offline-first
states, SMS/IVR fallback.

### 11.8 Security, consent, compliance

- **Authn:** Medplum OAuth2/SMART per tenant; short-lived access tokens + refresh; MFA/
  passkeys for staff; PHR device/session management; optional Keycloak federation for
  hospital SSO.
- **Authz layers:** (1) Medplum AccessPolicy baseline (compartment/role), (2) gateway ABAC:
  care-team membership, active `Consent` (purpose/period/categories/actors), `RelatedPerson`
  proxy, SMART scopes, tenant + facility scoping, break-glass grants, (3) bot service
  identity least privilege. Practitioner is **not** project-wide; unscoped searches are
  rewritten/denied unless the actor has a relationship. Denials are `403`/`404`
  `OperationOutcome` without leaking existence.
- **Audit:** gateway and bots write `AuditEvent` (who/what/when/where/purpose/outcome,
  entity references); break-glass and consent changes raise alerts (`Communication`/
  notification) and appear in Ops audit search. Never log PHI or tokens.
- **NP Core safeguards:** special-category data — optional `NPCoreCasteEthnicity` only
  with a lawful basis, self-identified capture, field-level access control and audit;
  strict Health ID/managed identifiers and facility namespacing; Gregorian dates of record
  with validated BS conversion; all exchanged resources validated against the official
  NP Core package; expose `CapabilityStatement` conformance honestly (only claim profiles
  actually supported).
- **Data protection:** TLS everywhere, disk encryption, secrets manager/env+encrypted
  credential store, tenant-scoped service accounts, least-privilege DB roles, rate limits,
  request size caps, CORS allowlist, dependency/security scanning, backups + tested restore,
  retention/legal hold, documented DPIA and Nepal Privacy Act 2075 alignment. Security
  review + penetration test gate before pilot.

### 11.9 App surfaces, navigation and design

| Surface | Stack / build | Primary devices | Layout | Phase |
|---|---|---|---|---|
| PHR | Expo universal; iOS/Android native + web PWA | Phone first, web secondary | Bottom tabs: Home, Records, Connect, Services, Emergency; blue consumer bento, large type, offline cards | 9–11 |
| EMR | Same Expo app, web export primarily + tablet | Desktop browser, tablet | Dense sidebar workspace: Worklist, Schedule, Patients, Encounters, Orders, Results, Inbox; patient context bar; keyboard shortcuts; print/report | 10–13 |
| Ops | Same Expo app, web export | Desktop | Dark sidebar: Overview, Tenants, Users, Verification, Facilities, Interop, Devices, Audit, Analytics, Conformance | 7–9 |
| Dispatch / ER board | EMR/Ops route (tablet/web) | Tablet + desktop | Live `Task`/`ServiceRequest`/`Location` board, subscriptions | 11 |
| Kiosk / check-in | Web route (later) | Tablet | Patient check-in / queue ticket | 13 |

- **No separate desktop app**; installable PWA covers desktops. PHR is the only build that
  requires native device permissions (HealthKit/Health Connect/BLE/notifications/background
  sync); EMR/Ops can ship as web first, tablet build only if offline ward use requires it.
- **Route structure now:** split `src/app/(app)` into `(phr)`, `(emr)`, `(ops)` groups with
  role guard + shared `ui/`, `theme/`, `fhir/`. Keep the existing screens and move them in
  place; no big-bang rewrite.
- **Design changes:** update tokens to surface-scoped accent (`#004AC6` blue, slate
  neutrals, status colors kept semantic, dark-surface for AI/AI-draft only); EMR gets dense
  tables, sticky patient header, command palette, explicit dirty/signed states, confirm on
  irreversible clinical actions, no color-only status; PHR gets plain-language FHIR labels,
  source badges, progressive disclosure, one primary action per card. Accessibility:
  WCAG 2.2 AA, visible focus, 44px targets, screen-reader labels, reduced motion, i18n
  (`ne`/`en`) with ICU messages and date/BS display.

### 11.10 Target repo layout

```text
apps/clinical_app/          one Expo app: src/app/(phr|emr|ops), features, fhir, ui, theme
services/platform/          Fastify modular monolith (gateway, tenancy, interop, devices,
                            directory, emergency, sync) + worker command + Drizzle migrations
medplum/                    setup, bots, access-policies, seed, profiles/ (v2 conformance),
                            terminology/ (ValueSets, ConceptMaps, sample systems)
docker-compose.yml          postgres, valkey, medplum-server/app, platform, platform-worker,
                            setup, web, caddy; optional profiles: inferno, fake-vendor
```

### 11.11 Phases — checklist (v2)

Legend: ⬜ todo · 🟡 partial · ✅ done. Every phase ends with `make check`, stack rebuild,
feature demo at 390px/1280px, README tick, commit.

#### Phase 6 — NP Core IG v1.0.0 conformance & terminology (before platform split)
- ✅ T6.1 Import the official **NP Core IG v1.0.0** package (`np.core#1.0.0`, R4; plus
  dependencies `hl7.fhir.uv.extensions.r4`, `hl7.terminology.r4`) into
  `medplum/profiles/np-core/` — no hand-authored copies. Load StructureDefinitions,
  extensions, NamingSystems, CodeSystems, ValueSets and CapabilityStatements in setup;
  pin the package version. (Setup normalizes slice patterns in memory for Medplum's
  validator and imports 55 SDs, 9 CSs, 15 VSs, 13 NamingSystems, 3 CapabilityStatements;
  verified live with `make reset`.)
- 🟡 T6.2 Actor & validation conformance: official StructureDefinitions are loaded and
  Medplum validates NP Core-profiled resources on write; seeds (151 resources/108 profile
  claims) validated live. Remaining: publish tenant CapabilityStatements that `instantiates`
  NP Core actor CS + `supportedProfile`; ensure all app write paths carry `meta.profile`.
- 🟡 T6.3 Terminology: NP Core local CodeSystems/ValueSets loaded; seeds and forms use
  ICD-11 `Condition.code`, SNOMED procedures/vaccines, LOINC labs/reports, and Nepal Drug
  for metformin/amlodipine/salbutamol; imaging orders moved to SNOMED. Remaining:
  ConceptMaps for ambulance/local code, SNOMED/LOINC licensing record, `$expand`/
  `$validate-code` pickers.
- 🟡 T6.4 Identifiers, extensions & dates: Patient Health ID 1..1, council identifiers
  (NMC/NNC/NAMC/NHPC/NPC/NHWR selector), NHFR facility identifier + 5 type slices,
  Encounter NHFR-namespaced identifier, address country `NP` in seeds and forms.
  Remaining: coded province/district/localLevel address pickers, BS date extension +
  converter tests, optional caste/ethnicity safeguards UI.
- 🟡 T6.5 Conformance report: offline seed checker (`np-core-check.ts`), live Medplum
  validation, setup-written `/config/np-core-conformance.json`, platform
  `/api/conformance`, and Ops **NP Core conformance** dashboard implemented (verified live
  200 JSON report); remaining: HL7 FHIR validator fixture suite per profile/invariant,
  SMART metadata/$everything/$export automated checks.
- ⬜ T6.6 Fix known gaps: pagination defaults, `If-Match` verification, unverified
  subscriptions/bots list from §10a (mark verified or fix).

#### Phase 7 — Platform spine & multi-tenancy
- 🟡 T7.1 `services/platform` created: Fastify + Postgres modular service (`tenancy`,
  `gateway`, `devices`, `directory`, `emergency`, `interop connections` metadata) plus
  `platform-worker` using a Postgres job queue (not Valkey/BullMQ yet); Dockerfile,
  compose services, `/health` + `/platform/health`, unit tests (10 passing).
- 🟡 T7.2 Platform tables created: tenant/domain/connection/phr_link/
  device_enrollment/directory_entry/audit_index/job; no PHI. Remaining: tenant_client/
  feature/oauth_client tables, token/credential encryption.
- 🟡 T7.3 Tenant registry + `provision-tenant` CLI + idempotent demo tenant bootstrap
  from runtime config (projectId). Remaining: full per-tenant Medplum project
  provisioning (policies/clients/invite/facility) and per-domain runtime config.
- ✅ T7.4 Gateway tenant routing + Caddy: `/fhir/R4/*`, `/t/:slug/fhir/R4/*`, `/api/*`,
  `/devices/*`, `/t/*`, `/platform/*` plus Medplum auth/OAuth/storage proxy; directory
  sync verified with admin token (22 entries); device-enroll/enrollments/ingest validation
  + emergency SOS + gateway + admin-protected interop connections tested live; Ops
  Interop & connectors screen and PHR Connected devices screen added.
- 🟡 T7.5 App surfaces split and branded: PHR / EMR / Ops role shells with dedicated
  navigation, plus a module hub; new EMR screens: front-desk Queue, Results inbox with
  release-to-patient Communication, Ward & ADT admit/discharge, Emergency dispatch board;
  PHR Hospitals screen reads platform directory. Remaining: separate installable app
  packages/workspaces, tenant-branded login, Ops tenant switcher/create-tenant UI.
- 🟡 T7.6 Unit tests for device bundle validation + tenant helpers in `make check`;
  remaining: cross-tenant isolation CI suite, no-PHI-in-platform-DB/logs assertions,
  clean `make reset` verification automated in CI.

#### Phase 8 — Authorization gateway (consent, care team, break-glass)
- 🟡 T8.1 Gateway request pipeline: `/auth/me` login-details introspection, actor/profile
  + project-admin resolution, tenant routing, FHIR/standard `OperationOutcome` pass-through
  and `/auth/*`, `/oauth2/*`, `/storage/*` proxying; audit decisions in
  `platform_audit_index`. Remaining: SMART scope validation, facility checks, caching
  hardening.
- 🟡 T8.2 Care-team + Consent ABAC: pure decision engine computes accessible patient ids
  from Encounter/Appointment/CareTeam + active Consent; gateway records allow/deny in
  `audit` mode and, with `GATEWAY_POLICY_MODE=enforce`, denies out-of-scope Patient reads
  and filters Patient search bundles; break-glass via `X-Access-Purpose: emergency` +
  `X-Break-Glass-Reason`; 17 platform tests. Remaining: enforce for all patient-scoped
  resource types, RelatedPerson proxy, remove §10a-30 practitioner leak at Medplum
  AccessPolicy layer, live practitioner-mode E2E.
- 🟡 T8.3 Break-glass: emergency purpose + reason allows Patient read with audited
  `break-glass` outcome. Remaining: time-boxed grant, Medplum AuditEvent resource,
  patient/admin notification, expiry, Ops audit UI, E2E.
- 🟡 T8.4 Auth/OAuth/storage endpoints and FHIR API are exposed through the tenant-aware
  gateway/Caddy; app still uses direct Medplum URL by default (websocket subscriptions).
  Remaining: route app client through gateway once websocket/subscription proxy is added
  and verify all P1–P11/C1–C10/A1–A5 flows + SMART discovery.

#### Phase 9 — Interop engine & PHR external connections
- 🟡 T9.1 Connector framework: `platform_connection` + admin-protected connections API,
  Ops Interop & connectors screen, Postgres job queue + worker, PHR link table; remaining:
  credential encryption, cursor/idempotency, retry/DLQ/replay, metrics.
- 🟡 T9.2 Generic FHIR R4 connector: working vendor-agnostic `POST /api/interop/fhir/import`
  (caller-supplied one-time token, external `Patient/$everything`, 3MB bundle attachment as
  `DocumentReference`, PHR link + audit; verified live with 30 resources from Medplum itself).
  Discrete mapping now copies LOINC-compatible external Observations into NP Core vitals/lab
  profiles owned by the PHR patient (5/5 mapped live, source tag + import note; 4 mapping
  tests). Remaining: SMART discovery + OAuth2 auth code/PKCE/refresh flow, map
  Condition/Medication/Allergy/Immunization with ConceptMaps, dedup/Provenance, incremental
  sync, source badges.
- 🟡 T9.3 PHR Connect health records UX (`/connect`) implemented for token-based FHIR
  import with result counts and one-time token handling; remaining: OAuth popup callback,
  import review, incremental sync, unlink/revoke, simulated external FHIR test container,
  compatibility matrix.
- ⬜ T9.4 Inbound adapters: HL7v2 MLLP (ADT/SIU/ORM/ORU/MDM) + C-CDA + CSV/PDF upload with
  fixtures, ACK/NAK, DLQ; outbound webhooks + Bulk Data export.
- ⬜ T9.5 Terminology service proxy + pickers/validation in forms; ConceptMaps for external
  vendor codes.

#### Phase 10 — Devices & vitals
- ⬜ T10.1 Device enrollment + ingest endpoint/bot: auth, validation, LOINC/UCUM mapping,
  idempotent conditional create, `Provenance`, per-entry `OperationOutcome`, share push.
- ⬜ T10.2 PHR native capture: HealthKit + Health Connect + BLE profiles + manual entry;
  permissions/background sync; `expo-sqlite` outbox; dev build/EAS profile.
- ⬜ T10.3 PHR Devices UI: sources, last sync, permissions, sync errors, revoke; EMR chart
  device badge + provenance; sharing consent per category; sync reliability tests.
- ⬜ T10.4 Vendor device-cloud connector (one reference device) through interop framework.

#### Phase 11 — Emergency & network scheduling
- ⬜ T11.1 Directory read-model sync (Organization/Location/HealthcareService) + geo
  search; PHR nearby care/ER/ambulance UI.
- ⬜ T11.2 Emergency card offline + SOS → ServiceRequest/Task → EMR/Ops dispatch board
  with live Subscription updates; ER pre-arrival IPS summary; break-glass handoff.
- ⬜ T11.3 Cross-tenant public scheduling search + booking orchestrator (idempotency,
  payment via existing bots, reschedule, waitlist, reminders); external FHIR scheduling
  connectors; telemedicine provider interface.

#### Phase 12 — Labs, diagnostics & documents
- ⬜ T12.1 Order→result loop with external lab connector (ORM/ORU fixtures), release
  gating, results inbox, critical-result notifications.
- ⬜ T12.2 PHR lab import/upload: FHIR mirror, PDF `DocumentReference`+`Binary`, optional
  OCR draft with confirmation, trend charts.
- ⬜ T12.3 ImagingStudy/DICOMweb links + document sharing; IPS export (`Composition`/
  `$document` or documented equivalent).

#### Phase 13 — EMR completion for clinics & hospitals
- 🟡 T13.1 Registration/MPI: NP Core Patient creation requires Health ID + country NP, admin
  patient list, chart tabs; remaining `Patient/$match` dedupe + caregiver proxy UI.
- 🟡 T13.2 OPD queue/check-in + Ward & ADT board (admit inpatient/emergency, location
  assignment, discharge) implemented; remaining bed inventory, transfers, handover tasks.
- 🟡 T13.3 CPOE lab/imaging/prescription + MedicationDispense flow, Results inbox with
  release-to-patient Communication, Pharmacy & MAR screen (dispense + administration),
  patient chart actions for vitals/ICD-11 problem/immunization implemented; remaining
  order sets, results detail view, full MAR scheduling.
- 🟡 T13.4 Billing & insurance screen (coverage list, claim creation in NPR, claims list)
  implemented; NCD program exists; remaining payments UI wiring, immunization program
  reports, full analytics.
- 🟡 T13.5 Role-split PHR/EMR/Ops/Practitioner surfaces with branded navigation + module
  hub; multi-app builds from the shared codebase via `app.config.ts` + `eas.json` profiles
  (`phr`, `emr`, `practitioner`, `ops` with distinct name/slug/scheme and role gating;
  `EXPO_PUBLIC_APP_SURFACE` supported by Docker build arg, default `all`). Verified Expo
  config output for PHR/EMR variants. Remaining: workspace package extraction, dense
  desktop designs, keyboard shortcuts/command palette, accessibility audit, i18n.

#### Phase 14 — Production launch
- ⬜ T14.1 Production compose/Caddy TLS, no exposed DB/Redis, resource limits, backup +
  tested restore, monitoring/alerting/healthchecks, log redaction audit.
- ⬜ T14.2 Security review + penetration test, AccessPolicy/gateway matrix, secrets
  rotation, rate limits, DPIA/retention docs; Inferno/conformance report published.
- ⬜ T14.3 Optional SSO module (Keycloak federation) and pilot deployment runbook;
  EAS store builds (PHR) + PWA deploy; user guides for patient/practitioner/admin;
  final clean rebuild + full demo script.

### 11.12 Risks and resolved defaults

| Risk | Default decision |
|---|---|
| Vendor exposes no FHIR API | C-CDA/PDF upload or configured HL7v2 feed; publish compatibility matrix; never fake integration |
| Consent/ABAC not expressible in Medplum AccessPolicy | Gateway is mandatory enforcement point; Medplum policy stays baseline; test matrix in CI |
| HL7v2 version/segment variability | Per-connection mapping profiles + fixtures; quarantine to DLQ, never partial writes silently |
| NP Core IG version updates | Pin `np.core#1.0.0`, import official packages, re-run validator on upgrade; custom profiles only layer on top of NP Core |
| Health ID unavailable at registration | Keep local draft without `meta.profile`; emergency registration queues Health ID lookup/assignment; never invent identifier values |
| SNOMED/ICD-11/LOINC licensing | NP Core requires ICD-11 on conditions, SNOMED CT on procedures/vaccines, LOINC on labs; confirm MoHFS/Nepal licenses in Phase 6, cache terminology, use `ConceptMap` only where binding permits |
| Nepal Drug placeholder | DDA authoritative code system pending; bind `NepalDrugVS` (preferred), keep source drug codes for migration via ConceptMap |
| Caste/ethnicity sensitivity | Optional extension only with lawful basis, self-identified, restricted role access + audit; never required for conformance |
| Bikram Sambat conversion errors | Gregorian value of record + deterministic BS↔AD converter tests; preserve BS only when genuinely captured and precision-matched; validate Asia/Kathmandu dates |
| HealthKit/Health Connect background limits | Foreground sync + periodic background where OS allows; explicit "last synced" UI; manual sync button |
| Device spoofing/duplicate readings | Enrollment tokens, per-device scopes, server validation, idempotency identifiers, audit |
| Break-glass abuse | Mandatory reason, time-box, audit, alerts, review queue; report in Ops |
| Multi-tenant complexity | Project boundary + gateway tests; provision via one idempotent command; no manual project edits |
| PHI leakage | No PHI in platform DB/queues/logs; log redaction tests; regional deployment |
| Legacy data migration | Per-tenant import adapters (FHIR/CSV/HL7/C-CDA) into project with `Provenance`; dry-run + reconciliation reports |

---

## 12. References
- Medplum docs: https://www.medplum.com/docs — full stack in Docker:
  https://www.medplum.com/docs/self-hosting/running-full-medplum-stack-in-docker —
  VM context Bots: https://www.medplum.com/docs/bots/vm-context-bots
- Expo + Medplum: https://www.npmjs.com/package/@medplum/expo-polyfills ,
  https://github.com/medplum/medplum-react-native-example
- FHIR R4: https://hl7.org/fhir/R4/
- Expo SDK 58: https://docs.expo.dev/versions/v58.0.0/
- SMART App Launch: https://hl7.org/fhir/smart-app-launch/
- FHIR Bulk Data Access: https://hl7.org/fhir/uv/bulkdata/
- HL7 v2 to FHIR: https://hl7.org/fhir/uv/v2mappings/
- C-CDA: https://www.hl7.org/implement/standards/product_brief.cfm?product_id=492
- International Patient Summary (IPS): https://hl7.org/fhir/uv/ips/
- HealthKit: https://developer.apple.com/documentation/healthkit
- Android Health Connect: https://developer.android.com/health-and-fitness/guides/health-connect
- **Nepal Core FHIR IG v1.0.0 (MoHFS):** https://fhir.digitalhealth.gov.np/core/en/ —
  profiles, conformance, actors & obligations, terminology, identifiers, artifacts:
  https://fhir.digitalhealth.gov.np/core/en/profiles.html ,
  https://fhir.digitalhealth.gov.np/core/en/conformance.html ,
  https://fhir.digitalhealth.gov.np/core/en/actors-and-obligations.html ,
  https://fhir.digitalhealth.gov.np/core/en/terminology.html ,
  https://fhir.digitalhealth.gov.np/core/en/identifiers.html ,
  https://fhir.digitalhealth.gov.np/core/en/artifacts.html ; package `np.core#1.0.0`
  (R4/R4B) on Simplifier: https://simplifier.net/packages/np.core/1.0.0
