# Clinical Curator — the one file

FHIR R4 (4.0.1) EMR + personal health record for Nepal. One Expo app (patient +
practitioner, iOS/Android/web), an admin console, and a self-hosted **Medplum**
FHIR server. **This file is the only plan, spec and instruction set.** If code and
this file disagree, fix one of them in the same change.

> **Status (2026-12-13):** Phase 0 done (Expo app: login, shell, Patient Home on mock
> FHIR data). Phase 1 (Medplum) not started. Serverpod server + Flutter admin are
> legacy and will be deleted in Phase 5.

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
  medplum.config.json     server config (DB, Redis, base URLs, vmcontext bots)
  setup/                  TS one-shot job (Dockerfile): wait for server → create Project,
                          ClientApplication, users, AccessPolicies, deploy Bots, load seed.
                          Idempotent (safe to re-run).
  bots/                   one folder per Bot (TypeScript)
  access-policies/        AccessPolicy JSON per role
  seed/                   FHIR transaction Bundles (demo data)
  profiles/               Nepal StructureDefinitions / ValueSets
```
Legacy, deleted in Phase 5: `clinical_curator_server/`, `clinical_curator_client/`,
`apps/admin/` (Flutter), `packages/*` (Dart), `Makefile`, `melos.yaml`, `pubspec.*`,
old `docker-compose.yaml`.

## 4. Run it

```bash
cp .env.example .env            # first time only
docker compose up -d --build    # whole system
docker compose logs -f setup    # wait for "setup complete"
```

| Service (container) | URL | What |
|---|---|---|
| `web` | http://localhost:8080 | Clinical Curator app (patient, practitioner, admin) |
| `medplum-server` | http://localhost:8103 | FHIR R4 API `/fhir/R4`, OAuth |
| `medplum-app` | http://localhost:3000 | Medplum's built-in admin console |
| `postgres` | localhost:5432 | database (volume `clinical-curator_pg`) |
| `redis` | localhost:6379 | cache / job queue |
| `setup` | — | one-shot provisioning, exits 0 |

Reset everything: `docker compose down -v && docker compose up -d --build`.

Developing the app with hot reload (backend still in Docker):
`cd apps/clinical_app && npm install && npx expo start` (w = web, QR = phone). Never set
`CI=1` (disables reload); use `--clear` if the bundle looks stale.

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
   in R4). Never invent resource fields; use `fhir/r4` types (`@types/fhir`).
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
`SectionHeader`, `IconCircle`, `Avatar`, `EmptyState`, `ResponsiveRow`. Shell
(`src/ui/app-shell.tsx`): ≥768 logo · centred pill nav · actions; <768 top bar + bottom tabs.

## 7. Data access pattern (pseudo code)

```ts
// src/fhir/client.ts — one client for the whole app
import '@medplum/expo-polyfills';                       // polyfillMedplumWebAPIs({ location: false }) with Expo Router
const medplum = new MedplumClient({ baseUrl: ENV.MEDPLUM_URL, storage: new ExpoClientStorage() });

// sign in (PKCE / password grant per Phase 1 spike result)
await medplum.signInWithRedirect() | medplum.startLogin({ email, password }) → processCode(code)
const profile = medplum.getProfile();                   // Patient | Practitioner → role

// read
const appts = await medplum.searchResources('Appointment', {
  patient: `Patient/${profile.id}`, date: `ge${today}`, _sort: 'date',
});
// write (optimistic concurrency)
await medplum.updateResource({ ...appt, status: 'cancelled' });   // sends If-Match: W/"versionId"
// live updates
useSubscription('Appointment?patient=Patient/123', () => refetch());
```
Hooks per feature: `usePatientHome()`, `useAppointments(filter)`, … each returns
`{ data, loading, error, refetch }`. Mock store (`src/fhir/mock-data.ts`) implements
the same hook signatures until Phase 1 lands, then is deleted.

## 8. Features (spec + pseudo code)

Legend: ✅ done · 🟡 partial · ⬜ todo. Each row is one deliverable feature.

### 8.1 Patient app

| # | Feature | FHIR | Status |
|---|---|---|---|
| P0 | Sign in / sign out / session restore | Patient (profile) | ✅ mock |
| P1 | Home: next Appointment, vitals, meds, allergies, quick actions | Appointment, Observation(vital-signs), MedicationRequest, AllergyIntolerance | ✅ mock |
| P2 | Appointments: Upcoming / Past / Cancelled, detail, cancel, reschedule | Appointment, Slot | ⬜ |
| P3 | Booking: search practitioner → pick Slot → confirm (type, reason) → success | PractitionerRole, Schedule, Slot, Appointment | ⬜ |
| P4 | Records: Condition, Encounter, DiagnosticReport + lab Observations, Immunization, CarePlan; PDF export | as listed, DocumentReference | ⬜ |
| P5 | Consent: grant/revoke practitioner access | Consent | ⬜ |
| P6 | Health ID card + QR share | Patient.identifier | ⬜ |
| P7 | Self-reported vitals | Observation (performer = Patient) | ⬜ |
| P8 | Services: hospitals, pharmacy orders, lab booking, insurance, ambulance | Organization, HealthcareService, MedicationRequest, ServiceRequest, Coverage, Claim, Task | ⬜ |
| P9 | Alerts & messages, refill request | Communication, CommunicationRequest | ⬜ |
| P10 | Telemedicine: honest "not available" until video provider | Encounter(class=VR) | ⬜ |
| P11 | Profile & settings (language, notifications) | Patient, user preferences | ⬜ |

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
| C1 | Overview: today's Appointments, notes awaiting signature (accent), time saved, encounters chart, AI daily summary (dark card) | Appointment, Encounter, Composition | ⬜ |
| C2 | Patients list (search/filter) + add Patient | Patient | ⬜ |
| C3 | Patient chart: Overview / Encounters / Vitals / Labs / Meds / Immunizations / Imaging | Observation, Encounter, MedicationRequest, Immunization, DiagnosticReport, ImagingStudy | ⬜ |
| C4 | Pre-visit brief: reason, history, meds, allergies, **conflict flags**, Ask-AI (labelled) | AllergyIntolerance × MedicationRequest | ⬜ |
| C5 | Live encounter: Ready → Recording → Review → Signed; consent marker; transcript | Encounter, Consent, Media | ⬜ |
| C6 | Review & sign SOAP with evidence; sign creates Provenance | Composition, Provenance | ⬜ |
| C7 | Orders: lab, prescription, dispense | ServiceRequest, MedicationRequest, MedicationDispense | ⬜ |
| C8 | Schedule: availability → Slots, week view | Schedule, Slot | ⬜ |
| C9 | NCD tracking | CarePlan, Goal, Observation | ⬜ |
| C10 | Registration + NMC verification request | Practitioner, PractitionerRole, Task, DocumentReference | ⬜ |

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
| A1 | Practitioner verification queue → approve/reject | Task, PractitionerRole.active | ⬜ |
| A2 | Facilities | Organization, Location, HealthcareService | ⬜ |
| A3 | Users & roles | ProjectMembership + AccessPolicy | ⬜ |
| A4 | Audit log (read-only) | AuditEvent | ⬜ |
| A5 | Analytics | Bot aggregates → MeasureReport | ⬜ |

### 8.4 Bots (server-side TypeScript)

| Bot | Trigger | Does |
|---|---|---|
| `book-slot` | `$execute` from app | Atomic Slot → Appointment (P3) |
| `on-appointment-change` | Subscription `Appointment` | Free/occupy Slot, notify (Communication + Expo push) |
| `generate-slots` | Subscription `Schedule` | Create Slots from availability |
| `payment-khalti` / `payment-esewa` | `$execute` + gateway webhook URL | Verify payment server-side → `PaymentNotice` |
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
- **Phase 1 — Platform in Docker**: root `docker-compose.yml` (project `clinical-curator`)
  with postgres, redis, medplum-server, medplum-app (from Medplum's official full-stack
  file; vmcontext Bots enabled — verify against current docs), `setup` job (Project,
  ClientApplication, users, AccessPolicies, Bots, seed Bundles), `web` (Expo export +
  Caddy). Expo sign-in through Medplum; Patient Home live. Native sign-in checked if a
  device/emulator exists, otherwise listed as not verified. If Medplum cannot work at
  all → switch to HAPI FHIR + Keycloak and update this file.
- **Phase 2 — Patient app** P2 → P11 (each live on Medplum, mock store deleted after P2).
- **Phase 3 — Practitioner app** C1 → C10.
- **Phase 4 — Admin console** A1 → A5.
- **Phase 5 — Cutover**: delete `clinical_curator_server/`, `clinical_curator_client/`,
  `apps/admin/`, `packages/`, Dart tooling, old `docker-compose.yaml`, `Makefile` (replace
  with a small Makefile wrapping `docker compose`); demo data lives only in `medplum/seed/`.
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
4. Phone sign-in flow: OAuth redirect (PKCE) vs email/password grant — decide in Phase 1.

## 11. References
- Medplum docs: https://www.medplum.com/docs — full stack in Docker:
  https://www.medplum.com/docs/self-hosting/running-full-medplum-stack-in-docker —
  VM context Bots: https://www.medplum.com/docs/bots/vm-context-bots
- Expo + Medplum: https://www.npmjs.com/package/@medplum/expo-polyfills ,
  https://github.com/medplum/medplum-react-native-example
- FHIR R4: https://hl7.org/fhir/R4/
- Expo SDK 58: https://docs.expo.dev/versions/v58.0.0/
