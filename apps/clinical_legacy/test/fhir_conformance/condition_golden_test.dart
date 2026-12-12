// Golden conformance: TypedBoxFhirMirror.buildConditionJson must produce
// exactly the hand-written FHIR R4 4.0.1 Condition shape below.
// clinicalStatus/verificationStatus coding systems are exactly the Appendix A
// systems; the diagnosis code uses the ICD-10-CM system (the standardized
// system per docs/FHIR_PLAN.md §4.3).

import 'package:cc_fhir_models/collections/condition_collection.dart';
import 'package:clinical_curator/domain/services/typed_box_fhir_mirror.dart';
import 'package:flutter_test/flutter_test.dart';

import 'golden_fixtures.dart';

const Map<String, dynamic> _expectedCondition = <String, dynamic>{
  'resourceType': 'Condition',
  'id': 'cond-001',
  'clinicalStatus': <String, dynamic>{
    'coding': <Map<String, dynamic>>[
      <String, dynamic>{
        'system': 'http://terminology.hl7.org/CodeSystem/condition-clinical',
        'code': 'active',
      },
    ],
  },
  'verificationStatus': <String, dynamic>{
    'coding': <Map<String, dynamic>>[
      <String, dynamic>{
        'system': 'http://terminology.hl7.org/CodeSystem/condition-ver-status',
        'code': 'confirmed',
      },
    ],
  },
  'code': <String, dynamic>{
    'coding': <Map<String, dynamic>>[
      <String, dynamic>{
        'system': 'http://hl7.org/fhir/sid/icd-10-cm',
        'code': 'I10',
        'display': 'Essential (benign) hypertension',
      },
    ],
    'text': 'Essential (benign) hypertension',
  },
  'subject': <String, dynamic>{'reference': 'Patient/pat-001'},
  'onsetDateTime': '2026-01-10T00:00:00.000Z',
  'abatementDateTime': '2026-02-01T00:00:00.000Z',
  'recordedDate': '2026-01-10T08:15:00.000Z',
  'severity': <String, dynamic>{'text': 'severe'},
  'encounter': <String, dynamic>{'reference': 'Encounter/enc-001'},
  'asserter': <String, dynamic>{'reference': 'Practitioner/prac-001'},
  'note': <Map<String, dynamic>>[
    <String, dynamic>{'text': 'Follow-up in 2 weeks'},
  ],
};

void main() {
  group('Condition golden (R4 4.0.1)', () {
    test('builder output equals the hand-written R4 4.0.1 expectation', () {
      final Map<String, dynamic> json = TypedBoxFhirMirror.buildConditionJson(
        buildConditionFixture(),
        mirrorTimestamp,
      );
      expect(json, _expectedCondition);
    });

    test('builder output carries no meta (meta.lastUpdated is an upsert concern)', () {
      final Map<String, dynamic> json = TypedBoxFhirMirror.buildConditionJson(
        buildConditionFixture(),
        mirrorTimestamp,
      );
      expect(json.containsKey('meta'), isFalse);
    });

    test('optional elements are omitted when absent', () {
      final ConditionLocal c = buildConditionFixture()
        ..onsetDate = null
        ..abatementDate = null
        ..severity = null
        ..encounterRef = null
        ..recorderRef = null
        ..notes = null;
      final Map<String, dynamic> json =
          TypedBoxFhirMirror.buildConditionJson(c, mirrorTimestamp);
      expect(json.containsKey('onsetDateTime'), isFalse);
      expect(json.containsKey('abatementDateTime'), isFalse);
      expect(json.containsKey('severity'), isFalse);
      expect(json.containsKey('encounter'), isFalse);
      expect(json.containsKey('asserter'), isFalse);
      expect(json.containsKey('note'), isFalse);
      // Required-by-builder elements remain.
      expect(json.containsKey('clinicalStatus'), isTrue);
      expect(json.containsKey('verificationStatus'), isTrue);
      expect(json.containsKey('recordedDate'), isTrue);
    });
  });
}