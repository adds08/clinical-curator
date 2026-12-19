# Clinical Curator Next • DeepSeek handoff

**Implementation entry point** — use [DEEPSEEK.md](DEEPSEEK.md) with the [phased ticket plan](DELIVERY.md) and [resume tracker](PROGRESS.md). The approved design and clinical workstation are the UI baseline. The findings below describe the pre-implementation assessment.

## Decision on 17 December 2026

The user approved the design language. Production workflow approval and clinical deployment remain open. Use this packet in the greenfield repository **clinical-curator-next**. The older clinical-curator repository contains a different implementation, build pipeline and deployment plan. Do not run its autonomous implementation prompt against Next.

| Evidence | Finding | Decision |
| --- | --- | --- |
| [Private Sites prototype](https://clinical-curator-studio-np.urban-infrac-7653.chatgpt.site) | Four simulated experiences, synthetic data, shared design. The app switcher, saved views, signatures, release steps and service connections are demonstrations. | Reuse the approved interaction design. Confirm each workflow and exception with its intended users. |
| Next at the time of review | server.ts exposes an action API. domain.ts provides session, patient search, registration, chart, check-in, start, save and complete. 001.sql stores local records. | Starting point for local evaluation. No FHIR endpoint, versioned FHIR store, national validation or production client proof. |
| Original Medplum instance | Read-only GET on http://127.0.0.1:8080/fhir/R4/metadata returned R4 4.0.1. Local comparator reported DECLARATION_GAPS. 23/23 resource names, 138/138 interaction pairs, 50/50 required and 58/58 recommended search name/type pairs matched. 0/35 expected supportedProfile declarations matched. Server instantiates absent. | Separate evidence. These counts do not transfer to Next or prove runtime semantics. Reproduce with node tooling/audit-np-core.mjs --details in the old repo. Its five unit tests exercise the comparator. |
| Local NP Core package | The local manifest is marked notForPublication and points at a build path. The online conformance page identifies a local development build. | Treat v1.0.0 as a candidate baseline. Get approved distribution, checksums and dependencies before making any conformance claim. |

## First instruction to DeepSeek

Execute [DEEPSEEK.md](DEEPSEEK.md) in clinical-curator-next. Start with the connected EMR directory, then mobile PHR. Use the [approved design](../../designs/workspace-preview/DESIGN-SYSTEM.md) and consult the other references as needed. Work in small end-to-end increments, run checks, record evidence and continue independent items while blockers remain. Use synthetic data only. Do not publish services, create live credentials, submit national data or activate any LLM tools. Do not claim compliance from the presence of screens, profiles, metadata, seed validation or passing unit tests.

## What a complete exchange claim would mean

Use [HL7 R4 conformance rules](https://hl7.org/fhir/R4/conformance-rules.html), [HL7 validation](https://hl7.org/fhir/R4/validation.html), [NP Core conformance](https://fhir.digitalhealth.gov.np/core/en/conformance.html) and the [NP Core Server contract](https://fhir.digitalhealth.gov.np/core/en/CapabilityStatement-np-core-server-capabilitystatement.html). Capture the guide version and publication status on every release. Resolve differences between narrative, machine-readable artifacts and deployment agreements with the responsible authority.

1. Define the exchange boundary and the actor for each endpoint and client. Target full NP Core Server coverage. Creator and Consumer are separate capability claims. Record an explicit supported set and rationale for each specialized client. Fully verify everything declared. No Server exclusions for national profiles.
2. The ledger includes three actor snapshots with source-file SHA-256 hashes, canonical identifiers, per-type interactions, search triples and resource notes. Its 35 coverage rows start untested for Next. It is a planning index. Use original profiles, terminology and full conformance obligations when validating.
3. Track results by build, endpoint, client, profile and actor. Store evidence references for field mappings, positive and invalid examples, Must Support behavior, terminology, authorization, search semantics and external round trip. Use untested, blocked, failed or verified. Document justified exclusions separately for limited clients. Never overwrite an unresolved failure with a metadata pass.
4. Require all applicable mandatory tests to pass and assess each recommendation explicitly. Publish a scoped report with untested and unsupported behavior. A conformance result and a hospital go-live decision are separate approvals.
5. Keep clinical exchange and enterprise workflow scope visible together. Scheduling, release control, transfusion, claims, offline recovery and operational accounting require product tests beyond the national profile list.

## Before signing off the design

Start with the [clinical workstation review](CLINICAL-WORKSTATION.md). The prototype is ready for scenario review. Record sign-off and unresolved issues separately.

Run a receptionist, practitioner, lab reviewer, nurse, pharmacist, billing user, patient or guardian and administrator through the appropriate scenarios in WORKFLOWS.md. Capture time to find the correct record, misidentification risks, abandoned tasks and recovery behavior. Resolve critical findings and record accepted exceptions. The first detailed prototype to review should be the longitudinal chart and order-to-result handoff.
