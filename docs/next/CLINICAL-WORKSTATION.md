# Phase 1 · Clinical workstation design review

[Open the hospital chart](https://clinical-curator-studio-np.urban-infrac-7653.chatgpt.site/#emr/chart/0) or [open the practitioner chart](https://clinical-curator-studio-np.urban-infrac-7653.chatgpt.site/#doctor/chart/0). Use fictional values. The static prototype resets when reloaded. Keep cross-workspace steps in one tab. No production changes or clinical deployment are authorized by this review.

## Review script

1. From Patients find VM-1042. Confirm Maya Tamang, age, facility, allergy banner, visit status and reason. Open a second patient and check that an unverified allergy history is never presented as a negative finding.
2. Start the visit. Choose the SOAP template. Type a draft. Resize the divider with a pointer or arrow keys. Select Vitals, change the metric and compare the table with the trend. On phones switch between Chart and Note and use the chart section picker.
3. Search Timeline for metabolic and narrow the event type. Open Results and acknowledge the sample report. Check that the draft remains. The PHR must still exclude unreleased reports.
4. In Health record add a synthetic problem and a care goal. Review the problem and mark it resolved. Confirm that the goal appears in the matching patient's care plan. Check procedure and immunization entries separately.
5. Open Orders and place a fictional lab request. Inspect the pending investigation. Follow it through collection, processing, reporting and release in Laboratory. Compare the patient portal before and after release. Return to the chart to review and record follow-up.
6. Review prescriptions, medication reconciliation, referrals and follow-up calls. Add a synthetic clinical document. Check the access panel, switch the patient sharing preference, and verify that personal readings follow it.
7. Review and sign the sample note. Check signed history and add a reasoned amendment. Confirm the original text remains. Inspect Activity. Test a second patient, a second workspace and a practice change to verify separation.
8. Capture each finding by role, viewport, record ID, action, expected outcome, observed result and severity. Resolve identity, privacy, release and data-loss findings before implementation sign-off.

## DeepSeek implementation boundaries

| Prototype area | Candidate R4 mapping | Required evidence before clinical use |
| --- | --- | --- |
| Identity, banner and access | Patient, Encounter, PractitionerRole, AllergyIntolerance, RelatedPerson, Consent | Server-authorized patient and encounter context, proxy expiry, withdrawn consent, active restrictions and denial through direct and indirect access |
| Timeline, problems and observations | Condition, Observation, Procedure, Immunization | Source attribution, effective times, coded values and units, corrected history, absent values and valid trend comparisons |
| Draft, signature and amendment | Composition, DocumentReference, Provenance, AuditEvent | Per-actor and per-encounter draft isolation, version conflicts, retention, attestation, addenda, legal record export and recovery |
| Orders, diagnostics and result ownership | ServiceRequest, Specimen, Observation, DiagnosticReport, Task | Accession, corrected results, independent release and review, acknowledgement, escalation and responsible follow-up |
| Medication and care coordination | MedicationRequest, MedicationStatement, MedicationDispense, MedicationAdministration, CarePlan, Goal, Task | Structured directions, prescriber privileges, local safety checks, reconciliation discrepancies, dispensing and administration traceability |

These are mapping candidates for [W04–W06 and W09–W10](WORKFLOWS.md). The prototype has sample observations and staged queues. It has no live FHIR connection, durable signatures, secure file transfer, prescribing safety engine, comprehensive consent enforcement or persistent audit. Its timeline covers sample encounters, chart facts, orders and session activity. Drafts are local to a patient and workspace during a single page session. Production also needs actor, facility, encounter and version boundaries.

## Next design decisions

- Validate the chart layout with the people who document visits and review results. Confirm the high-priority sections and responsibilities for each role.
- Finish the registration and duplicate-resolution workflow, appointment calendar and identity corrections before treating the visit model as stable.
- Refine specialist order entry, exception states, prescriptions, lab verification and corrected reports. Capture exact fields and terminology in the implementation contract.
- Keep the storage decision and production delivery behind the gates in [ARCHITECTURE.md](ARCHITECTURE.md).
