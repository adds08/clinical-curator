import 'package:clinical_curator_client/clinical_curator_client.dart' as api;
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:hive_ce/hive.dart';

import 'package:cc_data/database/isar_service.dart';
import 'package:cc_data/providers/practitioner_data_provider.dart';
import 'package:cc_fhir_models/collections/appointment_collection.dart';

import 'serverpod_provider.dart';

class AppointmentState {
  final List<AppointmentLocal> appointments;
  final bool isLoading;

  /// True when the visible list came from the local mirror after a failed
  /// server fetch (read-through cache fallback).
  final bool usedCache;
  final String? errorMessage;

  const AppointmentState({
    this.appointments = const [],
    this.isLoading = false,
    this.usedCache = false,
    this.errorMessage,
  });

  AppointmentState copyWith({
    List<AppointmentLocal>? appointments,
    bool? isLoading,
    bool? usedCache,
    String? errorMessage,
    bool clearError = false,
  }) {
    return AppointmentState(
      appointments: appointments ?? this.appointments,
      isLoading: isLoading ?? this.isLoading,
      usedCache: usedCache ?? this.usedCache,
      errorMessage: clearError ? null : (errorMessage ?? this.errorMessage),
    );
  }
}

/// Server-first appointment booking workflow with a Hive mirror.
///
/// Books go through `appointment.book` and mirror into the `appointments`
/// typed box so [TypedBoxFhirMirror] can project them as FHIR R4
/// Appointments (field parity: fhirId, patientRef, practitionerRef, status,
/// scheduledAt, durationMinutes, ...). On server failure the row is kept
/// queued locally (syncStatus=1) and the FHIR sync engine still pushes it.
/// Cancel/complete call `appointment.cancel` / `appointment.complete` and
/// mirror the returned status back into the box.
class AppointmentNotifier extends StateNotifier<AppointmentState> {
  final api.Client? _client;
  final Ref _ref;

  AppointmentNotifier(this._client, this._ref)
      : super(const AppointmentState());

  /// Books an appointment on the server and mirrors it locally.
  ///
  /// Returns true only when the server confirmed the booking; false means
  /// the appointment is queued on this device (syncStatus=1) and the state
  /// carries an error message for the UI banner.
  Future<bool> bookAppointment({
    required String patientRef,
    required String practitionerRef,
    required String practitionerName,
    required String patientName,
    required String appointmentType,
    required DateTime scheduledAt,
    required int durationMinutes,
    String? specialty,
    String? notes,
  }) async {
    state = state.copyWith(isLoading: true, clearError: true);

    final box = DatabaseService.appointments;
    final now = DateTime.now();
    final local = AppointmentLocal()
      ..patientRef = patientRef
      ..practitionerRef = practitionerRef
      ..practitionerName = practitionerName
      ..patientName = patientName
      ..appointmentType = appointmentType
      ..status = 'booked'
      ..scheduledAt = scheduledAt
      ..durationMinutes = durationMinutes
      ..specialty = specialty
      ..notes = notes
      ..createdAt = now
      ..syncStatus = 1;

    try {
      if (_client == null) throw StateError('Server unavailable');
      final created = await _client.appointment.book(
        api.Appointment(
          patientRef: patientRef,
          practitionerRef: practitionerRef,
          practitionerName: practitionerName,
          patientName: patientName,
          appointmentType: appointmentType,
          status: 'booked',
          scheduledAt: scheduledAt,
          durationMinutes: durationMinutes,
          specialty: specialty,
          notes: notes,
          createdAt: now,
        ),
      );
      local
        ..id = created.id
        ..fhirId = created.fhirId
        ..status = created.status
        ..syncStatus = 0;
      await box.add(local);
      _bumpAppointmentRefresh();
      _emit(box, patientRef);
      state = state.copyWith(isLoading: false, usedCache: false);
      return true;
    } catch (_) {
      await box.add(local);
      _bumpAppointmentRefresh();
      _emit(box, patientRef);
      state = state.copyWith(
        isLoading: false,
        errorMessage:
            'Appointment saved on this device and queued — retry when connected.',
      );
      return false;
    }
  }

  /// Cancels the appointment with [hiveKey]: server first when it has a
  /// server id, then the local row. Returns true when the cancellation is
  /// applied (server-confirmed or local-only).
  Future<bool> cancelAppointment(int hiveKey) async {
    try {
      final box = DatabaseService.appointments;
      final appointment = box.get(hiveKey);
      if (appointment == null) return false;

      var serverOk = false;
      if (appointment.id != null && _client != null) {
        try {
          await _client.appointment.cancel(appointment.id!);
          serverOk = true;
        } catch (_) {
          // Queue the status change for the next sync.
        }
      }

      appointment
        ..status = 'cancelled'
        ..updatedAt = DateTime.now()
        ..syncStatus = serverOk ? 0 : 1;
      await appointment.save();
      _bumpAppointmentRefresh();
      _emit(box, appointment.patientRef);
      return true;
    } catch (e) {
      state = state.copyWith(
        errorMessage: 'Failed to cancel appointment: $e',
      );
      return false;
    }
  }

  /// Completes the appointment with [hiveKey]: server first when it has a
  /// server id, then the local row.
  Future<bool> completeAppointment(int hiveKey) async {
    try {
      final box = DatabaseService.appointments;
      final appointment = box.get(hiveKey);
      if (appointment == null) return false;

      var serverOk = false;
      if (appointment.id != null && _client != null) {
        try {
          await _client.appointment.complete(appointment.id!);
          serverOk = true;
        } catch (_) {
          // Queue the status change for the next sync.
        }
      }

      appointment
        ..status = 'completed'
        ..updatedAt = DateTime.now()
        ..syncStatus = serverOk ? 0 : 1;
      await appointment.save();
      _bumpAppointmentRefresh();
      _emit(box, appointment.patientRef);
      return true;
    } catch (e) {
      state = state.copyWith(
        errorMessage: 'Failed to complete appointment: $e',
      );
      return false;
    }
  }

  /// Loads appointments for [patientRef] from the server and mirrors them
  /// into the box; falls back to the cache when the server is down.
  Future<void> loadAppointments(String patientRef) async {
    if (patientRef.isEmpty) {
      state = state.copyWith(
        isLoading: false,
        errorMessage: 'No patient identity on this device — sign in again.',
      );
      return;
    }
    state = state.copyWith(isLoading: true, clearError: true);

    final box = DatabaseService.appointments;
    final cached = _localFor(box, patientRef);

    if (_client == null) {
      _emit(box, patientRef, usedCache: true);
      state = state.copyWith(
        isLoading: false,
        errorMessage: cached.isEmpty
            ? 'Offline — no cached appointments on this device.'
            : null,
      );
      return;
    }

    try {
      final remote = await _client.appointment.listForPatient(patientRef);
      await _upsertAll(box, remote);
      _emit(box, patientRef);
      state = state.copyWith(isLoading: false, usedCache: false);
    } catch (_) {
      _emit(box, patientRef, usedCache: true);
      state = state.copyWith(
        isLoading: false,
        errorMessage: cached.isEmpty
            ? 'Could not load appointments. Check your connection and retry.'
            : null,
      );
    }
  }

  /// Local reads (cache) for a patient's appointments, newest first.
  void listForPatient(String patientRef) {
    final box = DatabaseService.appointments;
    _emit(box, patientRef);
  }

  /// Local reads (cache) for a practitioner's appointments, newest first.
  void listForPractitioner(String practitionerRef) {
    final box = DatabaseService.appointments;
    final results = box.values
        .where((a) => a.practitionerRef == practitionerRef)
        .toList()
      ..sort((a, b) => b.scheduledAt.compareTo(a.scheduledAt));

    state = state.copyWith(appointments: results);
  }

  /// Local reads (cache) for a practitioner's appointments today.
  void listTodayForPractitioner(String practitionerRef) {
    final box = DatabaseService.appointments;
    final now = DateTime.now();
    final todayStart = DateTime(now.year, now.month, now.day);
    final todayEnd = todayStart.add(const Duration(days: 1));

    final results = box.values
        .where((a) =>
            a.practitionerRef == practitionerRef &&
            a.scheduledAt.isAfter(todayStart) &&
            a.scheduledAt.isBefore(todayEnd) &&
            a.status != 'cancelled')
        .toList()
      ..sort((a, b) => a.scheduledAt.compareTo(b.scheduledAt));

    state = state.copyWith(appointments: results);
  }

  List<AppointmentLocal> _localFor(
      Box<AppointmentLocal> box, String patientRef) {
    final results = box.values
        .where((a) => a.patientRef == patientRef)
        .toList()
      ..sort((a, b) => b.scheduledAt.compareTo(a.scheduledAt));
    return results;
  }

  /// Server rows are authoritative; matched by server id, then by
  /// patient+practitioner+scheduledAt so seeded rows update in place.
  Future<void> _upsertAll(
      Box<AppointmentLocal> box, List<api.Appointment> remote) async {
    for (final r in remote) {
      AppointmentLocal? existing;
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
              l.patientRef == r.patientRef &&
              l.practitionerRef == r.practitionerRef &&
              l.scheduledAt.millisecondsSinceEpoch ==
                  r.scheduledAt.millisecondsSinceEpoch)
          .fold<AppointmentLocal?>(null, (prev, element) => element);

      final row = existing ?? AppointmentLocal();
      row
        ..id = r.id
        ..fhirId = r.fhirId
        ..patientRef = r.patientRef
        ..practitionerRef = r.practitionerRef
        ..practitionerName = r.practitionerName
        ..patientName = r.patientName
        ..appointmentType = r.appointmentType
        ..status = r.status
        ..scheduledAt = r.scheduledAt
        ..durationMinutes = r.durationMinutes
        ..specialty = r.specialty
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

  void _emit(Box<AppointmentLocal> box, String patientRef,
      {bool usedCache = false}) {
    state = state.copyWith(
      appointments: _localFor(box, patientRef),
      usedCache: usedCache,
    );
  }

  void _bumpAppointmentRefresh() {
    _ref.read(appointmentRefreshProvider.notifier).state++;
  }
}

final appointmentProvider =
    StateNotifierProvider<AppointmentNotifier, AppointmentState>((ref) {
  api.Client? client;
  try {
    client = ref.watch(serverpodClientProvider);
  } catch (_) {
    // Serverpod not available — run in offline-only mode.
  }
  return AppointmentNotifier(client, ref);
});