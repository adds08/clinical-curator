# Application-wide MCP layer

## Scope and sequencing

Build the action layer and a working Model Context Protocol (MCP) adapter during this implementation. Connect an LLM and conversational UI later. Every product workflow in PHR, EMR, practitioner and Ops needs an explicit assistant path or a documented reason for keeping a step human-only. Booking is one conformance scenario. The adapter must work with a deterministic test client without a model, API key or external provider. Production exposure defaults off.

The model can propose a task. The application resolves identity, scope, authoritative data, permitted operations, review requirements and outcome. Normal menus, keyboard shortcuts and HTTP clients remain usable with the MCP adapter disabled.

```text
Native / web UI ── HTTP application API ─────┐
Future chat host ─ MCP client ─ /mcp adapter ├─ typed application actions
Local test host ─────────────── /mcp adapter ┘   ├─ actor, subject and policy
                                                 ├─ validation and workflow transitions
                                                 ├─ Medplum / platform / partner ports
                                                 └─ receipts, jobs and audit
```

Run the MCP endpoint as an optional Fastify plugin in services/platform. One codebase, no additional always-on container. Use a compatible official SDK and Streamable HTTP for the authenticated endpoint. Pin SDK and protocol versions after testing the intended client and server together. Record compatibility in an ADR. Use the specification's version-appropriate discovery, capability and error behavior. No model-specific dependencies in the clinical core. Keep test tools and mock responses out of production builds.

## Application action catalog

- Place portable schemas, stable action IDs, version and result types under packages/contracts/actions. Start in P01 before workspace extraction with a package-local export if needed. Put handlers and policy checks in services/platform/src/actions by domain. Place the MCP projection in services/platform/src/mcp and the HTTP projection in route modules. Business logic must have one owner. Avoid an HTTP loopback from the MCP adapter into the same process.
- Inventory every product API operation, Bot trigger, significant UI action and direct SDK workflow. Track action ID, feature owner, source entry point, action handler, applicable surface, required context, review class, MCP tool or exclusion, result schema, destination and contract tests. Keep explicit exclusions for infrastructure, callbacks, credentials, account recovery, raw transport operations and device permissions. One user task may legitimately span multiple API calls.
- For existing direct Medplum flows, extract a shared typed use case with a scoped FHIR port or use an application service wrapping the existing Medplum operation. Keep Medplum enforcement intact. Avoid duplicating clinical workflows and forcing an extra network round trip on every ordinary UI read. A direct SDK flow still requires an inventory entry, parity test and appropriate role-scoped MCP projection.
- Each new feature includes a catalog change and tests in the same work package. CI compares the declared manifests with actual route registrations, exported use cases, Bot entry points and destination registries. Fail for missing classifications, stale links, missing handlers, duplicate IDs, incompatible changes or a tool without a policy. Mark planned tools pending until functional. Production discovery must never advertise placeholders.
- Expose small named tasks using validated input and output shapes. No general-purpose raw HTTP, unrestricted FHIR, SQL, shell, arbitrary navigation URL or generic execute-any-action tool. Avoid thousands of mechanically generated endpoint wrappers. A host can narrow discovery to the current workspace. The application still authorizes every invocation.

### Example contract, illustrative names

```json
{
  "id": "emr.results.prepare_acknowledgement",
  "version": 1,
  "surface": "emr",
  "destination": "emr.results.review",
  "tool": "emr_results_prepare_acknowledgement",
  "mode": "review",
  "requires": ["activeMembership", "selectedPatient", "assignedReport"],
  "inputSchemaId": "PrepareResultReviewV1",
  "outputSchemaId": "ReviewProposalV1",
  "policy": "results.review",
  "handler": "prepareResultReview"
}
```

This example stages a review. The named clinician completes acknowledgement in the first-party workflow. Releasing a result is a different action. Tool descriptions and annotations help the host present actions. They never grant privileges.

### Shared invocation model

| Data | Handling |
|---|---|
| Trusted context | Resolve actor, product, role, tenant, facility, authorized subject, scoped delegation, purpose, channel and correlation from the authenticated request and selected workspace. Treat all model-supplied selectors as unverified inputs. |
| Inputs | Validate strict schemas, allowed fields, size, dates and units. Use opaque, scoped selection handles for candidates and active records. Require an explicit choice for multiple matches. Never silently choose a patient or switch tenants. |
| Outputs | Return typed, minimal results and a short accessible summary. Support bounded lists, pagination, source, freshness, destination ID, allowed next actions, review receipt, operation status and stable error codes. No internal credentials, unfiltered vendor bodies or private operator notes. |
| Decisions | Reuse the same authorization, consent, release, identity, concurrency and business rules as the normal UI. Check current authority at discovery where applicable, call, review, execution, job delivery and status lookup. |
| Audit | Link acting person, client, channel, delegated action, policy version, review receipt, outcome and resulting resource or job references. Keep sensitive audit metadata in its restricted store. Exclude raw conversations and tool payloads from operational logs. |

## Interaction classes

| Class | Assistant behavior | Examples |
|---|---|---|
| Navigate | Resolve an allowed destination and parameters. A trusted client renders a link and preserves unsaved work. | Open schedule, take me to my results, show failed imports |
| Read | Return the minimum permitted view for the task and authorized model destination. Include source and freshness. | Next visit, assigned queue count, job status |
| Draft | Create or revise an editable, clearly marked draft without changing the authoritative signed record. | Patient message, referral request, visit note, invoice preview |
| Confirm | Prepare exact effect and return a first-party confirmation surface. Commit only after explicit authenticated approval of that proposal. | Book, move or cancel visit, send message, update preferences |
| Review and hand off | Open the proper human workflow with evidence and proposed fields. Human completion stays in the application. | Clinical signature, orders, prescription, result release, consent, identity merge, emergency dispatch, financial settlement, access or role change |
| Internal only | No callable assistant operation. Provide safe user guidance or a link to a normal screen where applicable. | Login secrets, OTP proof, provider callbacks, system provisioning credentials, raw exports and maintenance |

**Confirmation protocol.** Prepare a short-lived proposal bound to actor, subject, tenant, action, reviewed values, expected source version, expiry and idempotency key. Present the server-rendered facts and consequences in the trusted UI. A conversational yes, a model-generated field or tool annotation cannot grant approval. The first-party confirmation handler validates approval, rechecks policy and versions, and calls the same commit handler once. Edited values, changed role or subject, expired scope or stale data require a new review. A model may request status via a scoped receipt. Return confirmed success only after authoritative acknowledgement. A timeout returns pending reconciliation. Human-only final actions have no MCP commit tool.

**Health information and future LLMs.** Access by the signed-in person does not automatically permit sending records to a model provider. Before enabling model access require an approved destination, data-use terms, permitted purpose, patient or organizational authority as applicable, minimization and retention settings. Default to local synthetic fixtures. Where model disclosure is not allowed, the host can render a protected first-party view while returning only a neutral status to the model. Treat documents, messages and external content as data with no instruction authority. Clear chat context and scoped references on subject, tenant or role change. Keep sensitive values out of URLs, analytics and model traces.

## Minimum cross-product coverage

Each row is a domain, not a single tool. Implement relevant actions with each feature and keep the executable inventory exhaustive. Examples below illustrate the intended scope.

| Domain | Read or navigate | Prepare or perform with the applicable review class |
|---|---|---|
| Patient account and family | Current profile, dependents, ID card, preferences | Choose dependent in trusted UI, edit contact preferences, open verification |
| Patient care and appointments | Find facility, compare times, view visit, find video link | Book, reschedule, cancel, join waiting room, request follow-up |
| Personal records | Timeline, results, medicine list, provenance, corrected versions | Add reading, start upload, propose refill, open download |
| Patient privacy and connectivity | Connected hospitals, recipient list, last sync, device status | Start linking, retry sync, review sharing, open revocation or permission screen |
| Patient communication and finance | Messages, referral progress, bill, insurance status | Draft reply, confirm send, prepare claim, open payment |
| Emergency | Find help options, request status and offline card location | Open emergency screen immediately. Never delay help for chat or initiate dispatch autonomously. |
| Staff scheduling and registration | Arrivals, calendar, patient lookup with scoped selection | Prepare registration, check-in, reassignment, appointment change, duplicate review |
| Personal practitioner app | Active membership, appointment conflicts and scoped practice overview | Request a workplace switch through trusted UI, prepare availability updates and launch a scoped consultation |
| Operating theatre | Assigned case list and room availability | Draft schedule or handover. Keep authorization, team verification and signed operative documentation human-only. |
| Practitioner and encounter | Assigned worklist, chart sections, prior notes, documented allergies | Draft visit note, referral, care plan, order or addendum. Route signature and final clinical decisions to clinician. |
| Laboratory and imaging | Assigned orders, specimen progress, reports needing review | Stage report correction, review or release. Keep acknowledgement and release distinct. |
| Nursing, ward and dispatch | Assigned tasks, beds, handover, incident state | Prepare handoff, transfer or incident update. Human completes administration and dispatch. |
| Pharmacy and stock | Pending prescriptions, availability, lot and return status | Prepare fill, stock reconciliation or return for pharmacy review |
| Billing and claims | Balances, unpaid invoices, payer decisions, shift totals | Draft claim, preview refund, open settlement or discrepancy review |
| Programs and communication | Follow-up worklist, messages, referrals and due reviews | Draft response, propose callback, prepare program report |
| Tenant administration | Facilities, staff verification queue, published services | Prepare invitation, facility edit or verification decision. Human approves access changes. |
| Platform operations | Tenant state, connector health, job failures, conformance, audit summaries | Inspect sanitized issue, preview replay scope, open approved remediation or tenant setup |

## Future host interaction

A chat host presents a compact Ask entry point alongside task search. Keep chat optional. It may show suggested task chips, candidate lists, source links, review cards and job progress. The host resolves a destination through the same registry as the menus. Preserve working context, do not change screens mid-edit, and keep an Open in app option. Do not rely on an MCP client supporting custom cards. Fall back to a first-party review link. User-visible text is localized by the host.

| Request | Demonstration without an LLM |
|---|---|
| What changed in my records this week? | Test host lists authorized changes with source dates, opens a corrected report, excludes unreleased results and verifies the active dependent. |
| Move my next visit to Friday afternoon | Resolve visit and timezone, fetch choices, prepare one change, show review, confirm through the app, read receipt. A contested time leaves the original intact. |
| Show today's unreviewed results and prepare a follow-up | Return assigned items, ask for the specific patient, open report, prepare a draft and stop for clinician review. No acknowledgement or release occurs. |
| What is blocking the evening shift handover? | Return permitted outstanding tasks from the selected ward, open the relevant patient context on explicit selection and prepare a draft handoff. |
| Which hospital imports failed overnight? | Show authorized sanitized job summaries, select a run, display impact and open the review page. No replay until approved. |

## Implementation and proof

1. Add contracts and a generated catalog report early. A projection may exist for an implemented action only. Include a test-only fake host, deterministic clock, synthetic memberships and fixture providers.
2. Mount the adapter behind configuration with a dedicated authorized route through Caddy. Verify compatibility with [MCP tools](https://modelcontextprotocol.io/specification/latest/server/tools), [transports](https://modelcontextprotocol.io/specification/latest/basic/transports) and [authorization](https://modelcontextprotocol.io/specification/latest/basic/authorization). Use an identity integration that supports the selected MCP resource and delegated scopes. Keep HTTP exposure disabled until proven. Preserve the effective user on downstream calls. No universal administrative identity.
3. Run real SDK client discovery and invocation against the local adapter. Verify input/output schemas, pagination, structured errors, cancellation and bounded timeouts. Distinguish protocol failures from application outcomes such as needs_selection, needs_review, conflict, expired, denied, pending and completed.
4. Compare HTTP, UI and MCP use cases with the same synthetic principals. Test limited permissions, wrong subject, stale approvals, concurrent changes, duplicate confirmation, job resumption, changed roles, revoked consent, untrusted text in documents and loss of connectivity. Compare authorized outcomes, state changes and evidence. An MCP-only privilege or a model-completed human review fails the gate.
5. Require a coverage report by domain counting implemented actions, projected tools, draft or review paths, justified exclusions and pending work. Zero unclassified actions and zero unfinished in-scope projections at Q05. Run with MCP disabled to confirm normal operation and enabled to capture overhead. Record tool count, discovery size and p95 overhead separately. No new always-running service or mandatory LLM dependency.
6. Future work after approval includes model/provider selection, conversation storage policy, bilingual evaluation, task comprehension, escalation, latency and cost testing. Provider connection, live record disclosure and autonomous clinical decisions are outside this implementation plan.
