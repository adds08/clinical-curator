import 'package:clinical_curator_client/clinical_curator_client.dart' as api;
import 'package:flutter_riverpod/flutter_riverpod.dart';

import 'package:cc_data/database/isar_service.dart';
import 'package:cc_data/providers/practitioner_data_provider.dart';
import 'package:cc_fhir_models/collections/schedule_slot_collection.dart';

import 'serverpod_provider.dart';

/// Result of an available-slot fetch: the bookable slots plus whether the
/// list came from the local mirror after a failed server fetch.
class SlotAvailability {
  final List<ScheduleSlotLocal> slots;

  /// True when [slots] came from the Hive cache because the server call
  /// failed (offline banner in the UI).
  final bool usedCache;

  const SlotAvailability({this.slots = const [], this.usedCache = false});
}

/// Available slots for a practitioner, optionally filtered by facility.
final availableSlotsProvider =
    Provider.family<List<ScheduleSlotLocal>, String>((ref, practitionerRef) {
  final box = DatabaseService.scheduleSlots;
  final now = DateTime.now();
  final today = DateTime(now.year, now.month, now.day);

  return box.values
      .where((s) =>
          s.practitionerRef == practitionerRef &&
          s.status == 'available' &&
          !s.date.isBefore(today) &&
          s.bookedCount < s.maxPatients)
      .toList()
    ..sort((a, b) => a.date.compareTo(b.date));
});

/// Slots for a practitioner on a specific date.
final slotsByDateProvider =
    Provider.family<List<ScheduleSlotLocal>, ({String practitionerRef, DateTime date})>(
        (ref, params) {
  final box = DatabaseService.scheduleSlots;
  final dateOnly = DateTime(params.date.year, params.date.month, params.date.day);

  return box.values
      .where((s) =>
          s.practitionerRef == params.practitionerRef &&
          s.status == 'available' &&
          s.bookedCount < s.maxPatients &&
          DateTime(s.date.year, s.date.month, s.date.day) == dateOnly)
      .toList()
    ..sort((a, b) => a.startTime.compareTo(b.startTime));
});

/// Dates that have available slots for a practitioner (next 30 days).
final availableDatesProvider =
    Provider.family<Set<DateTime>, String>((ref, practitionerRef) {
  final slots = ref.watch(availableSlotsProvider(practitionerRef));
  return slots
      .map((s) => DateTime(s.date.year, s.date.month, s.date.day))
      .toSet();
});

/// Remaining capacity for a specific slot.
final slotRemainingProvider =
    Provider.family<int, int>((ref, hiveKey) {
  final box = DatabaseService.scheduleSlots;
  final slot = box.get(hiveKey);
  if (slot == null) return 0;
  return slot.maxPatients - slot.bookedCount;
});

/// Server-first bookable slots for a practitioner on a specific date.
///
/// Calls `schedule.listAvailableSlots(practitionerRef, date)`, upserts the
/// rows into the `scheduleSlots` box (server ids kept) and returns the
/// locally mirrored rows so callers keep their Hive keys. On any failure
/// the cached rows are returned instead ([SlotAvailability.usedCache]).
/// Re-runs when [slotRefreshProvider] is bumped (slot create/update/book).
final availableSlotsByDateProvider = FutureProvider.autoDispose
    .family<SlotAvailability, ({String practitionerRef, DateTime date})>(
        (ref, params) async {
  // Re-fetch when slots are created/updated/booked elsewhere.
  ref.watch(slotRefreshProvider);

  final dateOnly =
      DateTime(params.date.year, params.date.month, params.date.day);

  List<ScheduleSlotLocal> cached() {
    final box = DatabaseService.scheduleSlots;
    return box.values
        .where((s) =>
            s.practitionerRef == params.practitionerRef &&
            s.status == 'available' &&
            s.bookedCount < s.maxPatients &&
            DateTime(s.date.year, s.date.month, s.date.day) == dateOnly)
        .toList()
      ..sort((a, b) => a.startTime.compareTo(b.startTime));
  }

  api.Client? client;
  try {
    client = ref.watch(serverpodClientProvider);
  } catch (_) {
    client = null;
  }
  if (client == null) {
    return SlotAvailability(slots: cached(), usedCache: true);
  }

  try {
    final remote =
        await client.schedule.listAvailableSlots(params.practitionerRef, dateOnly);
    final box = DatabaseService.scheduleSlots;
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
    return SlotAvailability(slots: cached());
  } catch (_) {
    return SlotAvailability(slots: cached(), usedCache: true);
  }
});
