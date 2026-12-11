# Feature Completion Plan — "make sure all features work"

**Status:** Wave 1 COMPLETE (2026-12-11) — §3.1 organizations, §3.8 notifications
(+ server hooks), §3.9 health tips, §3.12 profile (change-password, persistence,
fakes removed, hardcoded stats deleted), §3.3 telemedicine honest-unavailable
disposition, §3.7 ambulance demo labeling, §3.16 AI-triage disclaimer, orphan
sweep (G5) + RouteNames cleanup (G6), and G1 reverse projection. Verified:
138/138 clinical tests, analyze clean, both web builds. See FEATURE_TRACKER work
log. **Remaining:** wave 2 (§3.2 schedule/appointment end-to-end + `bookSlot`
race), wave 3 (§3.4/§3.5/§3.6 + G2 mirror extension), wave 4 (G4 audit-loop
design, §3.15 payments).
**Hard requirement:** FHIR correctness everywhere (see `FHIR_PLAN.md`). UI direction:
`UIUX_PLAN.md` (Material 3). This plan makes every feature real.

**Definition of "works":** (a) UI shows real data from the canonical store/server,
(b) writes persist locally AND server-side where a server path exists, (c) no hardcoded
demo content in the path, (d) empty/loading/error states exist, (e) reachable from the
router, (f) at least one test or screenshot-harness check.

---

## 1. Baseline facts (verified by audit, 2026-12-10)

- **The clinical app is almost entirely local-first.** Server calls exist in exactly
  **5 files**: `auth_provider.dart`, `fhir_sync_service.dart`, `verification_watcher.dart`,
  `ambulance_provider.dart` (+ the new session wiring). Everything else reads/writes
  ~28 Hive boxes via `DatabaseService`.
- **`FhirSyncService`** syncs 11 FHIR types on startup/resume/connectivity/5-min timer;
  **`TypedBoxFhirMirror`** one-way mirrors only encounters/conditions/appointments.
- **Seeding divergence:** `ENV=mock` → `MockSeed` (demo patients Arjun/Sunita/…);
  otherwise `ReferenceSeed` = admin user + 5 Kathmandu hospitals + RBAC rows **only** —
  no practitioners, slots, tips, or notifications. Consequence: **notifications, health
  tips, and most catalogs are EMPTY in dev/prod** unless the server populates them.
- **Already working (don't rebuild):** medical records / chart / vitals (read
  `fhir_resources`, clinician writes sync both ways), consent management (syncs),
  admin console (100% server-wired), ambulance (hybrid local+server, but see §3.7).
- **Fixed 2026-12-10 (security session):** auth on every endpoint + JWT sessions;
  encounter/condition/appointment sync mirroring + backfill; un-awaited vitals writes;
  notification IDOR; WebRTC signaling auth (though the app doesn't use it yet — §3.3).

## 2. Systemic gaps (cross-cutting)

| # | Gap | Detail | Fix |
|---|---|---|---|
| G1 | **No reverse projection** | Server-pulled FHIR rows land in `fhir_resources`; typed boxes/UI never update → cross-device changes invisible (booked on phone A, missing on phone B) | Sync-service projection: pulled Encounter/Condition/Appointment → upsert typed boxes by `fhirId` |
| G2 | **Mirror coverage incomplete** | Typed `procedures`, `medicationRequests`, `serviceRequests`, `compositions` rows never sync | Extend `TypedBoxFhirMirror` to these types (Procedures→FHIR Procedure… note: Procedure/Composition aren't in `kSyncResourceTypes` — extend server allowlist too, with codegen-free JSON path) |
| G3 | **Slots never sync** | `scheduleSlots` typed box is local-only → cross-device double-booking, stale availability | `schedule.*` endpoint wiring (§3.2) |
| G4 | **Broken audit loop** | Client `AuditLogger` writes local box only; server `audit.record` unused → admin audit-log screen misses all clinical-app events | Ship security-relevant client events to `audit.record` (now admin-only — needs a non-admin "record own events" path or server-side generation; see FHIR/security tracker) |
| G5 | **Orphan screens** | `pharmacy_dispense_screen.dart`, `lab_ordering_screen.dart`, `ncd_tracking_screen.dart` (+ unused `ncd_provider.dart`) exist, routed nowhere | Route-or-delete sweep (§5) |
| G6 | **Dead route constants** | `RouteNames` in `packages/core/lib/router/route_names.dart` has ~15 constants never registered (router uses literal paths) | Either register names or delete constants; pick one convention |

## 3. Feature matrix

| # | Feature | Data source today | Hardcoded / mock | Gap → work | Effort |
|---|---|---|---|---|---|
| 3.1 | **Services hub / booking hub / hospitals** | Hub screens: static nav, no data. Hospitals: `organizations` box (ReferenceSeed's 5) | — | Clinical app never calls `organization.*` → admin-created orgs invisible to patients. Wire read-through: `organization.listHospitals/listPharmacies/search` → Hive cache → UI | S |
| 3.2 | **Appointments & schedule** | All local: `practitionerRoles`, `scheduleSlots`, `appointments` boxes. **No `schedule.*`/`appointment.*` call anywhere** | — | Biggest correctness gap. Clinician slots → `schedule.createSlot/updateSlot/deleteSlot/listSlots`; patient booking → `schedule.bookSlot` + `appointment.book`; cancel/complete → endpoints; local box = cache; fix `bookSlot` race server-side; reverse projection (G1) makes cross-device work | **L** |
| 3.3 | **Telemedicine** | Doctors/slots from local boxes; booking writes `appointments` box | `video_call_screen.dart:67-84` fake "Video consultation will start shortly"; **zero WebRTC/signaling code**; `webrtcSignaling.*` unused | **Decision needed:** (a) build real WebRTC (flutter_webrtc + signaling subscribe/send + room IDs from appointment + TURN for prod) — L; or (b) mark consult as "call unavailable" and remove the fake UI — S. Recommendation: (b) now, (a) as a dedicated workstream after core features | L or S |
| 3.4 | **Pharmacy** | Orders → `pharmacyOrders` box; `pharmacy.*` unused | Med catalog hardcoded `pharmacy_screen.dart:55-64`; `pharmacyName='Nepal Pharmacy'` :108 | Wire `pharmacy.createOrder/listOrders/updateStatus`; catalog from `organization.listPharmacies` + a medication source (FHIR MedicationRequest catalog or server-side catalog table); route-or-delete `pharmacy_dispense_screen` | M |
| 3.5 | **Lab** | Bookings → `labBookings` box; `labBooking.*` unused | Test catalog + prices hardcoded `lab_booking_screen.dart:33-46` | Wire `labBooking.*`; catalog server-side; **`lab_ordering_screen` (orphan) writes DiagnosticReport to fhirResources — revive it as the clinician-side ordering flow or delete** | M |
| 3.6 | **Insurance** | `insuranceClaims` box; `insurance.*` unused | Policy card `:65-77` ("Nepal Life Insurance Co.", NLI-2025-KTM-48291, Rs.5L); coverage `:132-137` | Wire `insurance.submitClaim/listClaims/updateStatus`; policy data from a server source or user-entered; remove fake policy | M |
| 3.7 | **Ambulance** | Hybrid: local box + real `ambulance.*` calls (request/updateStatus/cancel/complete) | Dispatch lifecycle **timer-simulated client-side** `ambulance_provider.dart:152-171` (2s→5s→10s fake statuses) | Server has no dispatcher/assignment — statuses pushed are fake. Options: server-side dispatch simulation (dev) or real dispatcher UI in admin app; until then label the flow "demo dispatch" honestly. Poll `listForPatient`/`getById` for state | S–M |
| 3.8 | **Notifications / Alerts tab** | `notificationRecords` box filtered by email; `notification.*` unused; `notification_provider.dart` exists but **no screen uses it** | Rows only from `mock_seed.dart:736-840` → **empty in dev/prod** | Wire `notification.listForUser/markAsRead/getUnreadCount` (read-through cache); **server must generate events** (appointment booked/cancelled, lab result, verification approved…) — add hooks in the relevant server endpoints writing `NotificationRecord` rows | M |
| 3.9 | **Health tips** | `healthTips` box only; `healthTip.listAll/listByCategory` unused by app | Newsletter subscribe is toast-only `:238-253` | Only MockSeed fills the box → **empty in prod despite admin publishing**. Read-through: `healthTip.listAll/listByCategory` → cache → UI. Wire subscribe to a server endpoint or remove | S–M |
| 3.10 | **Consent** | Consent FHIR in `fhir_resources`, `syncStatus=1` → **actually syncs** | — | Works one-way. Follow-up: server-enforced consent on reads/exports (security tracker) | S (done) |
| 3.11 | **Records / vitals / chart** | `patient_data_provider` + `emr_providers` read `fhir_resources` (vitals/labs/conditions/meds/encounters/immunizations/allergies/reports) + `appointments` box; clinician writes sync both ways | Stale "mock fallback" comment `medical_records_screen:214` (code is real) | Mostly works. Work: reverse projection (G1), chart/detail merge + `fl_chart` trends (UIUX §5.4), PDF export stays local | S |
| 3.12 | **Profile / settings** | Theme persisted (SharedPreferences); logout works (session + local) | **No changePassword UI** despite endpoint; ephemeral setState toggles (biometric, hide-profile, notif prefs — not persisted); fake 2FA drawer `:303-358`; fake Live Chat `:360-433`; backup export/import stub toasts `:435-447`; language drawer not persisted; clinician settings hardcoded "Cardiology & Internal Medicine" `:55` | Add change-password screen (endpoint ready, revokes tokens → re-login); persist all prefs; delete or wire the fakes | M |
| 3.13 | **Clinician tools** | Typed boxes + direct `fhir_resources` writes (patient detail `:1416-1804`, SOAP `:533-733`, dashboard `:622/811/840`) | — | Mirror gap G2 (procedures/medRequests/serviceRequests/compositions); add_patient writes Patient FHIR locally (syncs ✓); schedule via G3 | M |
| 3.14 | **Admin console** | **All server** (admin.*, audit.*, rbac.*, healthTip.*, organization.*, auth.*, fhirSync.purgeDemoData) | — | Works. Post-auth verification + UIUX Phase 3 rebuild only. Note: admin writes orgs/tips the clinical app never reads (loops broken — fixed by 3.1/3.9) | — |
| 3.15 | **Payments** | `domain/payments/payment_gateway.dart:38-103` MockGateway + `TODO(payments)` Khalti/Esewa skeletons | Mock gateway | Dedicated workstream when monetization is in scope; not in this plan's critical path | — |
| 3.16 | **AI triage** | `booking/screens/ai_triage_screen.dart:7-9` — "Informational placeholder… No AI integration is wired yet" | Placeholder | Remove or mark clearly as informational; AI integration is out of scope | S |

## 3.5 Veyra Health feature backlog (2026-12-11)

Features the team wants from the "Veyra Health | Clinical AI Dashboard"
reference (Dribbble 27833435). None are wired today; each becomes a work item
as its page passes the mock-first approval loop (UIUX_PLAN §0):

| Feature | Reference screen | Current gap | Notes |
|---|---|---|---|
| AI-drafted SOAP notes, clinician-signed | Review & sign | SOAP screen writes notes directly; no draft/sign-off flow, no evidence links | Needs server model: draft note + evidence segments + signature event; audit via ServerAudit |
| Evidence-linked review ("differs from source") | Review & sign | None | Link each note line to source transcript/record segment; UI pattern: amber "Differs from source" tag |
| Pre-visit brief (history, meds, allergies, conflicts flagged) | Pre-visit brief | Patient chart shows lists; no conflict flags, no "prepared from N records" | Flag medication/allergy conflicts red; source chips per row |
| Ask-AI panel with cited answers | Pre-visit brief | None | Out of scope until AI integration decision (see ai_triage placeholder); design slot reserved |
| Timeline-scaled schedule (real appointment times) | Home dashboard | Schedule tab is list-based (day filter added 2026-12-11) | Time-rail layout in page-1 template |
| "Time saved / notes faster" metrics | Home dashboard sidebar | None | Derived metric: draft time vs manual; store per-note timing server-side |
| Notes-awaiting-approval queue | Home dashboard "Needs your attention" | Admin sees verification queue only | Clinician-side attention queue: notes to review/sign, overdue follow-ups, incomplete encounters |
| Note templates | Setup nav | None | Clinic-template model + editor slots |
| Recording & consent screen | Setup nav | Ambulance/telemedicine only; no encounter recording consent UI | Pairs with consent FHIR resource (already synced) |

## 4. Sequencing (fused with UIUX_PLAN phases — rebuild a screen = wire it)

**Wave 1 — unblock empty/broken prod screens (S–M each, highest user value):**
1. Health tips read-through (3.9) + organizations read-through (3.1) — admin's work
   becomes visible to patients immediately.
2. Notifications wiring + server-side event hooks (3.8).
3. Profile: change-password + persist prefs + delete fakes (3.12).
4. Orphan sweep: route-or-delete the 3 orphan screens + dead RouteNames (G5/G6).
5. Ambulance honesty pass (3.7): label demo dispatch or build minimal server dispatch.

**Wave 2 — the big correctness item (L):**
6. Schedule/appointment end-to-end (3.2 + G3): `schedule.*` + `appointment.*` wiring,
   slot sync, `bookSlot` race fix, and **reverse projection (G1)** — do G1 first or
   together; it's what makes every cross-device feature real.

**Wave 3 — clinical completeness (M):**
7. Pharmacy (3.4), lab (3.5 + revive/delete ordering screen), insurance (3.6).
8. Mirror extension G2 (procedures/medRequests/serviceRequests/compositions + server
   allowlist) — pairs with `FHIR_PLAN.md` typed-model migration so new writers use
   `fhir_r4` from day one.
9. Telemedicine decision (3.3): recommend "honest unavailable" now, real WebRTC as a
   dedicated later workstream.

**Wave 4 — polish:**
10. AI triage disposition (3.16), payments (deferred), audit loop G4 (needs a
    server-side design: clinical-app events → server audit without granting clients
    admin rights).

Each wave interleaves with UIUX_PLAN phases 2–3 (the screens being rebuilt are the
screens being wired).

## 5. Verification per feature

- Compose stack + Playwright screenshot harness (UIUX_PLAN §6): route check at 390×852
  and 1280×800 per feature.
- E2E checklist: create → appears in list → syncs cross-device → survives restart →
  empty state when absent → queued (not lost) when server down.
- Unit/widget tests for every new provider/wiring path (clinical suite: 103 green as of
  2026-12-10; admin: add the first tests — currently 0).