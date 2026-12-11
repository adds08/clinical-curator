import 'package:serverpod/serverpod.dart';

import '../errors/app_exceptions.dart';
import '../generated/protocol.dart';
import '../utils/auth_guard.dart';

/// Per-user notifications.
///
/// All methods require an authenticated session. Read/mark methods are
/// bound to the session identity: a user may only read or mutate their own
/// notifications (admins excepted). This closes the previous IDOR where any
/// client could enumerate another user's notifications by email.
class NotificationEndpoint extends Endpoint {
  /// Create a notification.
  Future<NotificationRecord> create(
    Session session,
    NotificationRecord notification,
  ) async {
    await AuthGuard.requireUser(session);
    final record = notification.copyWith(
      isRead: false,
      createdAt: DateTime.now(),
    );
    return await NotificationRecord.db.insertRow(session, record);
  }

  /// List notifications for a user. Restricted to the caller's own inbox
  /// (admins may read any).
  Future<List<NotificationRecord>> listForUser(
    Session session,
    String userEmail,
  ) async {
    final caller = await _requireSelfOrAdmin(session, userEmail);
    return await NotificationRecord.db.find(
      session,
      where: (t) => t.userEmail.equals(caller),
      orderBy: (t) => t.createdAt,
      orderDescending: true,
      limit: 50,
    );
  }

  /// Mark a notification as read. Only the owner (or an admin) may.
  Future<NotificationRecord> markAsRead(Session session, int id) async {
    final caller = await AuthGuard.requireUser(session);
    final notification = await NotificationRecord.db.findById(session, id);
    if (notification == null) {
      throw NotFoundException('Notification not found.');
    }
    _assertOwnerOrAdmin(caller, notification.userEmail);
    final updated = notification.copyWith(isRead: true);
    return await NotificationRecord.db.updateRow(session, updated);
  }

  /// Mark all notifications as read for a user. Restricted to the caller's
  /// own inbox (admins excepted).
  Future<void> markAllAsRead(Session session, String userEmail) async {
    final caller = await _requireSelfOrAdmin(session, userEmail);
    final unread = await NotificationRecord.db.find(
      session,
      where: (t) =>
          t.userEmail.equals(caller) & t.isRead.equals(false),
    );
    for (final n in unread) {
      await NotificationRecord.db.updateRow(
        session,
        n.copyWith(isRead: true),
      );
    }
  }

  /// Get unread count for a user. Restricted to the caller's own inbox
  /// (admins excepted).
  Future<int> getUnreadCount(Session session, String userEmail) async {
    final caller = await _requireSelfOrAdmin(session, userEmail);
    return await NotificationRecord.db.count(
      session,
      where: (t) =>
          t.userEmail.equals(caller) & t.isRead.equals(false),
    );
  }

  /// Resolves the session user and returns the email that may be queried:
  /// the caller's own email, unless the caller is an admin (who may pass
  /// any [requestedEmail]).
  Future<String> _requireSelfOrAdmin(
    Session session,
    String requestedEmail,
  ) async {
    final caller = await AuthGuard.requireUser(session);
    final normalized = requestedEmail.trim().toLowerCase();
    if (caller.accountType == 'admin') return normalized;
    if (normalized != caller.email) {
      throw UnauthorizedException(
        'You can only access your own notifications.',
      );
    }
    return normalized;
  }

  void _assertOwnerOrAdmin(UserAccount caller, String ownerEmail) {
    if (caller.accountType == 'admin') return;
    if (ownerEmail != caller.email) {
      throw UnauthorizedException('You can only modify your own records.');
    }
  }
}