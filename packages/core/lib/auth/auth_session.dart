import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:serverpod_auth_core_client/serverpod_auth_core_client.dart';

/// Secure-storage backed [KeyValueStorage] used to persist the Serverpod
/// auth session (JWT access token + refresh token) between app launches.
class SecureKeyValueStorage implements KeyValueStorage {
  SecureKeyValueStorage({FlutterSecureStorage? storage})
      : _storage = storage ?? const FlutterSecureStorage();

  final FlutterSecureStorage _storage;

  @override
  Future<String?> get(String key) => _storage.read(key: key);

  @override
  Future<void> set(String key, String? value) {
    if (value == null) return _storage.delete(key: key);
    return _storage.write(key: key, value: value);
  }
}

// The generated `Client` exposes an `auth` endpoint getter, which shadows
// the `client.auth` extension getter from serverpod_auth_core_client.
// Track the manager per client instead of relying on the extension.
final _sessionManagers = Expando<ClientAuthSessionManager>('authSession');

/// Wires JWT session management onto a generated Serverpod client.
///
/// After this call:
/// - `emailIdp.login` results can be persisted with
///   [ClientAuthSessionManager.updateSignedInUser];
/// - every outgoing RPC automatically carries the access token, and the
///   token is refreshed via the `jwtRefresh` endpoint when it expires;
/// - the session survives app restarts (tokens live in
///   flutter_secure_storage, never in plaintext prefs or Hive).
///
/// Call once per client, before any authenticated request. Retrieve the
/// manager afterwards with [authSessionOf].
ClientAuthSessionManager applyAuthSession(ServerpodClientShared client) {
  final manager = ClientAuthSessionManager(
    storage: KeyValueClientAuthSuccessStorage(
      keyValueStorage: SecureKeyValueStorage(),
    ),
  );
  client.authSessionManager = manager;
  _sessionManagers[client] = manager;
  return manager;
}

/// The [ClientAuthSessionManager] wired onto [client] by [applyAuthSession],
/// or null if the client was never wired.
ClientAuthSessionManager? authSessionOf(ServerpodClientShared client) {
  return _sessionManagers[client];
}