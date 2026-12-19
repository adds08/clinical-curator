# Implementation contracts and acceptance scenarios

These are proposed engineering defaults for the backlog. Confirm behavior with pinned runtime tests and approved hospital policy. Names below describe logical records and API shapes. Version existing interfaces before changing a deployed contract. Treat every diagram or workflow stage as a product state until mapped to a valid resource, field, operation and status for the supported FHIR version.

## 1. Ownership and boundaries

| Owner | Authoritative data | Limits |
|---|---|---|
| Medplum hospital project | Organization hierarchy, patients, clinicians, appointments, source chart, orders, reports, clinical documents, consent records, provenance and audit | Branches share a patient record. Role, assignment and facility rules still apply. |
| Medplum PHR project | Personal Patient, patient-entered data, imported versions, shared documents, personal consent and caregiver relationships | Use local references. Preserve source identity separately. No chart mutation in a source hospital through an imported resource. |
| Platform configuration | Tenants, domains, feature flags, directory publication, partner capabilities, versioned agreements | Only approved public fields enter public views. Keep domain and project mappings unique and versioned. |
| Restricted identity store | Verified mappings, consent decision references, subject and actor references, link history, phone verification evidence | Treat linkable metadata as sensitive. Minimize identifiers and restrict access, retention, backups and support tooling. |
| Credential service | Encrypted connector authorization and provider configuration | Managed key references, rotation and expiry. No client-facing server secrets. |
| Operational jobs and audit | Scoped references, attempts, timestamps, result codes, authorized purpose and decision reference | Keep raw clinical data, OTPs, free-text errors and vendor payloads out of queue bodies, logs and telemetry. |
| Finance and inventory | Immutable postings, allocations, price versions and stock movements, linked to FHIR business documents | Resolve authoritative ledger ownership per hospital in B01 and C05. Use a separated restricted schema for local postings if no external ERP. Never make two ledgers independently authoritative. |

Single Fastify deployment with modules for tenancy, accounts, identity, consent, exchange, interoperability, directory, devices, emergency, jobs, audit and finance. Keep HTTP adapters thin. Put decisions in independently testable functions. Wrap FHIR, clock, SQL and vendor calls behind typed ports. Use Bots for bounded project-local events. Choose one writer per event and record which subscriptions it owns. Disable replaced subscriptions after reconciliation.

## 2. SQL, migrations and delivery

Preserve the existing eight platform tables. Extend them through versioned migrations. Use these logical constraints as a starting point.

| Record | Required key or invariant |
|---|---|
| tenant, domain, tenant_client | Unique tenant slug, verified normalized host and project binding. Each client belongs to a known project and surface. Provision state records completed steps and template version. |
| identity_link | Stable link ID, PHR project and patient, source tenant or issuer, external subject, verification method, reviewer, status and revision. At most one active mapping for an external subject to a personal profile. Dependents reuse explicit grants. |
| connection, consent, grant | Versioned agreement, issuer, recipient, purpose, subject link, categories, evidence reference, start/end, revoked time, decision version. A projection points to the authoritative Consent version. Unknown or stale state denies delivery. |
| otp_challenge | Opaque challenge ID, purpose, bound account or pending registration reference, verified delivery reference, expiry, attempts and consumed time. Atomic consumption. Store verification material using an approved library. |
| import_receipt | Unique source issuer, source subject, type, logical ID and version or content fingerprint. Track original reference, local copy, mapping version, provenance, revision and disposition. |
| sync_cursor | Connection, subject and resource stream. Store committed cursor separately from pending page and last successful run. Protect sensitive continuation URLs. |
| idempotency, job, outbox | Unique tenant, actor, operation and key plus request digest. Track lease owner/version, deadline, attempt, next run, stable result reference and reconciliation outcome. |
| decision_audit | Opaque event ID, request ID, actor, tenant, subject reference where required, action, reason code, authority versions, result, source, timestamp and correlation. Restrict access and govern retention. |
| provider_event, posting | Deduplicate by provider account and external event ID. Store integer amount, currency, immutable debit/credit entries, origin and reversal link. Reconcile settlement separately from receipt. |

**Migration order.** Inventory schema and classify data → introduce compatible nullable fields → backfill in checkpointed batches → reconcile counts and ambiguous mappings → validate constraints → switch reads → verify rollback → retire old writes. Keep an upgrade fixture derived from the previous schema. Never backfill identities from names alone.

**Cross-store writes.** A SQL transaction cannot atomically include an independent Medplum or vendor request. Persist intent and idempotency reference, perform the external operation, confirm receipt, then mark completion. For FHIR-only writes use supported transactions with version checks. On uncertain delivery consult the authoritative destination before retrying. Escalate indeterminate outcomes to reconciliation. Retry transient failures with bounded backoff and jitter. Stop permanent failures in a review queue. Recheck grant and link status at execution and before delivery.

## 3. Transport and service interfaces

Apply the [MCP and application action contract](mcp-layer.md) to every product workflow. Keep the action catalog, transport projections and [destination registry](navigation.md) consistent. Use shared authorization and transition rules. Internal operations receive explicit exclusions.

Preserve current routes under services/platform/src/server.ts where compatible. Add typed request, response and error schemas and generate clients in packages/contracts. Prefix proposed additions consistently under /api. Keep tenant FHIR discovery at its advertised FHIR base. Resolve tenant from verified configuration and authenticated context. Reject inconsistent selections.

| Proposed operation | Inputs and actor | Result and important side effects |
|---|---|---|
| POST /api/auth/otp/request, /verify | Purpose, phone or pending registration, challenge ID and proof | Generic request acknowledgement, expiry and one-time authorization handoff upon verification. Bind to the correct membership. Confirm current Medplum fields at F04. |
| POST /api/identity/links, /reviews | Verified self or registrar, subject references and evidence | Pending review or versioned link. Conflicts require human resolution. |
| POST /api/consents, /consents/{id}/revoke | Authorized patient or scoped proxy, recipient, categories, purpose, dates and revision | Authoritative Consent receipt, grant invalidation and downstream stop/review jobs. |
| POST /api/exchanges, GET /api/exchanges/{id} | Authorized clinician, mapped subject, purpose, requested categories, recipient, view or import | Decision receipt and scoped delivery state. Each subsequent access rechecks authority. |
| POST /api/interop/fhir/discover, /connect, /sync, /disconnect | PHR actor and approved source ID, requested scopes, selected link | Supported capabilities, approved browser handoff, status and import counts. Bind callback to pending authorization. |
| GET /api/directory, POST /api/bookings, /bookings/{id}/reschedule or /cancel | Public directory filters or authenticated patient, provider/service, chosen time, subject and expected version | Authoritative appointment receipt or competing-time conflict. Use documented Medplum operations and tenant-local references. |
| POST /api/devices/enroll, /devices/ingest | Enrolled device or authorized actor, source and subject, transaction and identifiers | Durable receipt with item dispositions. A failed transaction commits no partial observations. Support explicit independent-item mode separately. |
| POST /api/emergency/sos, GET /api/emergency/{id} | Verified requester, contact, optional location, receiving facility and incident key | Request state with timestamps. Distinguish receipt from dispatcher acceptance. |
| POST /api/tenants, /api/tenants/{slug}/domains, /api/interop/connections | Platform operator or specifically delegated tenant operator | Provisioning operation ID or configuration revision. Hospital admins can only configure their own allowed resources. |
| GET /api/jobs/{id}, POST /api/jobs/{id}/retry | Authorized scoped operator, expected job state and reason | Sanitized outcome and one replay receipt. Re-evaluate permissions on replay. |

Use a correlation ID and stable machine-readable error code with localized user messages. Preserve FHIR OperationOutcome for FHIR endpoints. Return created resources or accepted job references explicitly. Model conflict, invalid input, unauthenticated, unauthorized, unavailable and retryable outcomes separately. Cap page sizes, file sizes and processing time using tested deployment configuration. Define limits before publishing a capability.

## 4. Identity, authorization and consent

**Patient identity.** Use a stable internal identity independent of national identifier or phone. Keep provisional → pending verification → verified as identity assurance. Track duplicate investigation, merged, reversed and inactive as separate record states. Assign local MRNs in facility namespaces. Preserve newborn and unknown identity history. Record issuer, verification time, evidence, reviewer and attempted conflicts. Do not equate user account, login method, Patient, caregiver and staff membership.

**Profile selection.** Read the exact pinned StructureDefinitions, including inherited constraints. For each resource type define local draft, operational and exchange validation. Require the NP Core healthId slice for a conforming Patient. Use base R4 or governed local profiles for provisional care and uncovered workflows. Validate related references at exchange time. Mark invalid exchange sets pending remediation. Never fabricate codes, IDs or profile claims. Preserve original code system, version, units and value on mapping. Normalize instants to UTC, render Asia/Kathmandu by default and preserve date-only and partial-date precision.

**Role fixtures.** Build named synthetic accounts for each allowed path and at least one denied path. Enforce clinical access with Medplum policy and membership. For restricted summaries use an authorized purpose-specific representation. If the runtime cannot enforce a needed distinction, keep that capability closed until the representation or policy is proven.

| Role | Allowed examples | Excluded by default |
|---|---|---|
| Patient | Own released records, contact, consent and self-reports | Other subjects, signed clinical edits, unreleased reports |
| Proxy | Granted subjects, categories and actions during period | Unrelated dependents and actions beyond grant |
| Registrar | Demographics, coverage intake, schedule and check-in | Notes, prescriptions and result details |
| Practitioner | Assigned clinical scope, notes, orders, review and release | Other tenants and administrative permissions |
| Nurse | Assigned vitals, tasks, handover and administration | Prescribing, signing another clinician's note |
| Lab or radiology | Assigned requests, specimens and results | Unrelated chart or billing details |
| Pharmacist | Authorized prescriptions, dispense and stock | Unrelated notes and new prescribing |
| Cashier or payer staff | Billing-relevant summary, coverage, payments and claims | Narrative chart and unrelated clinical history |
| Dispatcher | Assigned incident and minimum authorized handoff | General chart search |
| Tenant admin or verifier | Local facilities, staff, onboarding evidence and role management | Clinical chart by administrative role alone |
| Auditor | Approved audit views | Clinical writes and unapproved exports |
| Platform operator | Tenant lifecycle, integration metadata and health | Patient content by default |

Default demo clinicians may work across their own organization. Configure facility and care-team scope before a live pilot. Apply the same decision to reads, writes, searches, file downloads, printed output, notifications, exports, background jobs and subscriptions. UI filtering is for presentation.

**Exchange decisions.** Evaluate current actor, membership, resolved subject and source, action, purpose, categories, destination, applicable policy and effective time. Return allow or deny, decision ID, reason, allowed categories, valid-until and policy versions. Avoid disclosing unrelated identity information on denial.

| Case | Required decision |
|---|---|
| Patient imports own records | Verified personal link and authorized source connection with allowed scope. Hospital-to-hospital agreement is a separate workflow. |
| A requests records from B | Both organizations active, current agreement covering direction and purpose, verified match, explicit patient authority and permitted actor. A notice alone grants no access. |
| Caregiver requests child data | Verified relationship and current action, category and subject grant. Recheck dependent selection before writes. |
| Personal device sharing | Explicit category and recipient approval, current link and approved destination. No inferred onward sharing. |
| Emergency | Use only a configured and approved time-limited emergency policy. Record reason, accountable reviewer and alerts. Otherwise deny restricted chart access. |
| Missing, withdrawn, expired, stale or conflicting authority | Deny new exchange. Cancel pending deliveries and revoke renewable authorization where supported. Review retained copies under the applicable policy. |

**Record reconciliation.** Keep source originals immutable. Distinguish imported, patient-entered, device-reported and clinician-verified facts. Apply a newer source revision as a linked version, surface correction and entered-in-error notices to prior recipients, preserve signed history and require clinician review of conflicting medications or allergies. Distinguish a missing page from a source deletion. Replicate only permitted categories. A transient view does not silently create a permanent chart copy.

## 5. Clinical transition specifications

For each row create a transition table in code covering event, current state, authorized role, validated inputs, expected resource version, resulting FHIR changes, task ownership, audit, notification, retry, compensation and UI response. Map stages to valid R4 codes from the pinned definitions. Keep local workflow states in the appropriate Task or governed extension. Add tests for every normal edge, forbidden reversal, repeat, stale update and interrupted write.

| Workflow | Required stages and exceptions | Completion invariant |
|---|---|---|
| Appointment | Available → selected → confirmed → arrived → fulfilled. Handle time conflict, cancellation, no-show and move. | One effective booking per request and correct capacity. Failed move keeps original. |
| OPD | Registered → waiting → triaged → assigned → in progress → completed. Allow walk-in and reassignment. | One active visit per check-in. Pending tasks have an owner. |
| Note | Draft → review → signed → addendum. Support conflict and entered-in-error review. | Signed content remains attributable and retrievable. |
| Diagnostics | Ordered → accepted → collected → received → preliminary → final → reviewed → released. Include rejection, recollection, correction and critical escalation. | Release and acknowledgement have separate actors and times. Corrected critical results reopen review. |
| Medication | Requested → reviewed → partial or full dispense → administration documentation when applicable. Include hold, refuse, cancel, return and reversal. | Stock, order, actual administration and financial events reconcile independently. |
| ADT | Admit → assign → transfer → handover → discharge. Include reserved, occupied and cleaning states. | Occupancy does not overlap. Transfer preserves previous location and responsible team. |
| Referral | Requested → received → accepted or declined → seen → report returned → closed. | Ownership is clear even on decline or missed appointment. |
| Dispatch | Requested → received → acknowledged → assigned → en route → arrived → handed over → closed. Include failure, decline and cancellation. | Confirmed stages require receiving-side evidence. No silent loss or duplicate dispatch. |
| Payment | Draft → issued → pending → partial or paid → reconciled. Include void, overpayment, refund, reversal and dispute. | Journal balances and duplicate callbacks have no extra financial effect. |
| Claim | Prepared → submitted → acknowledged → adjudicated → remitted → reconciled. Include rejected, corrected and resubmitted. | Prior submissions and payer responses remain linked. |

Clinical rules, dose logic, escalation thresholds, patient-release criteria and referral protocols require hospital approval. Use synthetic test definitions only until approved.

## 6. Golden scenario and test data

Seed one PHR project, A with two branches and B with a separate project. Use synthetic PHR persons One and Two with similar names, a dependent, a shared household phone fixture, an unverified emergency patient, all staff roles, a service with one open time, one agreement, one expired grant and a vendor returning two pages plus a correction. Use controlled time and deterministic fixture references. Keep test identifiers visibly synthetic and out of production setup.

1. Sign One in with test SMS. Bind only the verified A patient. Confirm that Two remains distinct. Prove clinic B has no copy at baseline.
2. Book A's time twice with the same intent. Have another eligible request compete for it. Assert one confirmed Appointment. A failed reschedule keeps the original. Check in once.
3. Create encounter, signed note, lab request, specimen and final report. Assert no patient-visible result before release. Release and import twice. Expect one current result with a source version and audit receipt.
4. With only an agreement, B receives no chart content. Grant one result category. B views exactly that category, then imports only if separately allowed. Ensure no unrelated note or dependent record appears.
5. Queue a sync, withdraw access and then resume execution. Assert zero new delivery and a recorded decision. Correct the source, verify authorized PHR history and prior-copy review obligations without creating an unapproved new share.
6. Restart services, resume any pending jobs and compare counts and versions. Restore a backup independently. Collect traceable evidence with no raw clinical content in operational reports. Repeat through browser flows in C08.

## 7. Sources to pin when implementing

Record the exact version, retrieval date, supported server behavior and fixture evidence for each technical decision. Start with the repository's [NP Core artifacts](../medplum/profiles/np-core), [FHIR R4](https://hl7.org/fhir/R4/), [SMART App Launch](https://hl7.org/fhir/smart-app-launch/), [Medplum documentation](https://www.medplum.com/docs), [pre-authorized code](https://www.medplum.com/docs/auth/pre-authorized-code), [rescheduling](https://www.medplum.com/docs/scheduling/appointment-reschedule), [Expo versioned docs](https://docs.expo.dev/versions/) and [WCAG 2.2](https://www.w3.org/TR/WCAG22/). Verify official NP Core distribution and terms before publishing conformance claims. Current web documentation alone does not prove support on the deployed version.
