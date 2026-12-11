import 'package:clinical_curator_client/clinical_curator_client.dart' as api;
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:hive_ce/hive.dart';

import 'package:cc_data/database/isar_service.dart';
import 'package:cc_fhir_models/collections/lab_booking_collection.dart';

import 'serverpod_provider.dart';

class LabBookingState {
  final List<LabBookingLocal> bookings;
  final bool isLoading;
  final bool isSaving;

  /// True when the visible list came from the local mirror after a failed
  /// server fetch (read-through cache fallback).
  final bool usedCache;
  final String? errorMessage;

  const LabBookingState({
    this.bookings = const [],
    this.isLoading = false,
    this.isSaving = false,
    this.usedCache = false,
    this.errorMessage,
  });

  LabBookingState copyWith({
    List<LabBookingLocal>? bookings,
    bool? isLoading,
    bool? isSaving,
    bool? usedCache,
    String? errorMessage,
    bool clearError = false,
  }) {
    return LabBookingState(
      bookings: bookings ?? this.bookings,
      isLoading: isLoading ?? this.isLoading,
      isSaving: isSaving ?? this.isSaving,
      usedCache: usedCache ?? this.usedCache,
      errorMessage:
          clearError ? null : (errorMessage ?? this.errorMessage),
    );
  }
}

/// Server-first lab bookings with a Hive mirror (`lab_bookings` box).
///
/// Reads go to `labBooking.listForPatient` and upsert into the box
/// (syncStatus=0); on failure the cached rows are shown instead. Writes go
/// to `labBooking.create`; a failed write keeps the row queued locally
/// (syncStatus=1) so [retryPending] can push it later.
class LabBookingNotifier extends StateNotifier<LabBookingState> {
  final api.Client? _client;

  LabBookingNotifier(this._client) : super(const LabBookingState());

  /// Loads bookings for [patientRef]: server first, cache fallback, error
  /// only when both are empty.
  Future<void> loadBookings(String patientRef) async {
    if (patientRef.isEmpty) {
      state = state.copyWith(
        isLoading: false,
        errorMessage: 'No patient identity on this device — sign in again.',
      );
      return;
    }
    state = state.copyWith(isLoading: true, clearError: true);

    final box = DatabaseService.labBookings;
    final cached = _localFor(box, patientRef);

    if (_client == null) {
      state = state.copyWith(
        isLoading: false,
        bookings: cached,
        usedCache: true,
        errorMessage: cached.isEmpty
            ? 'Offline — no cached bookings on this device.'
            : null,
      );
      return;
    }

    try {
      final remote = await _client.labBooking.listForPatient(patientRef);
      await _upsertAll(box, remote);
      state = state.copyWith(
        isLoading: false,
        bookings: _localFor(box, patientRef),
        usedCache: false,
      );
    } catch (_) {
      state = state.copyWith(
        isLoading: false,
        bookings: cached,
        usedCache: cached.isNotEmpty,
        errorMessage: cached.isEmpty
            ? 'Could not load lab bookings. Check your connection and retry.'
            : null,
      );
    }
  }

  /// Creates a booking on the server and mirrors it locally (syncStatus=0).
  /// On failure the row is kept queued locally (syncStatus=1) and this
  /// returns false so the UI can offer a retry.
  Future<bool> createBooking({
    required String patientRef,
    required String testsJson,
    required double totalPrice,
    DateTime? scheduledAt,
    String? labName,
    String? notes,
  }) async {
    if (patientRef.isEmpty) {
      state = state.copyWith(
        errorMessage: 'No patient identity on this device — sign in again.',
      );
      return false;
    }
    state = state.copyWith(isSaving: true, clearError: true);

    final box = DatabaseService.labBookings;
    final now = DateTime.now();
    final local = LabBookingLocal()
      ..patientRef = patientRef
      ..testsJson = testsJson
      ..status = 'booked'
      ..totalPrice = totalPrice
      ..scheduledAt = scheduledAt
      ..labName = labName
      ..notes = notes
      ..createdAt = now
      ..syncStatus = 1;

    try {
      if (_client == null) throw StateError('Server unavailable');
      final created = await _client.labBooking.create(
        api.LabBooking(
          patientRef: patientRef,
          testsJson: testsJson,
          status: 'booked',
          totalPrice: totalPrice,
          scheduledAt: scheduledAt,
          labName: labName,
          notes: notes,
          createdAt: now,
        ),
      );
      local
        ..id = created.id
        ..syncStatus = 0;
      await box.add(local);
      _emit(box, patientRef);
      state = state.copyWith(isSaving: false);
      return true;
    } catch (_) {
      await box.add(local);
      _emit(box, patientRef);
      state = state.copyWith(
        isSaving: false,
        errorMessage:
            'Booking saved on this device and queued — retry when connected.',
      );
      return false;
    }
  }

  /// Pushes every locally queued row (syncStatus=1, no server id) for
  /// [patientRef] to the server. Returns the number of rows now synced.
  Future<int> retryPending(String patientRef) async {
    if (_client == null || patientRef.isEmpty) return 0;
    final box = DatabaseService.labBookings;
    var synced = 0;
    for (final booking in List<LabBookingLocal>.from(box.values)) {
      if (booking.patientRef != patientRef ||
          booking.syncStatus != 1 ||
          booking.id != null) {
        continue;
      }
      try {
        final created = await _client.labBooking.create(
          api.LabBooking(
            patientRef: booking.patientRef,
            testsJson: booking.testsJson,
            status: booking.status,
            totalPrice: booking.totalPrice,
            scheduledAt: booking.scheduledAt,
            labName: booking.labName,
            notes: booking.notes,
            createdAt: booking.createdAt,
          ),
        );
        booking
          ..id = created.id
          ..syncStatus = 0;
        await booking.save();
        synced++;
      } catch (_) {
        // Stays queued for the next retry.
      }
    }
    if (synced > 0) _emit(box, patientRef);
    return synced;
  }

  /// Applies [newStatus] locally and pushes it to the server when the row
  /// has a server id. Returns true only when the server confirmed the
  /// change; false means the change is queued locally (syncStatus=1).
  Future<bool> updateStatus(int hiveKey, String newStatus) async {
    final box = DatabaseService.labBookings;
    final booking = box.get(hiveKey);
    if (booking == null) return false;

    booking
      ..status = newStatus
      ..updatedAt = DateTime.now();

    var serverOk = false;
    if (booking.id != null && _client != null) {
      try {
        await _client.labBooking.updateStatus(booking.id!, newStatus);
        serverOk = true;
      } catch (_) {
        // Queue the status change for the next sync.
      }
    }
    booking.syncStatus = serverOk ? 0 : 1;
    await booking.save();
    _emit(box, booking.patientRef);
    return serverOk;
  }

  List<LabBookingLocal> _localFor(
      Box<LabBookingLocal> box, String patientRef) {
    final results = box.values
        .where((b) => b.patientRef == patientRef)
        .toList()
      ..sort((a, b) => b.createdAt.compareTo(a.createdAt));
    return results;
  }

  Future<void> _upsertAll(
      Box<LabBookingLocal> box, List<api.LabBooking> remote) async {
    for (final r in remote) {
      LabBookingLocal? existing;
      if (r.id != null) {
        for (final l in box.values) {
          if (l.id == r.id) {
            existing = l;
            break;
          }
        }
      }
      final row = existing ?? LabBookingLocal();
      row
        ..id = r.id
        ..patientRef = r.patientRef
        ..testsJson = r.testsJson
        ..status = r.status
        ..totalPrice = r.totalPrice
        ..scheduledAt = r.scheduledAt
        ..labName = r.labName
        ..notes = r.notes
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

  void _emit(Box<LabBookingLocal> box, String patientRef) {
    state = state.copyWith(
      bookings: _localFor(box, patientRef),
      usedCache: false,
      clearError: true,
    );
  }
}

final labBookingProvider =
    StateNotifierProvider<LabBookingNotifier, LabBookingState>((ref) {
  api.Client? client;
  try {
    client = ref.watch(serverpodClientProvider);
  } catch (_) {
    // Serverpod not available — run in offline-only mode.
  }
  return LabBookingNotifier(client);
});