# Clinical Curator Next delivery tracker

**Current state** — design baseline approved. This tracker records work under the new assignment only. Existing code predates this plan. Recheck it before taking credit. Start P0.1 when instructed to execute [the prompt](DEEPSEEK.md).

Use TODO, ACTIVE, BLOCKED, VERIFIED or FAILED for local work. Record external review independently as pending, accepted, rejected or N/A with a reason. VERIFIED requires repeatable evidence. No entry authorizes deployment. Read [dependencies and acceptance tests](DELIVERY.md).

| Ticket | Deliverable | Local | Review | Evidence or blocker |
| --- | --- | --- | --- | --- |
| P0.1 | Connected EMR directory | TODO | Pending | — |
| P0.2 | Mobile PHR and family switching | TODO | Pending | — |
| P0.3 | Executable repository contract tests | TODO | Pending | — |
| P1.1 | Shared UI | TODO | Pending | — |
| P1.2 | EMR directory | TODO | Pending | — |
| P1.3 | PHR mobile | TODO | Pending | — |
| P1.4 | Practitioner and admin shells | TODO | Pending | — |
| P2.1 | Authorization | TODO | Pending | — |
| P2.2 | Demographics | TODO | Pending | — |
| P2.3 | Duplicate resolution | TODO | Pending | — |
| P2.4 | PHR linkage | TODO | Pending | — |
| P3.1 | Scheduling contracts | TODO | Pending | — |
| P3.2 | Calendar and booking | TODO | Pending | — |
| P3.3 | Conflict prevention | TODO | Pending | — |
| P3.4 | Cross-app check-in | TODO | Pending | — |
| P4.1 | Clinical workstation | TODO | Pending | — |
| P4.2 | Note lifecycle | TODO | Pending | — |
| P4.3 | Diagnostic closure | TODO | Pending | — |
| P4.4 | First exchange | TODO | Pending | — |
| P5.1 | Medication safety | TODO | Pending | — |
| P5.2 | Diagnostics and continuity | TODO | Pending | — |
| P5.3 | Mobile completion | TODO | Pending | — |
| P5.4 | Outpatient billing | TODO | Pending | — |
| P6.1 | Emergency and ADT | TODO | Pending | — |
| P6.2 | Inpatient nursing | TODO | Pending | — |
| P6.3 | Specialty pathways | TODO | Pending | — |
| P7.1 | Claims and ledger | TODO | Pending | — |
| P7.2 | Operations | TODO | Pending | — |
| P7.3 | Admin and reporting | TODO | Pending | — |
| P8.1 | Actor evidence | TODO | Pending | — |
| P8.2 | Local profiles | TODO | Pending | — |
| P8.3 | MCP coverage | TODO | Pending | — |
| P9.1 | Migration rehearsal | TODO | Pending | — |
| P9.2 | Operations readiness | TODO | Pending | — |
| P9.3 | Release review | TODO | Pending | — |

## Resume point

P0.1 • Start at `directory()` in `ui.js`. Mount the approved grid in the running Patient register and verify search and preview in `browser.test.mjs`. Continue to P0.2 mobile PHR. Replace this note after testing with the next concrete code change and last result.

## Evidence log

Append dated entries with ticket, affected workspace, changed paths, behavior, test command and result, limitations, rollback, and next step. Link additional evidence when necessary. Exclude secrets and real records.
