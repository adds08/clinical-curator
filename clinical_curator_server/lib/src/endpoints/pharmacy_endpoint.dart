import 'package:serverpod/serverpod.dart';

import '../errors/app_exceptions.dart';
import '../generated/protocol.dart';
import '../utils/auth_guard.dart';

/// Pharmacy orders. All methods require an authenticated session;
/// per-order ownership binding lands with the tenant model.
class PharmacyEndpoint extends Endpoint {
  /// Create a pharmacy order.
  Future<PharmacyOrder> createOrder(
    Session session,
    PharmacyOrder order,
  ) async {
    await AuthGuard.requireUser(session);
    final record = order.copyWith(
      status: 'pending',
      createdAt: DateTime.now(),
    );
    return await PharmacyOrder.db.insertRow(session, record);
  }

  /// List orders for a patient.
  Future<List<PharmacyOrder>> listOrders(
    Session session,
    String patientRef,
  ) async {
    AuthGuard.requireAuthenticated(session);
    return await PharmacyOrder.db.find(
      session,
      where: (t) => t.patientRef.equals(patientRef),
      orderBy: (t) => t.createdAt,
      orderDescending: true,
    );
  }

  /// Update order status.
  Future<PharmacyOrder> updateStatus(
    Session session,
    int id,
    String status,
  ) async {
    await AuthGuard.requireUser(session);
    final order = await PharmacyOrder.db.findById(session, id);
    if (order == null) throw NotFoundException('Order not found.');
    final updated = order.copyWith(
      status: status,
      updatedAt: DateTime.now(),
    );
    return await PharmacyOrder.db.updateRow(session, updated);
  }

  /// Get order by ID.
  Future<PharmacyOrder?> getById(Session session, int id) async {
    AuthGuard.requireAuthenticated(session);
    return await PharmacyOrder.db.findById(session, id);
  }
}