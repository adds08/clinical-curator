// Deterministic fixtures and the Appendix A value-set table for the FHIR
// conformance suite (docs/FHIR_PLAN.md §4.1 + Appendix A).
//
// All instants are UTC so `toIso8601String()` produces machine-independent
// fixed strings (e.g. '2026-03-15T09:30:00.000Z') — the goldens must not
// depend on the test machine's timezone.
//
// The *Local classes are plain HiveObject subclasses; the mirror builders are
// pure functions over their fields, so no Hive box is needed here.

import 'package:cc_fhir_models/collections/appointment_collection.dart';
import 'package:cc_fhir_models/collections/condition_collection.dart';
import 'package:cc_fhir_models/collections/encounter_collection.dart';

// ── Fixed instants ──────────────────────────────────────────────────────────

final DateTime encounterStart = DateTime.utc(2026, 3, 15, 9, 30);
final DateTime encounterEnd = DateTime.utc(2026, 3, 15, 10, 0);
final DateTime conditionOnset = DateTime.utc(2026, 1, 10);
final DateTime conditionAbatement = DateTime.utc(2026, 2, 1);
final DateTime conditionRecorded = DateTime.utc(2026, 1, 10, 8, 15);
final DateTime appointmentScheduled = DateTime.utc(2026, 4, 1, 14, 0);
final DateTime appointmentCreated = DateTime.utc(2026, 3, 20, 6, 0);

/// The `ts` the mirror passes to the builders (unused by them; pinned here
/// so call-shape changes are visible).
final DateTime mirrorTimestamp = DateTime.utc(2026, 3, 15, 10, 5);

// ── Fixtures ────────────────────────────────────────────────────────────────

EncounterLocal buildEncounterFixture() {
  return EncounterLocal()
    ..fhirId = 'enc-001'
    ..patientRef = 'Patient/pat-001'
    ..practitionerRef = 'Practitioner/prac-001'
    ..practitionerName = 'Dr. Amina Sharma'
    ..status = 'in-progress'
    ..classCode = 'AMB'
    ..startDate = encounterStart
    ..endDate = encounterEnd
    ..organizationRef = 'Organization/org-001'
    ..reasonJson = 'A|B'
    ..createdAt = encounterStart
    ..syncStatus = 0;
}

ConditionLocal buildConditionFixture() {
  return ConditionLocal()
    ..fhirId = 'cond-001'
    ..patientRef = 'Patient/pat-001'
    ..code = 'I10'
    ..displayName = 'Essential (benign) hypertension'
    ..clinicalStatus = 'active'
    ..verificationStatus = 'confirmed'
    ..onsetDate = conditionOnset
    ..abatementDate = conditionAbatement
    ..recordedDate = conditionRecorded
    ..severity = 'severe'
    ..encounterRef = 'Encounter/enc-001'
    ..recorderRef = 'Practitioner/prac-001'
    ..notes = 'Follow-up in 2 weeks'
    ..createdAt = conditionRecorded
    ..syncStatus = 0;
}

AppointmentLocal buildAppointmentFixture({String status = 'completed'}) {
  return AppointmentLocal()
    ..fhirId = 'appt-001'
    ..patientRef = 'Patient/pat-001'
    ..patientName = 'Sita Devi'
    ..practitionerRef = 'Practitioner/prac-001'
    ..practitionerName = 'Dr. Amina Sharma'
    ..appointmentType = 'Follow-up'
    ..status = status
    ..scheduledAt = appointmentScheduled
    ..durationMinutes = 30
    ..specialty = 'Cardiology'
    ..notes = 'Bring lab results'
    ..createdAt = appointmentCreated
    ..syncStatus = 0;
}

// ── Appendix A (docs/FHIR_PLAN.md) — allowed value sets ────────────────────
//
// Mirror of the appendix table; the conformance test fails when the mirror
// builders emit anything outside these sets. Short names in the appendix
// ("consentscope", "consentcategorycodes", "v3-ParticipationType",
// "consentaction") are expanded to their canonical CodeSystem URLs.

const Set<String> allowedSystems = <String>{
  'http://hl7.org/fhir/event-status',
  'http://terminology.hl7.org/CodeSystem/v3-ActCode',
  'http://snomed.info/sct',
  'http://terminology.hl7.org/CodeSystem/condition-clinical',
  'http://terminology.hl7.org/CodeSystem/condition-ver-status',
  'http://hl7.org/fhir/sid/icd-10-cm',
  'http://terminology.hl7.org/CodeSystem/observation-category',
  'http://loinc.org',
  'http://unitsofmeasure.org',
  // Consent row of Appendix A (not emitted by the mirror today; pinned so
  // future seed/writer work stays inside the appendix).
  'http://terminology.hl7.org/CodeSystem/consentscope',
  'http://terminology.hl7.org/CodeSystem/consentcategorycodes',
  'http://terminology.hl7.org/CodeSystem/v3-ParticipationType',
  'http://terminology.hl7.org/CodeSystem/consentaction',
};

const Set<String> encounterStatusCodes = <String>{
  'planned',
  'arrived',
  'triaged',
  'in-progress',
  'onleave',
  'finished',
  'cancelled',
};

const Set<String> encounterClassCodes = <String>{'AMB', 'EMER', 'IMP', 'OBSENC'};

const Set<String> conditionClinicalStatusCodes = <String>{
  'active',
  'recurrence',
  'relapse',
  'inactive',
  'remission',
  'resolved',
};

const Set<String> conditionVerificationStatusCodes = <String>{
  'unconfirmed',
  'provisional',
  'differential',
  'confirmed',
};

const Set<String> appointmentStatusCodes = <String>{
  'booked',
  'cancelled',
  'fulfilled',
  'checked-in',
  'arrived',
};

/// The complete R4 4.0.1 `appointmentstatus` code set
/// (http://hl7.org/fhir/ValueSet/appointmentstatus). Every status the mirror
/// emits must be one of these — 'pending' is NOT among them, which is why
/// the mirror maps local 'pending' to 'booked'.
const Set<String> appointmentStatusR4Codes = <String>{
  'proposed',
  'booked',
  'arrived',
  'waitlist',
  'in-progress',
  'fulfilled',
  'cancelled',
  'noshow',
  'entered-in-error',
  'checked-in',
  'error',
};

/// Recursively collects every `system` URL value in a built resource map.
void collectSystemUrls(dynamic node, void Function(String system) visit) {
  if (node is Map) {
    node.forEach((dynamic key, dynamic value) {
      if (key == 'system' && value is String) visit(value);
      collectSystemUrls(value, visit);
    });
  } else if (node is List) {
    for (final dynamic item in node) {
      collectSystemUrls(item, visit);
    }
  }
}