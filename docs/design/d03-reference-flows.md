# D03 — Interactive reference flows (2026-12-16)

Synthetic fixtures only. All flows were driven through real pointer clicks in headless Edge via CDP against the fixture web build (`build/d03-reference`, generated with `EXPO_PUBLIC_REFERENCE_FLOWS=1`). The production export (`build/d03-production`) was built without that flag and checked for fixture leakage.

## Implemented pieces

- **Typed destination registry**: `apps/clinical_app/src/navigation/destinations.ts` — typed `DestinationId`, surfaces, roles, canonical paths, label keys, primary navigation ordering per role, `primaryNavigation(role)`, `contextActions`, `destinationHref`. No catch-all `More`/`Services` destinations. PHR tabs are ordered Home, Appointments, Records, Messages; practitioner nav Today, Schedule, Patients, Results, Inbox; hospital admin Work queue, People, Facilities, Connections, Reports, Audit; platform operator has Organizations/Jobs/System health.
- **Reusable v2 primitives**: `apps/clinical_app/src/ui/v2/primitives.tsx` (`AppText`, `Button`, `Surface`, `PageHeader`, `StatusBadge`, `NoticeBanner`, `TextField`, `Screen`, focus-ring hook) and `apps/clinical_app/src/ui/v2/navigation.tsx` (`PhrTabBar`, `StaffRail` for light EMR and dark Ops surfaces) using generated tokens from `src/theme/tokens.generated.ts` and generated labels.
- **Reference flows** (`apps/clinical_app/src/reference/`):
  - PHR: `PhrFlow.tsx` — Home → Book appointment (service + slot selection, slot-taken failure, retry) → Receipt (`SYN-REF-1042`); tabs for Appointments, Records, Messages; labeled Emergency options (no automatic dispatch).
  - EMR: `EmrFlow.tsx` — queue-first Today worklist (facility/workspace context, check-in action, load failure/retry) → patient chart (pinned identity/alerts context, Summary/Results tabs, Back to Today preserves context) → corrected HbA1c result review (acknowledgement gate, network failure/retry, release confirmation).
  - Ops: `OpsFlow.tsx` — Work queue · Verification list (load failure/retry) → evidence checklist → decision (approve / request changes with mandatory reason / reject, validation error, conflict simulation, audit record confirmation).
- **Isolation**: `apps/clinical_app/src/app/reference.tsx` imports the runtime only via `@/reference/ReferenceFlows`; `apps/clinical_app/metro.config.js` resolves `@/reference/*` to an empty module unless `EXPO_PUBLIC_REFERENCE_FLOWS=1`. Root layout mounts the fixture-only Stack only in that explicit build. Production build check (`designs/d03/production-isolation.json`): zero hits for fixture marker, synthetic patient/data strings and flow test IDs; the 25KB production `reference-*.js` chunk contains only the explanatory fallback.

## Navigation walkthrough (trace: `designs/d03/flow-trace.json`)

8 steps passed, 22 screenshots captured, 0 runtime exceptions:

1. PHR home loads — greeting, Book appointment, Emergency visible.
2. PHR book → slot-taken error → retry → receipt — code `SYN-REF-1042`, synthetic disclaimer.
3. PHR tabs + emergency — Records lab results, Messages, Emergency options (no auto dispatch).
4. PHR narrow 390×844 — home + book screens.
5. EMR queue → failure/retry → Maya chart (Verified/In visit/facility/allergies, Back to Today) → Results tab → corrected result → ack validation error → simulated network failure → release success → Back to Today.
6. EMR narrow 390×844 — queue cards and chart with wrapped context bar.
7. Ops verification list → load failure/retry → evidence checklist → request-changes validation error → typed reason → conflict simulation → decision done → back to list.
8. Ops narrow 390×844 — list cards and evidence.

## Visual review findings fixed before propagation

- **Desktop rail expanded to most of the viewport**: `ScrollView` rail lacked `flexGrow: 0`/`flexBasis: 216`; fixed in `navigation.tsx` (rail now exactly 216px; content gets full remaining width and tables are readable).
- **EMR narrow title squeezed** ("Today's patient / s" wrapping under action buttons): `PageHeader` now stacks actions below the title below 768px.
- **EMR narrow patient context overflowed horizontally** (clipping facility/allergies and page edge): `PatientContextBar` now stacks on narrow, uses `minWidth: 0`/`flexShrink` and hides the desktop-only helper text.
- **Disabled primary button kept a focus ring** after release: `Button` suppresses focus outline when disabled.
- **Duplicate "Unavailable"** shown for unavailable booking slot: removed redundant badge; disabled button stays.
- Checked all 22 screenshots for clipping, hierarchy, table readability, focus and context retention; final captures are in `designs/d03/screens/`.

## Evidence

- `designs/d03/flow-trace.json` (8 steps, 22 screenshots, ok=true)
- `designs/d03/screens/*.png` (desktop 1440×1000 and narrow 390×844)
- `designs/d03/production-isolation.json` (ok=true)
- `tooling/d03-flows.mjs` (reproducible headless Edge CDP driver)
- `tooling/d03.test.mjs` (registry, isolation and flow testID checks)
