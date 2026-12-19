# Clinical Curator design system

The approved patient directory is the visual and interaction reference for all four applications. The original review URL and the main Patients destination now present the same directory. Use the private Sites prototype with fictional data. Design approval covers the visual direction and common controls. Clinical workflows, production authorization, interfaces and go-live readiness require separate review.

## Reference screens

| Workspace | Start | Review these interactions |
| --- | --- | --- |
| [Hospital EMR](https://clinical-curator-studio-np.urban-infrac-7653.chatgpt.site/#emr) | Overview and queue | Collapse navigation, choose Patients, filter by department, preview a record, open its chart and return |
| [Practitioner](https://clinical-curator-studio-np.urban-infrac-7653.chatgpt.site/#doctor) | Daily rounds | Switch practice, check scoped patient lists, open results and inbox |
| [Patient PHR](https://clinical-curator-studio-np.urban-infrac-7653.chatgpt.site/#patient) | Upcoming visit | Verify selected person, book, check records and review family or sharing controls |
| [Administration](https://clinical-curator-studio-np.urban-infrac-7653.chatgpt.site/#ops) | Work queue | Review staff evidence, complete verification and check audit history |

The application switcher sits in the top bar. Its four-square icon remains visible on phones. Production navigation must derive available workspaces and actions from authenticated entitlements. Keep family identity visible for patient tasks and the selected practice visible for clinicians.

## Foundations

| Element | Approved reference |
| --- | --- |
| Typeface | IBM Plex Sans variable, locally served with license. Use a Devanagari-capable fallback for Nepali and tabular numbers for data. |
| Hierarchy | 16 px base, 23–24 px page headings, 17 px section titles, 14–15 px controls and table values, 12–13 px supporting metadata. Use rem units. |
| Color | Ink #172E49, muted #52647B, white canvas, navigation #122940, selected navigation #2458A5, primary action #1659C6. |
| Dividers | 1 px #D6DFE8 cell borders. Use #BDCBD9 for the grid outline. |
| Spacing | 4 and 8 px within controls, 12–16 px between related groups, 22 px desktop page inset. |
| Shape | 2–3 px grid, field and status corners, 4 px controls and 5 px panels. Reserve circles for identity markers. |
| Navigation | 48 px header, 208 px expanded rail and 52 px collapsed rail with labels on hover and accessible names. Below 961 px use the menu. |
| Density | Default rows approximately 45 px, compact around 33 px. Keep labels, status and identifiers legible. |
| Cultural detail | Keep the Himalayan artwork in peripheral or welcome surfaces, with quiet dual dates and Nepal time. The sample day is fixed. Validate date conversions and localization before live use. |

Status chips combine text and a marker. Keep amber for waiting, blue for arrivals, violet for scheduled work and green for completed work. Use red sparingly for urgent and destructive actions. Review every status with its workflow owner. Keep illustrations out of clinical evidence and alerts.

## Interaction contract

1. Keep the header and sidebar stable. Give the content area its own scrolling region. On the directory, keep the toolbar and pagination outside the row scroller. Keep headers aligned with cells during sideways scrolling. Preserve identity in wide tables.
2. Use the same data grid for directories, queues, agendas and clinical worklists. Retain sorting, Shift-click secondary sort, header search, select filters, column choice, saved views and density. Make stage totals and filtered totals distinguishable. Scope state to the user, workspace, practice and list.
3. Let staff preview patient identity before entering the chart. Retain visible name and MRN around consequential actions. In production, require verified identifiers and handle duplicates, unverified facts, missing data and identity corrections explicitly.
4. Keep department actions visible in worklists. Preserve the existing clinical steps when changing presentation. Role checks belong on the server. A hidden column does not restrict access.
5. Use a compact task heading and a single prominent action. Dialogs need labels, keyboard focus, clear dismissal and recovery from errors. Include loading, denied, conflict, offline and retry states in production design reviews.
6. Keep practitioner and patient mobile shortcuts available. Increase touch targets where needed and verify zoom, screen readers, keyboard navigation and longer names with users. Automated viewport checks cover only part of accessibility.

## Engineering handoff

The shared renderer is in `site/dist/review.js` and the styling in `review.css` and `system.css`. The entry point is `index.html`. Existing workspace content lives in `preview.js` and `enterprise.js`. The table adapter is `grid.js` with TanStack Table Core 8.21.3. See the table review checklist below. Keep the presentation separate from API behavior. Prototype views and stars reset on reload. Persist production preferences only after scope and privacy review.

Use the approved layout for future screens and avoid introducing a different palette, typeface or table library for each department. Keep business logic, authorization and live data separate from the synthetic fixtures. FHIR and MCP remain future integrations. The prototype is a design reference, with no production backend connection.

From this folder run `node verify-review.mjs`, `node verify-grid.mjs`, `node verify-services.mjs`, `node verify-panels.mjs` and `node verify.mjs`. Review both page and panel overflow at 320, 390, 768, 1024, 1280 and 1440 px. A wide table may scroll horizontally inside its own container. Verify scroll position, header alignment, preview drawer, role switching and actions at narrow widths.

## Table review checklist

| Surface | Task | Expected behavior |
| --- | --- | --- |
| Hospital → Patients | Type Tamang under Patient, then select Waiting under Status | Filters intersect. Maya Tamang remains identifiable by MRN. |
| Patient directory | Save this view, clear the grid, reopen the view | The filters return. Saved views last until reload. |
| Patient directory | Reset, sort by Age, Shift-click Patient, select 25 rows, go forward one page | Numeric ages sort correctly and the second key breaks ties. |
| Patient directory | Open a patient on page two, then return to Patients | Filters, sorting, visible columns, density and page survive navigation in this tab. |
| Hospital overview | Choose a department and a queue stage | Matching rows and count update. Stage totals describe the whole queue. |
| Practitioner → My patients | Switch practice | The active practice has its own records and view settings. |
| Laboratory | Filter Request / record by metabolic | The matching request and workflow action remain bound to the correct patient. |
| Inpatient beds | Use Transfer from a filtered row | The transfer identifies the same admission as the bed board. |
| Mobile | Scroll the directory horizontally | Identity remains visible alongside other columns. |

### Library and fixtures

TanStack Table Core 8.21.3 provides the row model. Shared presentation and events live in dist/grid.js and dist/grid.css. Bundled library and license are in dist/tanstack-8.21.3.js and dist/tanstack-LICENSE.txt. The library is local to the prototype. There is no external patient-data service. Historical directory fixtures do not add arrivals to today's queue.

### Table implementation requirements

- Keep the approved typography, visible identity, per-column filters, explicit count, empty state, reset controls, named views and full keyboard path. Confirm the narrow-screen interaction with end users.
- Use the chosen framework adapter with controlled state. At production volumes move filtering, multi-key sorting and pagination to authorized server queries. Preserve stable record IDs and deterministic tie-breaking, including when records change during review.
- Scope saved layouts by user, facility, workspace and list version. Define retention and access rules before persisting patient-specific terms. Column hiding is presentation only. Restrict sensitive fields in server responses and searches.
- Include loading, failed request, concurrent update, revoked permission and stale results scenarios before release. Benchmark using representative volumes and test keyboard, zoom and screen-reader support.
- Do not copy synthetic data, in-memory access checks or demonstration transitions into production. Confirm specialized grid needs with each department. The current change does not cover every list in the product.
