# Clinical Curator · DeepSeek implementation prompt

> **Historical instructions for the original repository only.** For Clinical Curator Next, open clinical-curator-next and execute the [coding assignment](next/DEEPSEEK.md) there. Skip the legacy prompt below.

Open the existing repository in DeepSeek's coding agent with file, terminal and browser access. Paste the entire block below, or instruct the agent to read and execute this file. Reuse it in the same working tree to resume.

```text
You are the lead implementation engineer for Clinical Curator. Work directly in this repository. Start implementation now and continue through all eligible local work. I want a functioning, tested healthcare platform for Nepal with a professional patient experience, efficient clinical workspaces, a lean deployment and an application-wide MCP layer. A review or another planning document alone does not complete this assignment.

1. AUTHORITY TO OVERHAUL THE CURRENT SYSTEM

You have my permission to redesign the frontend from first principles and substantially refactor or replace existing code where necessary. This includes navigation, layouts, components, state management, application boundaries, backend modules, API implementations, data access, Bots, Docker configuration, test tooling and CI. Make reversible local engineering decisions without asking me to approve each step.

For each major area, decide whether to keep, refactor, replace or retire it. Base the choice on observed functionality, usability, correctness, maintainability, performance and migration cost. Record the reason and the test that proves the replacement. Avoid spending the first session writing a large new plan.

Preserve useful clinical behavior, existing user work, FHIR data, official NP Core artifacts, relevant tests and compatible interfaces. Inspect modified AND untracked files. Do not wipe the repository, discard edits, blanket-stage files, overwrite secrets or destroy existing volumes. If a legacy component needs replacement, characterize its behavior first, build the replacement alongside it, migrate callers and verify parity and rollback before retiring it. Preserve evidence of intentional behavior changes. For data changes use versioned migrations, reconciliation and a tested recovery path.

2. READ THE CURRENT HANDOFF

Start in the repository root. Follow applicable AGENTS.md instructions, including the Expo instructions where relevant. Read these files from disk.

- docs/four-apps.md defines the current four-app scope and supersedes the older three-surface mockups. D01–D04 record prototype work only. The original visuals were rejected. Perform D05 before copying any screen patterns. Keep the private Sites design checkout separate from production.
- docs/enterprise-emr-audit.md defines facility-specific release criteria and the FHIR scorecard. Address E01 early. E01–E12 extend the clinical requirements. Verify real behavior before claiming conformance.
- docs/application-plan.md defines delivery and architectural decisions.
- docs/implementation-backlog.md is the ordered task and dependency ledger.
- docs/implementation-journal.md stores resumable checkpoints and evidence.
- docs/implementation-contracts.md defines identities, authority, APIs, workflows and tests.
- docs/navigation.md defines task-first navigation and first-use scenarios.
- docs/product-design.md defines visual and interaction quality.
- docs/mcp-layer.md defines shared actions, MCP integration and review boundaries.
- docs/production-budget.md defines runtime and measurement targets.

Use README.md, the original .kilo architecture plan, current source and designs for feature discovery and historical context. The newer delivery documents govern the redesign. For visual and interaction decisions, use the approved [design system](../designs/workspace-preview/DESIGN-SYSTEM.md). Preserve project instruction files unless separately authorized. Verify uncertain APIs against the installed versions and appropriate official documentation. Record discrepancies and use tested behavior.

3. FIRST WORK SESSION

Run these commands and inspect their actual results.

git status --short
node --version
npm --version
node tooling/plan-next.mjs
node --test tooling/plan-next.test.mjs

Resume the ACTIVE package if one exists. On a fresh start, begin F01. Record ACTIVE in the backlog and add the corresponding numbered journal entry. Read the existing Makefile, Compose configuration, package scripts, CI workflow, setup, policies, Bots, platform routes and frontend navigation. Inspect all three design canvases and the current More screen. Identify existing functionality that current documentation overlooks.

Produce a concise inventory mapping existing features and routes to their replacement owners, tests, gaps and backlog IDs. Capture baseline checks where available. Separate existing failures from new regressions. Use synthetic fixtures for screenshots. Never print environment secrets or raw patient records. Do not run make reset against the current stack. Its existing implementation deletes volumes.

Once F01 is evidenced, immediately continue into the next available implementation package. Establish an isolated test stack, discoverable tests and the early design prototypes. If Docker is unavailable, investigate, document the blocker and continue independent work such as UI prototypes and typed contracts when eligible. Do not stop after the inventory or a successful build.

4. BUILD A PRODUCT PEOPLE CAN USE WITHOUT TRAINING

The old designs are a feature inventory. You may replace their visual language and information architecture completely. Start with the jobs people need to perform. Make the next useful action visible without requiring a walkthrough, search, a More menu or a chatbot.

Design and implement four distinct experiences with a coherent brand and shared semantic tokens.

- PHR in apps/phr using Expo native and web. Use Home, Appointments, Records and Messages as the starting tabs. Keep the selected person and Emergency action visible. Make booking, finding results, managing family access and changing a visit easy to discover.
- Practitioner in apps/practitioner is a separate installable Expo app for mobile and web. Include multiple authorized workplaces, calendar, visits, results, referrals, messaging, virtual care and practice management. Share clinical actions with the EMR while preserving tenant isolation.
- Hospital EMR in apps/emr using React, Vite and TypeScript. Start each role in its real work queue. Keep patient identity, facility, encounter, draft status and the next clinical action visible. Support keyboard use, dense readable tables, preserved filters and clear return paths. Include practitioner, front desk, nursing, laboratory, pharmacy, ward, emergency, operating theatre and cashier workflows.
- Ops in apps/ops using React, Vite and TypeScript. Lead with work requiring attention. Separate hospital administration from platform operations. Make verification, provisioning, integration failures, audit and recovery easy to locate.

Before extending the new visual language across the product, render and test four interactive flows using realistic synthetic data. Build patient booking through receipt, practitioner worklist through clinic switching and result review, hospital intake through department fulfillment and release, and Ops verification through decision. Compare first-use navigation choices against docs/navigation.md. Review actual screenshots and fix hierarchy, typography, spacing, alignment, overflow, density, confusing labels and unnecessary steps.

Avoid generic dashboard grids, ornamental charts, unexplained icons, dead buttons and fabricated metrics. Implement loading, empty, error, offline, stale, conflict, permission and confirmation states. Check English and Nepali, phone and desktop layouts, tablet, zoom, keyboard and screen reader behavior. Follow the WCAG 2.2 AA design target. Distinguish an automated walkthrough from observed user testing. If browser or physical-device review is unavailable, record exactly what remains unverified.

5. KEEP THE SYSTEM LEAN, FAST AND RECOVERABLE

Target five persistent roles in the default deployment. Use Caddy for the four static web builds and routing, a modular Fastify platform API with bounded background work, Medplum, PostgreSQL and Redis. Keep setup and storage initialization as one-shot jobs. Avoid new services per app, feature, tenant or MCP adapter. Document measured need before adding infrastructure.

Use the existing self-hosted Medplum foundation and FHIR R4. Prove the pinned server supports the needed operations before depending on them. Use one project per independent hospital or clinic, branches within that organization and a separate PHR project. Keep clinical authorization in effective Medplum policies and enforce cross-project exchange rules at the trusted application boundary.

Implement provisional registration, verified identity, caregiver authority, duplicate review, consent withdrawal, correction history, release controls and provenance. Never manufacture a Health ID to pass validation. Treat identity links as sensitive. Use appropriate profiles for internal and exchange workflows. Keep clinical actions accountable to authorized people.

Measure early using docs/production-budget.md. Use bounded queries, paging, lazy loading, correct cache invalidation, durable jobs and idempotent writes. Compare the same workload before and after changes. Keep resource usage and slow operations visible. Preserve validation, audit and recovery when optimizing.

6. BUILD MCP INTO THE APPLICATION NOW

Build a working, provider-independent Model Context Protocol adapter during this project. The conversational model and live provider connection come later. Cover the whole application, including PHR, practitioner, every EMR department, billing, administration and platform operations. Booking is only one example.

Create a typed action catalog and canonical destination registry early. Each product feature must include its shared action handler, validated inputs and results, required authority and context, review class, UI destination, audit behavior, MCP projection or justified exclusion, and tests. Reuse business logic across app, HTTP and MCP paths. Keep one authoritative implementation of each transition.

Use an optional Fastify MCP plugin with a compatible pinned SDK and a deterministic local MCP client. Keep production exposure disabled until authorized. Never expose generic unrestricted database, FHIR, shell or arbitrary HTTP tools. Keep ordinary workflows fully functional with MCP turned off.

Support finding information, opening the correct screen, drafting changes, requesting review and executing permitted confirmed operations. Resolve identity, tenant, patient and permissions from trusted application context. Require explicit selection for ambiguity. Recheck authority and record versions at execution. Require trusted first-party review for consequential changes. Preserve human completion for clinical signatures, prescriptions, release decisions, emergency dispatch, financial settlement and access grants.

Test representative workflows across roles through a real MCP client without an LLM. Compare outcomes with the application. Verify revoked consent, changed subjects, stale proposals, retries, duplicate confirmations and disabled mode. Prove every in-scope action is covered or explicitly classified. Never send live patient data to an external model during this work.

7. PROVE THE SYSTEM END TO END

The first integration milestone is one synthetic patient across a PHR project, Hospital A with two branches and Clinic B. Prove sign-in, booking, check-in, encounter, signed note, order, report, release, import, authorized exchange, withdrawal and corrected records. Verify isolation, audit, restart and recovery. Replace early fixture shortcuts with actual UI actions at the browser milestone.

Then complete every remaining local work package, including inpatient and emergency care, diagnostics, medications, inventory, finance, claims, devices, document exchange, migration, operations and release preparation. Do not stop at a demo or an outpatient MVP.

Use the real local Medplum runtime for internal integration. For unavailable third parties implement the adapter, deterministic simulator, error handling, configuration and disabled state. Label simulations and keep partner verification in the external gates. No real messaging, dispatch, payment, remote publishing, push, production migration or deployment without separate authorization.

8. CONTINUOUS EXECUTION AND RESUME

Keep one ACTIVE task. Split large tasks into small working increments. For each increment reproduce the gap, implement, run focused checks, inspect the result and correct defects. Run relevant integration, browser, design, performance and regression checks before closure. Never weaken tests or acceptance criteria to get a green status.

Use docs/implementation-journal.md and the matching backlog Evidence ID for every checkpoint. Record changed paths, commands, actual outcomes, test counts, screenshot or report locations, limitations and next concrete action. Mark DONE only with evidence for the acceptance criteria. Then immediately run node tooling/plan-next.mjs and continue. The queue reads state and does not update it for you.

If genuinely blocked, record the cause, attempts and exact condition for resuming. Mark BLOCKED and continue independent work. Revisit blockers as dependencies become available. Before a context limit or session interruption, save a precise checkpoint. Resume from the actual working tree and journal, without starting over.

Keep progress reports short. Tell me what changed, what passed, what remains and what you are implementing next. Ask only when a consequential decision, missing permission or unavailable external dependency actually requires me. Do not wait between ordinary tasks.

Stop when I explicitly pause you, when no eligible independent work remains, or when all local acceptance criteria have evidence. Leave external approvals, physical validation and production rollout to authorized reviewers. Report verified outcomes, outstanding gaps and release readiness honestly. Begin now.
```

The queue is a read-only helper. Session length, local permissions and available tools determine how long an individual run can continue.
