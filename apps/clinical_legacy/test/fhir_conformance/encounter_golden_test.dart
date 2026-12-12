// Golden conformance: TypedBoxFhirMirror.buildEncounterJson must produce
// exactly the hand-written FHIR R4 4.0.1 Encounter shape below.
//
// Note: `meta.lastUpdated` is injected by the mirror's `_upsert` path (not by
// the builder); the builder returns the pre-meta map, which is what these
// tests pin. The stored-resource shape (builder output + meta) is covered by
// test/domain/services/fhir_reverse_projection_test.dart.

import 'package:cc_fhir_models/collections/encounter_collection.dart';
import 'package:clinical_curator/domain/services/typed_box_fhir_mirror.dart';
import 'package:flutter_test/flutter_test.dart';

import 'golden_fixtures.dart';

const Map<String, dynamic> _expectedEncounter = <String, dynamic>{
  'resourceType': 'Encounter',
  'id': 'enc-001',
  'status': 'in-progress',
  'class': <String, dynamic>{
    'system': 'http://terminology.hl7.org/CodeSystem/v3-ActCode',
    'code': 'AMB',
    'display': 'ambulatory',
  },
  'subject': <String, dynamic>{'reference': 'Patient/pat-001'},
  'participant': <Map<String, dynamic>>[
    <String, dynamic>{
      'individual': <String, dynamic>{
        'reference': 'Practitioner/prac-001',
        'display': 'Dr. Amina Sharma',
      },
    },
  ],
  'period': <String, dynamic>{
    'start': '2026-03-15T09:30:00.000Z',
    'end': '2026-03-15T10:00:00.000Z',
  },
  'serviceProvider': <String, dynamic>{'reference': 'Organization/org-001'},
  'reasonCode': <Map<String, dynamic>>[
    <String, dynamic>{'text': 'A'},
    <String, dynamic>{'text': 'B'},
  ],
};

void main() {
  group('Encounter golden (R4 4.0.1)', () {
    test('builder output equals the hand-written R4 4.0.1 expectation', () {
      final Map<String, dynamic> json = TypedBoxFhirMirror.buildEncounterJson(
        buildEncounterFixture(),
        mirrorTimestamp,
      );
      expect(json, _expectedEncounter);
    });

    test('builder output carries no meta (meta.lastUpdated is an upsert concern)', () {
      final Map<String, dynamic> json = TypedBoxFhirMirror.buildEncounterJson(
        buildEncounterFixture(),
        mirrorTimestamp,
      );
      expect(json.containsKey('meta'), isFalse);
    });

    test('class display mapping is pinned for every Appendix A class code', () {
      const expectedDisplays = <String, String>{
        'AMB': 'ambulatory',
        'EMER': 'emergency',
        'IMP': 'inpatient',
        'OBSENC': 'observation',
      };
      expectedDisplays.forEach((code, display) {
        final EncounterLocal e = buildEncounterFixture()..classCode = code;
        final Map<String, dynamic> json =
            TypedBoxFhirMirror.buildEncounterJson(e, mirrorTimestamp);
        final Map<String, dynamic> klass =
            json['class'] as Map<String, dynamic>;
        expect(klass['code'], code);
        expect(klass['display'], display, reason: 'class $code display drift');
      });
    });

    test('optional elements are omitted when absent', () {
      final EncounterLocal e = buildEncounterFixture()
        ..endDate = null
        ..organizationRef = null
        ..reasonJson = null
        ..practitionerName = null;
      final Map<String, dynamic> json =
          TypedBoxFhirMirror.buildEncounterJson(e, mirrorTimestamp);
      expect((json['period'] as Map<String, dynamic>).containsKey('end'), isFalse);
      expect(json.containsKey('serviceProvider'), isFalse);
      expect(json.containsKey('reasonCode'), isFalse);
      final Map<String, dynamic> individual =
          (json['participant'] as List<Map<String, dynamic>>).single['individual']
              as Map<String, dynamic>;
      expect(individual.containsKey('display'), isFalse);
    });
  });
}