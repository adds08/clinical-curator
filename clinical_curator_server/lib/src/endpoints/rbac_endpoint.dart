import 'package:serverpod/serverpod.dart';

import '../generated/protocol.dart';
import '../utils/auth_guard.dart';
import '../utils/server_audit.dart';

/// Role-based access control read/write. Admin app manages the
/// permission matrix here. Reads require any authenticated user (the
/// clinical app renders UI gates from this matrix); writes are admin-only
/// and audited server-side.
class RbacEndpoint extends Endpoint {
  /// List every RBAC permission entry (all roles).
  Future<List<RbacPermission>> listAll(Session session) async {
    AuthGuard.requireAuthenticated(session);
    return await RbacPermission.db.find(
      session,
      orderBy: (t) => t.roleId,
    );
  }

  /// List permissions scoped to one role.
  Future<List<RbacPermission>> listForRole(
    Session session,
    String roleId,
  ) async {
    AuthGuard.requireAuthenticated(session);
    return await RbacPermission.db.find(
      session,
      where: (t) => t.roleId.equals(roleId),
      orderBy: (t) => t.resource,
    );
  }

  /// Upsert a permission. Matches on (roleId, resource, action) and
  /// updates `isAllowed` if found, otherwise inserts.
  Future<RbacPermission> setPermission(
    Session session,
    String roleId,
    String roleName,
    String resource,
    String action,
    bool isAllowed,
  ) async {
    final admin = await AuthGuard.requireAdmin(session);
    final existing = await RbacPermission.db.find(
      session,
      where: (t) =>
          t.roleId.equals(roleId) &
          t.resource.equals(resource) &
          t.action.equals(action),
      limit: 1,
    );
    final now = DateTime.now();
    RbacPermission saved;
    if (existing.isNotEmpty) {
      final updated = existing.first.copyWith(
        isAllowed: isAllowed,
        roleName: roleName,
        updatedAt: now,
      );
      saved = await RbacPermission.db.updateRow(session, updated);
    } else {
      final row = RbacPermission(
        roleId: roleId,
        roleName: roleName,
        resource: resource,
        action: action,
        isAllowed: isAllowed,
        createdAt: now,
        updatedAt: now,
      );
      saved = await RbacPermission.db.insertRow(session, row);
    }
    await ServerAudit.record(
      session,
      type: 'rest',
      action: existing.isNotEmpty ? 'U' : 'C',
      agent: admin,
      entityRef: saved.id?.toString(),
      entityType: 'RbacPermission',
      detail: '$roleId/$resource/$action isAllowed=$isAllowed',
    );
    return saved;
  }

  /// Delete a permission entry.
  Future<bool> deletePermission(Session session, int id) async {
    final admin = await AuthGuard.requireAdmin(session);
    final existing = await RbacPermission.db.findById(session, id);
    if (existing == null) return false;
    await RbacPermission.db.deleteRow(session, existing);
    await ServerAudit.record(
      session,
      type: 'rest',
      action: 'D',
      agent: admin,
      entityRef: existing.id?.toString(),
      entityType: 'RbacPermission',
      detail: '${existing.roleId}/${existing.resource}/${existing.action}',
    );
    return true;
  }

}
