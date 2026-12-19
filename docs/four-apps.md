# Four application release contract

The approved direction is four separate applications. This replaces the earlier decision to deliver practitioner mode only inside EMR. Keep clinicians able to work inside their hospital and give them a separate installable personal workspace. One identity can have several memberships. A workspace switch changes the effective authority and clinical records in scope.

## Design review

Open the private [design studio](https://clinical-curator-studio-np.urban-infrac-7653.chatgpt.site). The top product selector, simulated role changes and in-memory session are **preview only**. Production has separate app entry points, identities, development profiles, bundle IDs, links and permissions. Never ship fixture data, a global app selector granting roles or the static preview in the production shell.

| Experience | Design preview | Real application contract |
|---|---|---|
| Hospital EMR | [Hospital flow](https://clinical-curator-studio-np.urban-infrac-7653.chatgpt.site/#emr) | apps/emr, desktop and tablet. Group department navigation by registration, clinical work and fulfillment. Scope each landing page to assigned work. Make patient context, visit state, responsible person and pending tasks visible. |
| Practitioner | [Personal practice](https://clinical-curator-studio-np.urban-infrac-7653.chatgpt.site/#doctor) | apps/practitioner, independently installable Expo iOS, Android and web. Today's work, calendar, assigned patients, results, inbox, referrals, virtual appointments, practice settings, professional profile and scoped earnings. |
| Patient PHR | [Personal health](https://clinical-curator-studio-np.urban-infrac-7653.chatgpt.site/#patient) | apps/phr, Expo iOS, Android and web. Family selection, appointments and changes, documents, reports, messages, medications, readings, devices, insurance, payments and sharing. Keep emergency help reachable. |
| Administration | [Operations](https://clinical-curator-studio-np.urban-infrac-7653.chatgpt.site/#ops) | apps/ops, platform and tenant administration with distinct permissions. Verification, provisioning, configuration, facilities, roles, connections, agreements, devices, audit, reports and remediation. |

Keep five default runtime roles. Caddy serves four web outputs. Treat a private practice as its own clinical tenant when it owns records. Reuse action handlers, FHIR mappings, validation, design tokens and relevant components across the four apps. Do not duplicate signed charts, scheduling authorities or billing ledgers.

## Workflow ownership and proof

1. **Front desk → consultation.** Search before registering. Show possible matches, provisional status, local identifier and facility. Check in once, assign the visit, enter the correct chart, save a draft, sign, add an amendment and create downstream orders. Reopening a closed encounter requires policy and history. Protect wrong-subject transitions and stale tabs.
2. **Consultation → department → PHR.** Keep requesting clinician, patient, order, specimen or study, amendments, responsible reviewer and release status linked. Separate clinician acknowledgement from release. Track failed delivery and corrected reports. Until release, the patient cannot see the report through any surface including MCP.
3. **Admission → ward → discharge.** Coordinate bed reservation, cleaning, transfers, care team, nurse tasks, MAR, discharge and unresolved follow-up. Emergency includes arrival, consent-aware access, dispatcher acknowledgement, escalation and handover. These need independently governed transitions.
4. **Operating theatre.** Add a service request and reviewed case plan, room and staff scheduling with collision detection, preoperative documentation, required authorizations, time-stamped team verification, operative record, recovery, handover, cancellation and linked charges. Use local approved clinical protocols. No model may authorize surgery or attest a human check. Test rescheduling, interrupted case, refusal and wrong patient, procedure or site mismatch.
5. **Pharmacy and finance.** Reconcile prescriptions, partial fills, administration, lot movements and returns. Connect charges to service events. Issue invoices, accept verified payments and refunds, reconcile shifts, submit claims and record remittance. Keep clinical and financial authority separate.
6. **Personal practitioner workspace.** Select clinic A, document a visit, switch to B and verify A's charts, results, drafts and attachments are inaccessible. Keep a cross-workplace calendar limited to permitted availability and collision warnings. A personal account never confers cross-project access. Verify revoked membership during an open draft, offline recovery, cross-facility appointment conflict and device sign-out. Add the same coverage to MCP.
7. **Patient and family.** Book, move and cancel a visit. Share one category, revoke it and understand retained copies. Switch dependent mid-flow and verify no inherited selections. Submit a reading with provenance. Review a released correction. Request a refill and track a reply. Verify billing, notifications, accessible documents, recovery and emergency failure states.
8. **Administration.** Provision a clinic, invite and verify staff, change a role, suspend a membership, handle a connector incident, review an exchange agreement and reconcile audit evidence. Enforce different authorities for tenant admin, platform operator and reviewer.

## Acceptance boundaries

The private design review demonstrates navigation and synthetic state changes. A displayed control, screenshot or simulated receipt does not close an implementation task. The preview uses English labels, a small fictional dataset, simplified state transitions and temporary browser memory. There are no live patient data, identity, provider, imaging, payment, dispatch, clinical signing or MCP connections. Production requires durable, policy-enforced operations and separate testing of each app.

Before extending a pattern, inspect realistic empty, populated, stale, offline, conflict and long-text states at phone, tablet and desktop sizes in Nepali and English. Test uncoached task finding with intended users. Record observed failures and the fixes. D01–D04 are historical prototype work. The user rejected their visual output. Do not treat those old baselines as design approval.

## Source and tests

This workspace has a separate Sites source checkout at designs/workspace-preview/site. The [design system and review checklist](../designs/workspace-preview/DESIGN-SYSTEM.md) describe the approved interface and browser checks. The private Site is the shareable visual reference. A clean clone of the main project may not contain the nested Site checkout. Keep deploy archives and the nested repository out of the main project commit. Maintain the product requirements in these docs independently of preview availability.
