# Clinical Curator delivery plan

**Status — ready for incremental engineering.** No implementation, clinical approval or production readiness is implied by this plan. The goal is a working Nepal-focused FHIR R4 hospital and clinic platform, connected personal record, practitioner workspace and operations console. Keep the current application useful throughout the migration.

## Start here

Give DeepSeek the [implementation prompt](DEEPSEEK_START.md) in the repository root as its working directory. Run these commands there. They require Node and have no package dependencies.

```powershell
node tooling/plan-next.mjs
node --test tooling/plan-next.test.mjs
```

| Working document | When to use it |
|---|---|
| [Four application contract](four-apps.md) | Approved product split, current preview, role boundaries and cross-app acceptance scenarios. |
| [Enterprise EMR audit](enterprise-emr-audit.md) | Facility tiers, gaps, Nepal requirements, FHIR scorecard and no-go findings. |
| [Backlog and dependencies](implementation-backlog.md) | Single source for ordering, scope, acceptance and status. 92 local packages and 4 external gates. |
| [Navigation redesign](navigation.md) | Role-specific workflows, fresh layouts, first-use tests and canonical destinations. |
| [Application-wide MCP](mcp-layer.md) | Shared action catalog, working MCP adapter now and optional LLM host later. |
| [Implementation journal](implementation-journal.md) | Resume from the latest evidence, store unfinished steps and explain blockers. |
| [Implementation contracts](implementation-contracts.md) | Data ownership, migration, API boundaries, permissions, consent, state transitions and synthetic scenarios. |
| [Professional UI/UX brief](product-design.md) | Applies from the first inventory through final acceptance. Includes four design flows and visual QA. |
| [Lean production and performance gates](production-budget.md) | Five default services, workload, response times, resource measurements and release checks. |
| [Queue helper](../tooling/plan-next.mjs) | Reads the backlog and journal. Reports ready work. Does not run another model, change state, start services or deploy. |

Use the [original architecture](../.kilo/plans/1797362915786-clinical-curator-architecture-plan.md) for product context and the [README](../README.md) for existing behavior, known deviations, features and setup. This plan revises the sequence and resolves conflicting design proposals when the user selects it for execution. The original plan may be untracked in a new clone. Include it in the handoff if available. Keep applicable scoped instructions, including [Expo guidance](../apps/clinical_app/AGENTS.md). Use the [approved design system](../designs/workspace-preview/DESIGN-SYSTEM.md) for shared UI and table behavior. Preserve README and project instruction files unless separately authorized to change them.

## Product decisions

- One self-hosted Medplum cluster initially. One project per independent hospital or clinic. Branches and departments use Organization and Location. A separate PHR project holds personal records. Separate project per legal organization takes precedence over a single shared tenant demo.
- Clinical records and authoritative clinical access policies live in Medplum. A modular TypeScript Fastify service coordinates onboarding, identity, consent, exchange, routing, external connectors, directory, devices, emergency and jobs. Keep independently deployable workers optional until measured load or reliability demands them.
- PostgreSQL for Medplum plus isolated platform storage. Redis or Valkey for supported infrastructure needs. Persistent Binary storage with tested recovery. Caddy is the public edge. Keep public, internal and test surfaces distinct. Use versioned runtime configuration for app, tenant and project mapping.
- Patient PHR and Practitioner are separate Expo native and web applications. Hospital EMR and Ops are desktop-first React/Vite apps with tablet support. Use shared design tokens, typed API contracts and FHIR utilities. Keep platform-specific UI implementations where native behavior matters.
- Design navigation from user tasks. Use the old app and mockups as feature references only. Prototype and test first choices before styling. Maintain a typed destination registry shared by menus, search, deep links and future chat.
- Build the action catalog in P01 and the MCP layer in M01–M05. Apply the action contract to every product feature from its first implementation. The adapter shares Fastify and the same policies and business logic as ordinary workflows. Keep LLM selection and live chat integration for a future project.
- Use the checked-in npm locks and CI Node 22 baseline until compatibility testing justifies change. The starting server pin is 5.2.19. Confirm actual installed versions. No assumption that every documented operation works on that image.
- Use Medplum-managed identity with verified phone OTP through supported preauthorization and managed email fallback. Keep test SMS in isolated development. An account, phone, patient, dependent, clinical identity and staff membership have distinct lifecycles.
- Support provisional patients and local treatment. Require valid identifiers for NP Core claims. Human reviewers resolve ambiguous matches. Use official NP Core 1.0.0 artifacts where applicable. Verify binding strengths. Distinguish local operations from national exchange requirements.
- Preserve original records and track versions of imports. Hospital exchange requires explicit patient authority plus a covering agreement by default. Patient self-import, proxy access, devices and emergency each have distinct policies. Clinical data ownership and retention remain visible to users.
- Use implicit availability and documented scheduling operations after runtime proof. Remove free-slot generation and legacy triggers together with the final consumer migration. Keep historical appointments intact.
- Work toward the complete product. The first outpatient journey is an intermediate proof. Inpatient care, pharmacy, claims, devices, legacy adapters, administration and UX remain tracked work after that proof.

## Execution order and milestones

Read the dependency column for actual ordering. Work top to bottom among eligible tasks. Design starts in the first cycle, and operational safeguards start before real data. An external dependency in one adapter should leave other work moving.

| Milestone | Exit evidence |
|---|---|
| Existing application understood · F01–F03 | Current changes protected, baseline recorded, synthetic test harness and automatic test discovery |
| Design direction demonstrated · D01–D05 | Four reviewed application flows, shared tokens, reviewed images and visual checks |
| Product-wide MCP · M01–M05 | Working local adapter, role-scoped tools, review handoff, deterministic host journeys and complete action coverage across all apps |
| Runtime proven · F04–F07 | One pinned stack supports the required operations in reproducible probes |
| Projects and policies · P01–P10 | Reproducible setup for three projects, real policies, migrations, profile validation and restored backup |
| Identity and exchange · I01–I07, X01–X07 | Complete synthetic end-to-end cross-hospital proof with withdrawal and corrections |
| App migration · U01–U10 | Four independent builds, working role-specific shells, staff administration, patient records and booking |
| Outpatient proof · C01–C08 | One complete visit with signed note, order, report, review, release, patient import and B review through actual UIs |
| Hospital operations · C09–C14, B01–B04 | Inpatient and emergency workflows, communications, financial reconciliation and optional assisted workflows |
| Interoperability · V01–V06 | Versioned adapters, legacy messages, external documents, device sync and controlled exports |
| Release candidate · Q01–Q05 | Rehearsed migration and restore, parity report, reviewed UX, tested synthetic deployment and support guides |
| External readiness · R01–R04 | Named reviewers, provider and device evidence, approved pilot and explicitly authorized rollout |

## Starting repository map

| Current location | Migration rule |
|---|---|
| apps/clinical_app/src/app, auth, ui, theme, fhir | Follow router, hooks and screen dependencies. Keep existing paths working while replacing one vertical workflow at a time. |
| apps/clinical_app/src/app-surface.ts, app.config.ts, eas.json | Inventory existing variants, branding, build profiles, schemes and deep links. Map to new apps before retiring a variant. |
| apps/clinical_app/src/fhir/booking.ts and schedule screen | Existing replacement booking then cancellation and free-slot generation must migrate in step with server support. |
| medplum/setup/src/index.ts, project.ts, users.ts, policies.ts, bots.ts | Current setup creates a project and runtime config. Refactor into restartable, tenant-qualified steps. |
| medplum/setup/src/conformance.ts and np-core-check.ts | Preserve original artifacts and verify transformed profile behavior with fixtures. |
| medplum/bots, medplum/seed, medplum/access-policies | Inventory trigger ownership and seeded identities before changes. Disable demo invitations outside demo setup. |
| services/platform/src/server.ts, db.ts, interop.ts, authorization.ts, validation.ts, worker.ts | Preserve established contracts and existing tests. Extract modules by workflow. Adopt existing tables with migrations. |
| Makefile, docker-compose.yml, apps/clinical_app/Caddyfile, .github/workflows/ci.yml | Update together with app moves. Existing reset deletes volumes. Existing check omits many future integration and UI tests. |
| designs/PHR and EMR app design, tooling/screenshots | Use local canvases, Penpot tokens and capture tools as inputs. Verify final rendered output. |

Target apps/phr, apps/practitioner, apps/emr, apps/ops, packages/tokens, packages/contracts, packages/fhir-sdk, packages/ui-web, services/platform, medplum/{setup,profiles,bots,access-policies,seed}, tooling, tests and docs. Keep root Make targets stable. Move deployment internals only when their consumers are migrated.

### Legacy coverage map

| Existing requirement | Delivery packages |
|---|---|
| README P0–P3, P11 | I01–I05, U02, U05, U07, X05–X06 |
| P4–P7 | I06, U05–U06, X02–X04, V03–V06 |
| P8–P10 | C04–C06, C11–C12, B02–B04, U07 |
| C1–C3 and C8 | U07–U08, C01–C02, X05 |
| C4–C7 | C02–C05, C13 |
| C9–C10 and A1–A5 | C07, U03–U04, U08, B04 |
| Existing Bots | P03, X05–X06, B03, C06, C11, C13, B04 |
| README v2 phases 6–8 | F04–F07, P01–P10, I01–I07, X04 |
| v2 phases 9–12 | X01–X06, V01–V06, C03–C04, C11–C12 |
| v2 phases 13–14 | U01–U10, C01–C14, B01–B04, Q01–Q05, R01–R04 |

## Agent operating procedure

1. Check git status including untracked work, current instructions, latest journal entry and the queue. Reconcile a stale checkpoint against the filesystem before editing. Never discard pre-existing user or agent work. Do not stage unrelated files. Use one writer per working tree.
2. Choose the first eligible package. Change TODO to ACTIVE and add a matching journal heading and evidence cell. A package may span several sessions. Keep a small subchecklist in its journal entry, with a precise next command or change. Select the smallest testable increment and read only relevant code and design sections.
3. Establish expected behavior in a failing test or reproducible workflow. Implement the smallest coherent change including contract, migration, integration, UI and error states as applicable. Use real repositories and adapters for internal integration checks. Use deterministic doubles for unavailable external providers. Clearly label simulation. Include the destination, application action, MCP exposure decision, parity tests and updated coverage manifest for each applicable increment.
4. Run focused checks after each change. Re-run impacted integration, browser and visual checks before closing the package. Inspect output. Fix regressions, update decisions and record command, result, count, affected paths and evidence. A successful build does not demonstrate workflow completion.
5. Mark DONE only when the listed criteria are evidenced. Update the journal and row together. Run the queue again immediately. Keep working while actionable tasks remain. At a context boundary save current work, latest evidence and next step so another session can resume.
6. When blocked, diagnose and try materially different in-scope solutions. For partial provider availability finish adapters, simulators and failure UX locally. Keep actual external evidence in R rows. For a real local blocker mark BLOCKED and record the missing dependency and exact resume condition. Continue another eligible package. Recheck blockers as conditions change. To resume a cleared blocker change it to TODO or ACTIVE with a fresh journal entry.
7. If new evidence invalidates a completed task, reopen it and reset affected dependent rows to TODO with links to prior evidence. Revalidate before restoring DONE. The queue checks dependencies, states and evidence references. It cannot verify the truth of a test report. Keep rows single-line with no embedded pipe characters. Use one letter and two digits for IDs and reserve R for manual external gates.
8. If no local work is eligible, report completed work, exact remaining blockers and external decisions. Do not loop on a blocked command, invent evidence or equate local completion with production use.

### Validation commands

First inspect installed scripts and available tools. Current commands from the root include the following. Record missing prerequisites and actual failures. Use the corresponding npm scripts from their package directories when Make is unavailable.

```powershell
git status --short
node --version
npm --version
docker compose version
docker compose config -q
make check
```

Current package gates include Expo typecheck and lint, medplum/setup build and services/platform build followed by tests. Use lockfile installs in the relevant package directories where needed. Follow Expo instructions for dependencies and API documentation. Do not dump resolved Compose configuration, environment files or credentials into reports.

**Targets to implement in F02–F03 and extend as suites land.** Keep Node equivalents for Windows. Add make check for deterministic local checks, make test-integration for isolated infrastructure, make test-e2e for Playwright journeys, make test-visual for screenshot and accessibility checks, make test-conformance for pinned fixtures and validators, make test-recovery for restore and replay and make verify for the full local release gate. A missing suite must be reported as pending. Require nonzero test counts for required suites. Keep slow jobs separately runnable in CI.

**Data safety.** Current make reset runs docker compose down -v. Never run it on an existing workspace or shared environment. Exercise reset only against a uniquely named disposable stack with verified independent volumes, binary paths, database, ports and synthetic inputs. Ensure make up and clean make reset remain supported for that stack. Do not use live patient data, send real messages, move funds, dispatch services, publish artifacts or deploy without explicit authorization and applicable approvals.

## Decision register and completion standard

Create concise records in docs/decisions as decisions become relevant. Include status, evidence, alternatives, chosen behavior, owner, rollback and validation. Cover tenancy, app split, design system, pinned capabilities, identity and dependents, access, consent, classification, reconciliation, scheduling, conformance, server-side work, clinical state machines, finance, migration, downtime and operations. Use implementation defaults for reversible choices. Keep real organizational policy, clinical judgments, rights, licensed terminology, partner accounts and production decisions open until confirmed.

**Local release candidate.** All local rows done, all required automated gates pass on a clean checkout, synthetic end-to-end journeys and recovery rehearsals pass, no unexplained legacy gaps, screenshot review complete, support documentation available, known provider limitations declared. Publish a local evidence index listing build, versions, commands, test counts, reports, issues and disabled integrations.

**Live readiness.** External reviews and rollout require real evidence per R01–R04. Define scope per tenant. Unverified integrations remain disabled. A plan, a green CI run or a simulated pilot cannot authorize production use.
