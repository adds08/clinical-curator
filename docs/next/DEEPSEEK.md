# DeepSeek • Implement Clinical Curator Next

Code now in the standalone clinical-curator-next repository. The work order is settled. Do not produce a plan, audit, architecture proposal, ticket breakdown or kickoff report. Make the first edit in application source. Keep implementing and testing without waiting for routine approvals or stopping at phase boundaries.

## First run

1. Confirm the package name and check Git status to preserve existing work. Locate directory() and api("search") in ui.js. Read only the relevant design rules in docs/DESIGN-SYSTEM.md. Start P0.1 in [DELIVERY.md](DELIVERY.md) immediately.
2. Wire the approved compact directory into the actual signed-in Patient register. Use the existing authenticated search, a bordered TanStack table, collapsible navigation and working patient preview. Keep registration, queue, chart and notes reachable. Launch it and test it in the browser. A disconnected demo does not count.
3. Implement P0.2 in apps/phr with Expo. Run the mobile app or its web preview, exercise family switching and verify that records change correctly. Continue P0.3 and the rest of P1–P9 in the same session wherever possible.

## Every run

- On resume, check [PROGRESS.md](PROGRESS.md) against the actual code and continue the first unfinished eligible change. Consult the relevant workflow, architecture, design and coverage sections as needed. Earlier planning instructions are historical.
- Keep one Fastify application and PostgreSQL. Share typed contracts. Keep the existing clinical writer until a replacement is approved. Use the original clinical-curator checkout only as a read-only design reference. Never run its old prompt.
- Run focused tests as you code. On disposable local synthetic services run `npm.cmd run check`, `npm.cmd test` and `node browser.test.mjs` at phase boundaries, plus applicable app tests. Fix regressions. Distinguish web preview from native verification.
- Update the tracker only after implementation and verification attempts. Record changed files, test results, run commands and remaining blockers briefly. If blocked, continue independent work. At handoff report what runs, how to open it and what remains unverified.
- Preserve uncommitted files, .local, credentials and existing databases. No reset, clean, destructive migrations or reseeding existing data. Use synthetic data only. No publishing, pushing, deployment, external submissions, live clinical actions or live LLM access. Keep review gates for clinical use and conformance claims.
