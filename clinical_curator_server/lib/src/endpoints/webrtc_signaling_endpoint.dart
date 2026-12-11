import 'dart:async';

import 'package:serverpod/serverpod.dart';

import '../errors/app_exceptions.dart';
import '../utils/auth_guard.dart';

/// Minimal in-memory WebRTC signaling relay.
///
/// Three message types are relayed between peers sharing a `roomId`:
///   - 'offer'       : SDP offer
///   - 'answer'      : SDP answer
///   - 'ice'         : ICE candidate
///
/// Clients `subscribe(roomId)` to receive a stream of messages, and call
/// `send(roomId, type, payload)` to broadcast. Peer identity is the session
/// id. All methods require an authenticated session (anonymous eavesdropping
/// on consultation signaling is no longer possible).
///
/// Basic DoS mitigation: rooms are capped at [_maxListenersPerRoom] and
/// payloads at [_maxPayloadBytes].
///
/// NOTE(webrtc): this is still a skeleton — for production we'd persist
/// messages to Postgres with TTL, enforce per-room peer allow-lists (only
/// the consultation's patient + practitioner), and add TURN credentials.
class WebrtcSignalingEndpoint extends Endpoint {
  static const _maxListenersPerRoom = 8;
  static const _maxPayloadBytes = 64 * 1024;

  // roomId → list of active listener sinks.
  static final Map<String, List<_Listener>> _rooms = {};

  /// Stream of signaling messages for a room. Sends are broadcast to all
  /// other listeners in the same room (not back to the sender).
  Stream<Map<String, dynamic>> subscribe(Session session, String roomId) async* {
    AuthGuard.requireAuthenticated(session);

    final listeners = _rooms.putIfAbsent(roomId, () => []);
    if (listeners.length >= _maxListenersPerRoom) {
      throw ValidationException('Room is full.');
    }

    final listener = _Listener('${session.sessionId}');
    listeners.add(listener);
    try {
      await for (final msg in listener.controller.stream) {
        yield msg;
      }
    } finally {
      _rooms[roomId]?.remove(listener);
      if (_rooms[roomId]?.isEmpty ?? false) _rooms.remove(roomId);
      await listener.controller.close();
    }
  }

  /// Broadcast a signaling message to peers in [roomId] (excluding sender).
  Future<void> send(
    Session session,
    String roomId,
    String type,
    String payload,
  ) async {
    AuthGuard.requireAuthenticated(session);
    if (payload.length > _maxPayloadBytes) {
      throw ValidationException('Signaling payload too large.');
    }
    final msg = <String, dynamic>{
      'type': type,
      'payload': payload,
      'from': '${session.sessionId}',
      'ts': DateTime.now().toIso8601String(),
    };
    final listeners = _rooms[roomId] ?? const <_Listener>[];
    for (final l in listeners) {
      if (l.sessionId == '${session.sessionId}') continue;
      if (!l.controller.isClosed) l.controller.add(msg);
    }
  }
}

class _Listener {
  final String sessionId;
  final controller = StreamController<Map<String, dynamic>>.broadcast();
  _Listener(this.sessionId);
}