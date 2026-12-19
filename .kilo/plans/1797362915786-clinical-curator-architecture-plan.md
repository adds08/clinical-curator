# Clinical Curator — Production Platform Plan

Status: implementation-ready plan for the full multi-tenant hospital/clinic platform
(FHIR R4 + Nepal NP Core IG v1.0.0), PHR, EMR, Practitioner workspace, Ops console,
interoperability, OTP, device vitals, emergency, and production deployment.

This plan supersedes earlier ad-hoc architecture decisions in `README.md` where they
conflict. It is based on Medplum's planning rules, decision guides, HL7 SMART App Launch
v2.2.0, Nepal NP Core IG v1.0.0, and patterns taken from OpenEMR, OpenMRS FHIR2 and
OpenHIE. Before implementation, save these decisions as `docs/application-plan.md` and
`docs/decisions/*.md`; ask the user before updating project instruction files
(`AGENTS.md`, README rules, etc.).

---

## 1. Confirmed requirements and decisions

### Confirmed by the user

- Build a **full hospital/clinic system, PHR and practitioner app** that work together
  via FHIR interoperability — not a starter.
- **Hospitals and clinics are separate tenants**, but **branches of the same hospital or
  clinic stay together** under that organization.
- **Public patient app** (many hospitals/clinics; PHR can pull records from external FHIR
  sources; doctors/EMR can also access cross-hospital records).
- **FHIR R4 + Nepal NP Core IG v1.0.0** as the national conformance baseline.
- **Patient consent** plus **hospital-to-hospital exchange agreements** (patients informed
  pre-consent).
- **Phone OTP now, testable**; email/password also supported.
- **Use the official Medplum-recommended scheduling model** (implicit availability; no
  open free `Slot` rows; `$find`/`$book`/`$reschedule`).
- Docker must run everything with `make up`, and clean `make reset` must work.

### Decisions proposed by planning (confirm before final implementation if not yet explicit)

1. **Tenancy:** one Medplum Project per independent hospital/clinic legal organization
   (Medplum Model C project-per-customer); branches/departments inside it as
   `Organization`/`Location` hierarchy; PHR is its own Medplum Project. Non-PHI control
   plane outside Medplum.
2. **Access within a hospital:** clinical staff can access patients within their own
   hospital project (organization/facility-wide), with narrower scopes for front desk,
   pharmacy, lab, billing and audit; care-team-only restriction can be enabled later via
   AccessPolicy compartments/grants. Cross-hospital access only through consent/exchange.
3. **Server-side code:** Medplum Bots for FHIR-triggered/automation work; **one small
   custom backend** for cross-tenant control plane, OTP/SMS + pre-authorized codes,
   external FHIR/SMART connectors and token custody, HL7 v2/C-CDA/device adapters,
   directory/exchange/emergency orchestration, and conformance/admin APIs.
4. **Patient auth:** Medplum-managed email/password now; phone OTP via Medplum
   **Pre-Authorized Code** grant (`/auth/preauthorize` + `/oauth2/token`) with a backend
   SMS OTP service; mock/test SMS adapter so OTP is testable without external provider.
   Verify self-hosted Medplum version supports `/auth/preauthorize`; upgrade if needed.
5. **Staff auth:** Medplum-managed login per tenant now; per-hospital external OIDC/SAML
   (application/domain-based routing) added later only when a hospital requires it.
6. **Identity:** Nepal Health ID is the universal clinical identifier on every Patient;
   local facility MRNs are namespaced identifiers; PHR account/Patient is the consumer
   anchor; platform stores only identity links (no cross-project FHIR references).
7. **Exchange:** both patient consent and hospital exchange agreements; SMART Backend
   Services / hospital FHIR endpoints for org exchange; consent records + audit.
8. **Frontend split:** PHR = Expo universal (native iOS/Android + PWA) because device
   APIs need native; EMR + Practitioner workspace + Ops = web-native React desktop-first
   apps, not React Native Web mobile layout. Practitioner is a role/workspace in the EMR
   product (optional standalone practitioner build/variant), not a separate backend.

### Critical Medplum rule corrections to make

| Current implementation conflict | Required rule-compliant behavior |
|---|---|
| Generates free `Slot` resources | No free slots; implicit availability; `$find`/`$book`/`$reschedule`; Slots only for blocked/booked time |
| Base64 bundle in `DocumentReference.attachment.data` | `Binary` + URL + `securityContext`; never base64 in attachment |
| Gateway/app-layer Patient filtering as authorization | Enforce with Medplum `AccessPolicy` + `ProjectMembership`; app filtering is display only |
| Broad practitioner policy | Explicit role AccessPolicies, facility/org scoping, optional compartments/grants; audit |
| Free-text/custom medical codes | NP Core bindings: ICD-11 conditions, SNOMED procedures/vaccines/referrals, LOINC labs/obs/reports, Nepal Drug meds; ConceptMap only for legacy/vendor translation |
| `platform-worker` separate no-op process | Single backend service with in-process job loop initially; split worker only when scale requires |

---

## 2. Target architecture at a glance

```
                         ┌─────────────────────────────────────────────┐
Public internet  ──────► │ Caddy (TLS, single public edge)             │
                         │  /            → PHR app (PWA)               │
                         │  /emr         → EMR/Practitioner web app    │
                         │  /ops         → Ops admin web app           │
                         │  /api,/devices,/fhir,/t/*,/auth,/oauth2,    │
                         │  /storage     → platform backend            │
                         └───────────────┬─────────────────────────────┘
                                         │
                 ┌───────────────────────▼───────────────────────┐
                 │ services/platform (one Fastify TS backend)    │
                 │  control plane · tenant routing · FHIR proxy  │
                 │  OTP/SMS + Medplum preauthorize               │
                 │  external SMART/FHIR connectors · token vault │
                 │  directory · exchange/consent · devices       │
                 │  emergency · conformance · job runner         │
                 │  own DB tables (platform_*, no PHI)           │
                 └───────┬───────────────────────────────┬───────┘
                         │ internal-only                  │ outbound connectors
                         ▼                                ▼
        ┌────────────────────────────────┐    ┌──────────────────────────────┐
        │ Medplum server (self-hosted)   │    │ External hospital FHIR APIs   │
        │ one Project per hospital/clinic│    │ (SMART patient/backend),      │
        │ PHR Project (separate)         │    │ labs (HL7 v2), C-CDA, devices │
        │ FHIR API · OAuth · AccessPolicy│    └──────────────────────────────┘
        │ Bots · Subscriptions · Binary  │
        └───────────┬────────────────────┘
                    ▼
        ┌────────────────────────────────┐
        │ PostgreSQL 16 + Redis/Valkey   │
        │ Medplum tables + platform_*    │
        └────────────────────────────────┘
```

**Wiring rules**

- Medplum server/DB/Redis are **internal only**; no public host port in production.
- Only Caddy is public; `/api`, `/devices`, `/t/{slug}/fhir/R4`, `/auth`, `/oauth2`,
  `/storage` go through platform. Platform forwards FHIR/auth requests to the resolved
  tenant's Medplum project; it does **not** replace Medplum AccessPolicy.
- Public tenant FHIR API: `https://{tenantHost}/t/{slug}/fhir/R4` (or tenant host root
  alias) with SMART discovery exposed at the same base; hospital EMR uses its own tenant
  project via Medplum SDK; PHR uses PHR project + platform connectors.
- `setup`/provisioning is an init job, not a long-running service; `medplum-app` is
  optional internal developer console only (never public).

### 2.1 Public URL and route map (target)

| Public URL | Serves | Notes |
|---|---|---|
| `https://app.{domain}/` (or `/phr` initially) | PHR PWA / native app API | Patients/caregivers only; PHR Medplum project via SDK/gateway |
| `https://emr.{domain}/` (or `/emr`) | EMR + Practitioner web app | Hospital/clinic staff; tenant-aware login; desktop-first |
| `https://ops.{domain}/` (or `/ops`) | Ops admin console | Platform/tenant admins; restricted |
| `https://api.{domain}/api/*`, `/devices/*` | Platform backend APIs | Auth per endpoint table; CORS allowlist; rate limits |
| `https://{tenant-host}/t/{slug}/fhir/R4` | Tenant FHIR R4 API | SMART discovery relative to tenant FHIR base; auth via Medplum tenant tokens/SMART; public vendors/exchanges use SMART scopes |
| Internal only (`medplum-server:8103`, `postgres:5432`, `redis:6379`) | Medplum/DB/cache | Never mapped to public ports in production |

`make up` development may expose localhost ports for debugging, but the production compose
profile must remove public DB/Redis/Medplum/admin ports.

---

## 3. Tech stack and what each piece does

| Layer | Technology | Responsibility | Notes |
|---|---|---|---|
| FHIR server | **Medplum** (self-hosted, pinned version; upgrade if preauthorize needs newer) | FHIR R4 API, OAuth2/OIDC/SMART auth, Projects, AccessPolicies, ProjectMemberships, Bots, Subscriptions, Binary storage, Patient `$match/$everything/$summary`, scheduling `$find/$book/$reschedule` | System of record and authorization enforcement; no custom FHIR server |
| Database | **PostgreSQL 16** | Medplum FHIR/search tables + `platform_*` control tables (no PHI) | Separate schema/database preferred for platform; backups/DR mandatory |
| Cache/queues | **Redis / Valkey** | Medplum cache, rate limits, pub/sub and internal queues | Not a platform data store |
| Custom backend | **Node.js 22 + TypeScript + Fastify** (`services/platform`) | Control plane, tenant resolution, OTP/preauthorize, external connectors/token vault, directory, exchange/consent orchestration, device ingest validation, emergency, conformance, admin APIs | One deployable; in-process job loop initially; worker mode optional for scale |
| Platform DB access | `pg` + SQL migrations (Drizzle/Kysely optional) | `platform_tenant`, `platform_domain`, `platform_connection`, `platform_phr_link`, `platform_device_enrollment`, `platform_directory_entry`, `platform_exchange_agreement`, `platform_oauth_session`, `platform_otp_challenge`, `platform_job`, `platform_audit_index` | No clinical content/PHI; encrypted connector tokens; hashed OTPs |
| PHR app | **Expo SDK 58 universal** (iOS/Android/web PWA) | Patient/caregiver longitudinal record, devices, booking, emergency, import/connect, consent, lab/pharmacy/insurance services | Native modules: HealthKit, Health Connect, BLE, notifications, SQLite offline outbox |
| EMR/Practitioner app | **React + Vite + TypeScript** web app (desktop-first, tablet-responsive PWA) | Dense hospital/clinic/practitioner workflows | React Router, TanStack Query/Table; shared design tokens; keyboard-first |
| Ops console | **React + Vite + TypeScript** web app | Tenant/facility admin, users, verification, interop, directory, conformance, audit, analytics | Same web stack/design system as EMR |
| Shared packages | `packages/fhir-sdk`, `packages/ui-web`, `packages/tokens`, `packages/contracts` | Medplum client wrappers, NP Core helpers/validation, API contracts, design tokens, shared UI | PHR uses Expo-compatible subset/FHIR SDK; web packages for EMR/Ops |
| Edge | **Caddy** | TLS termination, static app hosting, routing/reverse proxy, security headers | Single public entry point |
| Validation/conformance | Medplum R4 + NP Core official `np.core#1.0.0` package; HL7 FHIR validator; Inferno SMART/Bulk Data; custom fixtures | Validate every written resource; conformance report; CI gates | Never hand-author NP Core copies |
| SMS/OTP | Provider adapter (Nepal gateway/Twilio later) + test/dev sink | OTP delivery and verification | Test mode returns/logs code only in dev/test; never production |
| Bot runtime | Medplum Bots + Subscriptions/Cron | FHIR-triggered automation: booking, reminders, ambulance Task, payments, AI briefs, notifications, custom operations | Idempotent, secrets in Bot secrets, no long-lived external sockets |
| Observability | Structured JSON logs (no PHI), healthchecks, metrics/OpenTelemetry, audit resources | Monitoring, incident response, audits | Log redaction tests required |
| Tests | Node test/vitest, Playwright E2E, FHIR fixtures, Docker smoke/clean reset | Unit/integration/E2E/conformance/isolation | `make check` gate; browser E2E per role |

---

## 4. How Medplum is used

### 4.1 System of record and projects

- **Tenant project:** each independent hospital/clinic legal entity has one Medplum
  Project. Branches/departments live inside it:
  - Parent `Organization` (hospital/clinic) → branch `Organization.partOf` → `Location`
    (buildings/wards/beds/rooms) → `HealthcareService` (services, booking flags).
  - Staff `Practitioner` + `PractitionerRole` (role/facility/specialty) + `ProjectMembership`
    with role AccessPolicy.
- **PHR project:** separate project per deployment/region containing each person's PHR
  `Patient`, personal records, imported copies, device observations, consent records.
- **No cross-project FHIR references.** PHR links and identity mappings are stored in
  `platform_phr_link` (references + identifier system/value + source + status), not as
  invalid relative references.
- **Patient records:** each tenant has its own Patient record for the same person.
  Within a tenant, duplicates are detected with `Patient/$match` and merged with an
  audited merge/unmerge workflow (`Patient.link`/Linkage per Medplum dedup guidance).
  The PHR `Patient` is a separate personal record anchored by verified Nepal Health ID.

### 4.2 Profiles and validation

- Import the official NP Core IG v1.0.0 package (StructureDefinitions, extensions,
  NamingSystems, CodeSystems, ValueSets, CapabilityStatements); never hand-edit copies.
  Where Medplum's validator needs slice normalization for official profiles, keep the
  official source immutable and document any load-time compatibility transformation.
- All produced resources declare canonical `meta.profile` (explicit NP Core profiles;
  do not rely on default profiles for exchanged resources).
- Mandatory identifiers/codes:
  - Patient `identifier[healthId]` (Nepal Health ID system), plus optional national ID,
    citizenship, health insurance (HIB), passport, SSF; local MRNs in facility namespaces.
  - Practitioner council/NHWR identifiers (`np-prac-1`, NMC/NNC/NAMC/NHPC/NPC/NHWR).
  - Registered facility `NPCoreHealthFacility` with NHFR identifier + 5 type slices.
  - Encounter identifier under `http://nhfr.digitalhealth.gov.np/{nhfrCode}`.
  - Condition `code` required ICD-11; Procedure SNOMED; Referral fixed SNOMED `3457005`;
    Immunization SNOMED vaccine VS; labs/vitals/reports LOINC; Medication preferred
    Nepal Drug VS.
  - `NPCoreAddress` country `NP`; optional coded province/district/localLevel and
    sensitive caste/ethnicity with lawful-basis controls; Gregorian dates with optional
    `np-core-bikram-sambat-date` extension (Asia/Kathmandu date rules).
  - Terminology licensing (SNOMED CT, LOINC, ICD-11) confirmed with MoHFS/Nepal.
- Publish `CapabilityStatement`s for Server/Creator/Consumer actor claims and
  `supportedProfile`; run HL7 validator fixtures + Inferno SMART/Bulk Data checks; expose
  conformance status in Ops.

### 4.3 Auth and tokens

- **Staff:** Medplum embedded/redirect login (email/password) per tenant; MFA for admin
  roles; later external OIDC/SAML per hospital via Medplum `ClientApplication` or domain
  routing. Never build custom password auth.
- **Patient:** Medplum email/password + optional **phone OTP** implemented through
  backend-verified SMS OTP → backend uses project-admin ClientApplication client
  credentials to call `POST /auth/preauthorize` with `X-Medplum-On-Behalf-Of:
  Patient/{id}` → app redeems one-time code at `/oauth2/token` with
  `grant_type=urn:ietf:params:oauth:grant-type:pre-authorized_code`. No external IdP
  required for OTP.
- **External apps/vendors:** SMART App Launch v2.2 discovery at
  `.well-known/smart-configuration`, granular scopes (`.rs`/`.cruds`), authorization code
  + PKCE, refresh tokens, token introspection; SMART Backend Services with asymmetric
  private-key JWT preferred over client secrets for hospital/exchange integrations.
  User-Access Brands metadata for PHR “connect to my hospital” discovery UX.
- **Backend-to-Medplum:** project-admin ClientApplication credentials for OTP
  preauthorize/provisioning; per-connector tokens encrypted at rest; never logged.

### 3.2 OTP and registration flow (testable)

**Precondition:** verify self-hosted Medplum supports `POST /auth/preauthorize` and
pre-authorized-code token exchange; upgrade Medplum server if needed. Test against local
Medplum before building UI.

1. **Register / attach phone**
   - Patient submits name, email, password, phone, optional Health ID in PHR.
   - Backend normalizes phone to E.164 (`+977...`), enforces rate limits and account
     enumeration protection, creates/attaches the Medplum PHR user + `Patient` (NP Core
     profile when Health ID supplied; local draft without `meta.profile` until assigned),
     stores email/phone on the Medplum Patient `telecom`, and creates an
     `platform_otp_challenge` (`phone_hash`, `code_hash`, purpose, expires_at, attempts,
     consumed_at). Raw OTP is never stored or logged.
   - SMS adapter sends OTP. Dev/test adapter writes to a test-only in-memory outbox/file
     endpoint so Playwright/integration tests can read it; production adapter uses a
     configured SMS provider.
2. **Verify OTP → Medplum tokens**
   - `POST /api/auth/otp/verify {phone, code}` verifies hash, expiry, max attempts,
     single-use; on success, backend uses project-admin ClientApplication credentials to
     call Medplum `POST /auth/preauthorize` with `X-Medplum-On-Behalf-Of: Patient/{id}`
     (or membership), creates a one-time pre-authorized code, and returns code metadata.
   - PHR redeems the code at Medplum `/oauth2/token` with the pre-authorized-code grant;
     tokens are patient-compartment scoped. Do not issue custom application JWTs.
3. **Login fallback:** email/password via Medplum managed login remains available;
   verified phone can also be used for recovery/sharing confirmation.
4. **Test cases:** valid OTP grants token; wrong/expired/reused OTP fails; attempt cap and
   per-phone/IP rate limits; unknown phone does not leak account existence; OTP absent
   from logs/platform DB; phone normalization; Medplum preauthorize unavailable fails
   clearly (feature gate, no silent fallback).
5. **Staff invites/SSO:** hospital staff use Medplum invite/login per tenant; MFA for
   admin; per-hospital OIDC/SAML is a later per-tenant configuration, not part of v1 OTP.

### 4.4 Access control and consent

- All data access is enforced in Medplum via `AccessPolicy` + `ProjectMembership`:
  - Patient: own compartment in PHR project.
  - Hospital clinical roles: tenant-scoped patient/clinical resources (default
    organization-wide within own project; optional care-team/compartment restrictions via
    Medplum multi-tenant access pattern / `meta.accounts` + `$set-accounts`).
  - Front desk/billing/pharmacy/lab: narrower resource/action policies.
  - Auditor: read-only AuditEvent/MeasureReport views.
  - Cross-hospital: never granted by a shared project; requires explicit platform
    exchange agreement + patient `Consent`/grant producing a scoped FHIR/SMART access
    path (or imported package).
- **Consent:** FHIR `Consent` records in PHR/tenant projects; enforce via scoped grant
  issuance/token exchange and/or policy checks in the trusted backend; every access
  audited. Break-glass: explicit emergency purpose/reason, time-bound, audited, patient/
  admin notification; no silent bypass.
- **Exchange agreements:** non-PHI `platform_exchange_agreement` (participating orgs,
  scopes, notice/opt-out policy); pre-consent notice at hospital registration; FHIR
  Consent/opt-out recorded. Exchange via SMART backend services/hospital FHIR endpoints,
  not shared databases.

### 4.5 Role and permission matrix (implementation baseline)

Every tenant project ships policy templates (stored/applied by provisioning; no
hand-edited per-user grants). Default clinical scope is **organization/facility-wide
inside the tenant**; narrower care-team scopes can be added later with Medplum
multi-tenant access patterns (`meta.accounts`/`ProjectMembership.access.parameter`).

| Role | Scope | Read | Write / actions |
|---|---|---|---|
| Patient | Own compartment (PHR project) | Own Patient + own clinical/document/consent resources | Own profile/contact/consent, device observations, booking requests, SOS; cannot read other patients or hospital-only fields |
| Caregiver/proxy | Explicit RelatedPerson + Consent grant | Only granted patient/categories/time | Actions allowed by grant; revocable; audited |
| Tenant admin | Tenant project | Organization/Location/HealthcareService, PractitionerRole, users/memberships, audit, configuration | Manage staff invites/roles (no unrestricted clinical write unless also clinical role) |
| Practitioner / doctor | Tenant patients/clinical resources | Patients, encounters, observations, conditions, orders, reports, documents | Encounters/notes/sign, diagnoses/problems, orders/prescriptions, results release, referrals, procedures, immunizations, clinical requests |
| Nurse | Tenant patients/clinical resources | Same clinical read scope as practitioner (configurable) | Vitals, MAR administration, triage/notes/addenda, tasks; no final billing/admin changes |
| Front desk | Tenant appointments/registration | Patient demographics, Appointment/Schedule, queue | Create/update demographics, check-in, schedule/reschedule, collect coverage; no clinical notes |
| Pharmacist | Tenant medication/dispense | MedicationRequest, Medication, Dispense, inventory | Dispense, stock-related MedicationDispense; no diagnoses/orders except permitted protocol |
| Lab / radiology tech | Tenant orders/results | ServiceRequest, Specimen, DiagnosticReport/Observation/ImagingStudy assigned to lab/radiology | Update specimen/result/report statuses; no diagnosis/prescribing |
| Billing / claims | Tenant coverage/claims | Coverage, Encounter summary (billing-relevant), Claim/Invoice/Payment | Create/update Claim, Invoice, PaymentNotice/Reconciliation; no clinical notes |
| Auditor | Tenant audit/reporting | AuditEvent, MeasureReport, configuration metadata | Read-only; no clinical writes |
| Platform ops | Control plane only (no PHI in platform DB) | Tenant/domain/connection/job/conformance metadata, Ops APIs | Provision/suspend tenants/connections/jobs; no default direct PHI access; break-glass requires explicit audited grant |

All writes validated against NP Core + AccessPolicy; every clinical read/write auditable.
Client UI role checks are UX only, never the security boundary.

---

## 5. How EMR works (clinic and hospital: same product)

Same EMR app/features/data model for both; clinic vs hospital is configuration/feature
flags/roles (hospital may enable inpatient/ED/labs/radiology/pharmacy modules and
multi-branch org hierarchy). Branches share one Medplum tenant project.

| Module | User workflow | FHIR data / operations | Notes & acceptance |
|---|---|---|---|
| Registration & MPI | Search/create patient, verify Health ID, capture demographics/address/emergency contact/coverage, detect duplicates | `Patient` (NP Core), `RelatedPerson`, `Coverage`; `Patient/$match`; merge/unmerge workflow | Mandatory Health ID before NP Core exchange; local draft without `meta.profile` until assigned; audit merge |
| Scheduling | Staff calendars, availability, booking/reschedule/cancel, reminders, waitlist | Implicit availability; `$find`/`$book`/`$reschedule`; `Schedule`/`Appointment`; Slots only booked/blocked; `Communication`/`Task` | No generated free slots; timezone Asia/Kathmandu rules; double-booking tests |
| Front desk queue | Check-in, queue status, start encounter, walk-ins | `Appointment.status`, `Encounter` (NP Core), `Task` | Status transition tests; role-scoped |
| Encounter & charting | Start encounter, history/exam/SOAP notes, sign/lock/addendum, view problems/meds/allergies/vitals/docs | `Encounter`, `Condition` ICD-11, `Observation` NP Core, `AllergyIntolerance`, `MedicationStatement`, `DocumentReference` clinical docs, `Provenance` | Signed notes immutable; addendum via new doc; device/source provenance; print/export |
| CPOE orders | Lab/imaging/prescription/referral orders; order sets; cancel; results inbox | `ServiceRequest` NP Core, `MedicationRequest` NP Core, `NPCoreReferralRequest`; external lab HL7 v2 ORM/ORU or FHIR | Order lifecycle + status; result inbox release action (`Communication` + audit) |
| Diagnostics/results | Receive lab/radiology reports, review/release, critical-result notification | `NPCoreSpecimen`, `NPCoreLabReport`, `NPCoreLabResultObservation`, `NPCoreRadiologyReport`, `ImagingStudy` links, `DiagnosticReport` | Use Binary/securityContext for files; release workflow; critical result task |
| Pharmacy / MAR | Dispense, administration record, stock/formulary view | `NPCoreMedication`, `MedicationRequest`, `MedicationDispense`, `MedicationAdministration` | Nepal Drug preferred, ConceptMap legacy; audit; no unsafe assumption of interaction engine unless built |
| Inpatient / ADT | Admit/transfer/discharge, ward/bed board, handover tasks | `Encounter` class IMP/EMER, `Location` hierarchy, `Task` | Bed inventory modeled as Location/physicalType; discharge updates period; audit |
| Emergency / dispatch | Triage/ED board, ambulance requests, dispatch tasks, pre-arrival summary | `ServiceRequest`/`Procedure` SNOMED, `Task`, `Location`, summary `DocumentReference`/IPS | Break-glass audited; directory geo lookup; status updates via Subscription |
| Billing/RCM | Coverage, invoices/claims, payments (Khalti/eSewa), reports | `Coverage`, `Claim`/`ClaimResponse`, `Invoice`, `PaymentNotice`/`PaymentReconciliation` | Local payer/HIB requirements TBD; no PHI in platform |
| Referrals/care coordination | Referral creation/send/receive, tasks, care plans, NCD follow-up | `NPCoreReferralRequest`, `ServiceRequest`, `Task`, `CarePlan`/`Goal`, `Questionnaire`/`QuestionnaireResponse` | Closed-loop status and assignment |
| Public health / programs | Immunization, MCH/NCD registers, screening | `NPCoreImmunization` (SNOMED), observations, care plans | Program reports aggregated/de-identified |
| Reporting & audit | Operational dashboards, audit search, conformance | `MeasureReport`, `AuditEvent`, read models | No PHI in platform analytics; audit access controls |

**EMR operating rules:** desktop-first responsive layout with persistent patient context,
dense tables, keyboard shortcuts, explicit signed/dirty states, no color-only status,
role-aware navigation, print/export, accessible WCAG 2.2 AA. Every clinical write goes
through Medplum validation + NP Core profile + audit.

---

## 6. How PHR works

- Separate Medplum project; one account/Patient per person (email/password + verified
  phone; phone OTP login via backend pre-authorized code; caregiver proxy via
  `RelatedPerson` + Consent later).
- **Records:** unified personal timeline/records from own PHR project:
  Conditions, Encounters, DiagnosticReports, Observations, MedicationRequests,
  AllergyIntolerances, Immunizations, DocumentReferences, CarePlans; source badges and
  provenance; export/summary.
- **Connect any hospital (interop):**
  1. Discover SMART configuration; register/identify client (per vendor User-Access
     Brand/client configuration as required); OAuth2 auth code + PKCE + refresh through
     backend connector; pull `Patient/$everything` and incremental `_lastUpdated`/`_since`;
     fallback token-paste import for vendors without full SMART app registration.
  2. Store original payload as `Binary` + `DocumentReference` (URL + securityContext,
     not base64) with `Provenance`/source tags; map safe discrete resources (LOINC
     observations → NP Core Observation profiles; other resources as mapped with
     ConceptMaps) into PHR Patient; dedup identifiers; unlink/revoke stops sync.
  3. Non-FHIR fallback: C-CDA/PDF upload/parse later.
- **Devices & vitals:** enroll phone/watch/BLE device via platform; HealthKit/Health
  Connect/BLE/manual produce NP Core Observation transaction bundles (LOINC/UCUM,
  panels, device/performer/provenance, idempotent identifier); `/devices/ingest` validates
  and forwards to PHR project; offline SQLite outbox; per-category sharing Consent with
  healthcare organizations; device management/last sync.
- **Booking & services:** discover public hospitals/services via platform directory;
  book cross-tenant through platform/gateway APIs into hospital Appointment; labs,
  pharmacy, insurance claims, telemedicine, payments; reminders/notifications.
- **Emergency:** offline emergency card (Health ID/QR, allergies, meds, conditions,
  contacts); one-tap SOS with location → platform emergency endpoint creates dispatch
  `ServiceRequest`/`Task` in receiving tenant/network; nearby emergency facilities from
  directory; ER pre-arrival summary shared under emergency consent/break-glass; live
  status; audit.
- **Privacy:** PHR project AccessPolicy own compartment; server-side token vault for
  external connections; user can revoke connections/sharing; transparent audit log.

### 6.1 PHR external connection lifecycle (state machine)

`unlinked → discovering → auth_pending → token_active → syncing → linked` (plus
`error`, `expired`, `revoked`).

- **discovering:** fetch `.well-known/smart-configuration` from the vendor FHIR base;
  record authorize/token endpoints, scopes, capabilities, User-Access Brand info; fall
  back to manual token import if vendor lacks SMART registration.
- **auth_pending:** backend generates PKCE `code_verifier`, `state`, stores
  `platform_oauth_session` (encrypted verifier/client secret); returns authorize URL;
  public PHR app opens browser/session and receives callback through backend; callback
  exchanges code for access+refresh tokens (encrypted at rest), never sent to browser.
- **syncing:** worker calls `Patient/{id}/$everything` (or per-resource searches) with
  paging; subsequent syncs use `_lastUpdated`/`_since` cursor. Save original payload as
  `Binary` + `DocumentReference` (URL + `securityContext`, not base64) with source tag;
  map safe discrete resources into PHR Patient (LOINC Observations → NP Core profiles;
  other resource mappings only with verified ConceptMaps, otherwise keep source
  document/source coding, never guess codes); deduplicate by source identifier/system;
  write `Provenance`/audit; update `platform_phr_link` cursor/status.
- **revoked/unlinked:** revoke external token where supported, stop sync, mark link
  revoked, hide/delete imported artifacts per patient/retention policy, audit; active
  shares stop immediately.
- **Token refresh failure:** mark `expired`, notify patient, do not delete existing
  records; reconnect required. Never auto-share refreshed data beyond existing consent.

---

## 7. How Ops/Admin works

- **Tenants:** register/list tenant (slug, name, type clinic/hospital/pharmacy/lab,
  region), domains/subdomains, feature flags; trigger provisioning; deactivate tenant.
- **Provisioning:** uses super-admin credentials to create Medplum Project, install NP
  Core package and template policies/clients, create tenant admin invite, default
  Organization/Location, optional demo data only for demo; idempotent and audited.
- **Users/verification:** invite staff, role assignment, practitioner council document
  verification (Task/DocumentReference), facility/location/HealthcareService admin,
  device fleet, audit log viewer, analytics, conformance dashboard, interop connections
  and directory sync.
- **Exchange/consent admin:** manage hospital exchange agreements, directory publication
  flags, connector health/DLQ/retry, device enrollment status; no PHI content views.

---

## 8. Platform backend design (`services/platform`)

One Fastify TypeScript service + in-process job loop (optional worker process later).

### Modules and APIs

| Module | Endpoints / responsibilities |
|---|---|
| Tenancy/control plane | `GET/POST /api/tenants`, domains, feature flags; tenant resolution by subdomain/host/path; provisioning command/API (super-admin) |
| Edge gateway | `/fhir/R4/*`, `/t/:slug/fhir/R4/*`, `/auth/*`, `/oauth2/*`, `/storage/*` proxy to resolved tenant Medplum; standard `OperationOutcome`; audit metadata only; no app-layer data filtering |
| OTP/auth | `POST /api/auth/otp/request`, `POST /api/auth/otp/verify` (rate limit, hashed code, expiry, attempts), SMS adapter; calls Medplum preauthorize; patient registration/verification hooks |
| SMART/external connect | `POST /api/interop/fhir/discover`, import, OAuth start/callback/sync; encrypted token/session storage; `platform_phr_link` management; `$everything`/delta sync jobs; source mapping/dedup |
| Interop connections | `GET/POST /api/interop/connections` (FHIR R4, HL7 v2 MLLP, C-CDA, CSV/PDF, device cloud), status/DLQ/replay; admin-auth via platform key or Medplum project admin |
| Directory/exchange | `GET /api/directory`, `POST /api/directory/sync`; exchange agreements API; public directory read model (non-PHI) |
| Devices | `POST /api/devices/enroll`, `GET /api/devices/enrollments`, `POST /devices/ingest` (device/user auth, NP Core validation, dedup, forward to Medplum, share push) |
| Emergency | `POST /api/emergency/sos` (patient auth → dispatch ServiceRequest/Task), directory lookup, status/notification hooks |
| Conformance/admin | `GET /api/conformance` (NP Core report), audit/health, internal admin APIs |
| Jobs | Postgres-backed `platform_job` with retry/backoff; actions: external sync, directory sync, sharing push, notification delivery, HL7/C-CDA processing, OTP cleanup; optional DLQ table and replay |
| HL7/C-CDA adapters (phase) | MLLP listener/sender, ADT/ORM/ORU/SIU/MDM mapping, C-CDA XML import/export, retry/DLQ; credentials/config per connection |

### 8.1 Platform control schema (concrete)

| Table | Key fields (no clinical content) |
|---|---|
| `platform_tenant` | `slug` PK, name, type (clinic/hospital/pharmacy/lab), region, status, `medplum_project_id`, `medplum_base_url`, `feature_flags jsonb`, created/updated |
| `platform_domain` | `hostname` PK, `tenant_slug` FK, verified_at |
| `platform_tenant_client` | id, tenant_slug, surface (phr/emr/ops/backend), `medplum_client_id`, redirect_uris, status |
| `platform_connection` | id, tenant_slug, kind (fhir-r4/hl7v2-mllp/ccda/csv-pdf/device-cloud), name, direction, endpoint, status, `secret_ref`/encrypted config, mapping_profile, cursor, last_sync_at |
| `platform_phr_link` | id, tenant_slug, `phr_patient_ref`, source_type, external_base_url, external_patient_ref, external_identifier_system/value, status, consent_ref, last_sync_at, cursor |
| `platform_exchange_agreement` | id, org_a_slug, org_b_slug, scopes jsonb, notice_version, effective_from/to, status, evidence_ref |
| `platform_exchange_grant` | id, agreement_id, patient_link_id/consent_ref, scope, expires_at, revoked_at, issued_by |
| `platform_oauth_session` | id, tenant_slug, owner_ref, connection_id, fhir_base_url, authorize/token endpoints, client_id, encrypted client_secret/verifier/tokens, state, status, expires_at |
| `platform_device_enrollment` | id, tenant_slug, owner_ref, patient_ref, device_id, platform, token_hash, scopes, status, last_seen_at |
| `platform_directory_entry` | id, tenant_slug, resource_type/ref, name, category, city/district/province, latitude/longitude, emergency, published, payload (non-PHI directory fields), updated_at |
| `platform_otp_challenge` | id, phone_hash, code_hash, purpose, expires_at, attempts, consumed_at, created_at (no raw phone/code) |
| `platform_job` | id, tenant_slug, kind, status, attempts, run_after, payload (references only), result/error, timestamps |
| `platform_audit_index` | id, tenant_slug, actor_ref, action, resource_type, resource_id, outcome, purpose, created_at |

### 8.2 Endpoint authentication matrix

| Endpoint group | Auth | Notes |
|---|---|---|
| `GET /health`, `/platform/health` | None | Liveness only; no internal details |
| `GET /api/tenants`, `GET /api/directory`, `GET /api/conformance` | None (public metadata) | Only approved non-PHI directory/public fields; rate limited |
| `POST /api/auth/otp/request`, `POST /api/auth/otp/verify` | None + strict rate limits | OTP flow; generic responses; test SMS sink only dev/test |
| Tenant FHIR proxy `/t/:slug/fhir/R4/*`, `/fhir/R4/*` | Medplum bearer token (patient/practitioner/client) | Forwarded to tenant Medplum; Medplum AccessPolicy enforces; audit metadata only |
| `/auth/*`, `/oauth2/*`, `/storage/*` proxies | Medplum auth/session | Tenant-resolved; no caching of credentials |
| `/api/devices/enroll`, `/api/devices/enrollments`, `/devices/ingest` | Medplum patient/staff bearer + optional `X-Device-Id` | Validate NP Core bundle, forward with user token; device enrollment token hash only |
| `/api/interop/fhir/import`, OAuth connect/sync | Patient bearer (PHR) | Token vault/refresh server-side; no tokens in browser/logs |
| `/api/emergency/sos` | Patient bearer | Creates dispatch request in tenant/network; audit emergency purpose |
| `POST /api/interop/connections`, `/api/directory/sync`, `/api/tenants` POST | Platform admin key or Medplum project-admin bearer | Bootstrap key only for platform ops; prefer project-admin; audit |
| Provisioning/CLI (project create, template install, invite) | Server-side super-admin credentials only | Never exposed in browser/native app |

### Platform data principles

- No PHI in `platform_*` tables/logs/queues. Identity references (`Patient/<id>`), tenant
  IDs, connection metadata, encrypted credentials/tokens are allowed; clinical content
  stays in Medplum.
- Encrypt connector tokens/client secrets with envelope AES-256-GCM using a secret key
  from environment/secret manager; rotate-able; never return in APIs.
- Validate Medplum bearer tokens via Medplum `/auth/me` or JWT JWKS introspection with
  cache; never trust unverified headers/claims. Platform admin key only for bootstrap/
  ops; prefer Medplum project-admin tokens where possible.
- Rate limits, request size limits, CORS allowlist, idempotency keys for mutation APIs,
  timeout/retry rules.

---

## 9. Multi-tenancy, provisioning and central patient identity

- **Tenant resolution:** custom domain or subdomain → `platform_domain` → tenant →
  Medplum project/base URL. Unknown tenant denies before touching Medplum.
- **Provisioning sequence (idempotent):** create Project → load official NP Core IG
  package/template resources (policies, profiles, CapabilityStatements) → create
  ClientApplications (web/mobile/backend) → create project admin membership/invite →
  default Organization/branches/Locations/HealthcareServices → tenant registry/domain →
  audit. Deactivation suspends clients; deletion follows retention/legal hold.
- **Central patient identity / MPI:**
  - Clinical identifier: verified Nepal Health ID (`Patient.identifier[healthId]`) across
    all tenants and PHR; local MRNs namespaced per facility; optional national ID/
    citizenship/passport/SSF/HIB identifiers.
  - PHR identity anchor: PHR User + PHR Patient; store `platform_phr_link` mappings
    (PHR patient ↔ tenant patient + identifier + source + status).
  - Dedupe inside a tenant: `Patient/$match` + manual verification/merge workflow; never
    auto-merge on demographics alone; audit merge/unmerge.
  - Cross-tenant matching/linking: Health ID exact match first, stronger identifiers next,
    manual review for probabilistic candidates; OpenHIE-style client registry/MPI
    governance; no direct cross-project reads.
- **Clinic/hospital same EMR:** same codebase/FHIR model; `tenant.type` + feature flags
  control optional modules (inpatient/ED/lab/radiology/etc.); branches under one legal
  project share Patient records within that org; independent orgs are separate projects.

---

## 10. Interoperability & NP Core conformance

- **Standards baseline:** FHIR R4 (4.0.1/Medplum), NP Core IG v1.0.0; explicit
  `meta.profile`; CapabilityStatements; official package version pin.
- **External patient access:** SMART App Launch v2.2 discovery/auth code+PKCE/refresh;
  patient-scoped `$everything`/searches/delta; vendor compatibility matrix; token-paste
  and C-CDA/PDF fallbacks; compatibility failures surfaced in Ops.
- **Org-to-org exchange:** SMART Backend Services with asymmetric client authentication;
  per-agreement scoped access; consent/opt-out checks/audit; import copies with
  Provenance or transient launch.
- **Inbound/outbound legacy:** HL7 v2 MLLP (ADT, SIU, ORM, ORU, MDM), C-CDA, CSV/PDF;
  mapping profiles, ACK/NAK, DLQ/quarantine, replay; terminology ConceptMaps; never
  partial silent writes.
- **Devices:** NP Core vitals/lab observation profiles, LOINC/UCUM panels, UCUM unit
  normalization, dedup identifiers, provenance, server validation, consent sharing.
- **Testing gates:** FHIR validator with official NP Core package on positive/negative
  fixtures; CapabilityStatement checks; SMART discovery/auth/Bulk Data tests (Inferno
  where applicable); external fake FHIR server/HL7 fixtures in CI; role/tenant isolation
  tests; NP Core conformance dashboard in Ops.

---

## 11. Security, privacy, compliance, operations

- **Network:** only Caddy public; Medplum/Postgres/Redis/platform internal; TLS
  everywhere; internal service auth/mTLS where practical; no default credentials in
  production; secrets via Docker secrets/secret manager.
- **Audit:** Medplum `AuditEvent`/Provenance for clinical access/writes; platform audit
  metadata for auth/interop/admin actions; break-glass alerts; audit log retention and
  access controls; never log PHI/tokens/OTP.
- **Privacy:** data residency Nepal/regional deployment; encryption at rest; minimal
  retention; consent/opt-out/exchange governance; DPIA and Nepal Privacy Act 2075
  alignment; sensitive fields (caste/ethnicity) restricted.
- **Ops:** healthchecks, structured logs, metrics/OpenTelemetry, backups + tested restore
  (Postgres + Binary storage), DR runbook, rate limits, request caps, dependency/security
  scanning, load testing, penetration test before production.
- **NP Core licensing:** confirm SNOMED CT/LOINC/ICD-11/Nepal Drug governance with
  MoHFS; cached/curated terminology; ConceptMaps only where allowed.
- **Migration/cutover:** legacy EMR import pipeline with mapping governance,
  reconciliation reports, dry run, phased pilot/cutover; do not overwrite source systems.

---

## 12. Target repository layout and migration from current repo

```text
apps/
  phr/                 Expo universal patient/caregiver app (native + PWA)
  emr/                 React/Vite desktop-first EMR + Practitioner workspace
  ops/                 React/Vite admin/ops console
packages/
  fhir-sdk/            Medplum client wrappers, NP Core helpers, validation, contracts
  ui-web/              web component kit (dense clinical tables/forms)
  tokens/              design tokens (CSS variables + TS)
  contracts/           API schemas/types shared backend/apps
services/
  platform/            Fastify backend + job loop + adapters/migrations
medplum/
  profiles/np-core/    official NP Core package artifacts (immutable source)
  bots/                Bot code (booking, notify, ambulance, payments, AI, etc.)
  setup/               one-shot setup/provisioning common resources
infra/                 Dockerfiles, compose, Caddy, backup/DR scripts
docs/
  application-plan.md  (copy of this plan after approval)
  decisions/           decision records per Medplum guide
```

Migration notes from current state:
- Keep existing unified Expo app working while extracting PHR into `apps/phr` and
  building `apps/emr` + `apps/ops` web-native; share FHIR/theme logic via packages.
- Move/refactor current screens into EMR/PHR app packages; do not copy-paste route code.
- Replace free-slot seeding and slot generation with implicit availability; migrate
  demo data/seed accordingly.
- Move external import payloads from base64 attachments to Binary + DocumentReference
  URL + securityContext; add Provenance.
- Remove gateway response-filtering authorization; implement Medplum policies and
  explicit consent/exchange grants.
- Consolidate platform-worker into platform service until scale needs a separate worker;
  keep medplum-app optional/internal only.
- Make `make up` start production-minimal services by default; separate dev/demo profile
  for seed/demo accounts.

---

## 13. Implementation phases (ordered tasks with acceptance criteria)

### Phase 0 — Save plan and decisions; project instructions
- Save this document as `docs/application-plan.md`; create one decision record per
  guide/decision under `docs/decisions/`:
  `tenancy.md`, `authentication.md` (incl. OTP/pre-authorized code), `access-control.md`
  (incl. role matrix + org/care-team decision), `running-server-side-code.md`,
  `scheduling.md` (implicit availability), `identity-mpi.md`, `interoperability-exchange.md`,
  `app-surfaces.md`, `clinical-workflows.md` (intake/charting/orders/meds/referrals/
  billing/messaging), `data-migration.md`, `security-operations.md`.
- Only after user approval, update `AGENTS.md`/README rules to reference plan +
  Medplum rules.
- **Done when:** docs saved; each record states decision, rationale, tradeoff,
  consequences, status (confirmed/proposed), and no source conflicts with recorded rules.

### Phase 1 — Workspace/app split + minimal Docker
- Introduce workspace packages and split apps: PHR (Expo universal), EMR/Practitioner
  (React/Vite web), Ops (React/Vite web); shared `fhir-sdk`, `tokens`, `ui-web`,
  `contracts`; preserve functionality during migration.
- Docker/Caddy: serve separate app URLs (`/`, `/emr`, `/ops`), single platform service,
  internal-only Medplum/DB/Redis; remove medplum-app from default public stack; setup/
  binary-init as init jobs; `make up` + clean `make reset` working.
- **Done when:** each app builds/serves separately; `make check` + clean reset pass;
  browser smoke test per app; no default public Medplum/admin exposure.

### Phase 2 — Medplum baseline, NP Core, rule compliance
- Per-tenant provisioning with Medplum project creation/init; install official NP Core
  package/profiles/CapabilityStatements; explicit `meta.profile`; validation and
  conformance report.
- Remove free slot generation/seed; implement implicit availability + `$find`/`$book`/
  `$reschedule`; refactor Bots/tests; fix file storage to Binary + securityContext;
  fix incorrect seed codes (ICD-11, SNOMED, LOINC, Nepal Drug).
- **Done when:** validator fixtures pass; no free Slots; file uploads compliant; clean
  seed uses only valid NP Core resources; Bots tested.

### Phase 3 — Auth, phone OTP, central identity
- Verify/upgrade Medplum for `/auth/preauthorize`; build OTP request/verify with hashed
  codes, expiry/attempts/rate limits, SMS adapter + dev/test sink; backend preauthorize
  issuance; PHR registration (email/password + phone verified) and OTP login; test E2E
  without external SMS.
- Identity mapping: Health ID identifier enforcement; `Patient/$match` duplicate
  workload; merge/unmerge audit; PHR link identity mapping; caregiver/proxy design.
- **Done when:** OTP integration test obtains Medplum token via pre-authorized code;
  email/password fallback works; identity/dedupe tests pass; no OTP secrets logged.

### Phase 4 — Access control, consent, exchange, gateway
- Implement role AccessPolicies/ProjectMemberships per tenant template; remove
  app-layer response filtering; add org/facility/role scoping; optional care-team
  compartment pattern documented.
- Patient Consent + hospital exchange agreements model; pre-consent notice/opt-out;
  SMART backend-services/client registration; break-glass audited emergency flow;
  tenant/gateway routing/auth proxy with strict isolation tests.
- **Done when:** cross-tenant and cross-patient API access denied by Medplum policy in
  tests; consent/exchange allowed path audited; gateway no PHI logs; isolation suite in
  `make check`.

### Phase 5 — EMR workflows (build on shared FHIR model)
Implement in order with Medplum decision guides:
1. Registration/MPI + queue + encounters/charting/notes/sign/addendum.
2. Scheduling (`$find/$book/$reschedule`), reminders, waitlist, telemedicine.
3. CPOE (labs/imaging/meds/referrals), results inbox, diagnostic reports, critical
   results, pharmacy/MAR.
4. Inpatient ADT/bed board, emergency/ambulance dispatch/pre-arrival summary.
5. Billing/claims/payments (Nepal payment gateways; payer integration decision), NCD/
   immunization programs, analytics/audit/conformance.
- **Done when:** each workflow has FHIR resource/status tests, role permission tests,
  browser E2E, audit events, and error/edge-case coverage (cancel/amend/discharge).

### Phase 6 — PHR features + external connectors
- PHR records/timeline/source badges/export; connect hospital flow (SMART discovery/
  OAuth PKCE/refresh through backend) + fallback import; `$everything` delta sync;
  discrete NP Core mapping with dedup/Provenance; unlink/revoke.
- Device vitals: HealthKit/Health Connect/BLE/manual capture, offline outbox,
  `/devices/ingest` validation, sharing Consents; emergency card/SOS/status; caregiver
  proxy; labs/reports and notifications.
- **Done when:** fake external FHIR vendor connector test (OAuth + incremental sync)
  passes; device ingest tests pass; E2E PHR flows; consent revocation verified.

### Phase 7 — Interop adapters (HL7 v2/C-CDA/CSV/PDF/device cloud)
- MLLP HL7 v2 ADT/ORM/ORU/SIU/MDM with ACK/NAK, mapping, DLQ/replay; C-CDA import/
  export; CSV/PDF upload/OCR draft with confirmation; vendor device-cloud connector;
  ConceptMaps/terminology governance.
- **Done when:** fixture-based integration tests; quarantine/replay proves no partial
  silent writes; tenant isolation; connector status visible in Ops.

### Phase 8 — Data migration + pilot
- Legacy hospital import pipeline (FHIR/CSV/HL7/C-CDA), mapping governance, dry-run,
  reconciliation reports, validation/acceptance, phased cutover/pilot support.
- **Done when:** pilot conversion reconciled; rollback/runbook documented.

### Phase 9 — Production hardening & launch
- TLS/domain/custom domains, internal-only services, secrets/rotation, encrypted token
  vault, backups/DR tested, monitoring/log redaction, rate limits, load/security tests,
  penetration test, accessibility/WCAG 2.2 AA + i18n (ne/ne-NP, en), PWA/store builds,
  runbooks, support/handover docs.
- **Done when:** clean `make reset` + `make check` + Playwright role matrix green;
  production checklist signed off; conformance report published.

---

## 14. Validation and test plan

- **Static:** TypeScript strict, lint, no PHI logging checks, dependency/security scan.
- **Unit/integration:** OTP/preauthorize, token vault encryption, tenant resolution,
  device bundle validation, FHIR import mapping, consent/exchange decisions, AccessPolicy
  fixtures, bot idempotency, HL7/C-CDA parsing.
- **FHIR conformance:** official NP Core validator tests positive/negative fixtures for
  every profile/invariant; CapabilityStatement supportedProfile checks; SMART discovery/
  auth code/PKCE/refresh/Bulk Data/Inferno checks; no invented codes.
- **Isolation/security:** tenant A token cannot read/search/history/export tenant B;
  patient compartment isolation; role matrix (front desk/nurse/doctor/pharmacist/billing/
  admin/auditor); gateway cannot bypass Medplum policies; no PHI in platform DB/logs.
- **E2E browser (Playwright):** PHR onboard/OTP/email login, view records/import, book,
  vitals/device, emergency; EMR registration/queue/chart/note/sign/order/results/ward/
  pharmacy/billing; Ops tenant/provision/connections/conformance.
- **Operations:** clean `make reset`, service healthchecks, backup+restore drill, rate
  limit/load test, failure/replay of connectors, token expiry/refresh, audit completeness.

---

## 15. Open decisions to confirm (defaults recommended)

| Open decision | Recommended default |
|---|---|
| Clinical access inside one hospital | Organization/facility-wide clinical access by role with audit; optional care-team compartments later |
| Phone OTP provider | Build SMS adapter with test/dev sink now; choose Nepal gateway or Twilio before production |
| Medplum version / preauthorize availability | Verify endpoint in self-hosted 5.2.19; upgrade Medplum server if missing |
| Payer/billing integration in Nepal | Use FHIR Claim/Invoice + Khalti/eSewa now; pick HIB/clearinghouse integration when requirements confirmed |
| Legacy data migration scope | Per-hospital adapter + reconciliation; defer until pilot hospital identified |
| Optional standalone Practitioner app | Same EMR web app in practitioner build/mode; separate installable build only if needed |

## 16. Non-goals / explicit boundaries

- No custom FHIR server or custom auth/password store.
- No direct cross-project database queries; no shared project for independent hospitals.
- No open free-slot generation; no app-layer authorization filtering.
- No hand-authored copies of NP Core IG artifacts.
- No PHI in platform control tables, queues, logs or analytics.
- No production exposure of Medplum admin console or internal service ports.
