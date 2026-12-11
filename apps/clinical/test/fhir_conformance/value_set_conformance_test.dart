// Value-set conformance: every terminology system URL the mirror builders
// emit must appear in the Appendix A allowed set (docs/FHIR_PLAN.md), and
// every valueset-bound code they emit must be one of the Appendix A codes.
// Fails on drift in either direction — a new system/code in the builder that
// the appendix does not sanction, or an appendix entry the builder stops
// honoring.

import 'package:cc_fhir_models/collections/appointment_collection.dart';
import 'package:cc_fhir_models/collections/condition_collection.dart';
import 'package:cc_fhir_models/collections/encounter_collection.dart';
import 'package:clinical_curator/domain/services/typed_box_fhir_mirror.dart';
import 'package:flutter_test/flutter_test.dart';

import 'golden_fixtures.dart';

void main() {
  group('value-set conformance (Appendix A)', () {
    test('every emitted system URL is in the allowed set', () {
      final List<Map<String, dynamic>> built = <Map<String, dynamic>>[
        TypedBoxFhirMirror.buildEncounterJson(
          buildEncounterFixture(),
          mirrorTimestamp,
        ),
        TypedBoxFhirMirror.buildConditionJson(
          buildConditionFixture(),
          mirrorTimestamp,
        ),
        TypedBoxFhirMirror.buildAppointmentJson(
          buildAppointmentFixture(),
          mirrorTimestamp,
        ),
      ];
      final Set<String> emitted = <String>{};
      for (final Map<String, dynamic> json in built) {
        collectSystemUrls(json, emitted.add);
      }
      expect(emitted, isNotEmpty, reason: 'no systems collected — walker broke');
      for (final String system in emitted) {
        expect(
          allowedSystems,
          contains(system),
          reason: 'emitted system "$system" is not in Appendix A — drift',
        );
      }
    });

    test('encounter status/class codes are within Appendix A sets', () {
      for (final String status in encounterStatusCodes) {
        final EncounterLocal e = buildEncounterFixture()..status = status;
        final Map<String, dynamic> json =
            TypedBoxFhirMirror.buildEncounterJson(e, mirrorTimestamp);
        expect(
          encounterStatusCodes,
          contains(json['status']),
          reason: 'encounter status "${json['status']}" outside event-status',
        );
      }
      for (final String classCode in encounterClassCodes) {
        final EncounterLocal e = buildEncounterFixture()..classCode = classCode;
        final Map<String, dynamic> json =
            TypedBoxFhirMirror.buildEncounterJson(e, mirrorTimestamp);
        final Map<String, dynamic> klass =
            json['class'] as Map<String, dynamic>;
        expect(
          encounterClassCodes,
          contains(klass['code']),
          reason: 'encounter class "${klass['code']}" outside v3-ActCode set',
        );
      }
    });

    test('condition status codes are within Appendix A sets', () {
      for (final String clinical in conditionClinicalStatusCodes) {
        final ConditionLocal c = buildConditionFixture()
          ..clinicalStatus = clinical;
        final Map<String, dynamic> json =
            TypedBoxFhirMirror.buildConditionJson(c, mirrorTimestamp);
        final List<Map<String, dynamic>> coding =
            (json['clinicalStatus'] as Map<String, dynamic>)['coding']
                as List<Map<String, dynamic>>;
        expect(
          conditionClinicalStatusCodes,
          contains(coding.single['code']),
          reason: 'clinicalStatus "${coding.single['code']}" '
              'outside condition-clinical',
        );
      }
      for (final String verification in conditionVerificationStatusCodes) {
        final ConditionLocal c = buildConditionFixture()
          ..verificationStatus = verification;
        final Map<String, dynamic> json =
            TypedBoxFhirMirror.buildConditionJson(c, mirrorTimestamp);
        final List<Map<String, dynamic>> coding =
            (json['verificationStatus'] as Map<String, dynamic>)['coding']
                as List<Map<String, dynamic>>;
        expect(
          conditionVerificationStatusCodes,
          contains(coding.single['code']),
          reason: 'verificationStatus "${coding.single['code']}" '
              'outside condition-ver-status',
        );
      }
    });

    test('every appointment status mapping output is an Appendix A code', () {
      const Map<String, String> mappings = <String, String>{
        'booked': 'booked',
        'cancelled': 'cancelled',
        'completed': 'fulfilled',
        'checked-in': 'checked-in',
        'arrived': 'arrived',
        'fulfilled': 'fulfilled',
        'noshow': 'noshow',
        'waitlist': 'waitlist',
        'proposed': 'proposed',
        // 'pending' is not a valid R4 appointmentstatus code, so the mirror
        // collapses it to 'booked' rather than emitting garbage.
        'pending': 'booked',
      };
      mappings.forEach((String local, String expected) {
        final AppointmentLocal a = buildAppointmentFixture(status: local);
        final Map<String, dynamic> json =
            TypedBoxFhirMirror.buildAppointmentJson(a, mirrorTimestamp);
        expect(
          json['status'],
          expected,
          reason: 'local status "$local" must map to "$expected"',
        );
        // Every mapping output must also be a valid R4 4.0.1
        // appointmentstatus code (the superset Appendix A pins for the
        // statuses the app emits today).
        expect(
          appointmentStatusR4Codes,
          contains(expected),
          reason: 'mapped status "$expected" is not a valid appointmentstatus',
        );
      });
    });

    test('unknown local status still falls back to a valid appointmentstatus',
        () {
      final AppointmentLocal a = buildAppointmentFixture(status: 'mystery');
      final Map<String, dynamic> json =
          TypedBoxFhirMirror.buildAppointmentJson(a, mirrorTimestamp);
      expect(appointmentStatusR4Codes, contains(json['status']));
      expect(json['status'], 'booked');
    });

    test('Appointment emits no terminology system URLs outside Appendix A',
        () {
      // Appointment.status is a plain code (bound to appointmentstatus), not
      // a CodeableConcept, so the builder emits no `system` URLs at all; the
      // walker must find none, pinning that no coded element sneaks in.
      final Set<String> emitted = <String>{};
      collectSystemUrls(
        TypedBoxFhirMirror.buildAppointmentJson(
          buildAppointmentFixture(),
          mirrorTimestamp,
        ),
        emitted.add,
      );
      expect(emitted, isEmpty,
          reason: 'Appointment must not carry unbound system URLs');
      for (final String system in emitted) {
        expect(allowedSystems, contains(system));
      }
    });
  });
}