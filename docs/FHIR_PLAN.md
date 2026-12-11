# FHIR Compliance Plan — strict R4 everywhere

**Status:** plan — created 2026-12-10.
**Hard requirement (user, 2026-12-10):** *"the only thing that needs to be strict is
follow FHIR standard everywhere its necessary! for EHR, PHR!"*
Everything else in past decisions is negotiable; FHIR correctness is not.

---

## 1. Current state (verified 2026-12-10)

- **Domain model package:** `fhir: 0.12.1` — **discontinued** upstream. Used in **32
  files**: 17 repositories (`packages/data/lib/repositories/*`), providers
  (`consent_provider`, `patient_data_provider`, `user_provider`), 8 clinical screens,
  `fhir_helpers.dart` (cc_core), `mock_seed.dart`, `pdf_report_service.dart`.
- **Raw-JSON writers:** `TypedBoxFhirMirror` (encounters/conditions/appointments),
  SOAP-note writer (Condition/Observation/SOAP), mock/reference seeds — hand-built maps,
  no structural validation, one terminology inconsistency already in the wild
  (`icd-10` in the SOAP writer vs `icd-10-cm` in the mock seed).
- **Storage:** `fhir_resources.jsonData` is opaque text client- and server-side; the
  server never validates it (`fhirSync.push` stores whatever arrives).
- **No HTTP FHIR layer:** the tracker's "FHIR R4 REST API" gap stands; the app's own
  "FHIR R4" branding is currently aspirational.

## 2. Library decision: adopt FHIR-FLI `fhir_r4`

Research (2026-12-10, pub.dev + github.com/fhir-fli):

| Option | Verdict |
|---|---|
| Keep `fhir 0.12.1` | ❌ discontinued; no fixes; blocks the strict requirement |
| `fhir_r4` (FHIR-FLI) 0.15.2 | ✅ **adopt** — published 47h before research (very active), MIT, verified publisher, **same author lineage as `fhir` 0.12**, typed immutable models, JSON/YAML/XML serialization, structural invariant checks (ele-1 etc.), HL7-validator-parity narrative checks, FHIRPath/CQL/UCUM engines, `fhir_r4_db` indexed store, **and `fhir_migrate` — a tool that moves apps from `fhir` 0.12 to `fhir_r4`** |
| Raw JSON + hand discipline only | ❌ no type safety, no cardinality/required-element enforcement — fails "strict" |
| `fhir_r4b_go` / Java HAPI | ❌ wrong language for this codebase |

### 2.1 Spec-version verification — RESOLVED (2026-12-10)

**Definitive finding: `fhir_r4` 0.15.x is generated from FHIR R4B (4.3.0) structure
definitions, NOT R4 4.0.1.** The GitHub "About" line ("R4 Version of the FHIR
Specification") is a loose repo tagline; every authoritative source says R4B:

- **pub.dev metadata** (publisher-controlled): "FHIR® **R4B** resources and data types
  for Dart and Flutter" — https://pub.dev/packages/fhir_r4
- **Repo README body**: "**R4b** Version of the FHIR Specification" —
  https://github.com/fhir-fli/fhir_r4 (the README corrects the About tagline)
- **Changelog** cites R4B spec URLs and example sets —
  `https://hl7.org/fhir/R4B/datatypes.html#decimal`, `.../R4B/formats.html#choice`,
  "All 4,540 narratives in the **R4B** examples parse" —
  https://pub.dev/packages/fhir_r4/changelog
- **Every sibling in the family is explicitly R4B**, while R5/R6 siblings say R5/R6
  (the publisher is version-precise, so "R4B" is deliberate, not stale):
  `fhir_r4_at_rest` ("for FHIR R4B resources"), `fhir_r4_path` ("FHIRPath for FHIR R4B"),
  `fhir_r4_auth`, `fhir_r4_mapping`, `fhir_r4_validation`, `fhir_r4_cql`, `fhir_r4_db`,
  `fhir_r4_bulk`, `fhir_r4_cds_hooks` — https://pub.dev/publishers/fhirfli.dev/packages
- **Generator inputs**: `fhir_generator` accepts only `r4|r5|r6` and consumes the
  committed spec bundle under `fhir_r4/definitions.json/`
  (https://github.com/fhir-fli/fhir_generator); no R4-4.0.1 input exists anywhere in
  the generator repo.

**No R4-4.0.1-specific Dart package is published by FHIR-FLI** (all 42 packages of the
`fhirfli.dev` publisher checked; the "r4" family is uniformly R4B).

**Decision:** keep the `fhir_r4` adoption (table above) as the typed edge layer, with
the golden conformance suite (§4.1, `apps/clinical/test/fhir_conformance/`) as the
R4-4.0.1 guarantee. Rationale:

1. **Per-resource delta expectation (R4B → R4 4.0.1) for the 11 emitted types** —
   Patient, Practitioner, Observation, Encounter, Condition, Appointment, Consent,
   MedicationRequest, AllergyIntolerance, Immunization, DiagnosticReport: R4B's changes
   over R4 are additive (new *optional* elements, extended value sets) with **no new
   required elements** for these types, and every element/code/value-set this app emits
   exists identically in R4 4.0.1:
   - *Encounter*: `status` (event-status), `class` (v3-ActCode), `subject`,
     `participant`, `period`, `serviceProvider`, `reasonCode` — all present in R4 4.0.1.
   - *Condition*: `clinicalStatus`/`verificationStatus` (condition-clinical /
     condition-ver-status — same codes in both versions), `code`
     (`http://hl7.org/fhir/sid/icd-10-cm`), `subject`, `onsetDateTime`,
     `abatementDateTime`, `recordedDate`, `severity`, `encounter`, `asserter`, `note`
     — all present in R4 4.0.1.
   - *Appointment*: `status` (appointmentstatus — booked/cancelled/fulfilled/checked-in/
     arrived all exist in R4 4.0.1), `appointmentType`, `specialty`, `description`,
     `start`, `end`, `minutesDuration`, `created`, `participant` — all present in
     R4 4.0.1.
   - *Patient/Practitioner/Observation/Consent/MedicationRequest/AllergyIntolerance/
     Immunization/DiagnosticReport*: the emitted subsets (LOINC/UCUM/vital-signs
     codings, consent scopes/actions, medication requests, immunizations, reports) are
     unchanged between R4 4.0.1 and R4B.
   Therefore R4B-modeled output that uses only R4-present elements **is** R4-4.0.1-valid.
2. **The golden tests prove it per resource instead of assuming it** — they pin the
   app's emitted JSON to hand-written R4 4.0.1 expectations and fail on any drift
   toward R4B-only shapes (new elements, changed systems/codes).
3. **Migration guardrail:** §5 work must construct typed models using only
   R4-4.0.1-present elements; the value-set appendix + golden suite are the enforcement.

## 3. Architecture: typed edge layer, JSON storage (unchanged)

- **Storage stays raw JSON** (`fhir_resources.jsonData`, server text column, sync wire
  format). No schema/migration/sync changes — `fhir_r4` objects are constructed/parsed at
  the **edges** (writes and reads), serialized to JSON for storage.
- Every resource the app *creates* goes through a typed `fhir_r4` model:
  `TypedBoxFhirMirror`, SOAP writer, seeds, repositories, providers. Hand-written map
  literals for FHIR resources are banned in new code (lint via review).
- Every resource the app *reads* for domain logic parses through `fhir_r4`
  (`Resource.fromJson`) instead of ad-hoc `jsonDecode` + key poking.

## 4. Strictness enforcement (the "strict" part)

1. **Golden-file conformance suite** (`apps/clinical/test/fhir_conformance/` — landed
   2026-12-10 with 16 deterministic tests; the mirror builders live app-side, so the
   suite lives with them):
   one canonical example per emitted resource type, stored as expected R4 4.0.1 JSON;
   tests assert the app's serializers produce exactly those shapes — required elements
   present, cardinality respected, terminology system URLs exact
   (`http://hl7.org/fhir/sid/icd-10-cm`, `http://loinc.org`, `http://snomed.info/sct`,
   `http://terminology.hl7.org/CodeSystem/...`), date/time formats (ISO 8601 with offset
   rules), `id` format, `meta` handling, `resourceType` casing.
2. **Per-resource value-set table** in this doc's appendix (below): the codes the app
   actually emits (Encounter.status/class, Condition.clinicalStatus/verificationStatus,
   Appointment.status, Observation.category, Consent.status/provision…) with their
   systems — each golden test checks against it.
3. **Terminology consistency fix:** standardize ICD-10 → `http://hl7.org/fhir/sid/icd-10-cm`
   everywhere (SOAP writer today emits `icd-10`); SNOMED for encounter reason codes;
   LOINC for vitals/SOAP (already correct).
4. **Server-side light validation on `fhirSync.push`** (follow-up, small): parse
   `jsonData`, assert `resourceType` matches the row and `meta.lastUpdated` parses —
   reject malformed payloads instead of storing them. Full structural validation
   server-side deferred (Dart-only stack; see §6 options).
5. **CI gate:** the conformance suite runs in the existing Flutter test job; it fails the
   build on any shape drift.

### 4.1 Addendum — appointment conformance hardening (2026-12-11)

Audit of `TypedBoxFhirMirror` / `fhir_reverse_projection` against R4 4.0.1
Appointment found and fixed two genuine mismatches (golden tests updated to
pin them):

1. **`appointmentType` blank handling** — the builder used to emit
   `appointmentType: [{'text': ''}]` for an empty local value; a CodeableConcept
   with empty text is invalid R4. The element is now omitted when blank
   (`appointmentType` is 0..1 in R4). Pinned by
   `test/fhir_conformance/appointment_golden_test.dart` ("optional elements
   are omitted when absent").
2. **`'pending'` status** — `'pending'` is not a valid `appointmentstatus`
   code (http://hl7.org/fhir/ValueSet/appointmentstatus), so the mirror now
   maps local `'pending'` → `'booked'` instead of emitting garbage. No local
   writer emits `'pending'` for `AppointmentLocal` today; this closes the
   latent hole. Pinned by `value_set_conformance_test.dart`.

New/updated golden tests pin:

- **Booking-flow round-trip** (`test/domain/services/fhir_reverse_projection_test.dart`):
  the exact field set `AppointmentNotifier.bookAppointment` writes
  (fhirId, patientRef, practitionerRef, status `'booked'`, scheduledAt,
  durationMinutes 30, patient/practitioner display names) through the *public*
  `buildAppointmentJson` + meta wrapper and back through
  `appointmentFromFhirJson`; `'completed'` round-trips as
  `fulfilled → completed`.
- **Required elements** (appointment golden): `resourceType`, non-empty `id`,
  `status` ∈ R4 appointmentstatus, parseable `start`/`end`, `minutesDuration`,
  two participants with `actor.reference` (`Patient/…`, `Practitioner/…`) and
  participation `status: 'accepted'`.
- **Symmetric status table** (appointment golden): local↔FHIR both directions
  for booked/cancelled/completed↔fulfilled/checked-in/arrived/fulfilled.
- **Value sets** (`value_set_conformance_test.dart`): every emitted status ∈
  the full R4 appointmentstatus code set (`appointmentStatusR4Codes` in
  `golden_fixtures.dart`, superset of the Appendix A row); unknown statuses
  fall back to a valid code; Appointment emits no terminology `system` URLs
  (status is a plain code, not a CodeableConcept).
- Encounter/Condition goldens are unchanged (no regressions).

## 5. Migration path (`fhir 0.12.1` → `fhir_r4`)

Order (each step keeps the workspace green; `fhir_migrate` output is a starting point,
not gospel):

1. `packages/core` — `fhir_helpers.dart` (shared parsing helpers) onto `fhir_r4`.
2. `packages/fhir_models` — collection-adjacent helpers; add the conformance suite
   skeleton + value-set table.
3. `packages/data` — 17 repositories, one PR-sized batch per resource family
   (patient/practitioner → encounter/condition/observation → consent/medication → rest).
   JSON output must stay byte-compatible with existing stored data where feasible
   (sync compat); golden tests catch drift.
4. `apps/clinical` — providers + 8 screens (consent, patient data, user provider,
   registration/signup, dashboard, records, detail, add-patient/management, PDF service).
5. `packages/data` seeds (`mock_seed`, `reference_seed`) — typed construction; fix the
   `icd-10`/`icd-10-cm` inconsistency here too.
6. Remove `fhir: 0.12.1` from all pubspecs; `melos run analyze` + full test suite.

Est.: 4–6 working days (mechanical but broad; `fhir_migrate` + golden tests de-risk it).

## 6. Future FHIR work (tracked, NOT in this plan's critical path)

- **HTTP FHIR R4 REST layer** (tracker next-step): `fhir_at_rest` (FHIR-FLI) client +
  Serverpod endpoint exposing `/fhir/Patient/{id}`-style routes — unlocks real EHR
  interop and the "FHIR R4" branding claim.
- **SMART on FHIR** third-party access: `fhir_auth` (FHIR-FLI) when external apps need
  scoped access (pairs with the tenant/consent workstream).
- **Indexed local FHIR store:** evaluate `fhir_r4_db`/`fhir_db` (FHIR-FLI) to replace the
  O(n) box scans in the sync service and mirror; big win at scale, but a storage-layer
  migration — evaluate after Phase 2 of the UI plan, not before.
- **Full structural validation in CI:** if the golden suite outgrows hand-maintained
  expectations, run HL7's official validator (Java/TS) over golden outputs in a CI step.
- **Reference:** `scarab` (FHIR-FLI, "lightweight EHR in Dart/Flutter", updated Dec 2026)
  — study its EHR patterns when building the chart/encounter features.

## Appendix A — value sets the app emits (seed for golden tests)

| Resource | Element | System | Codes used today |
|---|---|---|---|
| Encounter | `status` | `http://hl7.org/fhir/event-status` (R4 value set) | planned, arrived, triaged, in-progress, onleave, finished, cancelled |
| Encounter | `class` | `http://terminology.hl7.org/CodeSystem/v3-ActCode` | AMB, EMER, IMP, OBSENC |
| Encounter | `reasonCode` | `http://snomed.info/sct` | 185349003, 390906007, 30989003, 424441002, 46635009, 195951007, 197480006 |
| Condition | `clinicalStatus` | `.../CodeSystem/condition-clinical` | active, recurrence, relapse, inactive, remission, resolved |
| Condition | `verificationStatus` | `.../CodeSystem/condition-ver-status` | unconfirmed, provisional, differential, confirmed |
| Condition | `code` | `http://hl7.org/fhir/sid/icd-10-cm` | (user-entered ICD-10-CM) |
| Observation | `category` | `.../CodeSystem/observation-category` | vital-signs |
| Observation | `code` | `http://loinc.org` | 8867-4, 85354-9 (+8480-6/8462-4), 8310-5, 2708-6, 9279-1, 29463-7, 8302-2, 34109-9 (SOAP) |
| Observation | units | `http://unitsofmeasure.org` | /min, mm[Hg], Cel, %, kg, cm |
| Appointment | `status` | `http://hl7.org/fhir/event-status` (appointmentstatus) | booked, cancelled, fulfilled (←local 'completed'), checked-in, arrived |
| Consent | `status`/`provision` | consentscope / consentcategorycodes / v3-ParticipationType / consentaction | per `mock_seed._consent` |

*(Table is the seed, not the ceiling — golden tests extend it per resource.)*