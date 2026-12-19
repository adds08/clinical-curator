# Navigation redesign and first-use tests

Treat the existing mockups as a feature inventory. Design fresh layouts. The old PHR canvas puts Pharmacy in the tab bar, the current app puts secondary workflows in More, and the previous brief gave Connect its own tab. Use the following consistent starting structure. Revise labels and grouping against first-use evidence. Keep the old app available during migration.

## What users need to see

Every screen answers three questions in the first viewport. Where am I? Whose record or which facility am I working in? What can I do next? Give each task one canonical destination with multiple useful entry points. Selecting a reminder, a queue row, a search result or an assistant suggestion should open the same destination. Never require chat, global search, a tutorial or a hidden gesture for a core task.

## Patient app

Use four always-labeled tabs in this order. Keep a visible Emergency action in the shared header with a text label and a profile button showing the current person. Emergency opens help options. It does not send a request. Keep account and dependent switching reachable in one tap. Never bury urgent help under account settings.

| Tab | First screen | Local actions |
|---|---|---|
| Home | Current person, next appointment or outstanding action, recent updates | Book appointment, view new result, add reading, resume unfinished task |
| Appointments | Upcoming and past visits with a persistent Book appointment button | Find a doctor or clinic, lab booking, directions, join video visit, reschedule, cancel |
| Records | Recent records with Results, Medicines, Visits, Documents and Vitals filters | Connect a hospital, upload, add reading, share records, manage access, view prior versions |
| Messages | Conversations, requests and notices with unread labels | Ask the care team, track referral or refill, see delivery status |

Use a labeled Account menu for family members, identity card, payments and insurance, connected devices, language, notifications and privacy. Show outstanding bills on Home and on the relevant visit. Link refill requests from Medicines, connected devices from Vitals and connected hospitals from Records. Expose access review from both Account and Records with one underlying screen. Give care discovery a direct entry from Home and Appointments. Do not build a catch-all More or Services page.

**First screen sketch, patient with an upcoming visit**

```text
[Viewing Maya ▾]                         [Emergency]
Good morning, Maya
Next appointment                         Tomorrow
10:30 AM  ·  General medicine
Central Clinic  ·  Outpatient building
[View appointment]                       Directions

[Book appointment]     [Add reading]

Recent updates                             See all
New lab report       Central Clinic          Today ›
Message from clinic                         Monday ›

Home      Appointments      Records      Messages
```

The patient name and data above are synthetic. Keep the next action visible on small phones. When no visit exists replace that area with Find care. An overdue bill cannot obscure an upcoming visit. Prefer simple rows with dividers to grids of disconnected cards. Show provisional, pending and unavailable states in words.

## Standalone practitioner app

A separately installable practitioner app opens the active practice and next visit. Mobile navigation uses Today, Calendar, Patients, Results and Inbox. Keep the practice switcher visible. Offer Consultations, Referrals, Telemedicine, Credentials, Availability and Earnings in a labeled practice menu. Keep the selected facility visible during charting and final review. Follow [the four-app contract](four-apps.md) for cross-workplace boundaries.

## Hospital EMR

Choose the default worklist from verified role and facility. If there are multiple roles, display an explicit workspace switch in the header. Remember the last valid choice. A role change refreshes navigation, queues and subject context. Never silently change roles to make an action succeed.

| Workspace | Landing page | Primary destinations in order |
|---|---|---|
| Practitioner | Today's patients | Today, Schedule, Patients, Results, Inbox |
| Front desk | Arrivals | Arrivals, Appointments, Patients, Registration |
| Nursing | Assigned patients | My patients, Tasks, Medication rounds, Beds, Handover |
| Lab and imaging | Incoming orders | Orders, Specimens where applicable, Reports, Follow-up |
| Pharmacy | Prescriptions to fill | Prescriptions, Dispensing, Stock, Returns |
| Cashier | Open balances | Billing, Payments, Claims, Shift close |
| Theatre coordinator | Case list | Cases, Rooms, Schedule, Pre-op, Recovery, Handover |
| Ward coordinator | Bed board | Beds, Admissions, Transfers, Discharge |
| Emergency | Active cases | Triage, Active cases, Dispatch, Handover |

Show other permitted workflows as named secondary groups when needed. Practitioners reach programs from Patients, referrals and refill requests from Inbox, and credential verification from their staff profile. New order, Start visit and Add note belong inside a selected patient's chart. A shortcut without a subject first opens patient selection. Keep scope, location and patient identity separate.

**Practitioner desktop sketch**

```text
Clinic A ▾     Outpatient ▾         Find patient or task…     Practitioner ▾
Today          Today's patients             Wed 12 May      [Check in]
Schedule       Waiting 8    In visit 2    Done 11
Patients       Time    Patient / MRN    Visit      Status     Next action
Results 3      10:30   Maya K / 00412   Follow-up  Waiting   [Open chart]
Inbox 2        10:45   Arjun P / 00913  New visit  Arrived   [Open chart]
```

Include Check in only for an authorized role. Selecting a patient opens the chart with a clear Back to Today link. Preserve date, filters, row focus and scroll. Make the next task visible alongside the chart. Group chart tabs as Summary, Visits, Results, Medicines, Orders and Documents. Include allergies and current problems on Summary, trending observations under Results, signed notes under Visits. Provide a direct result review path from Results without forcing a detour through the worklist.

## Operations app

The entry point is Work queue. Show actionable exceptions in a list with owner, age, status and next action. A tenant administrator sees People, Facilities, Connections, Reports and Audit as permitted. A platform operator sees Organizations, Connections, Jobs, System health and Audit. Put professional verification under People with a direct work queue link. A connection failure opens its run details with a clear return path. Keep agreement management under the relevant organization. Never present an empty operational dashboard to a user who has a queue to work.

## Route contract and design reviews

1. Create a typed destination registry per surface. Each entry has a stable ID, localized title, plain-language search aliases, parent, route builder, required context, permitted roles, feature flag, default focus, return behavior and linked action IDs. Give actions distinct IDs from destinations. Multiple links must resolve to the same screen. Keep UI rendering metadata outside MCP responses.
2. Map every existing route and every item in apps/clinical_app/src/app/(app)/more.tsx to a primary owner and canonical destination. Verify redirects, browser back, mobile back, refresh, stale links, revoked access, offline and draft protection. No orphaned screens, circular menus, silent role changes or ambiguous Overview labels.
3. Before styling, build clickable low-fidelity navigation using fixture data. Compare a queue-first and a schedule-first practitioner landing. Test ordinary names such as Book appointment and Lab results in both languages. Keep the higher-performing structure and record the evidence. A simulated walkthrough is provisional until real users participate.
4. Build polished versions of the three winners. Test realistic long names, multiple facilities, dense queues, empty history and network delays. Keep a small set of dominant actions and visible labels. Reserve red for genuinely urgent or destructive states. Review screenshots at actual device sizes without relying on zoomed-out boards.
5. Connect search, shortcut menus and future assistant links through the registry. A suggested action opens the exact scoped destination or a safe selection screen. Local navigation never needs an LLM. Keep location, back navigation and task completion obvious when the assistant is closed.

## Acceptance scenarios

Count navigation choices from the signed-in landing screen to the correct starting view. Exclude required information entry, identity checks, review and confirmation. These are initial targets. Do not shorten a task by omitting necessary steps.

| Give the participant this goal | Expected first choice | Maximum navigation choices |
|---|---|---|
| I want to see a doctor next week | Book appointment | 1 |
| I need to change tomorrow's visit | View appointment or Appointments | 2 to visit detail |
| Where is my latest blood test? | New lab report or Records | 2 to report list |
| Stop sharing my records with a hospital | Records or Account | 2 to manage access |
| Read a message from my clinic | Messages | 1 |
| I need emergency help | Emergency | 1 to options |
| See the next waiting patient | Worklist row | 1 to chart |
| Review a corrected result | Results | 2 to report |
| Check in someone who just arrived | Arrivals or check-in action | 1 to start |
| Find a failed import | Work queue or Jobs | 2 to run detail |

Automate the paths and keyboard equivalents. For the pilot, recruit representative first-time users for each workspace and locale. Start without coaching or tooltips. Track first choice, time to find the action, completion, wrong turns and assistance per task. Target at least 90% unaided success for each frequent task, and zero wrong-subject submissions or accidental dispatches. Report raw counts, sample sizes and unresolved issues. Investigate every failure, revise the navigation and retest before declaring usability validated.
