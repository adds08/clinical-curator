import 'package:clinical_curator_client/clinical_curator_client.dart'
    as server;
import 'package:flutter_riverpod/flutter_riverpod.dart';

import 'package:cc_data/database/isar_service.dart';
import 'package:cc_fhir_models/collections/notification_record_collection.dart';
import 'serverpod_provider.dart';

class NotificationState {
  final List<NotificationRecordLocal> notifications;
  final int unreadCount;
  final bool isLoading;
  final String? errorMessage;

  const NotificationState({
    this.notifications = const [],
    this.unreadCount = 0,
    this.isLoading = false,
    this.errorMessage,
  });

  NotificationState copyWith({
    List<NotificationRecordLocal>? notifications,
    int? unreadCount,
    bool? isLoading,
    String? errorMessage,
    bool clearError = false,
  }) {
    return NotificationState(
      notifications: notifications ?? this.notifications,
      unreadCount: unreadCount ?? this.unreadCount,
      isLoading: isLoading ?? this.isLoading,
      errorMessage: clearError ? null : (errorMessage ?? this.errorMessage),
    );
  }
}

/// Read-through notification inbox.
///
/// Renders from the local Hive box first (offline-first), then refreshes
/// from `notification.listForUser` and upserts server rows by their
/// database id. Read-mutations update the box immediately and push to the
/// server best-effort; a server failure never blocks the local update.
class NotificationNotifier extends StateNotifier<NotificationState> {
  final server.Client? _client;

  NotificationNotifier(this._client) : super(const NotificationState());

  /// Refresh the inbox for [userEmail]: cached box first, then server.
  Future<void> loadForUser(String userEmail) async {
    if (userEmail.trim().isEmpty) {
      state = const NotificationState();
      return;
    }

    _refreshFromBox(userEmail);
    state = state.copyWith(isLoading: true, clearError: true);

    final client = _client;
    if (client == null) {
      state = state.copyWith(isLoading: false);
      return;
    }

    try {
      final rows = await client.notification.listForUser(userEmail);
      await _upsertServerRows(rows);
      _refreshFromBox(userEmail);
      state = state.copyWith(isLoading: false);
    } catch (_) {
      // Offline or server error — the cached box remains the source of truth.
      state = state.copyWith(isLoading: false);
    }
  }

  /// Upsert server rows into the Hive box, keyed by the server row id.
  Future<void> _upsertServerRows(List<server.NotificationRecord> rows) async {
    final box = DatabaseService.notificationRecords;
    for (final row in rows) {
      NotificationRecordLocal? existing;
      if (row.id != null) {
        for (final n in box.values) {
          if (n.id == row.id) {
            existing = n;
            break;
          }
        }
      }

      if (existing != null) {
        existing
          ..userEmail = row.userEmail
          ..title = row.title
          ..body = row.body
          ..type = row.type
          ..isRead = row.isRead
          ..relatedResourceId = row.relatedResourceId
          ..relatedRoute = row.relatedRoute
          ..createdAt = row.createdAt
          ..syncStatus = 0;
        await existing.save();
      } else {
        final local = NotificationRecordLocal()
          ..id = row.id
          ..userEmail = row.userEmail
          ..title = row.title
          ..body = row.body
          ..type = row.type
          ..isRead = row.isRead
          ..relatedResourceId = row.relatedResourceId
          ..relatedRoute = row.relatedRoute
          ..createdAt = row.createdAt
          ..syncStatus = 0;
        await box.add(local);
      }
    }
  }

  /// Mark one notification read: local box first, then server best-effort.
  Future<void> markAsRead(NotificationRecordLocal notification) async {
    try {
      notification.isRead = true;
      await notification.save();

      final client = _client;
      final serverId = notification.id;
      if (client != null && serverId != null) {
        try {
          await client.notification.markAsRead(serverId);
        } catch (_) {
          // Server unreachable — the local read state stays.
        }
      }

      _refreshFromBox(notification.userEmail);
    } catch (e) {
      state = state.copyWith(
        errorMessage: 'Failed to mark notification as read: $e',
      );
    }
  }

  /// Mark the whole inbox read: local box first, then server best-effort.
  Future<void> markAllAsRead(String userEmail) async {
    try {
      final box = DatabaseService.notificationRecords;
      for (final n in box.values) {
        if (n.userEmail == userEmail && !n.isRead) {
          n.isRead = true;
          await n.save();
        }
      }

      _refreshFromBox(userEmail);

      final client = _client;
      if (client == null) return;
      try {
        await client.notification.markAllAsRead(userEmail);
      } catch (_) {
        // Server unreachable — the local read state stays.
      }
    } catch (e) {
      state = state.copyWith(
        errorMessage: 'Failed to mark all notifications as read: $e',
      );
    }
  }

  /// Unread count for a badge: server count with a local fallback.
  Future<int> fetchUnreadCount(String userEmail) async {
    final client = _client;
    if (client == null) return _localUnreadCount(userEmail);
    try {
      return await client.notification.getUnreadCount(userEmail);
    } catch (_) {
      return _localUnreadCount(userEmail);
    }
  }

  int _localUnreadCount(String userEmail) {
    final box = DatabaseService.notificationRecords;
    return box.values
        .where((n) => n.userEmail == userEmail && !n.isRead)
        .length;
  }

  void _refreshFromBox(String userEmail) {
    final box = DatabaseService.notificationRecords;
    final results = box.values
        .where((n) => n.userEmail == userEmail)
        .toList()
      ..sort((a, b) => b.createdAt.compareTo(a.createdAt));

    final unread = results.where((n) => !n.isRead).length;

    state = state.copyWith(
      notifications: results,
      unreadCount: unread,
    );
  }
}

final notificationProvider =
    StateNotifierProvider<NotificationNotifier, NotificationState>((ref) {
  server.Client? client;
  try {
    client = ref.watch(serverpodClientProvider);
  } catch (_) {
    // Serverpod not available — run in offline-only mode
  }
  return NotificationNotifier(client);
});