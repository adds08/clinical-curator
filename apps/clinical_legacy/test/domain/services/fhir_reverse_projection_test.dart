import 'dart:convert';

import 'package:cc_fhir_models/collections/appointment_collection.dart';
import 'package:cc_fhir_models/collections/condition_collection.dart';
import 'package:cc_fhir_models/collections/encounter_collection.dart';
import 'package:clinical_curator/domain/services/fhir_reverse_projection.dart';
import 'package:clinical_curator/domain/services/typed_box_fhir_mirror.dart';
import 'package:flutter_test/flutter_test.dart';

// Fixture JSON shapes copied from TypedBoxFhirMirror's private builders
// (_encounterJson / _conditionJson / _appointmentJson) and from
// packages/data/lib/mock/mock_seed.dart's _encounter/_condition helpers.
// The public-builder rename (buildEncounterJson etc.) had not landed when
// these tests were written, so fixtures are literals.

const _encounterFixture = {
  'resourceType': 'Encounter',
  'id': 'enc-1',
  'status': 'finished',
  'class': {
    'system': 'http://terminology.hl7.org/CodeSystem/v3-ActCode',
    'code': 'AMB',
    'display': 'ambulatory',
  },
  'subject': {'reference': 'Patient/p1'},
  'participant': [
    {
      'individual': {
        'reference': 'Practitioner/pr1',
        'display': 'Dr. Who',
      },
    },
  ],
  'period': {
    'start': '2026-12-01T09:00:00.000',
    'end': '2026-12-01T10:00:00.000',
  },
  'serviceProvider': {'reference': 'Organization/o1'},
  'reasonCode': [
    {'text': 'Chest pain'},
    {'text': 'Rule out ACS'},
  ],
  'meta': {'lastUpdated': '2026-12-01T10:05:00.000'},
};

const _conditionFixture = {
  'resourceType': 'Condition',
  'id': 'cond-1',
  'clinicalStatus': {
    'coding': [
      {
        'system': 'http://terminology.hl7.org/CodeSystem/condition-clinical',
        'code': 'active',
      },
    ],
  },
  'verificationStatus': {
    'coding': [
      {
        'system':
            'http://terminology.hl7.org/CodeSystem/condition-ver-status',
        'code': 'confirmed',
      },
    ],
  },
  'code': {
    'coding': [
      {
        'system': 'http://hl7.org/fhir/sid/icd-10-cm',
        'code': 'I10',
        'display': 'Essential (primary) hypertension',
      },
    ],
    'text': 'Essential (primary) hypertension',
  },
  'subject': {'reference': 'Patient/p1'},
  'onsetDateTime': '2026-01-01T00:00:00.000',
  'abatementDateTime': '2026-02-01T00:00:00.000',
  'recordedDate': '2026-01-02T00:00:00.000',
  'severity': {'text': 'severe'},
  'encounter': {'reference': 'Encounter/enc-1'},
  'asserter': {'reference': 'Practitioner/pr1'},
  'note': [
    {'text': 'Follow up in two weeks'},
  ],
};

const _appointmentFixture = {
  'resourceType': 'Appointment',
  'id': 'appt-1',
  'status': 'fulfilled',
  'specialty': {'text': 'Cardiology'},
  'appointmentType': [
    {'text': 'opd'},
  ],
  'description': 'Routine cardiology checkup',
  'start': '2026-12-05T09:00:00.000',
  'end': '2026-12-05T09:30:00.000',
  'minutesDuration': 30,
  'created': '2026-12-01T00:00:00.000',
  'participant': [
    {
      'actor': {'reference': 'Patient/p1', 'display': 'Arjun Maharjan'},
      'status': 'accepted',
    },
    {
      'actor': {'reference': 'Practitioner/pr1', 'display': 'Dr. Arpan'},
      'status': 'accepted',
    },
  ],
};

// mock_seed.dart `_encounter` helper shape: participant without display and
// reasonCode entries with coding only (no text) — reasonJson will NOT
// round-trip from this shape.
const _mockSeedEncounterFixture = {
  'resourceType': 'Encounter',
  'id': 'enc-arjun-cardio-01',
  'status': 'finished',
  'class': {
    'system': 'http://terminology.hl7.org/CodeSystem/v3-ActCode',
    'code': 'AMB',
    'display': 'ambulatory',
  },
  'subject': {'reference': 'Patient/patient-arjun'},
  'participant': [
    {
      'individual': {'reference': 'Practitioner/practitioner-arpan'},
    },
  ],
  'period': {
    'start': '2026-11-26T09:00:00.000',
    'end': '2026-11-26T10:00:00.000',
  },
  'reasonCode': [
    {
      'coding': [
        {
          'system': 'http://snomed.info/sct',
          'code': '185349003',
          'display': 'Encounter for check up',
        },
      ],
    },
  ],
  'serviceProvider': {'reference': 'Organization/nepal-mediciti'},
};

// mock_seed.dart `_condition` helper shape: no severity/encounter/asserter/note.
const _mockSeedConditionFixture = {
  'resourceType': 'Condition',
  'id': 'cond-krishna-diabetes',
  'clinicalStatus': {
    'coding': [
      {
        'system': 'http://terminology.hl7.org/CodeSystem/condition-clinical',
        'code': 'active',
      },
    ],
  },
  'verificationStatus': {
    'coding': [
      {
        'system':
            'http://terminology.hl7.org/CodeSystem/condition-ver-status',
        'code': 'confirmed',
      },
    ],
  },
  'code': {
    'coding': [
      {
        'system': 'http://hl7.org/fhir/sid/icd-10-cm',
        'code': 'E11.9',
        'display': 'Type 2 diabetes mellitus without complications',
      },
    ],
    'text': 'Type 2 diabetes mellitus without complications',
  },
  'subject': {'reference': 'Patient/patient-krishna'},
  'onsetDateTime': '2021-12-11T09:00:00.000',
  'recordedDate': '2021-12-11T09:00:00.000',
};

void main() {
  group('isProjectedType', () {
    test('covers the three mirrored types', () {
      expect(isProjectedType('Encounter'), isTrue);
      expect(isProjectedType('Condition'), isTrue);
      expect(isProjectedType('Appointment'), isTrue);
    });

    test('rejects everything else', () {
      expect(isProjectedType('Patient'), isFalse);
      expect(isProjectedType('Observation'), isFalse);
      expect(isProjectedType(''), isFalse);
      expect(isProjectedType('encounter'), isFalse);
    });
  });

  group('encounterFromFhirJson', () {
    test('maps the mirror Encounter shape', () {
      final e =
          encounterFromFhirJson(jsonEncode(_encounterFixture));
      expect(e, isNotNull);
      expect(e!.fhirId, 'enc-1');
      expect(e.patientRef, 'Patient/p1');
      expect(e.practitionerRef, 'Practitioner/pr1');
      expect(e.practitionerName, 'Dr. Who');
      expect(e.status, 'finished');
      expect(e.classCode, 'AMB');
      expect(e.startDate, DateTime.parse('2026-12-01T09:00:00.000'));
      expect(e.endDate, DateTime.parse('2026-12-01T10:00:00.000'));
      expect(e.organizationRef, 'Organization/o1');
      expect(e.reasonJson, 'Chest pain|Rule out ACS');
      expect(e.syncStatus, 0);
    });

    test('maps the mock-seed Encounter shape (reasonCode is coding-only)',
        () {
      final e =
          encounterFromFhirJson(jsonEncode(_mockSeedEncounterFixture));
      expect(e, isNotNull);
      expect(e!.fhirId, 'enc-arjun-cardio-01');
      expect(e.patientRef, 'Patient/patient-arjun');
      expect(e.practitionerRef, 'Practitioner/practitioner-arpan');
      // Known non-round-trip: mock-seed participants carry no display and
      // reasonCode entries carry no text.
      expect(e.practitionerName, isNull);
      expect(e.reasonJson, isNull);
    });

    test('tolerates missing optional period.end', () {
      final json = Map<String, dynamic>.from(_encounterFixture);
      json['period'] = {'start': '2026-12-01T09:00:00.000'};
      final e = encounterFromFhirJson(jsonEncode(json));
      expect(e, isNotNull);
      expect(e!.endDate, isNull);
    });

    test('malformed inputs return null', () {
      final malformed = <String, String>{
        'empty string': '',
        'not json': 'not json at all',
        'json null': 'null',
        'json array': '[1, 2, 3]',
        'empty object': '{}',
        'missing id': jsonEncode({..._encounterFixture, 'id': null}),
        'missing subject':
            jsonEncode({..._encounterFixture, 'subject': null}),
        'subject without reference':
            jsonEncode({..._encounterFixture, 'subject': {'display': 'x'}}),
        'missing status':
            jsonEncode({..._encounterFixture, 'status': null}),
        'status wrong type':
            jsonEncode({..._encounterFixture, 'status': 42}),
        'missing class':
            jsonEncode({..._encounterFixture, 'class': null}),
        'class code wrong type': jsonEncode({
          ..._encounterFixture,
          'class': {'code': 7},
        }),
        'missing period':
            jsonEncode({..._encounterFixture, 'period': null}),
        'invalid start date': jsonEncode({
          ..._encounterFixture,
          'period': {'start': 'not-a-date'},
        }),
      };
      malformed.forEach((label, input) {
        expect(encounterFromFhirJson(input), isNull, reason: label);
      });
    });

    test('wrong-type optional fields are tolerated (record still maps)', () {
      // participant is optional in R4 and the mirror always emits it; a
      // wrong-typed value degrades to an empty practitionerRef instead of
      // rejecting the whole resource.
      final e = encounterFromFhirJson(jsonEncode({
        ..._encounterFixture,
        'participant': 'nope',
      }));
      expect(e, isNotNull);
      expect(e!.practitionerRef, '');
    });
  });

  group('conditionFromFhirJson', () {
    test('maps the mirror Condition shape', () {
      final c =
          conditionFromFhirJson(jsonEncode(_conditionFixture));
      expect(c, isNotNull);
      expect(c!.fhirId, 'cond-1');
      expect(c.patientRef, 'Patient/p1');
      expect(c.code, 'I10');
      expect(c.displayName, 'Essential (primary) hypertension');
      expect(c.clinicalStatus, 'active');
      expect(c.verificationStatus, 'confirmed');
      expect(c.onsetDate, DateTime.parse('2026-01-01T00:00:00.000'));
      expect(c.abatementDate, DateTime.parse('2026-02-01T00:00:00.000'));
      expect(c.recordedDate, DateTime.parse('2026-01-02T00:00:00.000'));
      expect(c.severity, 'severe');
      expect(c.encounterRef, 'Encounter/enc-1');
      expect(c.recorderRef, 'Practitioner/pr1');
      expect(c.notes, 'Follow up in two weeks');
      expect(c.syncStatus, 0);
    });

    test('maps the mock-seed Condition shape (optional fields absent)', () {
      final c =
          conditionFromFhirJson(jsonEncode(_mockSeedConditionFixture));
      expect(c, isNotNull);
      expect(c!.fhirId, 'cond-krishna-diabetes');
      expect(c.code, 'E11.9');
      expect(c.severity, isNull);
      expect(c.encounterRef, isNull);
      expect(c.recorderRef, isNull);
      expect(c.notes, isNull);
      expect(c.abatementDate, isNull);
    });

    test('falls back to coding display when code.text is absent', () {
      final json = Map<String, dynamic>.from(_conditionFixture);
      final code = Map<String, dynamic>.from(json['code'] as Map);
      code.remove('text');
      json['code'] = code;
      final c = conditionFromFhirJson(jsonEncode(json));
      expect(c, isNotNull);
      expect(c!.displayName, 'Essential (primary) hypertension');
    });

    test('malformed inputs return null', () {
      final malformed = <String, String>{
        'empty string': '',
        'not json': '{broken',
        'json array': '["a"]',
        'empty object': '{}',
        'missing id': jsonEncode({..._conditionFixture, 'id': null}),
        'missing subject':
            jsonEncode({..._conditionFixture, 'subject': null}),
        'missing code':
            jsonEncode({..._conditionFixture, 'code': null}),
        'code without coding':
            jsonEncode({..._conditionFixture, 'code': {'text': 'x'}}),
        'missing clinicalStatus': jsonEncode(
            {..._conditionFixture, 'clinicalStatus': null}),
        'clinicalStatus without coding': jsonEncode({
          ..._conditionFixture,
          'clinicalStatus': {'text': 'active'},
        }),
        'missing verificationStatus': jsonEncode(
            {..._conditionFixture, 'verificationStatus': null}),
        'missing recordedDate': jsonEncode(
            {..._conditionFixture, 'recordedDate': null}),
        'invalid recordedDate': jsonEncode({
          ..._conditionFixture,
          'recordedDate': 'yesterday',
        }),
      };
      malformed.forEach((label, input) {
        expect(conditionFromFhirJson(input), isNull, reason: label);
      });
    });

    test('wrong-type optional fields are tolerated (record still maps)', () {
      // note is optional; a wrong-typed value degrades to null notes.
      final c =
          conditionFromFhirJson(jsonEncode({..._conditionFixture, 'note': 'x'}));
      expect(c, isNotNull);
      expect(c!.notes, isNull);
    });
  });

  group('appointmentFromFhirJson', () {
    test('maps the mirror Appointment shape', () {
      final a =
          appointmentFromFhirJson(jsonEncode(_appointmentFixture));
      expect(a, isNotNull);
      expect(a!.fhirId, 'appt-1');
      expect(a.patientRef, 'Patient/p1');
      expect(a.patientName, 'Arjun Maharjan');
      expect(a.practitionerRef, 'Practitioner/pr1');
      expect(a.practitionerName, 'Dr. Arpan');
      expect(a.appointmentType, 'opd');
      expect(a.status, 'completed'); // fulfilled -> completed
      expect(a.scheduledAt, DateTime.parse('2026-12-05T09:00:00.000'));
      expect(a.durationMinutes, 30);
      expect(a.specialty, 'Cardiology');
      expect(a.notes, 'Routine cardiology checkup');
      expect(a.syncStatus, 0);
    });

    test('defaults duration when minutesDuration is absent', () {
      final json = Map<String, dynamic>.from(_appointmentFixture);
      json.remove('minutesDuration');
      final a = appointmentFromFhirJson(jsonEncode(json));
      expect(a, isNotNull);
      expect(a!.durationMinutes, 30);
    });

    test('malformed inputs return null', () {
      final malformed = <String, String>{
        'empty string': '',
        'not json': 'oops',
        'empty object': '{}',
        'missing id': jsonEncode({..._appointmentFixture, 'id': null}),
        'missing start':
            jsonEncode({..._appointmentFixture, 'start': null}),
        'invalid start': jsonEncode({
          ..._appointmentFixture,
          'start': 'nope',
        }),
        'no patient participant': jsonEncode({
          ..._appointmentFixture,
          'participant': [
            {
              'actor': {'reference': 'Practitioner/pr1'},
              'status': 'accepted',
            },
          ],
        }),
        'participant wrong type': jsonEncode({
          ..._appointmentFixture,
          'participant': 'nope',
        }),
      };
      malformed.forEach((label, input) {
        expect(appointmentFromFhirJson(input), isNull, reason: label);
      });
    });

    test('reverse status mapping table', () {
      const table = {
        'fulfilled': 'completed',
        'booked': 'booked',
        'cancelled': 'cancelled',
        'checked-in': 'checked-in',
        'arrived': 'arrived',
        // Unknown statuses collapse to 'booked'.
        'noshow': 'booked',
        'waitlist': 'booked',
        'proposed': 'booked',
        'pending': 'booked',
        'garbage': 'booked',
      };
      table.forEach((fhir, local) {
        final json = Map<String, dynamic>.from(_appointmentFixture);
        json['status'] = fhir;
        final a = appointmentFromFhirJson(jsonEncode(json));
        expect(a, isNotNull, reason: fhir);
        expect(a!.status, local, reason: fhir);
      });

      // Missing status also falls back to 'booked'.
      final json = Map<String, dynamic>.from(_appointmentFixture);
      json.remove('status');
      expect(appointmentFromFhirJson(jsonEncode(json))!.status, 'booked');
    });
  });

  group('booking-flow round-trip (real mirror builder -> projection)', () {
    // Exact field set AppointmentNotifier.bookAppointment writes onto an
    // AppointmentLocal (status 'booked', 30-minute slot, display names),
    // pushed through the *public* TypedBoxFhirMirror.buildAppointmentJson
    // (plus the meta wrapper the _upsert path adds) and back through
    // appointmentFromFhirJson. Unlike the local emitters below, this pins
    // the production builder itself.
    test("'booked' appointment round-trips every booking field", () {
      final AppointmentLocal booked = AppointmentLocal()
        ..fhirId = 'appt-booking-001'
        ..patientRef = 'Patient/pat-001'
        ..practitionerRef = 'Practitioner/prac-001'
        ..practitionerName = 'Dr. Amina Sharma'
        ..patientName = 'Sita Devi'
        ..appointmentType = 'Follow-up'
        ..status = 'booked'
        ..scheduledAt = DateTime.utc(2026, 4, 1, 14, 0)
        ..durationMinutes = 30
        ..specialty = 'Cardiology'
        ..notes = 'Bring lab results'
        ..createdAt = DateTime.utc(2026, 3, 20, 6, 0)
        ..syncStatus = 1;

      final Map<String, dynamic> built =
          TypedBoxFhirMirror.buildAppointmentJson(booked, booked.createdAt);
      final String encoded = jsonEncode(<String, dynamic>{
        ...built,
        'meta': {'lastUpdated': '2026-03-20T06:00:00.000Z'},
      });

      expect(built['status'], 'booked');

      final AppointmentLocal? mapped = appointmentFromFhirJson(encoded);
      expect(mapped, isNotNull);
      expect(mapped!.fhirId, 'appt-booking-001');
      expect(mapped.patientRef, 'Patient/pat-001');
      expect(mapped.practitionerRef, 'Practitioner/prac-001');
      expect(mapped.patientName, 'Sita Devi');
      expect(mapped.practitionerName, 'Dr. Amina Sharma');
      expect(mapped.appointmentType, 'Follow-up');
      expect(mapped.status, 'booked');
      expect(mapped.scheduledAt, DateTime.utc(2026, 4, 1, 14, 0));
      expect(mapped.durationMinutes, 30);
      expect(mapped.specialty, 'Cardiology');
      expect(mapped.notes, 'Bring lab results');
      expect(mapped.syncStatus, 0);
    });

    test("'completed' round-trips as fulfilled -> completed", () {
      final AppointmentLocal done = AppointmentLocal()
        ..fhirId = 'appt-booking-002'
        ..patientRef = 'Patient/pat-002'
        ..practitionerRef = 'Practitioner/prac-002'
        ..practitionerName = 'Dr. Elena Vance'
        ..patientName = 'Sunita Rajbhandari'
        ..appointmentType = 'Consultation'
        ..status = 'completed'
        ..scheduledAt = DateTime.utc(2026, 4, 2, 9, 0)
        ..durationMinutes = 30
        ..createdAt = DateTime.utc(2026, 3, 21, 6, 0)
        ..syncStatus = 1;

      final Map<String, dynamic> built =
          TypedBoxFhirMirror.buildAppointmentJson(done, done.createdAt);
      expect(built['status'], 'fulfilled');

      final AppointmentLocal? mapped =
          appointmentFromFhirJson(jsonEncode(built));
      expect(mapped, isNotNull);
      expect(mapped!.status, 'completed');
    });
  });

  group('round-trip (typed -> mirror JSON shape -> mapped typed)', () {
    // Local emitters replicating TypedBoxFhirMirror's private builder shapes
    // (the public-builder rename had not landed when these tests were
    // written). If the mirror shape changes, these must change with it.
    String emitEncounterJson(EncounterLocal e) {
      final period = <String, dynamic>{
        'start': e.startDate.toIso8601String(),
        if (e.endDate != null) 'end': e.endDate!.toIso8601String(),
      };
      final json = <String, dynamic>{
        'resourceType': 'Encounter',
        'id': e.fhirId,
        'status': e.status,
        'class': {
          'system': 'http://terminology.hl7.org/CodeSystem/v3-ActCode',
          'code': e.classCode,
          'display': e.classCode.toLowerCase(),
        },
        'subject': {'reference': e.patientRef},
        'participant': [
          {
            'individual': {
              'reference': e.practitionerRef,
              if (e.practitionerName != null &&
                  e.practitionerName!.isNotEmpty)
                'display': e.practitionerName,
            },
          },
        ],
        'period': period,
        if (e.organizationRef != null && e.organizationRef!.isNotEmpty)
          'serviceProvider': {'reference': e.organizationRef},
      };
      final reasons = e.reasonJson;
      if (reasons != null && reasons.isNotEmpty) {
        json['reasonCode'] = [
          for (final r in reasons.split('|'))
            if (r.trim().isNotEmpty) {'text': r.trim()},
        ];
      }
      return jsonEncode({
        ...json,
        'meta': {'lastUpdated': '2026-12-01T10:05:00.000'},
      });
    }

    String emitConditionJson(ConditionLocal c) {
      return jsonEncode(<String, dynamic>{
        'resourceType': 'Condition',
        'id': c.fhirId,
        'clinicalStatus': {
          'coding': [
            {
              'system':
                  'http://terminology.hl7.org/CodeSystem/condition-clinical',
              'code': c.clinicalStatus,
            },
          ],
        },
        'verificationStatus': {
          'coding': [
            {
              'system':
                  'http://terminology.hl7.org/CodeSystem/condition-ver-status',
              'code': c.verificationStatus,
            },
          ],
        },
        'code': {
          'coding': [
            {
              'system': 'http://hl7.org/fhir/sid/icd-10-cm',
              'code': c.code,
              'display': c.displayName,
            },
          ],
          'text': c.displayName,
        },
        'subject': {'reference': c.patientRef},
        if (c.onsetDate != null)
          'onsetDateTime': c.onsetDate!.toIso8601String(),
        if (c.abatementDate != null)
          'abatementDateTime': c.abatementDate!.toIso8601String(),
        'recordedDate': c.recordedDate.toIso8601String(),
        if (c.severity != null && c.severity!.isNotEmpty)
          'severity': {'text': c.severity},
        if (c.encounterRef != null && c.encounterRef!.isNotEmpty)
          'encounter': {'reference': c.encounterRef},
        if (c.recorderRef != null && c.recorderRef!.isNotEmpty)
          'asserter': {'reference': c.recorderRef},
        if (c.notes != null && c.notes!.isNotEmpty)
          'note': [
            {'text': c.notes},
          ],
      });
    }

    String emitAppointmentJson(AppointmentLocal a) {
      final start = a.scheduledAt;
      final end = start.add(Duration(minutes: a.durationMinutes));
      const statusMap = {
        'booked': 'booked',
        'cancelled': 'cancelled',
        'completed': 'fulfilled',
        'checked-in': 'checked-in',
        'arrived': 'arrived',
      };
      return jsonEncode(<String, dynamic>{
        'resourceType': 'Appointment',
        'id': a.fhirId,
        'status': statusMap[a.status] ?? 'booked',
        if (a.specialty != null && a.specialty!.isNotEmpty)
          'specialty': {'text': a.specialty},
        'appointmentType': [
          {'text': a.appointmentType},
        ],
        if (a.notes != null && a.notes!.isNotEmpty)
          'description': a.notes,
        'start': start.toIso8601String(),
        'end': end.toIso8601String(),
        'minutesDuration': a.durationMinutes,
        'participant': [
          {
            'actor': {
              'reference': a.patientRef,
              if (a.patientName.isNotEmpty) 'display': a.patientName,
            },
            'status': 'accepted',
          },
          {
            'actor': {
              'reference': a.practitionerRef,
              if (a.practitionerName.isNotEmpty)
                'display': a.practitionerName,
            },
            'status': 'accepted',
          },
        ],
      });
    }

    test('Encounter round-trips core fields', () {
      final source = EncounterLocal()
        ..fhirId = 'enc-rt-1'
        ..patientRef = 'Patient/p-rt'
        ..practitionerRef = 'Practitioner/pr-rt'
        ..practitionerName = 'Dr. Round Trip'
        ..status = 'in-progress'
        ..classCode = 'EMER'
        ..startDate = DateTime.parse('2026-12-01T08:00:00.000')
        ..endDate = DateTime.parse('2026-12-01T09:30:00.000')
        ..organizationRef = 'Organization/o-rt'
        ..reasonJson = 'Chest pain|Rule out ACS'
        ..createdAt = DateTime.parse('2026-12-01T08:00:00.000')
        ..syncStatus = 0;

      final mapped = encounterFromFhirJson(emitEncounterJson(source));
      expect(mapped, isNotNull);
      expect(mapped!.fhirId, source.fhirId);
      expect(mapped.patientRef, source.patientRef);
      expect(mapped.practitionerRef, source.practitionerRef);
      expect(mapped.practitionerName, source.practitionerName);
      expect(mapped.status, source.status);
      expect(mapped.classCode, source.classCode);
      expect(mapped.startDate, source.startDate);
      expect(mapped.endDate, source.endDate);
      expect(mapped.organizationRef, source.organizationRef);
      expect(mapped.reasonJson, source.reasonJson);
    });

    test('Condition round-trips core fields', () {
      final source = ConditionLocal()
        ..fhirId = 'cond-rt-1'
        ..patientRef = 'Patient/p-rt'
        ..code = 'J44.1'
        ..displayName = 'COPD with exacerbation'
        ..clinicalStatus = 'active'
        ..verificationStatus = 'confirmed'
        ..onsetDate = DateTime.parse('2026-11-01T00:00:00.000')
        ..abatementDate = DateTime.parse('2026-11-15T00:00:00.000')
        ..recordedDate = DateTime.parse('2026-11-02T00:00:00.000')
        ..severity = 'moderate'
        ..encounterRef = 'Encounter/enc-rt-1'
        ..recorderRef = 'Practitioner/pr-rt'
        ..notes = 'Steroid taper started'
        ..createdAt = DateTime.parse('2026-11-02T00:00:00.000')
        ..syncStatus = 0;

      final mapped = conditionFromFhirJson(emitConditionJson(source));
      expect(mapped, isNotNull);
      expect(mapped!.fhirId, source.fhirId);
      expect(mapped.patientRef, source.patientRef);
      expect(mapped.code, source.code);
      expect(mapped.displayName, source.displayName);
      expect(mapped.clinicalStatus, source.clinicalStatus);
      expect(mapped.verificationStatus, source.verificationStatus);
      expect(mapped.onsetDate, source.onsetDate);
      expect(mapped.abatementDate, source.abatementDate);
      expect(mapped.recordedDate, source.recordedDate);
      expect(mapped.severity, source.severity);
      expect(mapped.encounterRef, source.encounterRef);
      expect(mapped.recorderRef, source.recorderRef);
      expect(mapped.notes, source.notes);
    });

    test('Appointment round-trips core fields', () {
      final source = AppointmentLocal()
        ..fhirId = 'appt-rt-1'
        ..patientRef = 'Patient/p-rt'
        ..patientName = 'Sunita Rajbhandari'
        ..practitionerRef = 'Practitioner/pr-rt'
        ..practitionerName = 'Dr. Elena Vance'
        ..appointmentType = 'follow-up'
        ..status = 'checked-in'
        ..scheduledAt = DateTime.parse('2026-12-05T14:00:00.000')
        ..durationMinutes = 45
        ..specialty = 'Internal Medicine'
        ..notes = 'Bring latest BP log'
        ..createdAt = DateTime.parse('2026-12-01T00:00:00.000')
        ..syncStatus = 0;

      final mapped = appointmentFromFhirJson(emitAppointmentJson(source));
      expect(mapped, isNotNull);
      expect(mapped!.fhirId, source.fhirId);
      expect(mapped.patientRef, source.patientRef);
      expect(mapped.patientName, source.patientName);
      expect(mapped.practitionerRef, source.practitionerRef);
      expect(mapped.practitionerName, source.practitionerName);
      expect(mapped.appointmentType, source.appointmentType);
      expect(mapped.status, source.status);
      expect(mapped.scheduledAt, source.scheduledAt);
      expect(mapped.durationMinutes, source.durationMinutes);
      expect(mapped.specialty, source.specialty);
      expect(mapped.notes, source.notes);
    });
  });
}