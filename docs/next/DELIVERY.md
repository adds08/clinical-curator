# Clinical Curator Next • Phased implementation plan

Execute [the coding assignment](DEEPSEEK.md) in clinical-curator-next. Use synthetic data throughout. Start with the running app.

## Source of truth

| Question | Reference |
| --- | --- |
| What does it look like? | [Design system](../../designs/workspace-preview/DESIGN-SYSTEM.md), [chart walkthrough](CLINICAL-WORKSTATION.md), private [directory](https://clinical-curator-studio-np.urban-infrac-7653.chatgpt.site/#emr/patients), [workstation](https://clinical-curator-studio-np.urban-infrac-7653.chatgpt.site/#emr/chart/0), [PHR](https://clinical-curator-studio-np.urban-infrac-7653.chatgpt.site/#patient), [practitioner](https://clinical-curator-studio-np.urban-infrac-7653.chatgpt.site/#doctor), [operations](https://clinical-curator-studio-np.urban-infrac-7653.chatgpt.site/#ops) |
| What must it do? | [Acceptance scenarios W01–W13](WORKFLOWS.md), PRODUCT.md in Next and the tickets below. Include exceptions and cross-app handoffs. |
| What owns each fact? | [Architecture](ARCHITECTURE.md). The store decision, authoritative guide package and deployment budget require evidence. |
| What can we claim? | [Prior findings](START.md) and [actor ledger](np-core-coverage.json). Start every Next claim unverified. Evidence from the original project stays separate. |
| What runs today? | README.md, package.json, 001.sql, domain.ts, auth.ts, server.ts, ui.js, setup.ts, integration.test.ts and browser.test.mjs in Next. Reinspect on each restart. |

When both repositories are present the local design reference is `../clinical-curator/designs/workspace-preview/site/dist/index.html`. Open locally with the same hash routes. The relevant layout is in review.js, review.css and system.css, tables in grid.js and grid.css, chart in workstation.js and workstation.css. The mobile PHR is a starting reference. Preserve approved styles and improve incomplete workflows. The source checkout is separate from the old repository. If unavailable, use the design guide and record visual comparisons still owed. Never couple Next's runtime or CI to a sibling checkout or a private URL.

## Delivery model

Keep the existing working proof available while replacing it incrementally. One TypeScript modular application, PostgreSQL and a clearly bounded clinical repository decision. Prefer current Fastify, Zod and pg until a measured constraint justifies replacement. Proposed default for EMR and admin is React with TypeScript and TanStack Table. Proposed default for mobile is React Native with Expo and a web preview for PHR and practitioner. Use a single package manager and lockfile. Validate framework compatibility with installed versions first. Share typed contracts, design tokens, entitlement logic and tested domain behavior. Use platform-appropriate components and navigation. Four app entry points do not imply four backend services.

For each ticket, the named module owns its implementation and tests. DeepSeek executes technical work. The product owner reviews interaction changes. Clinical owners verify affected workflows. Integration partners verify their interfaces. Record missing external review separately from engineering completion.

### P0 • Ship the first two working screens locally

- P0.1 Implement the signed-in EMR directory in apps/emr and mount it through the existing entry point. Follow ui.js and server.ts for session and action wiring. Build the compact header, collapsible sidebar, bordered TanStack grid with sticky headers, contained scrolling, search, paging and selected patient preview. Use the existing search action and authorized chart access. Prevent stale search results from replacing newer ones. Extend browser.test.mjs to sign in, search, open a matching patient, return and recover from no results. Verify existing registration, queue and note flows still work.
- P0.2 Implement the Expo apps/phr entry point, Home, Appointments and Records with a typed synthetic provider. Show a demo label, selected family member, next visit and released report. Switching family member must clear previous details and refresh both tabs. Test two people, an empty list and denied access. Run a preview and record the exact launch command.
- P0.3 Write runnable TypeScript contract tests for a replaceable clinical repository using synthetic R4 Patient → Encounter → Observation → DiagnosticReport references. Exercise version conflicts, search and cross-site denial with a test adapter. Keep test storage isolated. Run the same suite against approved candidates when available. Test doubles give no evidence of production conformance.

**Exit** — Verify both screens and the contract suite. Continue independent UI work if a device or external dependency is unavailable. Keep the existing clinical writer until ownership, validation, restore, migration and rollback are verified and approved.

### P1 • Extend the working apps and shared components

- P1.1 Extract shared tokens and accessible controls. Match IBM Plex Sans, navy collapsible rail, 48 px desktop header, modest corners, header filters, cell borders, sticky headers, pinned identity, in-grid scrolling and persistent pagination. Test sidebar, focus, table state, empty results and error recovery. Keep patient touch controls comfortably sized and screen-reader labeled.
- P1.2 Extend the P0.1 directory and its authorized search API. Preserve filters and scroll through a chart round trip. Include bilingual search, MRN, phone, DOB, paging, sort, columns and named views. Implement unsupported filters server-side before advertising them across the full population. Do not filter only the visible page.
- P1.3 Extend P0.2 with Messages and Account. Keep the typed demo provider until authenticated patient APIs are ready. Show the selected individual, upcoming visit, recent released report, personal reading and family selection. Design loading, no visits, unavailable network, expired session and permission denial. Separate identity switching from staff access. No inactive controls disguised as working features.
- P1.4 Establish practitioner and admin launch surfaces. Preserve one independent navigation stack per app. Document actual launch commands. Add mobile component tests and desktop browser tests. Capture screenshots of the two first screens with populated and empty states. Do not count browser resizing as a native device test.

**First visible checkpoint** — the user can open the EMR, search the seeded directory, open a chart and return, and independently launch the mobile PHR and switch between two synthetic people. Record which data is connected and which is still simulated. Continue to P2 without waiting for cosmetic confirmation.

### P2 • Identity, authorization and registration — W01, W02, W10

- P2.1 Define tenant, facility, staff membership, user, patient, guardian, provider and organization boundaries. Enforce access on every server request, including list counts, identifiers, exports, attachments and queues. Add negative integration tests with two facilities, unrelated patients and expired memberships. Implement staff invitation, verification, suspension and revocation in admin for local evaluation.
- P2.2 Model names in both scripts, identifiers with issuing system, contact details, address, recorded birth date or uncertainty, emergency contact and provenance. Use additive migrations after 001.sql. Support unknown demographics without inventing a date or phone. Gregorian storage and explicit Nepal-local display. Validate BS conversions against approved fixtures before enabling dual entry.
- P2.3 Deliver search-before-create, potential matches, side-by-side comparison, verified reuse, manual review, correction with reason and reversible merge planning. Prevent unintended duplicate creation under concurrency. Require authorized human review for merge and unmerge. Preserve aliases, provenance and downstream reference checks.
- P2.4 Connect PHR enrollment and verified linkage to a local identity adapter. Issue scoped patient sessions distinct from staff. On family switch cancel stale requests and clear scoped caches. Prove revoked access, blocked cross-person reads, logout, deep links and session expiry. Never use phone possession or a name match alone to grant chart access.

**Exit** — two people with similar identifiers are safely distinguishable, a registration can be corrected with an audit trail and a revoked guardian cannot retrieve the chart by any connected route.

### P3 • One appointment across three apps — W03, W09

- P3.1 Build the service, practitioner, room, availability, exception and booking model. Separate appointment status from encounter status. Proposed transitions are proposed → booked → arrived → fulfilled, with cancellation and no-show branches. Keep change history and booking identifiers. Record local time, time zone and source.
- P3.2 Implement practitioner availability and EMR day/week/resource calendar with keyboard-accessible alternatives, department and provider filters, waitlist, walk-in, reassignment and check-in. Add PHR search by facility, specialty and clinician, slot selection, review, confirmation, reschedule and cancellation.
- P3.3 Use one reservation transaction with a database-enforced conflict rule across all writers. Make retries idempotent. A failed reschedule preserves the original booking. Reject invalid state transitions and unauthorized reassignment. Show who changed what. Keep notifications local in tests.
- P3.4 Demonstrate a family member booking in PHR, clinician viewing it, reception verifying identity and checking in, and exactly one linked encounter entering the correct queue. Test parallel requests, duplicate taps, time conversion, cancellation, late arrivals and network recovery.

**Exit** — three authenticated perspectives agree after reload. Two simultaneous requests for the last slot produce one booking and a recoverable conflict. Keep the existing walk-in path functional.

### P4 • Workstation and first closed loop — W04, W05, W10

- P4.1 Port the approved workstation using CLINICAL-WORKSTATION.md. Implement persistent identity, allergies, search and timeline, chart tabs, split editor, native mobile note switch, problems, history, care plans, documents and vitals with source-aware trends. Separate unknown values from negative findings.
- P4.2 Scope drafts by tenant, patient, encounter and author. Test interruption, recovery, simultaneous edits, attributable signature and amendments preserving the original. Carry pending follow-up to a named owner. Validate role checks for signing and completion.
- P4.3 Connect one laboratory order through specimen, accession, rejection or recollection, observation, verification, report, clinician review, policy-controlled patient release, amendment and acknowledgement. Distinguish finalization, release and review. Prove that unreleased material cannot leak in documents, history, search, notifications, exports or previews.
- P4.4 Implement the first exchange contract with independently validated examples and adverse cases using the selected repository. Include references, updates, version checks, provenance and controlled replay. No automatic change of release state during synchronization.

**Exit** — run the first vertical scenario in WORKFLOWS.md under different authenticated accounts. Provide an ordered event trace, negative-test results and rollback demonstration.

### P5 • Outpatient completion — depends on P4

- P5.1 Pharmacy and nursing own W06. Implement medication history, reconciliation, prescription lifecycle, pharmacist review, dispense, partial fill, reversal, inventory trace, administration, held or missed dose and discharge review. Keep decision-support content disabled until reviewed by qualified owners. Exercise conflicting orders, unavailable stock, overrides and corrections.
- P5.2 Diagnostics and continuity teams complete W05 and W09. Add modality queues, imaging study links, amended reports, outstanding results, referral return, failed teleconsultation, referral closure and unacknowledged escalation. Define LIS, PACS and messaging partner contracts with synthetic simulators.
- P5.3 Complete practitioner mobile rounds, agenda, inbox, multi-practice access and delegated coverage. Complete patient records, reports, messaging, prescriptions, sharing, correction requests, coverage and accessible downloads. Test lost connectivity, device change and wrong-person prevention.
- P5.4 Implement outpatient charges, receipts, split payers, reversals and balance reconciliation. Provide a trace from consultation to ordered service, provided service and paid charge. Test duplicates, refunds and payment uncertainty using a local adapter.

**Exit** — demonstrate a complete synthetic outpatient day, including exceptions, with independent clinical, patient and finance perspectives. Record clinical review still owed.

### P6 • Hospital pathways — depends on P4 and relevant P5 coverage

- P6.1 Emergency and ADT own W07. Implement triage, reassessment, anonymous arrivals, admission, transfer, bed state and turnover, handover, discharge and referral. Resolve the current one-active-visit constraint explicitly before supporting concurrent services. Prevent simultaneous bed assignments.
- P6.2 Inpatient nursing owns charting, observations, ward rounds, task assignment, intake/output, medication administration, bedside identity checks, discharge reconciliation and pending result ownership. Test shift changes, interrupted rounds and transfer during active treatment.
- P6.3 Deliver W08 as separate reviewed pathways for ICU and device data, theatre and anaesthesia, blood component traceability, maternity and linked newborns, vital events, infection prevention, rehabilitation, nutrition, dental, dialysis and mental health. For each, identify a department owner, required fields, exceptions, safety hazards and integration dependencies. Generic worklist completion does not pass specialty acceptance.

**Exit** — witnessed synthetic admission through discharge, unresolved-order transfer, downtime recovery and department-specific exception replays. Record unresolved requirements per facility.

### P7 • Enterprise operations and external partners — depends on P2, P3 and affected clinical owners

- P7.1 Finance completes W11. Implement tariffs, eligibility, authorization, claim submission, denial, resubmission, remittance and ledger reconciliation. Keep HIB and SSF exchanges behind separately versioned sandbox adapters pending partner contracts.
- P7.2 Operations completes W12. Implement purchase → receipt → stock movement → return/recall with lot and expiry evidence. Add equipment maintenance, sterile supply, housekeeping, transport, rostering, payroll and accounting boundaries. Test reversal, separation of duties and reconciliation.
- P7.3 Admin owns configuration, facility and department catalogs, staff permissions, audit review, reporting definitions, quality metrics and interface monitoring. Map required Nepal reports with local stakeholders and reconcile aggregates to authorized records. Do not fabricate reporting codes, identifiers or official submissions.

**Exit** — trace an operational transaction end to end, reconcile synthetic financial and inventory totals and distinguish tested adapters from pending integrations.

### P8 • FHIR coverage, custom definitions and MCP — starts in P0, closes after applicable workflows

- P8.1 Maintain field maps for every workflow. Include path, cardinality, terminology, units, missing-data policy, references, source authority, transforms and test IDs. Pin the approved guide, dependencies and checksum. The current ledger tracks 35 candidate profiles across 23 resource types. Validate Server, Creator and Consumer separately. Require full applicable server scope, truthful per-client declarations, required interactions and search combinations, instance validation, terminology checks and independent round trips. Never infer conformance from a matching name or count.
- P8.2 Version locally owned profiles, extensions, terminology and search definitions under a controlled canonical namespace. Demonstrate inherited rules, supported elements, backward compatibility, patient export and import, duplicate detection and conflict handling. Separate operational data that has no agreed clinical exchange mapping.
- P8.3 Maintain an action registry from the first API change. Include action ID, schema, allowed actor and purpose, resource scope, confirmation, audit, idempotency and MCP eligibility. Exclude by default. Implement an optional, disabled-by-default MCP adapter using the same authorized commands. Start with synthetic read-only tools and booking proposals. Test invalid arguments, unauthorized patient context, expired grants, prompt injection in retrieved text, stale confirmation and replay. No direct database tools, raw privileged FHIR writes, clinical signing or unattended high-risk actions.

**Exit** — build-specific scope report and evidence per actor. A pending upstream distribution, unverified partner or disabled tool is reported explicitly. Keep MCP independently deployable or disabled without blocking normal EMR work.

### P9 • Production readiness and release — W13, all applicable predecessors

- P9.1 Validate additive migrations, identity crosswalks, data counts, references and file hashes on a disposable clone. Rehearse one-owner cutover and rollback with write reconciliation. Never reset the source database to fix a failed test.
- P9.2 Separate development setup, test fixtures, runtime credentials and migration permissions. Provide reproducible builds, deployment manifests, health checks, redacted telemetry, incident procedures, dependency inventory, restore drills and explicit recovery objectives. Evaluate load with concurrent registration, chart, orders, report and appointment activity. Report measured latency percentiles, errors, CPU, memory and database plans with dataset and environment. Obtain agreed thresholds before making performance claims.
- P9.3 Validate accessibility, keyboard and screen reader use, English and Nepali content, common desktop sizes and actual Android/iOS devices. Record pending native signing and device tests separately. Obtain privacy, security, clinical, integration and facility-specific review. Keep pilot approval and live deployment manual.

**Exit** — present release evidence, open risks, responsible owners, rollback triggers and a go/no-go recommendation. No automated release or real patient use.

## Common completion criteria

Each ticket needs a tested user action, backend authorization where applicable, visible success and failure states, validation, empty and loading states, audit event, appropriate data mapping, changed files, repeatable verification and rollback guidance. Separate design, local engineering, external verification and deployment state. Demonstrate persistence after restart for connected features. Do not mark simulated or unavailable capabilities complete.

Update [progress](PROGRESS.md) after each ticket. Use identifiers P0.1 through P9.3. Implement large tickets in runnable increments. Run focused checks during development and the full relevant suite at each phase boundary. Never redefine a failing test solely to accept a regression. Keep evidence minimal and exclude credentials, patient data, generated dependencies and large build outputs.
