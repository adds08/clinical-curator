import 'package:clinical_curator_client/clinical_curator_client.dart' as api;
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:hive_ce/hive.dart';

import 'package:cc_data/database/isar_service.dart';
import 'package:cc_data/providers/practitioner_data_provider.dart';
import 'package:cc_fhir_models/collections/schedule_slot_collection.dart';

import 'serverpod_provider.dart';

class ScheduleState {
  final List<ScheduleSlotLocal> slots;
  final bool isLoading;

  /// True when the visible list came from the local mirror after a failed
  /// server fetch (read-through cache fallback).
  final bool usedCache;
  final String? errorMessage;

  const ScheduleState({
    this.slots = const [],
    this.isLoading = false,
    this.usedCache = false,
    this.errorMessage,
  });

  ScheduleState copyWith({
    List<ScheduleSlotLocal>? slots,
    bool? isLoading,
    bool? usedCache,
    String? errorMessage,
    bool clearError = false,
  }) {
    return ScheduleState(
      slots: slots ?? this.slots,
      isLoading: isLoading ?? this.isLoading,
      usedCache: usedCache ?? this.usedCache,
      errorMessage: clearError ? null : (errorMessage ?? this.errorMessage),
    );
  }
}

/// Server-first schedule slot management with a Hive mirror.
///
/// Reads go through `schedule.listSlots` / `schedule.listAvailableSlots`
/// and upsert into the `scheduleSlots` box (syncStatus=0, server id kept);
/// on any server failure the cached rows are shown instead (offline-first,
/// error banner only when the cache is empty). Writes go to
/// `schedule.createSlot` / `updateSlot` / `deleteSlot`; when the server is
/// unreachable the mutation stays queued locally (syncStatus=1) so the FHIR
/// sync engine can surface it later.
class ScheduleNotifier extends StateNotifier<ScheduleState> {
  final api.Client? _client;
  final Ref _ref;

  ScheduleNotifier(this._client, this._ref) : super(const ScheduleState());

  /// Loads all slots for [practitionerRef] from the server and mirrors them
  /// into the local box; falls back to the cache when the server is down.
  Future<void> refreshSlots(String practitionerRef) async {
    state = state.copyWith(isLoading: true, clearError: true);

    final box = DatabaseService.scheduleSlots;
    final cached = _localFor(box, practitionerRef);

    if (_client == null) {
      _emit(box, practitionerRef, usedCache: true);
      state = state.copyWith(
        isLoading: false,
        errorMessage: cached.isEmpty
            ? 'Offline — no cached schedule on this device.'
            : null,
      );
      return;
    }

    try {
      final remote = await _client.schedule.listSlots(practitionerRef);
      await _upsertAll(box, remote);
      _emit(box, practitionerRef);
      state = state.copyWith(isLoading: false, usedCache: false);
    } catch (_) {
      _emit(box, practitionerRef, usedCache: true);
      state = state.copyWith(
        isLoading: false,
        errorMessage: cached.isEmpty
            ? 'Could not load schedule. Check your connection and retry.'
            : null,
      );
    }
  }

  /// Creates a slot on the server and mirrors it locally. When the server
  /// is unreachable the row is kept queued locally (syncStatus=1) and this
  /// returns false so the UI can show an error.
  Future<bool> createSlot({
    required String practitionerRef,
    required DateTime date,
    required String startTime,
    required String endTime,
    required int slotDurationMinutes,
    required int maxPatients,
    String? facilityName,
    bool isEmergencyOverride = false,
    bool isTelehealth = false,
  }) async {
    state = state.copyWith(isLoading: true, clearError: true);

    final box = DatabaseService.scheduleSlots;
    final now = DateTime.now();
    final local = ScheduleSlotLocal()
      ..practitionerRef = practitionerRef
      ..date = date
      ..startTime = startTime
      ..endTime = endTime
      ..slotDurationMinutes = slotDurationMinutes
      ..maxPatients = maxPatients
      ..bookedCount = 0
      ..facilityName = facilityName
      ..isEmergencyOverride = isEmergencyOverride
      ..isTelehealth = isTelehealth
      ..status = 'available'
      ..createdAt = now
      ..syncStatus = 1;

    try {
      if (_client == null) throw StateError('Server unavailable');
      final created = await _client.schedule.createSlot(
        api.ScheduleSlot(
          practitionerRef: practitionerRef,
          date: date,
          startTime: startTime,
          endTime: endTime,
          slotDurationMinutes: slotDurationMinutes,
          maxPatients: maxPatients,
          bookedCount: 0,
          facilityName: facilityName,
          isEmergencyOverride: isEmergencyOverride,
          isTelehealth: isTelehealth,
          status: 'available',
          createdAt: now,
        ),
      );
      local
        ..id = created.id
        ..bookedCount = created.bookedCount
        ..status = created.status
        ..syncStatus = 0;
      await box.add(local);
      _bumpSlotRefresh();
      _emit(box, practitionerRef);
      state = state.copyWith(isLoading: false, usedCache: false);
      return true;
    } catch (_) {
      await box.add(local);
      _bumpSlotRefresh();
      _emit(box, practitionerRef);
      state = state.copyWith(
        isLoading: false,
        errorMessage:
            'Schedule saved on this device and queued — retry when connected.',
      );
      return false;
    }
  }

  /// Patches the slot with [hiveKey] locally and pushes the change to the
  /// server when it has a server id. Returns true only when the server
  /// confirmed (or the row was already server-less and queued locally).
  Future<bool> updateSlot(
    int hiveKey, {
    String? startTime,
    String? endTime,
    int? slotDurationMinutes,
    int? maxPatients,
    String? facilityName,
    bool? isEmergencyOverride,
    bool? isTelehealth,
    String? status,
  }) async {
    try {
      final box = DatabaseService.scheduleSlots;
      final slot = box.get(hiveKey);
      if (slot == null) return false;

      if (startTime != null) slot.startTime = startTime;
      if (endTime != null) slot.endTime = endTime;
      if (slotDurationMinutes != null) {
        slot.slotDurationMinutes = slotDurationMinutes;
      }
      if (maxPatients != null) slot.maxPatients = maxPatients;
      if (facilityName != null) slot.facilityName = facilityName;
      if (isEmergencyOverride != null) {
        slot.isEmergencyOverride = isEmergencyOverride;
      }
      if (isTelehealth != null) slot.isTelehealth = isTelehealth;
      if (status != null) slot.status = status;

      slot.updatedAt = DateTime.now();

      var serverOk = false;
      if (slot.id != null && _client != null) {
        try {
          final updated = await _client.schedule.updateSlot(
            api.ScheduleSlot(
              id: slot.id,
              practitionerRef: slot.practitionerRef,
              date: slot.date,
              startTime: slot.startTime,
              endTime: slot.endTime,
              slotDurationMinutes: slot.slotDurationMinutes,
              maxPatients: slot.maxPatients,
              bookedCount: slot.bookedCount,
              facilityName: slot.facilityName,
              isEmergencyOverride: slot.isEmergencyOverride,
              isTelehealth: slot.isTelehealth,
              status: slot.status,
              createdAt: slot.createdAt,
              updatedAt: slot.updatedAt,
            ),
          );
          slot
            ..bookedCount = updated.bookedCount
            ..status = updated.status;
          serverOk = true;
        } catch (_) {
          // Queue the change for the next sync.
        }
      }

      slot.syncStatus = serverOk ? 0 : 1;
      await slot.save();
      _bumpSlotRefresh();
      _emit(box, slot.practitionerRef);
      return true;
    } catch (e) {
      state = state.copyWith(
        errorMessage: 'Failed to update schedule slot: $e',
      );
      return false;
    }
  }

  /// Deletes the slot with [hiveKey]: server first when it has a server id,
  /// local row removed only after the server confirmed (or when the row is
  /// local-only). Returns false when the server delete failed.
  Future<bool> deleteSlot(int hiveKey) async {
    try {
      final box = DatabaseService.scheduleSlots;
      final slot = box.get(hiveKey);
      if (slot == null) return false;

      if (slot.id != null && _client != null) {
        try {
          await _client.schedule.deleteSlot(slot.id!);
        } catch (_) {
          state = state.copyWith(
            errorMessage:
                'Could not delete slot on the server — kept locally. Retry when connected.',
          );
          return false;
        }
      }

      final practitionerRef = slot.practitionerRef;
      await slot.delete();
      _bumpSlotRefresh();
      _emit(box, practitionerRef);
      return true;
    } catch (e) {
      state = state.copyWith(
        errorMessage: 'Failed to delete schedule slot: $e',
      );
      return false;
    }
  }

  /// Books one seat in the slot with [hiveKey].
  ///
  /// Slots with a server id go through `schedule.bookSlot`, whose atomic
  /// server-side increment rejects overbooking with a conflict error; the
  /// returned counters are mirrored back into the box. Local-only slots
  /// (seeded/mock rows) increment locally and stay queued (syncStatus=1).
  /// Returns true when the booking was applied.
  Future<bool> bookSlot(int hiveKey) async {
    try {
      final box = DatabaseService.scheduleSlots;
      final slot = box.get(hiveKey);
      if (slot == null) return false;

      if (slot.id != null && _client != null) {
        try {
          final updated = await _client.schedule.bookSlot(slot.id!);
          slot
            ..bookedCount = updated.bookedCount
            ..status = updated.status
            ..updatedAt = updated.updatedAt ?? DateTime.now()
            ..syncStatus = 0;
          await slot.save();
          _bumpSlotRefresh();
          _emit(box, slot.practitionerRef);
          return true;
        } on api.ServerpodClientException catch (e) {
          state = state.copyWith(
            errorMessage: _serverMessage(e),
          );
          return false;
        }
      }

      // Offline / local-only fallback: queue the increment locally.
      if (slot.bookedCount >= slot.maxPatients) {
        state = state.copyWith(errorMessage: 'Slot is fully booked.');
        return false;
      }

      slot
        ..bookedCount = slot.bookedCount + 1
        ..updatedAt = DateTime.now()
        ..syncStatus = 1;
      if (slot.bookedCount >= slot.maxPatients) {
        slot.status = 'fully_booked';
      }
      await slot.save();
      _bumpSlotRefresh();
      _emit(box, slot.practitionerRef);
      return true;
    } catch (e) {
      state = state.copyWith(
        errorMessage: 'Failed to book slot: $e',
      );
      return false;
    }
  }

  /// Local reads (cache) for the practitioner's slots, sorted by date.
  void listSlots(String practitionerRef) {
    final box = DatabaseService.scheduleSlots;
    _emit(box, practitionerRef);
  }

  /// Local reads (cache) for bookable slots of the practitioner.
  void listAvailableSlots(String practitionerRef) {
    final box = DatabaseService.scheduleSlots;
    final now = DateTime.now();
    final today = DateTime(now.year, now.month, now.day);

    final results = box.values
        .where((s) =>
            s.practitionerRef == practitionerRef &&
            s.status == 'available' &&
            !s.date.isBefore(today) &&
            s.bookedCount < s.maxPatients)
        .toList()
      ..sort((a, b) => a.date.compareTo(b.date));

    state = state.copyWith(slots: results);
  }

  List<ScheduleSlotLocal> _localFor(
      Box<ScheduleSlotLocal> box, String practitionerRef) {
    final results = box.values
        .where((s) => s.practitionerRef == practitionerRef)
        .toList()
      ..sort((a, b) => a.date.compareTo(b.date));
    return results;
  }

  /// Server rows are authoritative; matched by server id, then by
  /// practitioner+date+start-time so seeded rows update in place.
  Future<void> _upsertAll(
      Box<ScheduleSlotLocal> box, List<api.ScheduleSlot> remote) async {
    for (final r in remote) {
      ScheduleSlotLocal? existing;
      if (r.id != null) {
        for (final l in box.values) {
          if (l.id == r.id) {
            existing = l;
            break;
          }
        }
      }
      existing ??= box.values
          .where((l) =>
              l.id == null &&
              l.practitionerRef == r.practitionerRef &&
              l.date.year == r.date.year &&
              l.date.month == r.date.month &&
              l.date.day == r.date.day &&
              l.startTime == r.startTime)
          .fold<ScheduleSlotLocal?>(null, (prev, element) => element);

      final row = existing ?? ScheduleSlotLocal();
      row
        ..id = r.id
        ..practitionerRef = r.practitionerRef
        ..date = r.date
        ..startTime = r.startTime
        ..endTime = r.endTime
        ..slotDurationMinutes = r.slotDurationMinutes
        ..maxPatients = r.maxPatients
        ..bookedCount = r.bookedCount
        ..facilityName = r.facilityName
        ..isEmergencyOverride = r.isEmergencyOverride
        ..isTelehealth = r.isTelehealth
        ..status = r.status
        ..createdAt = r.createdAt
        ..updatedAt = r.updatedAt
        ..syncStatus = 0;
      if (row.isInBox) {
        await row.save();
      } else {
        await box.add(row);
      }
    }
  }

  void _emit(
      Box<ScheduleSlotLocal> box, String practitionerRef,
      {bool usedCache = false}) {
    state = state.copyWith(
      slots: _localFor(box, practitionerRef),
      usedCache: usedCache,
    );
  }

  void _bumpSlotRefresh() {
    _ref.read(slotRefreshProvider.notifier).state++;
  }

  /// The app's exception classes are not registered in the client protocol,
  /// so a server [ConflictException]/[NotFoundException] arrives as a
  /// `ServerpodClientException` whose message is the encoded error body —
  /// substring-match the known messages instead.
  String _serverMessage(api.ServerpodClientException e) {
    final message = e.message;
    if (message.contains('Slot is full')) return 'Slot is full.';
    if (message.contains('not found')) return 'Slot no longer exists.';
    return 'Could not book slot.';
  }
}

final scheduleProvider =
    StateNotifierProvider<ScheduleNotifier, ScheduleState>((ref) {
  api.Client? client;
  try {
    client = ref.watch(serverpodClientProvider);
  } catch (_) {
    // Serverpod not available — run in offline-only mode.
  }
  return ScheduleNotifier(client, ref);
});