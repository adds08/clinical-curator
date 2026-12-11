import 'package:serverpod/serverpod.dart';

import '../errors/app_exceptions.dart';
import '../generated/protocol.dart';
import '../utils/auth_guard.dart';

/// Appointment booking workflow.
///
/// All methods require an authenticated session. NOTE: per-appointment
/// ownership binding (patientRef/practitionerRef vs the session user's FHIR
/// ids) is not yet enforced — that lands with the tenant/consent model
/// (docs/FEATURE_TRACKER.md workstream 1).
class AppointmentEndpoint extends Endpoint {
  /// Book a new appointment.
  Future<Appointment> book(Session session, Appointment appointment) async {
    await AuthGuard.requireUser(session);
    final now = DateTime.now();
    final record = appointment.copyWith(
      status: 'booked',
      createdAt: now,
    );
    final created = await Appointment.db.insertRow(session, record);
    await _notifyPatientOfAppointment(
      session,
      appointment: created,
      title: 'Appointment booked',
      body:
          'Your ${created.appointmentType} appointment with '
          '${created.practitionerName} on ${_formatWhen(created.scheduledAt)} '
          'is confirmed.',
    );
    return created;
  }

  /// Cancel an appointment by ID.
  Future<Appointment> cancel(Session session, int id) async {
    await AuthGuard.requireUser(session);
    final appointment = await Appointment.db.findById(session, id);
    if (appointment == null) throw NotFoundException('Appointment not found.');
    final updated = appointment.copyWith(
      status: 'cancelled',
      updatedAt: DateTime.now(),
    );
    final saved = await Appointment.db.updateRow(session, updated);
    await _notifyPatientOfAppointment(
      session,
      appointment: saved,
      title: 'Appointment cancelled',
      body:
          'Your ${saved.appointmentType} appointment with '
          '${saved.practitionerName} on ${_formatWhen(saved.scheduledAt)} '
          'has been cancelled.',
    );
    return saved;
  }

  /// Complete an appointment.
  Future<Appointment> complete(Session session, int id) async {
    await AuthGuard.requireUser(session);
    final appointment = await Appointment.db.findById(session, id);
    if (appointment == null) throw NotFoundException('Appointment not found.');
    final updated = appointment.copyWith(
      status: 'completed',
      updatedAt: DateTime.now(),
    );
    return await Appointment.db.updateRow(session, updated);
  }

  /// List appointments for a patient.
  Future<List<Appointment>> listForPatient(
    Session session,
    String patientRef,
  ) async {
    AuthGuard.requireAuthenticated(session);
    return await Appointment.db.find(
      session,
      where: (t) => t.patientRef.equals(patientRef),
      orderBy: (t) => t.scheduledAt,
      orderDescending: true,
    );
  }

  /// List appointments for a practitioner.
  Future<List<Appointment>> listForPractitioner(
    Session session,
    String practitionerRef,
  ) async {
    AuthGuard.requireAuthenticated(session);
    return await Appointment.db.find(
      session,
      where: (t) => t.practitionerRef.equals(practitionerRef),
      orderBy: (t) => t.scheduledAt,
      orderDescending: true,
    );
  }

  /// List today's appointments for a practitioner.
  Future<List<Appointment>> listTodayForPractitioner(
    Session session,
    String practitionerRef,
  ) async {
    AuthGuard.requireAuthenticated(session);
    final now = DateTime.now();
    final startOfDay = DateTime(now.year, now.month, now.day);
    final endOfDay = startOfDay.add(const Duration(days: 1));

    return await Appointment.db.find(
      session,
      where: (t) =>
          t.practitionerRef.equals(practitionerRef) &
          (t.scheduledAt >= startOfDay) &
          (t.scheduledAt < endOfDay),
      orderBy: (t) => t.scheduledAt,
    );
  }

  /// Get appointment by ID.
  Future<Appointment?> getById(Session session, int id) async {
    AuthGuard.requireAuthenticated(session);
    return await Appointment.db.findById(session, id);
  }

  /// Best-effort patient notification for an appointment event.
  ///
  /// Never throws: a failed notification write must not fail the booking
  /// operation, but it is logged so it stays visible in server logs.
  Future<void> _notifyPatientOfAppointment(
    Session session, {
    required Appointment appointment,
    required String title,
    required String body,
  }) async {
    try {
      final patient =
          await _findPatientAccount(session, appointment.patientRef);
      if (patient == null) return;
      await NotificationRecord.db.insertRow(
        session,
        NotificationRecord(
          userEmail: patient.email,
          title: title,
          body: body,
          type: 'appointment',
          isRead: false,
          relatedResourceId: 'Appointment/${appointment.id}',
          relatedRoute: '/booking/my-appointments',
          createdAt: DateTime.now(),
        ),
      );
    } catch (e) {
      session.log(
        'Appointment notification hook failed '
        'for appointment ${appointment.id}: $e',
        level: LogLevel.warning,
      );
    }
  }

  /// Resolves the app user behind an appointment's patientRef.
  ///
  /// Mapping: the appointment's `patientRef` (`Patient/<fhir-id>` or a bare
  /// FHIR id) is matched against [UserAccount.fhirPatientId]. Limitation:
  /// appointments booked without a linked app account (walk-ins, legacy or
  /// manually created refs) resolve to null and the notification is skipped
  /// silently — there is no other reliable patient->account link yet.
  Future<UserAccount?> _findPatientAccount(
    Session session,
    String patientRef,
  ) async {
    const prefix = 'Patient/';
    final id = patientRef.startsWith(prefix)
        ? patientRef.substring(prefix.length)
        : patientRef;
    final trimmed = id.trim();
    if (trimmed.isEmpty) return null;

    final accounts = await UserAccount.db.find(
      session,
      where: (t) => t.fhirPatientId.equals(trimmed),
      limit: 1,
    );
    return accounts.isEmpty ? null : accounts.first;
  }

  String _formatWhen(DateTime dateTime) {
    final local = dateTime.toLocal();
    final hour = local.hour.toString().padLeft(2, '0');
    final minute = local.minute.toString().padLeft(2, '0');
    return '${local.year}-${local.month.toString().padLeft(2, '0')}-'
        '${local.day.toString().padLeft(2, '0')} $hour:$minute';
  }
}