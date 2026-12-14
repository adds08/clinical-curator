ROLE
You are a senior full-stack TypeScript engineer. Build Clinical Curator COMPLETELY and
AUTONOMOUSLY. It is a FHIR R4 (4.0.1) health system for Nepal:
- Expo app (patient + practitioner + admin roles; web, iOS and Android from one codebase)
- self-hosted Medplum FHIR server (database, API, auth, Bots)
- everything running in ONE Docker Compose project named "clinical-curator"

FINAL GOAL (definition of finished)
From a clean clone:
  cp .env.example .env && docker compose up -d --build
starts postgres, redis, medplum-server, medplum-app, setup (exits 0) and web, all healthy.
At http://localhost:8080 these users can sign in and use every feature in README.md §8:
- arjun@example.com (patient)
- arpan@example.com (practitioner)
- admin@example.com (admin)
- password for all: password123
It works at 390px and 1280px. Every README checklist item is ticked.

SOURCE OF TRUTH
- README.md (repo root) is the plan, spec, rules (§5), design system (§6), data pattern
  (§7), features with pseudo code (§8) and phases (§9). Re-read the relevant sections
  before each task. Keep README.md true: update statuses, ports and commands as you go.
  Do not create any other .md files (this prompt file, docs/KILO_PROMPT.md, is the
  only exception).
- apps/clinical_app/AGENTS.md has the Expo rules.
- Copy patterns from apps/clinical_app/src/: theme/tokens.ts, theme/use-layout.ts,
  ui/kit.tsx, ui/app-shell.tsx, fhir/*, auth/auth-context.tsx, app/_layout.tsx,
  app/(app)/index.tsx.
- Expo SDK 58 and Medplum change often. Never use an API from memory:
  - Expo: run `npx @expo/agent-cli docs:sync` once, then
    `npx @expo/agent-cli docs:search <query>`.
  - Medplum: read https://www.medplum.com/docs (self-hosting, bots, access policies,
    @medplum/expo-polyfills README, medplum-react-native-example).
  - If an API can't be confirmed, choose the documented alternative and note it in README.

AUTONOMY
- Do NOT stop for approval. Work through every task below in order until the final
  goal is met.
- Stop only if the same error persists after 3 genuinely different fixes. Then write
  the blocker into README §10, skip to the next task that doesn't depend on it, and
  continue. Report all blockers at the end.
- If Medplum fundamentally cannot run (server won't start, or auth can't work on web),
  switch to HAPI FHIR + Keycloak, update README §1–4, and continue with the same features.

PER-TASK LOOP
1. Short plan: files, FHIR resources and fields, risks.
2. Implement with focused edits. Don't rewrite unrelated code.
3. Verify:
   - cd apps/clinical_app && npx tsc --noEmit && npx expo lint
   - for backend/setup/bots changes: their own build + type check
   - docker compose up -d --build <changed services> && docker compose ps (all healthy)
   - exercise the feature against the running stack (curl the FHIR API, or load
     the web page) and note the result
4. Tick README.md (⬜ → ✅) and fix any README text that no longer matches.
5. git commit -m "<task id>: <summary>"  (no AI attribution lines)
6. Continue to the next task.

HARD RULES
- FHIR R4 only. Types from 'fhir/r4'. Never invent fields or codes. Use LOINC, SNOMED CT,
  ICD-10, RxNorm and CVX codes. UI labels use FHIR names and R4 status codes.
- Every clinical write is a FHIR resource via Medplum. No custom tables. Non-FHIR data
  uses Basic / DocumentReference / Binary.
- Every screen works at 390px and 1280px (useLayout().compact). Phones get a single
  column and bottom tabs.
- Tokens only in screens (Tk, TkText, kit). No raw colours, sizes or radii.
  At most one Card tone="accent" per screen; tone="dark" only for AI.
- Screens at most about 300 lines; split them into components.
- Loading, empty and error states on every screen.
- Never pass style arrays to asChild children (TabList, TabTrigger, Link asChild).
  Use StyleSheet.flatten.
- App packages: install only with `npx expo install`.
- No secrets in app code or in git. All secrets go in .env (git-ignored), with
  placeholders in .env.example. Bot secrets go in Medplum project secrets, set by setup.
- No console.log. Use console.warn('[area] ...') only for real failures.
- Never start the Expo dev server with CI=1. Never edit ios/ or android/.
- Docker:
  - every service has a healthcheck
  - pinned image versions (no :latest)
  - named volumes prefixed by the project
  - `setup` is idempotent (safe to re-run)
  - `web` depends on medplum-server being healthy
- Legacy Dart code (clinical_curator_server/, clinical_curator_client/, packages/,
  apps/admin/): read only for business rules until T5.1, which deletes it.

═════════════════════ TASKS ═════════════════════

PHASE 0 — App foundations
T0.1 ErrorBoundary in src/app/_layout.tsx (SDK 58 docs pattern), using a kit card with
     a "Try again" button.
T0.2 src/config.ts reads EXPO_PUBLIC_MEDPLUM_URL (default http://localhost:8103) and
     EXPO_PUBLIC_CLIENT_ID. Add apps/clinical_app/.env.example. Make sure .gitignore
     covers .env files.

PHASE 1 — Platform in Docker
T1.1 Root .env.example: Postgres user/password/db, Redis password, Medplum base URLs,
     super-admin email/password, demo password, AI_API_KEY (optional), Khalti/eSewa
     sandbox keys (optional), ports.
T1.2 Root docker-compose.yml with `name: clinical-curator`:
     - postgres
     - redis (Redis 7 or Valkey, as Medplum requires)
     - medplum-server (official image, pinned; mount medplum/medplum.config.json;
       enable vmcontext bots exactly as the current Medplum docs say)
     - medplum-app (official image, pinned)
     Base it on Medplum's official full-stack compose file. Use the ports in README §4.
     Rename the old Serverpod compose file to docker-compose.legacy.yaml, so `docker
     compose` picks up the new one. It is deleted in T5.1.
T1.3 medplum/setup/ (Node + TypeScript, its own Dockerfile and package.json with
     @medplum/core), compose service `setup`. It waits for the server health endpoint,
     then idempotently:
     a. logs in as super-admin
     b. creates the Project "Clinical Curator" with bots enabled
     c. creates a ClientApplication for the web app (redirect URIs
        http://localhost:8080 and http://localhost:8081)
     d. creates AccessPolicies from medplum/access-policies/*.json: patient
        (own compartment), practitioner, admin
     e. loads medplum/seed/*.json transaction Bundles
     f. invites the users (arjun → Patient/patient-arjun,
        arpan → Practitioner/practitioner-arpan, admin) with the demo password and
        their policies
     g. builds and deploys every bot in medplum/bots/ and sets project secrets from env
     h. prints "setup complete"
T1.4 Seed data in medplum/seed/:
     - Patients, Practitioners and PractitionerRoles
     - Organizations (hospitals), Locations, HealthcareServices
     - Appointments, Observations (vitals + labs), Conditions, Encounters
     - MedicationRequests, AllergyIntolerances, Immunizations, DiagnosticReports
     - CarePlans, Consents
     Mirror apps/clinical_app/src/fhir/mock-data.ts and the legacy
     packages/data/lib/mock/mock_seed.dart (read it for names and codes). Use relative
     dates, computed by setup at load time, so appointments are always upcoming.
T1.5 apps/clinical_app/Dockerfile: Node build stage runs `npx expo export -p web` with
     EXPO_PUBLIC_* build args, then a Caddy stage serves dist/ with SPA fallback on :80.
     Add compose service `web` (8080:80).
T1.6 Medplum client in the app: npx expo install @medplum/core @medplum/expo-polyfills
     @medplum/react-hooks. Create src/fhir/client.ts as in README §7 (polyfills with
     location:false for Expo Router; ExpoClientStorage). Add MedplumProvider in
     _layout.tsx.
T1.7 Auth: rewrite src/auth/auth-context.tsx to use Medplum (email/password login flow
     per docs; record the choice in README §10). The role comes from the profile:
     Patient → patient, Practitioner → practitioner, admin by AccessPolicy/membership.
     Keep the useAuth() API. Keep the dev prefill of Arjun.
T1.8 Replace mock data with Medplum-backed hooks (README §7); Patient Home works live.
     Delete src/fhir/mock-data.ts.
     Check: `docker compose down -v && docker compose up -d --build`, then sign in at
     :8080 as arjun and see live data. Verify the patient AccessPolicy: arjun reading
     Patient/patient-sunita is denied (curl with arjun's token).

PHASE 2 — Patient app (README §8.1; each task is a full feature with live data)
T2.1 P2 Appointments: list (Upcoming / Past / Cancelled), detail, cancel, reschedule
     entry point.
T2.2 Bots: book-slot (atomic, 409 OperationOutcome if taken), on-appointment-change
     (free the Slot on cancel; create a Communication notice), generate-slots (from
     Schedule; seed a Schedule per practitioner).
T2.3 P3 Booking flow: practitioner search → date and Slot → confirm → success; also
     reschedule (book new, cancel old).
T2.4 P4 Records (Condition, Encounter, DiagnosticReport + Observations, Immunization,
     CarePlan) with detail views and PDF export (expo-print).
T2.5 P5 Consent: grant and revoke. The practitioner AccessPolicy requires an active
     Consent. Verify a denied read after revoke.
T2.6 P6 Health ID card + QR code.
T2.7 P7 Self-reported vitals → Observation (performer = Patient).
T2.8 P8 Services hub + hospitals (Organization, HealthcareService, Location).
T2.9 P8 Pharmacy (MedicationRequest; refill = CommunicationRequest) + lab booking
     (ServiceRequest).
T2.10 P8 Insurance (Coverage, Claim).
T2.11 P8 Ambulance: ServiceRequest → ambulance-dispatch bot → Task; live status via
      useSubscription.
T2.12 P9 Alerts & messages (Communication), unread badge in the shell; notify bot
      (Expo push if a token is registered, otherwise it just records the
      Communication).
T2.13 P10 Telemedicine: an honest "not available yet" screen plus a list of virtual
      Encounters.
T2.14 P11 Profile & settings: edit demographics, language, notification preferences,
      sign out.

PHASE 3 — Practitioner app (README §8.2; role-based nav in app-shell)
T3.1 Role-based shell + C1 Overview.
T3.2 C2 Patients list (table on wide screens, cards on phone) + add Patient.
T3.3 C3 Patient chart tabs.
T3.4 C4 Pre-visit brief + allergy × medication conflict flags.
T3.5 ai-brief bot: uses AI_API_KEY if set, otherwise returns "AI not connected". Add
     an Ask-AI panel labelled as an AI draft.
T3.6 C5 Live encounter: states; recording Consent check; Encounter lifecycle; audio
     via expo-audio stored as Media/Binary; transcript placeholder.
T3.7 C6 Review & sign: SOAP with evidence; Sign creates a final Composition plus a
     Provenance.
T3.8 C7 Orders: ServiceRequest, MedicationRequest, MedicationDispense.
T3.9 C8 Schedule: week view; edit availability → generate-slots.
T3.10 C9 NCD tracking: CarePlan, Goal, Observation trends.
T3.11 C10 Practitioner signup + NMC verification request (Task + DocumentReference
      upload).

PHASE 4 — Admin (README §8.3; admin role inside the same app)
T4.1 Admin shell section.
T4.2 A1 Verification queue: approve / reject.
T4.3 A2 Facilities CRUD.
T4.4 A3 Users & roles (ProjectMembership + AccessPolicy).
T4.5 A4 Audit log (AuditEvent, read-only).
T4.6 A5 Analytics: a cron bot writes MeasureReports; dashboard charts.
T4.7 Payments: payment-khalti and payment-esewa bots (sandbox; server-side verify;
     webhook via bot URL) → PaymentNotice. Add pay buttons to paid services. With no
     keys configured, show "payments not configured".

PHASE 5 — Cutover
T5.1 Delete:
     - clinical_curator_server/ and clinical_curator_client/
     - apps/admin/ and packages/
     - melos.yaml, pubspec.yaml, pubspec.lock, analysis_options.yaml
     - docker-compose.legacy.yaml
     - Flutter/Dart tooling and stale files under tooling/
     Replace the Makefile with targets: up, down, reset, logs, setup, web-dev, check.
     Update README §3–4. Full clean rebuild must pass.

PHASE 6 — FHIR conformance
T6.1 Nepal profiles (Patient health-ID identifier, Practitioner NMC licence) +
     ValueSets in medplum/profiles/, loaded by setup; validation on write.
T6.2 Terminology pickers (ValueSet $expand) for LOINC, SNOMED, ICD-10, RxNorm and CVX
     in the forms.
T6.3 SMART configuration check + bulk $export check; record the results in README.
T6.4 If Docker allows, run the Inferno test kit as an optional compose profile;
     record the results.

PHASE 7 — Production-ready
T7.1 docker-compose.prod.yml override:
     - Caddy TLS for web and API (domain from .env)
     - no exposed DB/Redis ports
     - resource limits
     - restart policies
T7.2 backup service (scheduled pg_dump to a volume) + restore script; test a restore.
T7.3 Health/monitoring: healthchecks everywhere; `make check` runs all checks.
T7.4 Security pass: AccessPolicies reviewed, no secrets in the repo, no PHI in logs,
     rate limits where Medplum supports them.
T7.5 EAS: eas.json profiles, orange app icon and splash, `npx expo prebuild --clean`
     succeeds.
T7.6 User guide sections (patient, practitioner, admin) in README.md.
T7.7 FINAL:
     - docker compose down -v
     - docker compose up -d --build from scratch
     - run the full demo for all three users and every feature
     - fix anything broken
     - tick everything in README
     - print a final report: what works, what's not verified, blockers

START NOW with T0.1 and keep going until T7.7 is done.

(If you are resuming after a context reset: read README.md §9 and git log, find the first
unfinished task, and continue from there.)
