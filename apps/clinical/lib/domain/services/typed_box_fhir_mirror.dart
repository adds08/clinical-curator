import 'dart:convert';

import 'package:cc_data/database/isar_service.dart';
import 'package:cc_fhir_models/collections/appointment_collection.dart';
import 'package:cc_fhir_models/collections/condition_collection.dart';
import 'package:cc_fhir_models/collections/encounter_collection.dart';
import 'package:cc_fhir_models/collections/fhir_resource_collection.dart';
import 'package:hive_ce/hive.dart';

/// One-way projection from the typed Hive workflow boxes (encounters,
/// conditions, appointments) into the canonical `fhir_resources` store that
/// [FhirSyncService] pushes to the server.
///
/// The typed boxes are the UI's write path; `fhir_resources` is the
/// canonical, synced store. Historically the two diverged: typed rows
/// carried a `syncStatus = 1` dirty flag that no sync code ever read, so
/// real encounters/conditions/appointments never reached the server (and
/// admin analytics — which count FHIR Encounter rows — stayed empty).
///
/// This reconciler closes the write-path gap without touching any write
/// site: [reconcile] runs on every sync tick (startup, lifecycle resume,
/// connectivity change, 5-minute timer) and mirrors dirty typed rows into
/// `fhir_resources` as FHIR R4 JSON, where the existing push engine picks
/// them up with last-write-wins on `meta.lastUpdated`.
///
/// Rules:
/// - typed `syncStatus == 1` (dirty)  -> upsert mirror, mark mirror dirty,
///   reset the typed flag to 0 (nothing else reads it; `== 2` stays intact).
/// - typed `syncStatus == 2`          -> mark the mirror as a tombstone so
///   the sync engine deletes it server-side.
/// - typed clean but no mirror        -> one-time backfill (pushed once);
///   this is the upgrade path for installs predating the mirror. Mock-seeded
///   rows already have canonical counterparts and are left untouched.
///
/// Phase 2 (tracked in docs/FEATURE_TRACKER.md): reverse projection —
/// update typed boxes from server-pulled FHIR rows so cross-device changes
/// surface in the UI, then retire the typed boxes entirely.
class TypedBoxFhirMirror {
  const TypedBoxFhirMirror._();

  static const _classDisplays = {
    'AMB': 'ambulatory',
    'EMER': 'emergency',
    'IMP': 'inpatient',
    'OBSENC': 'observation',
  };

  /// Maps local appointment statuses onto FHIR R4 `appointmentstatus`
  /// (http://hl7.org/fhir/ValueSet/appointmentstatus). 'pending' is not a
  /// valid R4 appointmentstatus code, so it collapses to 'booked'.
  static const _appointmentStatusMap = {
    'booked': 'booked',
    'cancelled': 'cancelled',
    'completed': 'fulfilled',
    'checked-in': 'checked-in',
    'arrived': 'arrived',
    'fulfilled': 'fulfilled',
    'noshow': 'noshow',
    'waitlist': 'waitlist',
    'proposed': 'proposed',
    'pending': 'booked',
  };

  static Future<void> reconcile() async {
    final canonical = DatabaseService.fhirResources;
    final index = <String, FhirResource>{};
    for (final r in canonical.values) {
      index['${r.resourceType}/${r.fhirId}'] = r;
    }

    await _mirrorEncounters(index);
    await _mirrorConditions(index);
    await _mirrorAppointments(index);
  }

  static Future<void> _mirrorEncounters(Map<String, FhirResource> index) async {
    final canonical = DatabaseService.fhirResources;
    for (final row in DatabaseService.encounters.values.toList()) {
      final fhirId = row.fhirId;
      if (fhirId == null || fhirId.isEmpty) continue;

      if (row.syncStatus == 2) {
        final mirror = index['Encounter/$fhirId'];
        if (mirror != null && mirror.syncStatus != 2) {
          mirror.syncStatus = 2;
          await mirror.save();
        }
        continue;
      }

      final dirty = row.syncStatus == 1;
      final key = 'Encounter/$fhirId';
      if (!dirty && index.containsKey(key)) continue;

      final ts = row.updatedAt ?? row.createdAt;
      await _upsert(
        canonical: canonical,
        index: index,
        resourceType: 'Encounter',
        fhirId: fhirId,
        json: buildEncounterJson(row, ts),
        patientRef: row.patientRef,
        practitionerRef: row.practitionerRef,
        lastUpdated: ts,
        createdAt: row.createdAt,
      );

      if (dirty) {
        row.syncStatus = 0;
        await row.save();
      }
    }
  }

  static Future<void> _mirrorConditions(
      Map<String, FhirResource> index) async {
    final canonical = DatabaseService.fhirResources;
    for (final row in DatabaseService.conditions.values.toList()) {
      final fhirId = row.fhirId;
      if (fhirId == null || fhirId.isEmpty) continue;

      if (row.syncStatus == 2) {
        final mirror = index['Condition/$fhirId'];
        if (mirror != null && mirror.syncStatus != 2) {
          mirror.syncStatus = 2;
          await mirror.save();
        }
        continue;
      }

      final dirty = row.syncStatus == 1;
      final key = 'Condition/$fhirId';
      if (!dirty && index.containsKey(key)) continue;

      final ts = row.updatedAt ?? row.createdAt;
      await _upsert(
        canonical: canonical,
        index: index,
        resourceType: 'Condition',
        fhirId: fhirId,
        json: buildConditionJson(row, ts),
        patientRef: row.patientRef,
        practitionerRef: row.recorderRef,
        lastUpdated: ts,
        createdAt: row.createdAt,
        category: 'diagnosis',
      );

      if (dirty) {
        row.syncStatus = 0;
        await row.save();
      }
    }
  }

  static Future<void> _mirrorAppointments(
      Map<String, FhirResource> index) async {
    final canonical = DatabaseService.fhirResources;
    for (final row in DatabaseService.appointments.values.toList()) {
      // Appointment writers historically never set a FHIR id — assign a
      // stable one from the Hive key so the mirror can key on it.
      if (row.fhirId == null || row.fhirId!.isEmpty) {
        row.fhirId = 'appt-${row.key}';
        await row.save();
      }
      final fhirId = row.fhirId!;

      if (row.syncStatus == 2) {
        final mirror = index['Appointment/$fhirId'];
        if (mirror != null && mirror.syncStatus != 2) {
          mirror.syncStatus = 2;
          await mirror.save();
        }
        continue;
      }

      final dirty = row.syncStatus == 1;
      final key = 'Appointment/$fhirId';
      if (!dirty && index.containsKey(key)) continue;

      final ts = row.updatedAt ?? row.createdAt;
      await _upsert(
        canonical: canonical,
        index: index,
        resourceType: 'Appointment',
        fhirId: fhirId,
        json: buildAppointmentJson(row, ts),
        patientRef: row.patientRef,
        practitionerRef: row.practitionerRef,
        lastUpdated: ts,
        createdAt: row.createdAt,
      );

      if (dirty) {
        row.syncStatus = 0;
        await row.save();
      }
    }
  }

  static Future<void> _upsert({
    required Box<FhirResource> canonical,
    required Map<String, FhirResource> index,
    required String resourceType,
    required String fhirId,
    required Map<String, dynamic> json,
    required String patientRef,
    String? practitionerRef,
    required DateTime lastUpdated,
    required DateTime createdAt,
    String? category,
  }) async {
    final key = '$resourceType/$fhirId';
    final existing = index[key];
    final withMeta = <String, dynamic>{
      ...json,
      'meta': {'lastUpdated': lastUpdated.toIso8601String()},
    };
    final encoded = jsonEncode(withMeta);

    if (existing == null) {
      final row = FhirResource()
        ..fhirId = fhirId
        ..resourceType = resourceType
        ..jsonData = encoded
        ..patientReference = patientRef
        ..practitionerReference = practitionerRef
        ..category = category
        // New or backfilled mirrors are pushed once by the sync engine.
        ..syncStatus = 1
        ..isDownloadedOffline = true
        ..lastUpdated = lastUpdated
        ..createdAt = createdAt;
      await canonical.add(row);
      index[key] = row;
    } else {
      existing
        ..jsonData = encoded
        ..patientReference = patientRef
        ..practitionerReference = practitionerRef
        ..lastUpdated = lastUpdated
        ..syncStatus = 1;
      await existing.save();
    }
  }

  /// FHIR R4 Encounter — shape matches the mock seed / server analytics
  /// (`status`, `class`, `subject`, `participant`, `period`).
  static Map<String, dynamic> buildEncounterJson(EncounterLocal e, DateTime ts) {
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
        'display': _classDisplays[e.classCode] ?? e.classCode.toLowerCase(),
      },
      'subject': {'reference': e.patientRef},
      'participant': [
        {
          'individual': {
            'reference': e.practitionerRef,
            if (e.practitionerName != null && e.practitionerName!.isNotEmpty)
              'display': e.practitionerName,
          },
        },
      ],
      'period': period,
      if (e.organizationRef != null && e.organizationRef!.isNotEmpty)
        'serviceProvider': {'reference': e.organizationRef},
    };
    // reasonJson is pipe-joined codes from the encounter workflow, but
    // mock-seeded rows store a JSON array — handle both shapes so neither
    // emits garbage reasonCode entries.
    final reasons = e.reasonJson;
    if (reasons != null && reasons.trim().isNotEmpty) {
      final tokens = <String>[];
      final trimmed = reasons.trim();
      if (trimmed.startsWith('[')) {
        try {
          final decoded = jsonDecode(trimmed);
          if (decoded is List) {
            for (final item in decoded) {
              if (item is String && item.trim().isNotEmpty) {
                tokens.add(item.trim());
              }
            }
          }
        } catch (_) {}
      } else {
        for (final r in trimmed.split('|')) {
          if (r.trim().isNotEmpty) tokens.add(r.trim());
        }
      }
      if (tokens.isNotEmpty) {
        json['reasonCode'] = [
          for (final t in tokens) {'text': t},
        ];
      }
    }
    return json;
  }

  /// FHIR R4 Condition — shape matches the mock seed and the SOAP-note
  /// diagnosis writer (ICD-10-CM coding system).
  static Map<String, dynamic> buildConditionJson(ConditionLocal c, DateTime ts) {
    return <String, dynamic>{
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
      if (c.onsetDate != null) 'onsetDateTime': c.onsetDate!.toIso8601String(),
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
    };
  }

  /// FHIR R4 Appointment — no pre-existing shape in the codebase; follows
  /// the R4 element set (participants, start/end, minutesDuration).
  static Map<String, dynamic> buildAppointmentJson(
      AppointmentLocal a, DateTime ts) {
    final start = a.scheduledAt;
    final end = start.add(Duration(minutes: a.durationMinutes));
    return <String, dynamic>{
      'resourceType': 'Appointment',
      'id': a.fhirId,
      'status': _appointmentStatusMap[a.status] ?? 'booked',
      if (a.specialty != null && a.specialty!.isNotEmpty)
        'specialty': {'text': a.specialty},
      // R4 CodeableConcept must carry non-empty coding/text; omit the
      // element entirely when the local appointmentType is blank.
      if (a.appointmentType.isNotEmpty)
        'appointmentType': [
          {'text': a.appointmentType},
        ],
      if (a.notes != null && a.notes!.isNotEmpty) 'description': a.notes,
      'start': start.toIso8601String(),
      'end': end.toIso8601String(),
      'minutesDuration': a.durationMinutes,
      'created': a.createdAt.toIso8601String(),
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
            if (a.practitionerName.isNotEmpty) 'display': a.practitionerName,
          },
          'status': 'accepted',
        },
      ],
    };
  }
}