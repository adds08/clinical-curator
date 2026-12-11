import 'dart:async';
import 'dart:convert';

import 'package:clinical_curator_client/clinical_curator_client.dart' as api;
import 'package:connectivity_plus/connectivity_plus.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'package:cc_data/database/isar_service.dart';
import 'package:cc_fhir_models/collections/appointment_collection.dart';
import 'package:cc_fhir_models/collections/condition_collection.dart';
import 'package:cc_fhir_models/collections/encounter_collection.dart';
import 'package:cc_fhir_models/collections/fhir_resource_collection.dart';

import '../providers/auth_provider.dart';
import '../providers/serverpod_provider.dart';
import 'audit_logger.dart';
import 'fhir_reverse_projection.dart';
import 'typed_box_fhir_mirror.dart';

/// Resource types supported by [FhirSyncEndpoint.since/push].
const List<String> kSyncResourceTypes = [
  'Patient',
  'Practitioner',
  'Observation',
  'MedicationRequest',
  'AllergyIntolerance',
  'Immunization',
  'Encounter',
  'Condition',
  'DiagnosticReport',
  'Consent',
  'Appointment',
];

class SyncReport {
  final int upserted;
  final int pushed;
  final int conflicts;
  final Map<String, int> perType;
  final Duration elapsed;
  final DateTime completedAt;
  final bool skippedOffline;
  final String? errorMessage;

  const SyncReport({
    this.upserted = 0,
    this.pushed = 0,
    this.conflicts = 0,
    this.perType = const {},
    this.elapsed = Duration.zero,
    required this.completedAt,
    this.skippedOffline = false,
    this.errorMessage,
  });

  factory SyncReport.offline() =>
      SyncReport(completedAt: DateTime.now(), skippedOffline: true);
}

class FhirSyncState {
  final bool isOnline;
  final bool isSyncing;
  final SyncReport? lastReport;
  final String? errorMessage;

  const FhirSyncState({
    this.isOnline = true,
    this.isSyncing = false,
    this.lastReport,
    this.errorMessage,
  });

  FhirSyncState copyWith({
    bool? isOnline,
    bool? isSyncing,
    SyncReport? lastReport,
    String? errorMessage,
    bool clearError = false,
  }) {
    return FhirSyncState(
      isOnline: isOnline ?? this.isOnline,
      isSyncing: isSyncing ?? this.isSyncing,
      lastReport: lastReport ?? this.lastReport,
      errorMessage: clearError ? null : (errorMessage ?? this.errorMessage),
    );
  }
}

/// FHIR `_since` sync service (Serverpod streaming + per-type timestamp).
class FhirSyncService extends StateNotifier<FhirSyncState>
    with WidgetsBindingObserver {
  FhirSyncService(this._ref) : super(const FhirSyncState()) {
    WidgetsBinding.instance.addObserver(this);
    _connectivitySub =
        Connectivity().onConnectivityChanged.listen(_onConnectivityChanged);
    _startPeriodicTimer();
    // Kick off an initial sync on a post-frame callback so the app has
    // time to mount providers.
    WidgetsBinding.instance.addPostFrameCallback((_) => syncAll());
  }

  final Ref _ref;
  StreamSubscription<List<ConnectivityResult>>? _connectivitySub;
  Timer? _timer;
  DateTime? _lastSyncCompletedAt;
  bool _disposed = false;

  static const _debounce = Duration(seconds: 30);
  static const _interval = Duration(minutes: 5);
  static const _tsPrefix = 'lastSyncTimestamp_';

  void _startPeriodicTimer() {
    _timer?.cancel();
    _timer = Timer.periodic(_interval, (_) {
      if (state.isOnline) syncAll();
    });
  }

  void _onConnectivityChanged(List<ConnectivityResult> results) {
    final online = results.any((r) => r != ConnectivityResult.none);
    final wasOffline = !state.isOnline;
    state = state.copyWith(isOnline: online);
    if (online && wasOffline) syncAll();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed && this.state.isOnline) syncAll();
  }

  /// Pulls + pushes every supported resource type.
  Future<SyncReport> syncAll() async {
    if (_disposed) {
      return SyncReport(completedAt: DateTime.now());
    }
    if (state.isSyncing) return SyncReport(completedAt: DateTime.now());
    // Mirror dirty typed-box rows (encounters/conditions/appointments) into
    // the canonical fhir_resources store so the push below ships them.
    // Local-only operation — runs even when offline. A mirror failure must
    // not block the pull/push of the JSON-stored resource types.
    try {
      await TypedBoxFhirMirror.reconcile();
    } catch (_) {}
    if (!state.isOnline) {
      final r = SyncReport.offline();
      state = state.copyWith(lastReport: r);
      return r;
    }
    final last = _lastSyncCompletedAt;
    if (last != null &&
        DateTime.now().difference(last) < _debounce) {
      return state.lastReport ?? SyncReport(completedAt: DateTime.now());
    }
    state = state.copyWith(isSyncing: true, clearError: true);

    final stopwatch = Stopwatch()..start();
    final perType = <String, int>{};
    var upserted = 0;
    var pushed = 0;
    var conflicts = 0;
    String? err;

    try {
      final client = _ref.read(serverpodClientProvider);
      final prefs = await SharedPreferences.getInstance();
      final user = _ref.read(authProvider).user;
      final agentRef = user == null ? 'User/unknown' : 'User/${user.email}';
      final agentName = user?.displayName ?? user?.email ?? 'unknown';

      for (final type in kSyncResourceTypes) {
        final tsKey = '$_tsPrefix$type';
        final tsMillis = prefs.getInt(tsKey) ?? 0;
        var since = DateTime.fromMillisecondsSinceEpoch(tsMillis, isUtc: true);

        // Pull in a loop in case `hasMore`.
        while (true) {
          final batch = await client.fhirSync.since(type, since, limit: 500);
          for (final rec in batch.resources) {
            final result =
                await _upsertLocal(rec, agentRef: agentRef, agentName: agentName);
            if (result.isConflict) {
              conflicts++;
            } else {
              upserted++;
              perType[type] = (perType[type] ?? 0) + 1;
            }
          }
          // Advance the timestamp even if empty — `nextSince` will equal `since`.
          since = batch.nextSince;
          await prefs.setInt(tsKey, since.millisecondsSinceEpoch);
          if (!batch.hasMore) break;
        }
      }

      final local = DatabaseService.fhirResources.values
          .where((r) => kSyncResourceTypes.contains(r.resourceType))
          .toList();

      // Deletes are tombstones locally (syncStatus == 2). They must be sent
      // as deletes, never as upserts, or the row is resurrected on the next
      // pull.
      for (final row in local.where((r) => r.syncStatus == 2)) {
        try {
          final existing = await client.fhirResource.read(
            row.fhirId,
            row.resourceType,
          );
          if (existing?.id != null) {
            await client.fhirResource.deleteById(existing!.id!);
          }
        } catch (_) {
          // Server delete failed - keep the tombstone for the next attempt.
          continue;
        }
        await row.delete();
      }

      // Push: collect dirty (pendingUpload) rows for supported types only.
      final dirty =
          local.where((r) => r.syncStatus == 1).toList();

      if (dirty.isNotEmpty) {
        // Chunk into manageable pushes.
        const chunkSize = 100;
        for (var i = 0; i < dirty.length; i += chunkSize) {
          final slice = dirty.skip(i).take(chunkSize).toList();
          final payload = slice
              .map((r) => api.FhirResourceRecord(
                    fhirId: r.fhirId,
                    resourceType: r.resourceType,
                    jsonData: r.jsonData,
                    patientReference: r.patientReference,
                    practitionerReference: r.practitionerReference,
                    category: r.category,
                    syncVersion: 1,
                    lastUpdated: r.lastUpdated,
                    createdAt: r.createdAt ?? r.lastUpdated,
                  ))
              .toList();
          await client.fhirSync.push(payload);
          for (final r in slice) {
            r.syncStatus = 0;
            await r.save();
            pushed++;
          }
        }
      }
    } catch (e) {
      err = e.toString();
    }

    stopwatch.stop();
    final report = SyncReport(
      upserted: upserted,
      pushed: pushed,
      conflicts: conflicts,
      perType: perType,
      elapsed: stopwatch.elapsed,
      completedAt: DateTime.now(),
      errorMessage: err,
    );
    _lastSyncCompletedAt = report.completedAt;
    state = state.copyWith(
      isSyncing: false,
      lastReport: report,
      errorMessage: err,
    );
    return report;
  }

  Future<_UpsertResult> _upsertLocal(
    api.FhirResourceRecord incoming, {
    required String agentRef,
    required String agentName,
  }) async {
    final box = DatabaseService.fhirResources;
    FhirResource? local;
    for (final r in box.values) {
      if (r.fhirId == incoming.fhirId &&
          r.resourceType == incoming.resourceType) {
        local = r;
        break;
      }
    }
    final incomingMetaTs =
        _extractMetaLastUpdated(incoming.jsonData) ?? incoming.lastUpdated;

    if (local == null) {
      final fresh = FhirResource()
        ..fhirId = incoming.fhirId
        ..resourceType = incoming.resourceType
        ..jsonData = incoming.jsonData
        ..patientReference = incoming.patientReference
        ..practitionerReference = incoming.practitionerReference
        ..category = incoming.category
        ..syncStatus = 0
        ..isDownloadedOffline = true
        ..lastUpdated = incomingMetaTs
        ..createdAt = incoming.createdAt;
      await box.add(fresh);
      await _projectIntoTypedBoxes(incoming, incomingMetaTs);
      return const _UpsertResult.upserted();
    }

    final localMetaTs =
        _extractMetaLastUpdated(local.jsonData) ?? local.lastUpdated;
    if (localMetaTs.isAfter(incomingMetaTs)) {
      // Local is newer — skip, log conflict.
      await AuditLogger.dataConflict(
        entityRef: '${incoming.resourceType}/${incoming.fhirId}',
        entityType: incoming.resourceType,
        agentRef: agentRef,
        agentName: agentName,
        detail: 'local-newer; kept local',
      );
      return const _UpsertResult.conflict();
    }
    if (local.syncStatus != 0) {
      // Dirty local — let the push path ship it; don't overwrite yet.
      return const _UpsertResult.conflict();
    }
    local
      ..jsonData = incoming.jsonData
      ..patientReference = incoming.patientReference
      ..practitionerReference = incoming.practitionerReference
      ..category = incoming.category
      ..lastUpdated = incomingMetaTs;
    await local.save();
    await _projectIntoTypedBoxes(incoming, incomingMetaTs);
    return const _UpsertResult.upserted();
  }

  /// Reverse projection (phase 2 of the typed-box mirror loop): after a
  /// server-pulled row lands in `fhir_resources`, mirror it back into the
  /// typed boxes the UI reads, so changes made on another device surface
  /// here. Failure must never break the sync loop, hence the catch-all.
  ///
  /// Dirty typed rows are left untouched: `syncStatus == 1` means local
  /// edits are still pending upload — local wins until pushed (the server
  /// reconciles afterwards with LWW on meta.lastUpdated) — and `== 2` is a
  /// local tombstone that must not be resurrected.
  Future<void> _projectIntoTypedBoxes(
    api.FhirResourceRecord incoming,
    DateTime metaTs,
  ) async {
    try {
      if (!isProjectedType(incoming.resourceType)) return;
      final createdAt = incoming.createdAt;

      if (incoming.resourceType == 'Encounter') {
        final mapped = encounterFromFhirJson(incoming.jsonData);
        if (mapped == null) return;
        final fhirId = mapped.fhirId!;
        EncounterLocal? existing;
        for (final r in DatabaseService.encounters.values) {
          if (r.fhirId == fhirId) {
            existing = r;
            break;
          }
        }
        if (existing != null) {
          if (existing.syncStatus != 0) return;
          existing
            ..status = mapped.status
            ..classCode = mapped.classCode
            ..patientRef = mapped.patientRef
            ..practitionerRef = mapped.practitionerRef
            ..practitionerName = mapped.practitionerName
            ..startDate = mapped.startDate
            ..endDate = mapped.endDate
            ..organizationRef = mapped.organizationRef
            ..reasonJson = mapped.reasonJson
            ..updatedAt = metaTs;
          await existing.save();
        } else {
          final row = EncounterLocal()
            ..fhirId = mapped.fhirId
            ..patientRef = mapped.patientRef
            ..practitionerRef = mapped.practitionerRef
            ..practitionerName = mapped.practitionerName
            ..status = mapped.status
            ..classCode = mapped.classCode
            ..startDate = mapped.startDate
            ..endDate = mapped.endDate
            ..organizationRef = mapped.organizationRef
            ..reasonJson = mapped.reasonJson
            ..createdAt = createdAt
            ..updatedAt = metaTs
            ..syncStatus = 0;
          await DatabaseService.encounters.add(row);
        }
        return;
      }

      if (incoming.resourceType == 'Condition') {
        final mapped = conditionFromFhirJson(incoming.jsonData);
        if (mapped == null) return;
        final fhirId = mapped.fhirId!;
        ConditionLocal? existing;
        for (final r in DatabaseService.conditions.values) {
          if (r.fhirId == fhirId) {
            existing = r;
            break;
          }
        }
        if (existing != null) {
          if (existing.syncStatus != 0) return;
          existing
            ..clinicalStatus = mapped.clinicalStatus
            ..verificationStatus = mapped.verificationStatus
            ..code = mapped.code
            ..displayName = mapped.displayName
            ..patientRef = mapped.patientRef
            ..onsetDate = mapped.onsetDate
            ..abatementDate = mapped.abatementDate
            ..recordedDate = mapped.recordedDate
            ..severity = mapped.severity
            ..encounterRef = mapped.encounterRef
            ..recorderRef = mapped.recorderRef
            ..notes = mapped.notes
            ..updatedAt = metaTs;
          await existing.save();
        } else {
          final row = ConditionLocal()
            ..fhirId = mapped.fhirId
            ..patientRef = mapped.patientRef
            ..code = mapped.code
            ..displayName = mapped.displayName
            ..clinicalStatus = mapped.clinicalStatus
            ..verificationStatus = mapped.verificationStatus
            ..onsetDate = mapped.onsetDate
            ..abatementDate = mapped.abatementDate
            ..recordedDate = mapped.recordedDate
            ..severity = mapped.severity
            ..encounterRef = mapped.encounterRef
            ..recorderRef = mapped.recorderRef
            ..notes = mapped.notes
            ..createdAt = createdAt
            ..updatedAt = metaTs
            ..syncStatus = 0;
          await DatabaseService.conditions.add(row);
        }
        return;
      }

      // Appointment.
      final mapped = appointmentFromFhirJson(incoming.jsonData);
      if (mapped == null) return;
      final fhirId = mapped.fhirId!;
      AppointmentLocal? existing;
      for (final r in DatabaseService.appointments.values) {
        if (r.fhirId == fhirId) {
          existing = r;
          break;
        }
      }
      if (existing != null) {
        if (existing.syncStatus != 0) return;
        existing
          ..patientRef = mapped.patientRef
          ..patientName = mapped.patientName
          ..practitionerRef = mapped.practitionerRef
          ..practitionerName = mapped.practitionerName
          ..appointmentType = mapped.appointmentType
          ..status = mapped.status
          ..scheduledAt = mapped.scheduledAt
          ..durationMinutes = mapped.durationMinutes
          ..specialty = mapped.specialty
          ..notes = mapped.notes
          ..updatedAt = metaTs;
        await existing.save();
      } else {
        final row = AppointmentLocal()
          ..fhirId = mapped.fhirId
          ..patientRef = mapped.patientRef
          ..patientName = mapped.patientName
          ..practitionerRef = mapped.practitionerRef
          ..practitionerName = mapped.practitionerName
          ..appointmentType = mapped.appointmentType
          ..status = mapped.status
          ..scheduledAt = mapped.scheduledAt
          ..durationMinutes = mapped.durationMinutes
          ..specialty = mapped.specialty
          ..notes = mapped.notes
          ..createdAt = createdAt
          ..updatedAt = metaTs
          ..syncStatus = 0;
        await DatabaseService.appointments.add(row);
      }
    } catch (_) {
      // Projection is best-effort; never break the pull loop.
    }
  }

  DateTime? _extractMetaLastUpdated(String jsonData) {
    try {
      final map = jsonDecode(jsonData);
      if (map is! Map) return null;
      final meta = map['meta'];
      if (meta is! Map) return null;
      final lu = meta['lastUpdated'];
      if (lu is String) return DateTime.tryParse(lu);
    } catch (_) {}
    return null;
  }

  @override
  void dispose() {
    _disposed = true;
    WidgetsBinding.instance.removeObserver(this);
    _connectivitySub?.cancel();
    _timer?.cancel();
    super.dispose();
  }
}

class _UpsertResult {
  final bool isConflict;
  const _UpsertResult.upserted() : isConflict = false;
  const _UpsertResult.conflict() : isConflict = true;
}

final fhirSyncServiceProvider =
    StateNotifierProvider<FhirSyncService, FhirSyncState>((ref) {
  return FhirSyncService(ref);
});
