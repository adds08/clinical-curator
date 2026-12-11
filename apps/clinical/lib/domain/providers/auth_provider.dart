import 'package:clinical_curator_client/clinical_curator_client.dart' as api;
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:serverpod_auth_core_client/serverpod_auth_core_client.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'package:cc_core/auth/auth_session.dart';
import 'package:cc_core/auth/token_service.dart';
import 'package:cc_data/database/isar_service.dart';
import 'package:cc_fhir_models/collections/user_account_collection.dart';
import 'package:cc_fhir_models/models/app_user.dart';
import 'package:cc_fhir_models/models/user_role.dart';
import '../services/audit_logger.dart';
import 'serverpod_provider.dart';

class _AuthKeys {
  static const isLoggedIn = 'is_logged_in';
  static const userEmail = 'user_email';
  static const authMode = 'auth_mode'; // 'local' or 'server'
}

enum AuthMode { local, server }

class AuthState {
  final bool isAuthenticated;
  final bool isLoading;
  final AppUser? user;
  final String? errorMessage;
  final AuthMode authMode;

  const AuthState({
    this.isAuthenticated = false,
    this.isLoading = false,
    this.user,
    this.errorMessage,
    this.authMode = AuthMode.local,
  });

  AuthState copyWith({
    bool? isAuthenticated,
    bool? isLoading,
    AppUser? user,
    String? errorMessage,
    AuthMode? authMode,
    bool clearUser = false,
    bool clearError = false,
  }) {
    return AuthState(
      isAuthenticated: isAuthenticated ?? this.isAuthenticated,
      isLoading: isLoading ?? this.isLoading,
      user: clearUser ? null : (user ?? this.user),
      errorMessage: clearError ? null : (errorMessage ?? this.errorMessage),
      authMode: authMode ?? this.authMode,
    );
  }
}

/// Authentication against the Serverpod backend.
///
/// Flow: `auth.login` verifies the app credentials (and lazily provisions
/// the email-idp account server-side), then `emailIdp.login` issues the JWT
/// session that [applyAuthSession] persists in secure storage and attaches
/// to every subsequent RPC. The server enforces that session on all PHI
/// and admin endpoints.
///
/// Credentials are NEVER cached locally. Offline relaunches restore the
/// JWT session from secure storage and read cached (credential-free)
/// profiles from Hive; signing in always requires a reachable server.
class AuthNotifier extends StateNotifier<AuthState> {
  final TokenService _tokenService;
  final api.Client? _serverpodClient;

  AuthNotifier({TokenService? tokenService, api.Client? serverpodClient})
      : _tokenService = tokenService ?? TokenService(),
        _serverpodClient = serverpodClient,
        super(const AuthState());

  /// The JWT session manager wired onto the client by `applyAuthSession`.
  ClientAuthSessionManager? get _session {
    final client = _serverpodClient;
    if (client == null) return null;
    return authSessionOf(client);
  }

  /// Login. The server is the single source of truth; there is no local
  /// password fallback. The `isOnline` flag is ignored; kept for API
  /// compatibility.
  Future<void> login(String email, String password,
      {bool isOnline = true}) async {
    state = state.copyWith(isLoading: true, clearError: true);

    final client = _serverpodClient;
    if (client == null) {
      state = state.copyWith(
        isLoading: false,
        errorMessage: 'Cannot sign in: server client not available.',
      );
      return;
    }

    final normalized = email.trim().toLowerCase();
    try {
      final account = await client.auth.login(normalized, password);
      if (account == null) {
        await AuditLogger.loginFailure(
            email: normalized, reason: 'invalid credentials');
        state = state.copyWith(
          isLoading: false,
          errorMessage: 'Invalid email or password.',
        );
        return;
      }

      if (account.accountType == 'admin') {
        // Admin accounts belong to apps/admin. Authenticating one here would
        // make the clinical router redirect an authenticated admin back to
        // /login (auth-route loop), so reject it explicitly instead.
        state = state.copyWith(
          isLoading: false,
          errorMessage: 'Admin accounts must sign in at the admin console.',
        );
        return;
      }

      final sessionOk = await _establishIdpSession(client, normalized, password);
      if (!sessionOk) {
        await AuditLogger.loginFailure(
            email: normalized, reason: 'idp session establishment failed');
        state = state.copyWith(
          isLoading: false,
          errorMessage: 'Sign-in could not be completed. Please try again.',
        );
        return;
      }

      await _cacheServerAccount(account);
      final appUser = _mapServerAccountToUser(account);

      final prefs = await SharedPreferences.getInstance();
      await prefs.setBool(_AuthKeys.isLoggedIn, true);
      await prefs.setString(_AuthKeys.userEmail, account.email);
      await prefs.setString(_AuthKeys.authMode, AuthMode.server.name);

      state = AuthState(
        isAuthenticated: true,
        isLoading: false,
        user: appUser,
        authMode: AuthMode.server,
      );
      await AuditLogger.loginSuccess(
          email: normalized, role: appUser.practitionerType);
    } catch (e) {
      await AuditLogger.loginFailure(email: normalized, reason: e.toString());
      state = state.copyWith(
        isLoading: false,
        errorMessage:
            'Unable to reach the server. Please check your connection.',
      );
    }
  }

  /// Signup. Always writes to Serverpod — the backend is the source of
  /// truth for user identity. Without a server-side row, the admin app
  /// cannot see this user in the verification queue. If the server is
  /// unreachable we surface the error rather than silently creating a
  /// local-only ghost account. The `isOnline` flag is ignored; kept for
  /// API compatibility.
  Future<void> signup(
    String email,
    String password,
    String displayName, {
    bool isOnline = true,
  }) async {
    state = state.copyWith(isLoading: true, clearError: true);

    final client = _serverpodClient;
    if (client == null) {
      state = state.copyWith(
        isLoading: false,
        errorMessage: 'Cannot sign up: server client not available.',
      );
      return;
    }

    final normalized = email.trim().toLowerCase();
    try {
      final serverAccount = await client.auth.signup(
        normalized,
        password,
        displayName,
      );

      final sessionOk = await _establishIdpSession(client, normalized, password);
      if (!sessionOk) {
        state = state.copyWith(
          isLoading: false,
          errorMessage:
              'Account created, but sign-in failed. Please log in.',
        );
        return;
      }

      await _cacheServerAccount(serverAccount);
      final appUser = _mapServerAccountToUser(serverAccount);

      final prefs = await SharedPreferences.getInstance();
      await prefs.setBool(_AuthKeys.isLoggedIn, true);
      await prefs.setString(_AuthKeys.userEmail, serverAccount.email);
      await prefs.setString(_AuthKeys.authMode, AuthMode.server.name);

      state = AuthState(
        isAuthenticated: true,
        isLoading: false,
        user: appUser,
        authMode: AuthMode.server,
      );
    } catch (e) {
      state = state.copyWith(
        isLoading: false,
        errorMessage: 'Signup failed: ${e.toString()}',
      );
    }
  }

  /// Submit a practitioner registration to the server. The server binds
  /// the registration to the authenticated session; this call only supplies
  /// the practitioner details. Returns true on success, false with
  /// `errorMessage` populated on failure.
  Future<bool> submitPractitionerRegistration({
    required String practitionerType,
    required String licenseNumber,
    required String specialization,
  }) async {
    final current = state.user;
    if (current == null) {
      state = state.copyWith(errorMessage: 'Not logged in.');
      return false;
    }
    final client = _serverpodClient;
    if (client == null) {
      state = state.copyWith(
          errorMessage: 'Server unavailable — cannot submit registration.');
      return false;
    }
    try {
      final serverAccount = await client.auth.getByEmail(current.email);
      if (serverAccount == null || serverAccount.id == null) {
        state = state.copyWith(
          errorMessage:
              'Your account is not on the server yet. Please sign out and sign up again while online.',
        );
        return false;
      }
      final updated = await client.auth.registerPractitioner(
        serverAccount.id!,
        practitionerType,
        licenseNumber,
        specialization,
      );
      await _cacheServerAccount(updated);
      state = state.copyWith(user: _mapServerAccountToUser(updated));
      return true;
    } catch (e) {
      state = state.copyWith(
          errorMessage: 'Registration failed: ${e.toString()}');
      return false;
    }
  }

  Future<void> logout() async {
    final session = _session;
    if (session != null) {
      try {
        await session.signOutDevice();
      } catch (_) {
        // Server unreachable — the local sign-out still proceeds.
      }
    }
    final prefs = await SharedPreferences.getInstance();
    await _clearSessionPrefs(prefs);
    // Legacy keys from pre-session-manager versions.
    await _tokenService.clearTokens();
    state = const AuthState();
  }

  /// Re-hydrate the session at startup: restore the JWT from secure
  /// storage, validate it against the server (best effort), and refresh the
  /// profile from `auth.getByEmail`. Falls back to the cached Hive profile
  /// when the server is unreachable but a valid local session exists.
  Future<void> checkAuthStatus() async {
    state = state.copyWith(isLoading: true);

    try {
      await _scrubLocalCredentialCache();

      final prefs = await SharedPreferences.getInstance();
      final savedEmail = prefs.getString(_AuthKeys.userEmail);
      final client = _serverpodClient;
      final session = _session;
      if (savedEmail == null || client == null || session == null) {
        state = const AuthState();
        return;
      }

      await session.restore();

      if (session.isAuthenticated) {
        // Best-effort validation: an explicitly rejected session is signed
        // out locally by the manager; network errors keep the local session
        // so the app stays usable offline.
        try {
          await session.validateAuthentication(
            timeout: const Duration(seconds: 5),
          );
        } catch (_) {}

        if (!session.isAuthenticated) {
          await _clearSessionPrefs(prefs);
          state = const AuthState();
          return;
        }

        try {
          final account = await client.auth.getByEmail(savedEmail);
          if (account == null || account.accountType == 'admin') {
            try {
              await session.signOutDevice();
            } catch (_) {}
            await _clearSessionPrefs(prefs);
            state = const AuthState();
            return;
          }
          await _cacheServerAccount(account);
          state = AuthState(
            isAuthenticated: true,
            isLoading: false,
            user: _mapServerAccountToUser(account),
            authMode: AuthMode.server,
          );
          return;
        } catch (_) {
          // Offline: fall back to the cached (credential-free) Hive row.
          final cached = _findCachedAccount(savedEmail);
          if (cached != null && cached.accountType != 'admin') {
            state = AuthState(
              isAuthenticated: true,
              isLoading: false,
              user: _mapAccountToUser(cached),
              authMode: AuthMode.server,
            );
            return;
          }
        }
      }

      // No valid session — signed out. Offline password login was removed;
      // credentials are never stored locally.
      await _clearSessionPrefs(prefs);
      state = const AuthState();
    } catch (_) {
      state = const AuthState();
    }
  }

  /// Exchanges the (already verified) credentials for a JWT session via the
  /// email identity provider and persists it. Returns false on failure.
  Future<bool> _establishIdpSession(
    api.Client client,
    String email,
    String password,
  ) async {
    final session = authSessionOf(client);
    if (session == null) return false;
    try {
      final authSuccess =
          await client.emailIdp.login(email: email, password: password);
      await session.updateSignedInUser(authSuccess);
      return true;
    } catch (_) {
      return false;
    }
  }

  /// Cache the server profile in local Hive for offline display. Never
  /// stores credentials — the legacy `passwordHash` field is kept empty.
  Future<void> _cacheServerAccount(api.UserAccount serverAccount) async {
    final box = DatabaseService.userAccounts;
    final normalizedEmail = serverAccount.email.trim().toLowerCase();

    UserAccount? existing;
    for (final a in box.values) {
      if (a.email == normalizedEmail) {
        existing = a;
        break;
      }
    }

    if (existing != null) {
      existing
        ..displayName = serverAccount.displayName
        ..isPractitioner = serverAccount.isPractitioner
        ..isVerified = serverAccount.isVerified
        ..practitionerType = serverAccount.practitionerType
        ..accountType = serverAccount.accountType
        ..fhirPatientId = serverAccount.fhirPatientId
        ..fhirPractitionerId = serverAccount.fhirPractitionerId
        ..healthId = serverAccount.healthId
        ..passwordHash = '';
      await existing.save();
    } else {
      final local = UserAccount()
        ..email = normalizedEmail
        ..passwordHash = ''
        ..displayName = serverAccount.displayName
        ..isPractitioner = serverAccount.isPractitioner
        ..isVerified = serverAccount.isVerified
        ..practitionerType = serverAccount.practitionerType
        ..accountType = serverAccount.accountType
        ..fhirPatientId = serverAccount.fhirPatientId
        ..fhirPractitionerId = serverAccount.fhirPractitionerId
        ..healthId = serverAccount.healthId
        ..createdAt = DateTime.now();
      await box.add(local);
    }
  }

  /// One-time cleanup: older app versions cached the plaintext password in
  /// the local Hive `passwordHash` field. Credentials are never stored
  /// locally anymore — blank any legacy values on startup.
  Future<void> _scrubLocalCredentialCache() async {
    final box = DatabaseService.userAccounts;
    for (final key in box.keys.toList()) {
      final account = box.get(key);
      if (account != null && account.passwordHash.isNotEmpty) {
        account.passwordHash = '';
        await account.save();
      }
    }
  }

  UserAccount? _findCachedAccount(String email) {
    final normalized = email.trim().toLowerCase();
    for (final a in DatabaseService.userAccounts.values) {
      if (a.email == normalized) return a;
    }
    return null;
  }

  Future<void> _clearSessionPrefs(SharedPreferences prefs) async {
    await prefs.remove(_AuthKeys.isLoggedIn);
    await prefs.remove(_AuthKeys.userEmail);
    await prefs.remove(_AuthKeys.authMode);
  }

  AppUser _mapAccountToUser(UserAccount account) {
    UserRole role;
    if (account.accountType == 'admin') {
      role = UserRole.admin;
    } else if (account.isPractitioner) {
      // Doctor vs nurse distinction lives on practitionerType (FHIR
      // PractitionerRole.code) — UserRole only carries shell-level identity.
      role = UserRole.clinician;
    } else {
      role = UserRole.patient;
    }

    return AppUser(
      id: account.key.toString(),
      email: account.email,
      displayName: account.displayName,
      fhirPatientId: account.fhirPatientId,
      fhirPractitionerId: account.fhirPractitionerId,
      isPractitioner: account.isPractitioner,
      isVerified: account.isVerified,
      practitionerType: account.practitionerType,
      activeRole: role,
      avatarUrl: account.avatarUrl,
      healthId: account.healthId,
    );
  }

  AppUser _mapServerAccountToUser(api.UserAccount account) {
    UserRole role;
    if (account.accountType == 'admin') {
      role = UserRole.admin;
    } else if (account.isPractitioner) {
      role = UserRole.clinician;
    } else {
      role = UserRole.patient;
    }

    return AppUser(
      id: account.id.toString(),
      email: account.email,
      displayName: account.displayName,
      fhirPatientId: account.fhirPatientId,
      fhirPractitionerId: account.fhirPractitionerId,
      isPractitioner: account.isPractitioner,
      isVerified: account.isVerified,
      practitionerType: account.practitionerType,
      activeRole: role,
      healthId: account.healthId,
    );
  }
}

final authProvider = StateNotifierProvider<AuthNotifier, AuthState>((ref) {
  final client = ref.watch(serverpodClientProvider);
  return AuthNotifier(serverpodClient: client);
});