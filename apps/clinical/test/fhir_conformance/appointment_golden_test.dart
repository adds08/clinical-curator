// Golden conformance: TypedBoxFhirMirror.buildAppointmentJson must produce
// exactly the hand-written FHIR R4 4.0.1 Appointment shape below, including
// the local-status → appointmentstatus mapping.

import 'package:cc_fhir_models/collections/appointment_collection.dart';
import 'package:clinical_curator/domain/services/fhir_reverse_projection.dart';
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
        ..practitionerName = ''
        ..appointmentType = '';
      final Map<String, dynamic> json =
          TypedBoxFhirMirror.buildAppointmentJson(a, mirrorTimestamp);
      expect(json.containsKey('specialty'), isFalse);
      expect(json.containsKey('description'), isFalse);
      // R4 CodeableConcept must not carry an empty text — a blank local
      // appointmentType omits the element entirely (0..1 in R4).
      expect(json.containsKey('appointmentType'), isFalse);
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

    test('R4 required elements are always present', () {
      // Appointment.status (1..1), start (1..1); the mirror also pins end +
      // minutesDuration (both derivable, but emitted per the golden shape)
      // and participant[].actor.reference + participant[].status.
      final Map<String, dynamic> json = TypedBoxFhirMirror.buildAppointmentJson(
        buildAppointmentFixture(),
        mirrorTimestamp,
      );
      expect(json['resourceType'], 'Appointment');
      expect(json['id'], isA<String>());
      expect((json['id'] as String).isNotEmpty, isTrue);
      expect(appointmentStatusR4Codes, contains(json['status']));
      expect(DateTime.tryParse(json['start'] as String), isNotNull);
      expect(DateTime.tryParse(json['end'] as String), isNotNull);
      expect(json['minutesDuration'], 30);

      final List<Map<String, dynamic>> participants =
          json['participant'] as List<Map<String, dynamic>>;
      expect(participants.length, 2);
      for (final Map<String, dynamic> p in participants) {
        final Map<String, dynamic> actor = p['actor'] as Map<String, dynamic>;
        expect(actor['reference'], isA<String>());
        expect((actor['reference'] as String).contains('/'), isTrue);
        // participant.status uses the participation-status codes; the mirror
        // pins 'accepted'.
        expect(p['status'], 'accepted');
      }
      expect(
        (participants[0]['actor'] as Map<String, dynamic>)['reference'],
        startsWith('Patient/'),
      );
      expect(
        (participants[1]['actor'] as Map<String, dynamic>)['reference'],
        startsWith('Practitioner/'),
      );
    });

    test('status mapping stays inside the R4 code space both directions', () {
      // The local->FHIR map is many-to-one (completed+fulfilled->fulfilled,
      // pending->booked) and the reverse
      // projection collapses unknowns to 'booked', so strict two-way
      // symmetry cannot hold. The invariants that matter:
      //  - forward output is always a valid R4 appointmentstatus code
      //  - reverse output is always a (valid) local status
      //  - the completed <-> fulfilled pair round-trips exactly
      const Map<String, String> table = <String, String>{
        'booked': 'booked',
        'cancelled': 'cancelled',
        'completed': 'fulfilled',
        'checked-in': 'checked-in',
        'arrived': 'arrived',
        'fulfilled': 'fulfilled',
        'pending': 'booked',
        'proposed': 'proposed',
        'noshow': 'noshow',
        'waitlist': 'waitlist',
      };
      table.forEach((String local, String fhir) {
        final AppointmentLocal a = buildAppointmentFixture(status: local);
        final Map<String, dynamic> json =
            TypedBoxFhirMirror.buildAppointmentJson(a, mirrorTimestamp);
        expect(json['status'], fhir,
            reason: 'forward: "$local" must emit "$fhir"');
        expect(appointmentStatusR4Codes.contains(json['status']), isTrue,
            reason: 'forward output must be a valid R4 appointmentstatus');
      });
      for (final String code in appointmentStatusR4Codes) {
        final String local = appointmentStatusFromFhir(code);
        expect(local, isNotEmpty);
        final AppointmentLocal a = buildAppointmentFixture(status: local);
        final Map<String, dynamic> json =
            TypedBoxFhirMirror.buildAppointmentJson(a, mirrorTimestamp);
        expect(appointmentStatusR4Codes.contains(json['status']), isTrue,
            reason: 'reverse("$code")="$local" must forward to a valid code');
      }
      // Exact round-trip for the pair that matters clinically.
      expect(appointmentStatusFromFhir('fulfilled'), 'completed');
      final AppointmentLocal done =
          buildAppointmentFixture(status: 'completed');
      expect(
        TypedBoxFhirMirror.buildAppointmentJson(done, mirrorTimestamp)
            ['status'],
        'fulfilled',
      );
    });
  });
}