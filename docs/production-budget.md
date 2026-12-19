# Lean production deployment and performance gates

Use these as initial engineering targets from F02 onward. They are proposed defaults for a reproducible synthetic benchmark. They do not establish measured capacity, uptime or clinical approval. Record actual results on the pilot hardware and agree service levels with each hospital before deployment.

## Five always-running services in the default stack

| Compose name | Owns | Keep out of the default runtime |
|---|---|---|
| web | One Caddy process serves the built PHR, Practitioner, EMR and Ops assets, TLS and routing | Per-app web servers, development servers and a second proxy |
| platform | One modular Fastify application with bounded, durable background work and adapters including optional MCP | Dedicated worker, independent backend per UI, queue broker |
| medplum-server | FHIR, authorization, project isolation, supported Bots and subscriptions | Public Medplum console and a second clinical API server |
| postgres | One database service with distinct Medplum and platform databases or schemas, ownership and migrations | Per-hospital database containers and extra reporting databases |
| redis | Medplum runtime cache and supported coordination functions | Additional caching tiers |

Keep setup and binary-init as one-shot jobs. Keep Binary objects on backed-up persistent storage. Profiles for development tooling, optional connectors requiring a distinct runtime and test vendors are off by default. A native app, static app build, Medplum project or new facility does not add a server process. Use existing managed monitoring and backup infrastructure or scheduled jobs where available. Account for these dependencies and costs separately.

**Proof at Q01 and Q05.** After startup settles, compare running Compose services with the five names above, check health and both initialization outcomes, verify each app's deep links and confirm no persistent growth after provisioning another tenant. Include a CI assertion on actual running services. Document any renamed service and its role. A single host has shared failure modes. If required availability, data separation or measured load demands redundancy, document that deployment separately. Count service roles and replicas independently. Never remove recovery, audit or monitoring to meet a container count.

## Measure from the first working build

- F02 records runner OS, CPU allocation, memory, disk, image versions and blank-stack startup. F03 adds a repeatable benchmark command and report format. Capture the current application before changes. Do not invent a baseline for unavailable routes.
- D04 measures the four reference flows in production builds. U02 repeats against real services. C08 repeats with a populated chart. Q04 runs the full mix and Q05 attaches the evidence. Run a short smoke comparison on changes to app shells, FHIR queries, jobs and shared UI. Keep long load runs in a dedicated CI job.
- Use a fixed synthetic seed with 10,000 patients across A and B, 100,000 observations, 10,000 appointments and a long chart with 2,000 observations. Keep one seed manifest. Record row counts after setup. Use the same build and infrastructure for comparisons.
- Start with a 4 vCPU, 8 GiB SSD-backed test allocation for the stack and a separate load generator. This is a benchmarking assumption, not a sizing promise. Record any difference. Run 5 minutes warm-up then 20 minutes with 10 concurrent users for a clinic and separately 50 for a hospital. Use 2–5 seconds think time. Mix 30% worklist, 20% patient search, 20% chart, 15% PHR timeline, 10% routine writes and 5% appointment actions. Keep fixture cleanup outside timings. Repeat during an import and a report job. Report achieved throughput and samples per operation.
- Use deterministic browser profiles for a desktop clinic workstation and a constrained mobile device. Document browser, CPU slowdown and network settings. Run at least 20 cold launches per surface and 100 warm interactions per key flow. Measure mobile web separately from physical native builds. Keep third-party wait times visible in a separate end-to-end measurement.

| Signal | Initial pass target |
|---|---|
| Worklist, patient search, first timeline page through the public edge | p95 ≤ 500 ms per operation on the test LAN |
| Routine clinical write including durable acknowledgement | p95 ≤ 800 ms without third-party calls |
| Chart switch to correct, usable patient header and initial summary | p95 ≤ 1.5 seconds on the desktop test profile |
| Initial web rendering for each app | p75 largest contentful paint ≤ 2.5 seconds and layout shift score ≤ 0.10 |
| Web interaction responsiveness | p75 interaction to next paint ≤ 200 ms across representative journeys |
| Reliability during steady load | Unexpected request errors below 0.5%, zero lost acknowledged writes, duplicate clinical effects or wrong-subject displays |
| Resource use | No out-of-memory exits, sustained queue growth or unbounded memory growth. Report peak and steady CPU, memory, database connections, disk and job lag per service. |

These are project budgets. Evaluate each route and profile individually. Record cold and warm cache runs, failures, expected clinical conflicts and sample counts separately. Do not discard slow samples. Reproduce any regression over 10% on the same runner and resolve or document the measured tradeoff. A missed target remains open until fixed or explicitly revised with evidence. Never silently lower the load or weaken validation.

## Implementation rules

1. Build only the selected app's assets into its initial route. Load charts, PDF viewers, imaging, administration and rarely used modules on demand. Track compressed initial JS, CSS, fonts, request count and main-thread work per surface. Review any increase over 10% against the last accepted build.
2. Fetch first-page summaries before detail. Use indexed filters, bounded pagination and measured query counts. Check that doubling rows does not double HTTP calls per page. Avoid loading a full longitudinal record for a worklist. Scope caches to membership, tenant and subject, and invalidate on switch, withdrawal and logout.
3. Keep the clinical interaction path independent of reports, external synchronization, OCR and notifications. Bound background concurrency and database pools. When jobs degrade interactive budgets, first tune queries, batching, backpressure and execution schedules. Split a worker only when measurements justify it.
4. Make the interface feel immediate with stable layout, local input feedback, preserved scroll, keyboard navigation and cancellable stale searches. Never display an old patient's chart beneath a new header or report a successful clinical action before acknowledgement.
5. Before introducing an always-on service or large UI dependency, record the problem, measured baseline, simpler options tried, expected improvement, operating cost, failure behavior, ownership and rollback. Verify the change using the same workload.

## Design is a release gate

Use [the product design brief](product-design.md). Require a before/after gallery for patient booking, practitioner workplace switching, hospital chart and result review, and Ops verification. Include a realistic long chart, empty queue, slow response, corrected result and Nepali layout. Review each rendered flow for visual hierarchy, legibility, spacing, consistency, keyboard access, action clarity and preserved patient context. Fix defects before extending that pattern. Attach the reviewed gallery, performance report and usability results to the release evidence. Distinguish automated visual checks from actual patient and staff feedback.
