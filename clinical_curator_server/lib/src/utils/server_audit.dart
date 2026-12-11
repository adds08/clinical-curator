import 'package:serverpod/serverpod.dart';

import '../generated/protocol.dart';

/// Writes server-authoritative audit events.
///
/// Client-side audit loggers are best-effort and forgeable (any client can
/// call `audit.record` or write its own local trail). Security- and
/// compliance-relevant events must therefore be recorded here, inside the
/// endpoint that performed the action, using the identity resolved from the
/// authenticated session — never identity supplied by the caller.
///
/// Event vocabulary matches the client `AuditLogger` so the admin audit-log
/// screen shows one coherent trail:
/// - `type`: `user-auth` | `rest` | `data-access`
/// - `action`: FHIR-style `C`/`R`/`U`/`D`/`E` or `login`/`logout`
class ServerAudit {
  const ServerAudit._();

  static Future<void> record(
    Session session, {
    required String type,
    required String action,
    required UserAccount agent,
    String outcome = 'success',
    String? entityRef,
    String? entityType,
    String? detail,
  }) async {
    final now = DateTime.now().toUtc();
    try {
      await AuditEvent.db.insertRow(
        session,
        AuditEvent(
          type: type,
          action: action,
          recorded: now,
          agentRef: 'User/${agent.email}',
          agentName: agent.displayName,
          entityRef: entityRef,
          entityType: entityType,
          outcome: outcome,
          detail: detail,
          createdAt: now,
          syncVersion: 1,
        ),
      );
    } catch (e) {
      // Audit write failures must never break the primary operation, but
      // they must be visible in server logs.
      session.log(
        'ServerAudit failed to record $action: $e',
        level: LogLevel.warning,
      );
    }
  }
}