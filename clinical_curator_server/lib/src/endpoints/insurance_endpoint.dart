import 'package:serverpod/serverpod.dart';

import '../errors/app_exceptions.dart';
import '../generated/protocol.dart';
import '../utils/auth_guard.dart';

/// Insurance claims. All methods require an authenticated session;
/// per-claim ownership binding lands with the tenant model.
class InsuranceEndpoint extends Endpoint {
  /// Submit a new insurance claim.
  Future<InsuranceClaim> submitClaim(
    Session session,
    InsuranceClaim claim,
  ) async {
    await AuthGuard.requireUser(session);
    final record = claim.copyWith(
      status: 'submitted',
      createdAt: DateTime.now(),
    );
    return await InsuranceClaim.db.insertRow(session, record);
  }

  /// List claims for a patient.
  Future<List<InsuranceClaim>> listClaims(
    Session session,
    String patientRef,
  ) async {
    AuthGuard.requireAuthenticated(session);
    return await InsuranceClaim.db.find(
      session,
      where: (t) => t.patientRef.equals(patientRef),
      orderBy: (t) => t.createdAt,
      orderDescending: true,
    );
  }

  /// Update claim status.
  Future<InsuranceClaim> updateStatus(
    Session session,
    int id,
    String status,
  ) async {
    await AuthGuard.requireUser(session);
    final claim = await InsuranceClaim.db.findById(session, id);
    if (claim == null) throw NotFoundException('Claim not found.');
    final updated = claim.copyWith(
      status: status,
      updatedAt: DateTime.now(),
    );
    return await InsuranceClaim.db.updateRow(session, updated);
  }

  /// Get claim by ID.
  Future<InsuranceClaim?> getById(Session session, int id) async {
    AuthGuard.requireAuthenticated(session);
    return await InsuranceClaim.db.findById(session, id);
  }
}