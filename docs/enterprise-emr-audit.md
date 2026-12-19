# Clinical Curator enterprise EMR acceptance review

17 December 2026 · Decision for live clinical use — **NO-GO for clinics and hospitals**. Use synthetic records only. The four product roles are appropriate. The current systems demonstrate parts of a workflow, with significant gaps in both coverage and evidence. Do not sell the preview as an installed EMR or count a screen as a clinical service.

## What was reviewed

| Evidence | What it demonstrates | Remaining uncertainty |
|---|---|---|
| Private [design studio](https://clinical-curator-studio-np.urban-infrac-7653.chatgpt.site) and local design source | Four product views, local transitions and sample handoffs | In-memory state resets, unrestricted demo workspace switching, simplified one-click steps and no production authority. A demo acknowledgement, signature, payment or dispatch has no operational effect. |
| [Application inventory](inventory.md), apps/clinical_app and services/platform | Existing Expo application, Medplum-backed screens and platform endpoints | Four independent production builds have not been delivered. Production coverage of every workflow requires fresh evidence. |
| [F04 runtime evidence](architecture/medplum-capability-matrix.md) | Previously exercised synthetic authentication, membership and selected project boundaries | No comprehensive clinical role tests, national certification or independent review. |
| GET /fhir/R4/metadata through local Caddy and direct server | Both identify FHIR 4.0.1. The detailed comparison below used port 8080. | Repeat for the actual public tenant endpoint and deployed versions. The checks did not query real records or change data. |
| GET /api/conformance | A setup snapshot reports 151 seed resources checked, 108 profile claims and zero errors | Seed checks are selective. Neither field is a count of independently conformant resources. |

### Highest-priority findings

1. **Conformance evidence is overstated.** [Setup](../medplum/setup/src/index.ts#L104) writes static actor claims. [The platform](../services/platform/src/server.ts#L229) marks the saved file live. [Ops](../apps/clinical_app/src/app/%28app%29/admin/conformance.tsx#L74) renders a green status when it loads. Separate artifact installation, seed checks, endpoint declarations, independent validation and measured client behavior. Present stale, unavailable and failed states explicitly. Never add missing declarations solely to change a score.
2. **Release and ownership need end-to-end proof.** [Results](../apps/clinical_app/src/app/%28app%29/results.tsx#L53) uses communication and a report tag. [Patient policy](../medplum/access-policies/patient.json) scopes reports to a compartment. That alone does not demonstrate that pending results, observations, attachments, history and exports obey the selected release policy. Prove the complete path on isolated synthetic projects. No unauthorized disclosure was tested or established in this review.
3. **Clinical access remains too coarse for a rollout decision.** The [practitioner template](../medplum/access-policies/practitioner.json) spans numerous clinical types. Define facility, assignment, department, purpose, signer and restricted-record rules, and exercise each effective membership. Include support staff, trainees, locums, temporary cross-cover, proxies and service accounts.
4. **Clinical closure is missing evidence.** An order must end with verified fulfillment or documented cancellation and a responsible recipient. A corrected critical report must re-enter an owned review queue. A discharged patient needs follow-up for outstanding results, medicines and referrals. Test every transition under reassignment, outage, retries and conflicting edits.
5. **A hospital must keep working through failure.** Existing recovery targets and isolated tests are planning inputs. Require a witnessed restoration of charts, binaries, identities, active orders, administration records and queues, plus a staffed downtime rehearsal and reconciliation before go-live.

## Facility-specific procurement and release

These are product configurations. Local administrators must establish the applicable Nepal facility category, service mix, reporting, licensing and authority requirements. A private clinic is not automatically a ward-level facility. The [Ministry's EMR Directive 2081](https://www.mohp.gov.np/content/147/integrated-official-medical-records-system-operations-and/) and its [facility matrix, page 42](https://giwmscdnone.gov.np/media/pdf_upload/EMR%20Directive%202081_349r40t.pdf#page=42) are inputs to that mapping. Check amendments and current integration specifications with the responsible organizations before procurement.

| Configuration | Required demonstration beyond common safeguards | Decision today |
|---|---|---|
| Independent practitioner or outpatient clinic | Registration and correction, appointments and walk-ins, longitudinal chart, allergies and medicines, signed encounter, safe prescribing, outside lab and referral follow-up, receipts, summary, export, downtime and patient portal | Synthetic evaluation only |
| Multi-specialty outpatient or day facility | Same plus multiple simultaneous clinics, shared chart with scoped access, diagnostic pathways, treatment and procedure consent, observation, recovery, stock, billing and handoffs | Synthetic evaluation only |
| General hospital | Same plus 24-hour coverage, ED, ADT, bed turnover, rounds, nursing, medication administration, inpatient orders, diagnostics, pharmacy, discharge, on-call escalation, claims and any applicable theatre, transfusion or critical care services | No live admission |
| Tertiary hospital or hospital network | Same plus specialty pathways, ICU/NICU, maternity, blood services, high-volume imaging and lab integration where offered, enterprise governance, federated identity, failover, service continuity, cross-site transfers and reporting | No live deployment |

### Nepal coverage reconciliation

The directive distinguishes facility levels and separate sending and receiving roles for remote care. Use a signed worksheet per installation with all 19 rows, local applicability, responsible department, native implementation or partner, version, test case, witness and verdict. Record a reason for each excluded item. Grouped below for product planning.

| Directive row numbers | Clinical Curator coverage that must be demonstrated | Work |
|---|---|---|
| 1–2 | In-person and online intake, identity, ambulatory care and follow-up | I03–I05, C01–C08 |
| 3–4, 18 | Admission, ward and bed workflows plus a separate critical-care pathway | C09–C10, E05 |
| 5–6 | Closed-loop diagnostics, external referrals, laboratory and image exchange | C04, V02, V04, E03 |
| 7–8 | Pharmacy fulfillment and a separate general supply chain with traceable returns and recalls | C05, E02, E08 |
| 9–10 | Receiving a remote consult and providing one, with referral, documentation, handback and connectivity failure | C12, U10, E09 |
| 11–12 | Staff identity, credentials, lifecycle and vital-event registration | U03, U09, E06, E10 |
| 13–16 | Applicable HIB and SSF flows, referral closure, signed discharge documentation and patient access including applicable national portal integration | B04, C02, C06, U05–U06, E04, E09 |
| 17, 19 | Transfusion service integration and validated facility reporting | E06, E09 |

## What “100% FHIR” means for this product

Claim **complete coverage of a named, versioned clinical exchange contract** only after all its tests pass. HL7 scopes conformance to declared functionality in the [R4 conformance rules](https://hl7.org/fhir/R4/conformance-rules.html). Follow [NP Core conformance](https://fhir.digitalhealth.gov.np/core/en/conformance.html) and its [Server requirements](https://fhir.digitalhealth.gov.np/core/en/CapabilityStatement-np-core-server-capabilitystatement.html). A server claim covers every national resource profile. A specialized Creator or Consumer must explicitly declare its actual set, fully implement it and explain any reduced scope. Verify the exact authoritative package and checksum before claims.

### Observed declaration comparison

| Pinned np.core#1.0.0 server contract | Local evidence | Interpretation |
|---|---|---|
| R4 | 4.0.1 | Version matches |
| Server actor in instantiates | Absent | National server claim missing |
| Listed resource types | 23/23 | Base type names matched |
| Listed type and interaction pairs | 138/138 | Advertised only, including history and version reads |
| Required search parameter name and type pairs | 50/50 | Semantics and combinations untested |
| Recommended search parameter name and type pairs | 58/58 | Semantics and combinations untested |
| Canonical profiles in supportedProfile on their expected resource types | 0/35 | Required profile declarations missing. Does not prove the server cannot store these resources. |
| Validation, Must Support, operation behavior and client conformance | Unverified | No percentage can be inferred from metadata |

Run the following at repository root with Node 22 or newer. The audit reads only local metadata by default. A saved server instance CapabilityStatement JSON file can be passed as a positional argument for an offline comparison. The test suite uses synthetic statements. It rejects requirements artifacts as runtime evidence.

```text
node --test tooling/audit-np-core.test.mjs
node tooling/audit-np-core.mjs --details
```

Exit 1 indicates a gap or execution failure. Inspect the output. A match means proceed to behavioral validation. It does not assert certification. The comparator checks named resource-level search declarations, versions, interactions and profile declarations. It does not adjudicate global search inheritance, custom semantics, operation behavior, linked definitions, obligation extensions, terminology or validator outcomes.

### Release scorecard per actor, endpoint and build

1. **Clinical mapping.** Inventory every clinical element produced, imported or exported, including source, original ID, units, precision, author, version, subject, encounter, status, correction, confidentiality and provenance. Every element must have an R4 path or validated published extension and a round-trip assertion. Count mapped elements over all in-scope elements. Zero unmapped mandatory data, dropped content or fabricated identifiers.
2. **Profile validation.** Validate all 35 server resource profiles and applicable dependent definitions against the immutable pinned package with the HL7 validator and deployed implementation. Maintain valid, invalid, absent-data and boundary fixtures per profile, terminology expansion evidence and tests for each applicable invariant. Required failures must be rejected. Resolve discrepancies with locally transformed slices. A profile URL alone conveys a claim.
3. **Actor behavior.** Test every required operation and search with known expected matches and nonmatches, combined parameters, pagination, date cutovers and permissions. Exercise every declared optional feature. Test version conflict, transaction rollback, history, corrections and consistent error outcomes. Include the Patient national identifier systems and name plus birthdate. Track required, recommended, optional and excluded capabilities separately.
4. **Application coverage.** Prove available Must Support fields are sent and incoming fields are meaningfully processed without loss. Include FHIR REST, mobile clients, imports, jobs, Bots, exports, documents, subscriptions and MCP actions. Explicitly test unknown or provisional patients, subsequent national identity verification, BS conversion, Kathmandu midnight and partial dates. Where a national profile cannot be met, keep a valid local R4 representation and block that national claim until reconciled.
5. **Enterprise evidence.** For each enabled workflow require human acceptance and failure/recovery tests. Every safety-critical or mandatory test must pass. A skipped test, absent licensed code service or unavailable partner is outstanding evidence. Record build digest, fixture set, package and terminology versions, time, environment, named owner, expected and observed results. Preserve failure reports. Gate deployment on unresolved risks independently of FHIR scores.

### R4 modeling boundaries

| Domain | Clinical data and exchange representation | Additional authority or integration |
|---|---|---|
| Identity, provider, facility, schedule | Patient, RelatedPerson, PractitionerRole, Organization, Location, HealthcareService, Schedule, Slot, Appointment | Verified link registry, workforce and scheduling concurrency |
| Chart and longitudinal care | Encounter, EpisodeOfCare, Condition, AllergyIntolerance, Observation, ClinicalImpression, CarePlan, Goal, QuestionnaireResponse, Composition, DocumentReference, Provenance | Signed-version controls, governed templates, archival and corrections |
| Orders and diagnostics | ServiceRequest, Task, Specimen, Observation, DiagnosticReport, ImagingStudy | LIS, analyzer, PACS and DICOMweb integration, including external authoritative source and status |
| Pharmacy and nursing | Medication, MedicationRequest, MedicationDispense, MedicationAdministration, MedicationStatement, DetectedIssue, CarePlan | Validated drug knowledge, formulary, pharmacy and inventory reconciliation |
| Specialty and inpatient | Encounter.location, Location, Procedure, Device, Observation, CareTeam, Consent, Task, AdverseEvent | Device/event systems, governed specialty profiles and procedure-specific sign-off |
| Transfusion and supplies | Candidate R4 BiologicallyDerivedProduct, SupplyRequest, SupplyDelivery, Procedure and traceable observations | Confirm server support and national or partner constraints first. Retain blood service and stock ledger authority. |
| Patient access and exchange | Consent, Communication, Bundle, Composition, Binary, DocumentReference, AuditEvent and Provenance | OAuth/SMART and actual policy enforcement. Audit access and withdrawal independently. |
| Finance and reporting | Coverage, Account, ChargeItem, Claim, ClaimResponse, Invoice, PaymentReconciliation, MeasureReport | Payer-specific contracts, accounting journals, HMIS and other approved submission formats |

Use native protocols at integration boundaries where necessary. Preserve original exchange payloads and versioned mappings. Do not force passwords, session tokens, job leases, UI state, payroll, general ledger entries, waveform streams or DICOM pixel data into invented clinical resources. Maintain one clinical source of truth for each fact. A hospital may integrate an existing specialist system if the full workflow, downtime behavior and reconciliation are proven.

## Operational release decision

Start with a witnessed synthetic outpatient scenario, then a shadow workflow with approved controls, then a separately authorized limited pilot. Require an accountable owner per open order, result, referral, handover, recovery action and service outage. Test all applicable role boundaries, training, accessibility, local translations, migration counts, data export and reversal, backups, restoration, network loss and peak loads. Document risk owners, shift support and rollback thresholds. A five-service default is a packaging goal. A hospital needing failover requires a measured redundancy design and recovery evidence for its operating hours.

Use the [HL7 EHR functional model overview](https://www.hl7.org/ehrs/uv/ehrsfmr2/2025May/chapter4.html) as a functional checklist (ballot publication), [SAFER guides](https://healthit.gov/clinical-quality-and-safety/safer-guides/) as a safety review aid, and [Bahmni features](https://www.bahmni.org/feature-list) for a hospital workflow comparison. These do not establish Nepal approval. Cross-check current [HMIS guidance](https://hmis.gov.np/posts/single/health-management-information-system-hmis-guideline-2082) and [Health Insurance Board notices](https://hib.gov.np/content/359/notification-regarding-the-implementation-of-emr-system/) with local partners before enabling submissions.
