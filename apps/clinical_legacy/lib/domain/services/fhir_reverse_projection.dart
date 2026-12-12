import 'dart:convert';

import 'package:cc_fhir_models/collections/appointment_collection.dart';
import 'package:cc_fhir_models/collections/condition_collection.dart';
import 'package:cc_fhir_models/collections/encounter_collection.dart';

/// Reverse projection: pure, Hive-free mappers from the FHIR R4 JSON shapes
/// emitted by `TypedBoxFhirMirror` (and compatible server rows) back onto the
/// typed box models the UI reads. This completes the mirror loop
/// (typed boxes -> fhir_resources -> server -> fhir_resources -> typed boxes)
/// so cross-device changes surface without a re-seed.
///
/// All mappers are defensive: malformed or foreign JSON yields `null` rather
/// than throwing, so a bad row can never break the sync loop.
///
/// Known shapes that do NOT round-trip (documented, not fatal):
/// - mock-seed Encounter `reasonCode` entries carry `coding` but no `text`,
///   so `reasonJson` cannot be recovered from them (stays null).
/// - mock-seed Encounter participants have no `display`, so
///   `practitionerName` is not recovered (stays null).
/// - Appointment statuses outside the reverse map below (e.g. `noshow`,
///   `waitlist`, `proposed`, `pending`) collapse to `booked`.

const Set<String> _projectedTypes = {'Encounter', 'Condition', 'Appointment'};

/// True for the resource types that have a typed-box mirror (and therefore a
/// reverse projection).
bool isProjectedType(String resourceType) =>
    _projectedTypes.contains(resourceType);

/// Reverse of `TypedBoxFhirMirror._appointmentStatusMap` (the subset the
/// typed vocabulary round-trips); unknown FHIR statuses fall back to `booked`.
const Map<String, String> _appointmentStatusReverse = {
  'fulfilled': 'completed',
  'booked': 'booked',
  'cancelled': 'cancelled',
  'checked-in': 'checked-in',
  'arrived': 'arrived',
};

String appointmentStatusFromFhir(String? fhirStatus) =>
    _appointmentStatusReverse[fhirStatus] ?? 'booked';

Map<String, dynamic>? _decode(String jsonData) {
  try {
    final decoded = jsonDecode(jsonData);
    if (decoded is Map<String, dynamic>) return decoded;
    if (decoded is Map) return Map<String, dynamic>.from(decoded);
  } catch (_) {}
  return null;
}

String? _reference(Object? container) {
  if (container is! Map) return null;
  final ref = container['reference'];
  if (ref is String && ref.isNotEmpty) return ref;
  return null;
}

DateTime? _date(Object? value) {
  if (value is String) return DateTime.tryParse(value);
  return null;
}

String? _nonEmptyString(Object? value) {
  if (value is String && value.isNotEmpty) return value;
  return null;
}

String? _codingCode(Object? codeableConcept) {
  if (codeableConcept is! Map) return null;
  final codings = codeableConcept['coding'];
  if (codings is! List || codings.isEmpty || codings.first is! Map) {
    return null;
  }
  return _nonEmptyString((codings.first as Map)['code']);
}

/// FHIR R4 Encounter -> [EncounterLocal]. Returns null when required pieces
/// (id, subject, status, class.code, period.start) are missing or malformed.
EncounterLocal? encounterFromFhirJson(String jsonData) {
  try {
    final json = _decode(jsonData);
    if (json == null) return null;

    final id = _nonEmptyString(json['id']);
    if (id == null) return null;
    final patientRef = _reference(json['subject']);
    if (patientRef == null) return null;
    final status = _nonEmptyString(json['status']);
    if (status == null) return null;

    final classCode =
        json['class'] is Map ? _nonEmptyString((json['class'] as Map)['code']) : null;
    if (classCode == null) return null;

    final period = json['period'];
    final startDate = period is Map ? _date(period['start']) : null;
    if (startDate == null) return null;
    final endDate = period is Map ? _date(period['end']) : null;

    String practitionerRef = '';
    String? practitionerName;
    final participants = json['participant'];
    if (participants is List &&
        participants.isNotEmpty &&
        participants.first is Map) {
      final individual = (participants.first as Map)['individual'];
      if (individual is Map) {
        practitionerRef = _reference(individual) ?? '';
        practitionerName = _nonEmptyString(individual['display']);
      }
    }

    final organizationRef = _reference(json['serviceProvider']);

    // Mirror emits reasonJson as reasonCode[].text joined with '|'.
    // Coded-only reasonCode entries (mock seed) carry no text and are lost.
    String? reasonJson;
    final reasons = json['reasonCode'];
    if (reasons is List) {
      final texts = <String>[];
      for (final r in reasons) {
        if (r is! Map) continue;
        final t = _nonEmptyString(r['text']);
        if (t != null && t.trim().isNotEmpty) texts.add(t.trim());
      }
      if (texts.isNotEmpty) reasonJson = texts.join('|');
    }

    return EncounterLocal()
      ..fhirId = id
      ..patientRef = patientRef
      ..practitionerRef = practitionerRef
      ..status = status
      ..classCode = classCode
      ..startDate = startDate
      ..endDate = endDate
      ..organizationRef = organizationRef
      ..reasonJson = reasonJson
      ..practitionerName = practitionerName
      ..syncStatus = 0;
  } catch (_) {
    return null;
  }
}

/// FHIR R4 Condition -> [ConditionLocal]. Returns null when required pieces
/// (id, subject, code.coding[0].code, clinicalStatus, verificationStatus,
/// recordedDate) are missing or malformed.
ConditionLocal? conditionFromFhirJson(String jsonData) {
  try {
    final json = _decode(jsonData);
    if (json == null) return null;

    final id = _nonEmptyString(json['id']);
    if (id == null) return null;
    final patientRef = _reference(json['subject']);
    if (patientRef == null) return null;

    final codeConcept = json['code'];
    if (codeConcept is! Map) return null;
    final code = _codingCode(codeConcept);
    if (code == null) return null;
    final codingDisplay = codeConcept['coding'] is List &&
            (codeConcept['coding'] as List).isNotEmpty &&
            (codeConcept['coding'] as List).first is Map
        ? _nonEmptyString(((codeConcept['coding'] as List).first as Map)['display'])
        : null;
    final displayName =
        _nonEmptyString(codeConcept['text']) ?? codingDisplay ?? '';

    final clinicalStatus = _codingCode(json['clinicalStatus']);
    if (clinicalStatus == null) return null;
    final verificationStatus = _codingCode(json['verificationStatus']);
    if (verificationStatus == null) return null;

    final recordedDate = _date(json['recordedDate']);
    if (recordedDate == null) return null;

    String? severity;
    if (json['severity'] is Map) {
      severity = _nonEmptyString((json['severity'] as Map)['text']);
    }

    String? notes;
    final note = json['note'];
    if (note is List && note.isNotEmpty && note.first is Map) {
      notes = _nonEmptyString((note.first as Map)['text']);
    }

    return ConditionLocal()
      ..fhirId = id
      ..patientRef = patientRef
      ..code = code
      ..displayName = displayName
      ..clinicalStatus = clinicalStatus
      ..verificationStatus = verificationStatus
      ..onsetDate = _date(json['onsetDateTime'])
      ..abatementDate = _date(json['abatementDateTime'])
      ..recordedDate = recordedDate
      ..severity = severity
      ..encounterRef = _reference(json['encounter'])
      ..recorderRef = _reference(json['asserter'])
      ..notes = notes
      ..syncStatus = 0;
  } catch (_) {
    return null;
  }
}

/// FHIR R4 Appointment -> [AppointmentLocal]. Returns null when required
/// pieces (id, start, a Patient/* participant) are missing or malformed.
AppointmentLocal? appointmentFromFhirJson(String jsonData) {
  try {
    final json = _decode(jsonData);
    if (json == null) return null;

    final id = _nonEmptyString(json['id']);
    if (id == null) return null;
    final scheduledAt = _date(json['start']);
    if (scheduledAt == null) return null;

    String appointmentType = '';
    final types = json['appointmentType'];
    if (types is List && types.isNotEmpty && types.first is Map) {
      appointmentType =
          _nonEmptyString((types.first as Map)['text']) ?? '';
    }

    String? specialty;
    if (json['specialty'] is Map) {
      specialty = _nonEmptyString((json['specialty'] as Map)['text']);
    }

    final notes = _nonEmptyString(json['description']);

    final duration = json['minutesDuration'];
    final durationMinutes = duration is int && duration > 0 ? duration : 30;

    String patientRef = '';
    String patientName = '';
    String practitionerRef = '';
    String practitionerName = '';
    final participants = json['participant'];
    if (participants is List) {
      for (final p in participants) {
        if (p is! Map) continue;
        final actor = p['actor'];
        if (actor is! Map) continue;
        final ref = _nonEmptyString(actor['reference']);
        if (ref == null) continue;
        final display = _nonEmptyString(actor['display']) ?? '';
        if (ref.startsWith('Patient/')) {
          patientRef = ref;
          if (display.isNotEmpty) patientName = display;
        } else if (ref.startsWith('Practitioner/')) {
          practitionerRef = ref;
          if (display.isNotEmpty) practitionerName = display;
        }
      }
    }
    if (patientRef.isEmpty) return null;

    return AppointmentLocal()
      ..fhirId = id
      ..patientRef = patientRef
      ..patientName = patientName
      ..practitionerRef = practitionerRef
      ..practitionerName = practitionerName
      ..appointmentType = appointmentType
      ..status = appointmentStatusFromFhir(
          _nonEmptyString(json['status']))
      ..scheduledAt = scheduledAt
      ..durationMinutes = durationMinutes
      ..specialty = specialty
      ..notes = notes
      ..syncStatus = 0;
  } catch (_) {
    return null;
  }
}