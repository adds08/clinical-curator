# Clinical Curator product design brief

Use this for D01–D04 and every subsequent screen. The requested outcome is a cohesive, professional healthcare product. Someone opening a page should immediately know which person or facility they are viewing, what has changed and what action they can take. Prioritize comprehension, accuracy and task speed.

## Four products

Use [the four-app contract](four-apps.md) and its updated private Site as the current design reference. The earlier three-product screens are historical. Review each application separately. Do not copy demo-only controls, simulated clinical transitions or the cross-app selector into a release.

## Starting material and direction

Begin with the [navigation redesign](navigation.md). It governs destinations and first-use testing. Create fresh user flows, navigation and visual layouts. Read the [PHR](../designs/PHR%20and%20EMR%20app%20design/Clinical%20Curator%20PHR.dc.html), [EMR](../designs/PHR%20and%20EMR%20app%20design/Clinical%20Curator%20EMR.dc.html), [Admin](../designs/PHR%20and%20EMR%20app%20design/Clinical%20Curator%20Admin.dc.html) canvases and [Penpot tokens](../designs/PHR%20and%20EMR%20app%20design/penpot/design-tokens.tokens.json). Inspect the current Expo theme, shell, forms, screenshot tooling and actual flows. Preserve useful interactions. Use the design assets for feature discovery only, with live data and semantic controls implemented in the target frameworks. Track each intentional departure in the gallery.

**Design direction.** A calm blue and white patient experience, a compact clinical workspace and a restrained operations console. Use Clinical Curator consistently across icons, launch screens, title bars, printouts, emails and empty states. Remove legacy MediSense naming and orange primary actions as each route migrates. Use a single brand mark and aligned outline icons. Avoid decorative graphs, giant welcome panels, generic KPI tiles, gradients, emoji navigation and redundant card wrappers. Make whitespace group related information.

### Shared visual foundation

| Element | Implementation default |
|---|---|
| Brand | Primary #004AC6, selected surface #EFF6FF, ink #191C1E, secondary #475569, page #F8FAFC, surface #FFFFFF, divider #E2E8F0, Ops rail #10213B. Verify final pairs in all states. |
| Clinical status | Success #166534, warning #92400E, critical #BA1A1A on tested pale surfaces. Always pair with text and shape. Keep status separate from series colors and brand. Never use pale token text for essential information. |
| Type | Start with a locally bundled humanist sans such as Inter for Latin and Noto Sans Devanagari for Nepali, with verified redistribution rights. Use tabular digits and 400/500/600/700 weights. Allow Devanagari line height and wrapping. |
| Type scale | Patient title 26/34, section 19/26, body 16/24, supporting 14/20. Desktop title 24/32, section 16/24, dense body 14/20, metadata 12/18. Use larger type for patient identity and essential values. Support user text scaling. |
| Geometry | 4, 8, 12, 16, 24, 32, 48 spacing. 8px inputs, 10px buttons, 12–16px patient cards. Staff tables use one bordered surface with dividers. Reserve shadow for floating controls. |
| Interaction | One visually dominant action per decision area. Consistent hover, pressed, focus, pending, read-only and disabled states. Visible 2px focus outline with offset. Touch targets at least 44×44 logical units. Compact desktop rows may expand in touch mode. |
| Motion | Short 120–180ms transitions for useful feedback. Respect reduced motion. Never animate clinical figures or reorder a list under an active pointer. |
| Content | Plain-language patient labels. Clinicians see units, codes on demand, sources, timestamps and status. Use consistent date and money formatters. No unexplained abbreviations, synthetic trend claims or placeholders on live screens. |

Create typed semantic names such as color.action.primary, text.secondary, surface.selected, status.critical, focus.ring. Generate native and web outputs from the same source. Format numbers and dates outside components. Restrict raw visual constants to token definitions or documented platform exceptions. Test visual changes against both locales before promoting them.

### Component library contract

- Foundations include accessible button, icon button, link, text, field group, OTP entry with paste, date/time, search combobox, segmented control, picker, dialog, drawer, toast, inline validation, offline banner, skeleton and empty state. Give dialogs an accessible name, focus containment, Escape behavior and focus return.
- Shared health components include subject banner, identity status, encounter selector, source label, consent receipt, vital value with unit, trend with textual table, timeline event, order status, result comparison, document viewer and signed note header.
- Staff components include role-aware navigation, command search, keyboard shortcuts help, filters, sortable table with row actions, pagination, selectable columns, saved views, split pane, diff review, audit timeline and print layouts. Use native table semantics where possible. Keep selection and focus during refresh.
- Create a local gallery with normal, long text, unavailable, permission-limited, pending, error and destructive states. Reuse behavior and tokens across apps. Use native controls for native interactions. Base components include tests for accessible name, focus, keyboard action, screen reader announcements and text scaling.

Test the first-use scenarios in [navigation.md](navigation.md) before propagating components. Keep every essential workflow available without search or chat. Future chat can open the same canonical destinations and review screens through [the action layer](mcp-layer.md).

## Reference flow A · Patient PHR

**Home at 390×844.** Use 16–20px gutters. First row shows the active person, account switch and labeled Emergency action. Follow with the next relevant action, usually an upcoming appointment showing day, time, clinician, hospital, status and one primary action. With no booking, promote finding care. Next show a compact row for booking, adding a reading and sharing records. Follow with newly released results and recent vitals, each dated with source. Keep four labeled tabs above the safe area. Use Home, Appointments, Records and Messages. Place Connect a hospital and Manage access inside Records. Emergency opens options only. Tapping a tab never dispatches an ambulance.

**Booking.** Search by service, provider, facility or location. Offer a list without location permission. Show available day and time buttons with explicit timezone and selected state. Review patient, place, time, service, fee and cancellation terms together. Confirm once. Preserve inputs when a time is taken and offer refreshed choices. Show a receipt only after authoritative confirmation. Provide directions, reschedule and cancel with visible consequences.

**Records.** Group timeline by date. Filter by type, facility and source. Result detail shows measurement, unit, supplied reference range if any, date, report status, originating facility and previous versions. A chart has an equivalent table. Distinguish unavailable range, pending release and missing data. Explain corrections in words. Never infer clinical urgency from a chart color. Documents open with a clear return path.

**Connections and privacy.** Use recognizable facility name, last successful sync, issue summary and a single recovery action. In a grant review show person, recipient, categories, time limit and what withdrawal changes. For dependents repeat the selected name in the final action. A disconnected source retains an explanation of permitted existing copies.

**Emergency.** Separate offline information from sending a request. Display last refresh and location confidence. A deliberate request leads to pending, received, assigned and closed states based on actual events. Always provide a clear failure path and configured direct contact. Never fabricate an estimated arrival.

**Web and tablet.** At 768px and above adapt to rail navigation and a constrained two-column overview. Use list and detail together where appropriate. At 1280px cap reading width and put supporting information beside the active workflow. Avoid stretching phone forms edge to edge.

## Reference flow B · Hospital EMR

**Worklist at 1440×900.** Default to today's work for the selected facility and role. A 216–240px left rail collapses to 64px. Top bar contains facility, global search, assigned tasks and account. Above the table show the worklist title, date, queue indicators, search, filters and check-in. Use one primary table with time, patient and MRN, visit, clinician, waiting time, status and action. Aim for 10–14 readable rows at 900px height. Scope saved filters to role and facility. Use an optional 320–380px preview pane. Prevent horizontal clipping of identifiers and decision controls.

**Chart.** Pin full name, MRN, DOB or age when known, verification state, facility, active encounter and allergy status. Distinguish unknown allergies from documented absence. Keep identity visible while scrolling, editing or ordering. Protect unsaved drafts on patient switch. Separate overview, notes, vitals, results, orders, medications, documents and history. Make record source and freshness visible. Open details without losing the queue position.

**Encounter and orders.** Keep the note editor and recent evidence visible together on wide screens. Use a clear draft/saving/saved/conflict/signed indicator. Show precise error locations and recovery. Order review lists patient, encounter, every item and pending changes. Signing requires explicit review. Show immutable signed text and linked addenda. Keyboard shortcuts open workflow actions with visible hints. No shortcut silently signs, dispenses, pays or dispatches.

**Result review.** Worklist on left, report and prior comparisons in center, acknowledgement/release actions on right when space allows. Make preliminary, corrected, critical, acknowledged and released states distinct. Show accountable reviewer and timestamps. Keep next item accessible after completing an action. Acknowledgement and patient release are separate operations.

**Other departments.** Nurses see assigned tasks and due times. Lab sees accession and specimen status. Pharmacy sees pending items, stock and partial fills. Cashier sees line items, outstanding balance and receipt history. Ward sees occupancy and handover tasks. Dispatch sees status and last update alongside a list alternative to any map. Keep patient context and action history consistent.

## Reference flow D · Practitioner

Launch into a personal day plan with the active workplace, next consultation, open results and follow-ups. Keep Today, Calendar, Patients, Results and Inbox reachable on mobile. Surface private practice settings, credentials, availability, earnings, referrals and telemedicine in named destinations. Changing workplace rebinds all clinical context. A one-handed consultation flow must preserve private drafts during interruption. Test switching from the clinic to private practice with a pending result, a conflicting appointment and revoked membership.

## Reference flow C · Operations

Use dark navigation, light content, clear environment badge and persistent organization scope. Default overview lists work requiring attention ordered by severity and age. Show actionable failures, pending verification and delayed jobs with last update and direct links. Provide explicit empty and unavailable states.

Verification uses a filterable work queue, evidence pane and dated decision history. Rejection needs an actionable reason. Tenant setup shows ordered steps with progress, retry and completion evidence. Connection detail shows capability, last success, failure category, owner, affected count, runbook and permitted retry. Audit pages are read-only. Keep operational metadata separate from clinical record inspection. Require a review of scope and effects before suspension or replay.

## Responsive, accessible and resilient behavior

- Test 320×740, 390×844 and 430×932 patient phones, 768×1024 tablet, 1024×768 landscape, 1280×800 and 1440×900 staff desktops. Also check 1920px, 200% zoom, reflow, large text and reduced motion. Collapse panes before compressing important data. Keep wide clinical tables inside labeled scrolling regions. Preserve action access at narrow widths.
- Design for WCAG 2.2 AA. Verify text contrast of 4.5 to 1 for ordinary text and 3 to 1 for large text, plus non-text contrast for essential controls. Check logical focus, keyboard-only navigation, labels, error summaries, status announcements, skip links, zoom and accessible authentication. Test VoiceOver and TalkBack on supported builds and a desktop screen reader. Automated scans alone do not establish conformance.
- Externalize English and Nepali strings from day one. Format Nepal time explicitly. Show calendar system with dates, preserve date-only semantics, label currency NPR and handle long family names. Use vetted translations for clinical and consent content. Record review needs in R03.
- Every screen needs loading, empty, filtered-empty, partial, offline, stale, error, restricted and success states where applicable. Separate read-only from editable. Show last confirmed update and preserve drafts on recoverable errors. Avoid optimistic success for clinical and financial writes. Offer retry with safe deduplication.
- Print A4 notes, reports, prescriptions, referrals, invoices and receipts with subject, facility, status, author, timestamps, units and page numbering. Omit application chrome. Test multi-page and grayscale output.

## Visual release checklist

1. Save before and after images with synthetic data only. Name files by surface, route, state, locale and viewport. Pin fonts, timezone, clock and fixture seed. Wait for content and fonts. Mask only genuinely nondeterministic regions.
2. For every changed route, inspect normal and one difficult state at minimum and maximum supported widths. Record screenshots for changed components and the four reference flows in English and Nepali. Review diffs before accepting baselines. Fix overflow, alignment, visual noise and unclear actions.
3. Run browser journeys using pointer and keyboard. Assert specific outcomes, focus restoration, no trapped dialogs, no duplicate submissions and no unexpected console errors. Test native gestures, system back, keyboard overlap and safe areas independently.
4. Record task completion, time, errors, backtracks and assistance needed for booking, finding a corrected result, withdrawal, check-in, signing, reviewing a critical result and retrying a job. Compare with the baseline before claiming improvement. A wrong-subject action, false confirmation or inaccessible essential control blocks release.
5. In R03 observe representative patients, clinicians, clerks and administrators using synthetic scenarios without coaching. Include bilingual and assistive-technology users. Record issues, owners, fixes and retests. Separate agent visual review from actual user feedback.
