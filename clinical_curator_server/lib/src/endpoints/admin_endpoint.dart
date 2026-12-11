import 'dart:convert';

import 'package:serverpod/serverpod.dart';

import '../errors/app_exceptions.dart';
import '../generated/protocol.dart';
import '../utils/auth_guard.dart';
import '../utils/server_audit.dart';

class AdminEndpoint extends Endpoint {
  /// List pending practitioner verifications.
  Future<List<UserAccount>> listPendingVerifications(Session session) async {
    await AuthGuard.requireAdmin(session);
    return await UserAccount.db.find(
      session,
      where: (t) => t.isPractitioner.equals(true) & t.isVerified.equals(false),
      orderBy: (t) => t.createdAt,
      orderDescending: true,
    );
  }

  /// Approve a practitioner.
  Future<UserAccount> approvePractitioner(Session session, int id) async {
    final admin = await AuthGuard.requireAdmin(session);
    final account = await UserAccount.db.findById(session, id);
    if (account == null) throw NotFoundException('Account not found.');
    final updated = account.copyWith(
      isVerified: true,
      updatedAt: DateTime.now(),
    );
    final saved = await UserAccount.db.updateRow(session, updated);
    await ServerAudit.record(
      session,
      type: 'user-auth',
      action: 'U',
      agent: admin,
      entityRef: saved.id?.toString(),
      entityType: 'UserAccount',
      detail: 'practitioner-verified ${saved.email}',
    );
    await _notifyVerificationUpdate(
      session,
      user: saved,
      title: 'Account verified',
      body:
          'Your practitioner registration has been approved. '
          'Verified-practitioner features are now available in the app.',
      relatedRoute: '/clinician/profile',
    );
    return saved;
  }

  /// Reject a practitioner.
  Future<UserAccount> rejectPractitioner(Session session, int id) async {
    final admin = await AuthGuard.requireAdmin(session);
    final account = await UserAccount.db.findById(session, id);
    if (account == null) throw NotFoundException('Account not found.');
    final updated = account.copyWith(
      isPractitioner: false,
      isVerified: false,
      updatedAt: DateTime.now(),
    );
    final saved = await UserAccount.db.updateRow(session, updated);
    await ServerAudit.record(
      session,
      type: 'user-auth',
      action: 'U',
      agent: admin,
      entityRef: saved.id?.toString(),
      entityType: 'UserAccount',
      detail: 'practitioner-rejected ${saved.email}',
    );
    await _notifyVerificationUpdate(
      session,
      user: saved,
      title: 'Verification update',
      body:
          'Your practitioner registration was not approved. '
          'Your account remains available as a standard user.',
      relatedRoute: '/patient/profile',
    );
    return saved;
  }

  /// Get dashboard stats.
  Future<Map<String, int>> getDashboardStats(Session session) async {
    await AuthGuard.requireAdmin(session);
    final allUsers = await UserAccount.db.count(session);
    final pending = await UserAccount.db.count(
      session,
      where: (t) => t.isPractitioner.equals(true) & t.isVerified.equals(false),
    );
    final approved = await UserAccount.db.count(
      session,
      where: (t) => t.isPractitioner.equals(true) & t.isVerified.equals(true),
    );

    return {
      'totalUsers': allUsers,
      'pendingVerifications': pending,
      'approvedPractitioners': approved,
    };
  }

  /// List all verified practitioners.
  Future<List<UserAccount>> listVerifiedPractitioners(Session session) async {
    await AuthGuard.requireAdmin(session);
    return await UserAccount.db.find(
      session,
      where: (t) => t.isPractitioner.equals(true) & t.isVerified.equals(true),
      orderBy: (t) => t.displayName,
    );
  }

  /// List all users, optionally filtered by `accountType`
  /// ('patient' | 'practitioner' | 'admin'). Pass null/empty for all.
  Future<List<UserAccount>> listAllUsers(
    Session session, {
    String? accountType,
  }) async {
    await AuthGuard.requireAdmin(session);
    if (accountType == null || accountType.isEmpty) {
      return await UserAccount.db.find(
        session,
        orderBy: (t) => t.createdAt,
        orderDescending: true,
      );
    }
    return await UserAccount.db.find(
      session,
      where: (t) => t.accountType.equals(accountType),
      orderBy: (t) => t.createdAt,
      orderDescending: true,
    );
  }

  /// Toggle a user's `isVerified` flag directly. Used by the admin
  /// manage-users screen for quick flips outside the verification flow.
  Future<UserAccount> setUserVerified(
    Session session,
    int id,
    bool isVerified,
  ) async {
    final admin = await AuthGuard.requireAdmin(session);
    final account = await UserAccount.db.findById(session, id);
    if (account == null) throw NotFoundException('Account not found.');
    final updated = account.copyWith(
      isVerified: isVerified,
      updatedAt: DateTime.now(),
    );
    final saved = await UserAccount.db.updateRow(session, updated);
    await ServerAudit.record(
      session,
      type: 'user-auth',
      action: 'U',
      agent: admin,
      entityRef: saved.id?.toString(),
      entityType: 'UserAccount',
      detail: 'setUserVerified=$isVerified ${saved.email}',
    );
    // The affected user may be a patient or a practitioner, so no profile
    // route is attached — tapping the notification only marks it read.
    await _notifyVerificationUpdate(
      session,
      user: saved,
      title: isVerified ? 'Account verified' : 'Verification update',
      body: isVerified
          ? 'Your account has been verified by an administrator.'
          : 'Your account verification status was reset by an administrator.',
    );
    return saved;
  }

  /// Aggregate dashboard counts. Superset of `getDashboardStats` —
  /// includes patient/appointment/encounter counts in a single round-trip.
  Future<Map<String, int>> getAnalytics(Session session) async {
    await AuthGuard.requireAdmin(session);
    final totalUsers = await UserAccount.db.count(session);
    final totalPatients = await UserAccount.db.count(
      session,
      where: (t) => t.accountType.equals('patient'),
    );
    final totalPractitioners = await UserAccount.db.count(
      session,
      where: (t) => t.isPractitioner.equals(true),
    );
    final verifiedPractitioners = await UserAccount.db.count(
      session,
      where: (t) => t.isPractitioner.equals(true) & t.isVerified.equals(true),
    );
    final pending = await UserAccount.db.count(
      session,
      where: (t) => t.isPractitioner.equals(true) & t.isVerified.equals(false),
    );

    // Appointments today — server may or may not have rows populated.
    final today = DateTime.now();
    final dayStart = DateTime(today.year, today.month, today.day);
    final dayEnd = dayStart.add(const Duration(days: 1));
    final appointmentsToday = await Appointment.db.count(
      session,
      where: (t) => t.scheduledAt.between(dayStart, dayEnd),
    );

    // Active encounters come from the canonical FHIR store (the dedicated
    // Encounter table is a workflow projection that seed does not populate).
    final encounterRows = await FhirResourceRecord.db.find(
      session,
      where: (t) => t.resourceType.equals('Encounter'),
    );
    var activeEncounters = 0;
    for (final row in encounterRows) {
      try {
        final json = jsonDecode(row.jsonData);
        if (json is Map && json['status'] == 'in-progress') {
          activeEncounters++;
        }
      } catch (_) {
        // Ignore malformed rows rather than reporting a false negative.
      }
    }

    return {
      'totalUsers': totalUsers,
      'totalPatients': totalPatients,
      'totalPractitioners': totalPractitioners,
      'verifiedPractitioners': verifiedPractitioners,
      'pendingVerifications': pending,
      'appointmentsToday': appointmentsToday,
      'activeEncounters': activeEncounters,
    };
  }

  /// Best-effort in-app notification for a verification decision.
  ///
  /// Never throws: a failed notification write must not fail the admin
  /// operation, but it is logged so it stays visible in server logs.
  Future<void> _notifyVerificationUpdate(
    Session session, {
    required UserAccount user,
    required String title,
    required String body,
    String? relatedRoute,
  }) async {
    try {
      await NotificationRecord.db.insertRow(
        session,
        NotificationRecord(
          userEmail: user.email,
          title: title,
          body: body,
          type: 'verification',
          isRead: false,
          relatedResourceId: user.id?.toString(),
          relatedRoute: relatedRoute,
          createdAt: DateTime.now(),
        ),
      );
    } catch (e) {
      session.log(
        'Verification notification hook failed for ${user.email}: $e',
        level: LogLevel.warning,
      );
    }
  }
}
