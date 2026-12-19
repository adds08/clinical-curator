# Proposed architecture and implementation sequence

**Decision status** — planning proposal for clinical-curator-next. Keep the approved UI contract. The clinical store choice, production hosting and workflow permissions are pending review. No runtime changes are authorized by this document.

## Deployment and ownership

Keep one modular TypeScript application and PostgreSQL as the core. Serve four separate web entry points and prepare independent practitioner and patient mobile builds. Share domain contracts, design tokens and permission-aware UI. Scale processes only when workload, availability or isolation evidence requires it. Do not start with a service per department, a broker, a separate analytics database or an MCP daemon.

**Recommended decision to test first** — use a maintained R4 repository behind the application for authoritative clinical resources. Evaluate Medplum as the first candidate because there is local synthetic evidence. Do not assume it meets NP Core. Measure its actual process, database, cache and storage dependencies. An existing deployment could supply the repository. If it fails mandatory validation, tenancy, support, recovery or cost gates, evaluate another maintained R4 implementation or a funded native adapter. A native option retains PostgreSQL ownership and requires explicit implementation of the declared FHIR behaviors. Never ship both ownership models for one fact.

| Owner | Durable state | Constraint |
| --- | --- | --- |
| Selected clinical store | Patient identity, encounters, clinical facts, orders, report versions, signed clinical documents and related provenance | Only one writer path per transition. Preserve identifiers, references and source versions. If an external lab or PACS is authoritative, define the boundary and reconciliation explicitly. |
| Application PostgreSQL | Membership mappings, workflow assignments, idempotency, outbox, retries, view preferences, release decisions and operational ledgers | Link to stable clinical IDs. A search projection is disposable and carries the source version. Never use a stale projection to authorize disclosure. |
| Identity authority | Accounts, authentication and credential lifecycle | Use one approved authority. Map authenticated subject to current facility and membership server-side. Local bootstrap accounts stay development-only. |
| File or imaging authority | Clinical binaries, scans, images, hashes and retention | Keep secure references with the chart. Enforce release and access on retrieval. Test coordinated restore. |
| External partners | National registries, payers, lab instruments, PACS and reporting destinations | Version contracts, validate sender identity, track acknowledgements and reconcile lost or repeated deliveries. |

Next currently owns patients, visits and notes locally. Preserve that working baseline during evaluation. With an external clinical owner, plan an export, deterministic ID crosswalk, validation, counts and content comparison, write freeze, cutover and rollback rehearsal. Retire redundant clinical writes only after acceptance. Never migrate real records in a planning exercise.

## Target source layout

Proposed future modules, separate from today's flat proof of concept.

```text
apps/
  emr/             hospital desktop and tablet
  practitioner/    clinical practice and mobile
  phr/             patient and guardian access
  ops/             administration and operations
  api/             Fastify composition root and transport
packages/
  ui/              tokens, grids, shell, responsive patterns
  contracts/       versioned commands, events and view models
  policy/          membership, purpose, consent, release, emergency access
  clinical/        identity, encounters, chart, orders, results, medicines
  operations/      scheduling, ADT, workforce, stores, billing and claims
  fhir/            actor manifests, mappings, profiles, terminology, validation
  integrations/    lab, imaging, payer, reporting and device adapters
  mcp/             future scoped tool adapter
  persistence/     repositories, transactional outbox, projection rebuild
db/migrations/     additive numbered migrations, preconditions and rollback notes
tests/             unit, contracts, negative policy, integration, UI, load, recovery
deploy/            local stack, release manifests, health and restore procedures
docs/              decisions, workflow maps, safety evidence and runbooks
```

Introduce boundaries incrementally. Keep the current server.ts transport until extraction is tested. Separate domain.ts actions by workflow, move SQL behind repositories and use append-only migrations after 001.sql. Replace ui.js by approved screens one route at a time. Keep tests running between changes. Avoid empty package scaffolding.

## Request and interoperability contracts

- Web, mobile, approved FHIR clients and future MCP tools must reach the same authorization and domain rules. Resolve authenticated principal, organization, facility, role, patient relationship, purpose, scope and current consent on the server. Reject unauthorized direct repository paths. Enforce equivalent policies on reads, writes, attachments, history, exports and workers.
- Example command `results.release` takes encounter, report ID, expected version, release decision and idempotency key. Verify identity, report status, reviewer authority and restrictions. Record an attributable decision, update authorized projections, queue notification after success and expose a durable pending or failed state. A technical final report does not automatically authorize PHR publication.
- Persist local intent and outbox atomically. For remote clinical writes use a stable request key, conditional writes where supported, reconciliation by business identifier and source version, and an explicit uncertain outcome on timeout. Avoid blind retries. Test a lost acknowledgement between remote commit and local receipt. Read back before closing the task.
- Use R4 4.0.1 with the approved NP Core distribution as baseline. Bind form fields to resource paths with type, cardinality, units, value sets, identifier namespace, absence handling, provenance, validation and migration. Preserve source precision and convert verified BS input to Gregorian dates for exchange. Keep Nepal timezone visible for timed events.
- Publish permitted extensions and derived profiles under an organization-controlled canonical namespace with stable URLs, versions, examples, terminology bindings, invariants, compatibility tests and migration history. Prefer existing definitions. Document any new SearchParameter or OperationDefinition and prove client/server behavior. Keep HR and ledger internals in their domain. Avoid inventing incompatible FHIR resource types.
- Example test for Patient: exercise identifier system plus value, name plus birthdate, bilingual display and wrong-system collisions. For observations test coded quantities, units, panels, subject, encounter and corrections. For each declared interaction validate request, response, history, references, pagination, version conflict and OperationOutcome as applicable. Resolve required combinations in narrative notes. Verify denial paths and round-trip with an independent client and validator.
- MCP comes after the underlying command is approved. Maintain an exposure register for each action. Default to unavailable. Expose only reviewed tools with minimum scopes, bounded data, user-bound context, confirmation for consequential changes, stale-context rejection, revocation, idempotency and audit. Never allow arbitrary SQL, generic privileged FHIR writes or autonomous clinical signing.

## Ordered delivery gates

| Gate | Dependency and work | Exit evidence |
| --- | --- | --- |
| 0. Scope and design | Now. Map W01–W13 by facility, role and route. Prototype the complete chart, clinical exceptions, result release and downtime. Identify the approved NP Core package. | Stakeholder decisions, workflow sign-off, testable actor scope, ownership matrix and architecture review. |
| 1. Baseline and storage evaluation | After authorization. Reproduce Next tests on synthetic data. Compare repository choices using Patient, Encounter, Observation, DiagnosticReport, references, access denial, load, restore and dependency inventory. | Decision record with measured tradeoffs, selected owner, migration strategy, rollback and operating budget. No new clinical writer until selected. |
| 2. Platform | After 1. Extract policy, domain and persistence seams. Implement membership, encrypted transport, secrets, tenancy, audit, retry and isolated environments. Establish approved UI primitives. | Cross-tenant negative suite, staff revocation, controlled build, restored backup, four app entry points and keyboard checks. |
| 3. First closed loop | After 2. Implement W01–W05 plus minimal W10 and W13 for the first scenario. Design the data contract before each screen. | End-to-end synthetic encounter, corrected result, patient access, denial tests and evidence for every exchanged instance. |
| 4. Outpatient breadth | After 3. Complete scheduling, medication, communication, referrals, billing, patient and independent practitioner workflows. | Reconciliation, safe exception handling, clinician and patient review, measured workload tests. |
| 5. Hospital breadth | After 4. Complete W07–W08, remaining W06 and W11–W12. Verify specialty workflows with each department. | Full admission-through-discharge rehearsal, pharmacy and equipment traceability, reporting and partner acknowledgements. |
| 6. Conformance and readiness | Run profile tests continuously from 1. Close every applicable row before a claim. Validate external actors, migration, load, restore, clinical risks, accessibility, training and support. | Release-specific evidence, risk register, unresolved gaps, stop criteria and independently authorized pilot. MCP has its own later review. |

Any stale version, unresolved identity collision, unauthorized disclosure, lost order, unreconciled medication, invalid clinical mapping or failed restore blocks the affected release. Agree measurable latency, availability, recovery time and data-loss targets with the facility before acceptance. Do not treat synthetic coverage as a production approval.
