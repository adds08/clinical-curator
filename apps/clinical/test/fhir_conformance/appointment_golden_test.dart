// Golden conformance: TypedBoxFhirMirror.buildAppointmentJson must produce
// exactly the hand-written FHIR R4 4.0.1 Appointment shape below, including
// the local-status → appointmentstatus mapping.

import 'package:cc_fhir_models/collections/appointment_collection.dart';
import 'package:clinical_curator/domain/services/typed_box_fhir_mirror.dart';
import 'package:flutter_test/flutter_test.dart';

import 'golden_fixtures.dart';

const Map<String, dynamic> _expectedAppointment = <String, dynamic>{
  'resourceType': 'Appointment',
  'id': 'appt-001',
  'status': 'fulfilled',
  'specialty': <String, dynamic>{'text': 'Cardiology'},
  'appointmentType': <Map<String, dynamic>>[
    <String, dynamic>{'text': 'Follow-up'},
  ],
  'description': 'Bring lab results',
  'start': '2026-04-01T14:00:00.000Z',
  'end': '2026-04-01T14:30:00.000Z',
  'minutesDuration': 30,
  'created': '2026-03-20T06:00:00.000Z',
  'participant': <Map<String, dynamic>>[
    <String, dynamic>{
      'actor': <String, dynamic>{
        'reference': 'Patient/pat-001',
        'display': 'Sita Devi',
      },
      'status': 'accepted',
    },
    <String, dynamic>{
      'actor': <String, dynamic>{
        'reference': 'Practitioner/prac-001',
        'display': 'Dr. Amina Sharma',
      },
      'status': 'accepted',
    },
  ],
};

void main() {
  group('Appointment golden (R4 4.0.1)', () {
    test('builder output equals the hand-written R4 4.0.1 expectation', () {
      final Map<String, dynamic> json = TypedBoxFhirMirror.buildAppointmentJson(
        buildAppointmentFixture(),
        mirrorTimestamp,
      );
      expect(json, _expectedAppointment);
    });

    test('local status maps onto FHIR appointmentstatus', () {
      const Map<String, String> mappings = <String, String>{
        'completed': 'fulfilled',
        'booked': 'booked',
        'cancelled': 'cancelled',
        'checked-in': 'checked-in',
      };
      mappings.forEach((String local, String fhir) {
        final AppointmentLocal a = buildAppointmentFixture(status: local);
        final Map<String, dynamic> json =
            TypedBoxFhirMirror.buildAppointmentJson(a, mirrorTimestamp);
        expect(
          json['status'],
          fhir,
          reason: 'local status "$local" must map to "$fhir"',
        );
      });
    });

    test('unknown local status falls back to booked', () {
      final AppointmentLocal a = buildAppointmentFixture(status: 'mystery');
      final Map<String, dynamic> json =
          TypedBoxFhirMirror.buildAppointmentJson(a, mirrorTimestamp);
      expect(json['status'], 'booked');
    });

    test('builder output carries no meta (meta.lastUpdated is an upsert concern)', () {
      final Map<String, dynamic> json = TypedBoxFhirMirror.buildAppointmentJson(
        buildAppointmentFixture(),
        mirrorTimestamp,
      );
      expect(json.containsKey('meta'), isFalse);
    });

    test('optional elements are omitted when absent', () {
      final AppointmentLocal a = buildAppointmentFixture()
        ..specialty = null
        ..notes = null
        ..patientName = ''
        ..practitionerName = '';
      final Map<String, dynamic> json =
          TypedBoxFhirMirror.buildAppointmentJson(a, mirrorTimestamp);
      expect(json.containsKey('specialty'), isFalse);
      expect(json.containsKey('description'), isFalse);
      final List<Map<String, dynamic>> participants =
          json['participant'] as List<Map<String, dynamic>>;
      expect(
        (participants[0]['actor'] as Map<String, dynamic>)
            .containsKey('display'),
        isFalse,
      );
      expect(
        (participants[1]['actor'] as Map<String, dynamic>)
            .containsKey('display'),
        isFalse,
      );
    });
  });
}