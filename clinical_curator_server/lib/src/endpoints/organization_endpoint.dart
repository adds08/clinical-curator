import 'package:serverpod/serverpod.dart';

import '../errors/app_exceptions.dart';
import '../generated/protocol.dart';
import '../utils/auth_guard.dart';
import '../utils/server_audit.dart';
import '../utils/validators.dart';

/// Organization/facility directory. Reads require an authenticated
/// session; mutations are admin-only and audited server-side.
class OrganizationEndpoint extends Endpoint {
  Future<List<Organization>> listAll(Session session) async {
    AuthGuard.requireAuthenticated(session);
    return await Organization.db.find(
      session,
      orderBy: (t) => t.name,
    );
  }

  Future<List<Organization>> listHospitals(Session session) async {
    AuthGuard.requireAuthenticated(session);
    return await Organization.db.find(
      session,
      where: (t) =>
          t.type.equals('hospital') |
          t.type.equals('government') |
          t.type.equals('private'),
      orderBy: (t) => t.name,
    );
  }

  Future<List<Organization>> listPharmacies(Session session) async {
    AuthGuard.requireAuthenticated(session);
    return await Organization.db.find(
      session,
      where: (t) => t.type.equals('pharmacy'),
      orderBy: (t) => t.name,
    );
  }

  Future<List<Organization>> search(
    Session session,
    String query,
  ) async {
    AuthGuard.requireAuthenticated(session);
    final sanitized = Validators.sanitizeSearchQuery(query);
    if (sanitized.isEmpty) return [];

    return await Organization.db.find(
      session,
      where: (t) => t.name.like('%$sanitized%'),
      orderBy: (t) => t.name,
    );
  }

  Future<Organization?> getById(Session session, int id) async {
    AuthGuard.requireAuthenticated(session);
    return await Organization.db.findById(session, id);
  }

  Future<Organization> create(Session session, Organization org) async {
    final admin = await AuthGuard.requireAdmin(session);
    Validators.validateStringLength(org.name, 'Organization name');
    final record = org.copyWith(createdAt: DateTime.now());
    final saved = await Organization.db.insertRow(session, record);
    await ServerAudit.record(
      session,
      type: 'rest',
      action: 'C',
      agent: admin,
      entityRef: saved.id?.toString(),
      entityType: 'Organization',
      detail: saved.name,
    );
    return saved;
  }

  Future<Organization> update(Session session, Organization org) async {
    final admin = await AuthGuard.requireAdmin(session);
    if (org.id == null) {
      throw ValidationException('Organization.id is required for update.');
    }
    Validators.validateStringLength(org.name, 'Organization name');
    final saved = await Organization.db.updateRow(session, org);
    await ServerAudit.record(
      session,
      type: 'rest',
      action: 'U',
      agent: admin,
      entityRef: org.id?.toString(),
      entityType: 'Organization',
      detail: org.name,
    );
    return saved;
  }

  Future<bool> delete(Session session, int id) async {
    final admin = await AuthGuard.requireAdmin(session);
    final existing = await Organization.db.findById(session, id);
    if (existing == null) return false;
    await Organization.db.deleteRow(session, existing);
    await ServerAudit.record(
      session,
      type: 'rest',
      action: 'D',
      agent: admin,
      entityRef: id.toString(),
      entityType: 'Organization',
      detail: existing.name,
    );
    return true;
  }
}