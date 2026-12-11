import 'package:serverpod/serverpod.dart';

import '../generated/protocol.dart';
import '../utils/auth_guard.dart';

/// Audit trail read/write. Admin app uses this for the audit-log screen
/// and to record admin actions (e.g. demo-data purges, verification
/// approvals that go beyond `admin.approvePractitioner`).
///
/// Security-relevant events are additionally written server-side by
/// [ServerAudit] inside the endpoints that perform them, from the resolved
/// session identity — those cannot be forged or suppressed by clients.
/// This endpoint is admin-only in both directions.
class AuditEndpoint extends Endpoint {
  /// List audit events, newest first. Supports optional action filter.
  Future<List<AuditEvent>> list(
    Session session, {
    String? action,
    int? limit,
    int? offset,
  }) async {
    await AuthGuard.requireAdmin(session);
    return await AuditEvent.db.find(
      session,
      where: (action != null && action.isNotEmpty)
          ? (t) => t.action.equals(action)
          : null,
      orderBy: (t) => t.recorded,
      orderDescending: true,
      limit: limit ?? 100,
      offset: offset ?? 0,
    );
  }

  /// Recent N events — used by dashboard "Recent Activity" panel.
  Future<List<AuditEvent>> recent(Session session, {int limit = 20}) async {
    await AuthGuard.requireAdmin(session);
    return await AuditEvent.db.find(
      session,
      orderBy: (t) => t.recorded,
      orderDescending: true,
      limit: limit,
    );
  }

  /// Record a new audit event. Admin-only; the agent fields are taken from
  /// the session identity, not from the client-supplied event.
  Future<AuditEvent> record(Session session, AuditEvent event) async {
    final admin = await AuthGuard.requireAdmin(session);
    final now = DateTime.now().toUtc();
    return await AuditEvent.db.insertRow(
      session,
      event.copyWith(
        agentRef: 'User/${admin.email}',
        agentName: admin.displayName,
        recorded: event.recorded.isUtc ? event.recorded : now,
        createdAt: now,
      ),
    );
  }
}
