import 'package:bcrypt/bcrypt.dart';
import 'package:serverpod/serverpod.dart';
import 'package:serverpod_auth_idp_server/core.dart';
import 'package:serverpod_auth_idp_server/providers/email.dart';

import '../errors/app_exceptions.dart';
import '../generated/protocol.dart';
import '../utils/auth_guard.dart';
import '../utils/server_audit.dart';
import '../utils/validators.dart';

/// App-account authentication and profile management.
///
/// Credential checking happens against this app's `user_accounts` table
/// (bcrypt). On first successful login/signup the account is lazily
/// provisioned into the email identity provider so the client can then call
/// `emailIdp.login` to obtain a real JWT session ([IdpProvisioning]).
/// Every mutating method binds identity to the authenticated session —
/// client-supplied user ids are never trusted.
class AuthEndpoint extends Endpoint {
  /// Login with email and password. Returns the UserAccount on success.
  ///
  /// Does NOT issue the session token itself: on success the client calls
  /// `emailIdp.login(email, password)` to obtain the JWT + refresh token.
  /// This method verifies app credentials, upgrades legacy plaintext hashes
  /// to bcrypt, and ensures the idp account exists so that login can succeed.
  Future<UserAccount?> login(
    Session session,
    String email,
    String password,
  ) async {
    final normalizedEmail = email.trim().toLowerCase();
    final accounts = await UserAccount.db.find(
      session,
      where: (t) => t.email.equals(normalizedEmail),
    );

    if (accounts.isEmpty) return null;

    final account = accounts.first;

    // Support both bcrypt hashed and legacy plaintext passwords.
    final storedHash = account.passwordHash;
    if (storedHash == null) return null;
    bool passwordValid;
    if (storedHash.startsWith('\$2')) {
      // bcrypt hash
      passwordValid = BCrypt.checkpw(password, storedHash);
    } else {
      // Legacy plaintext — validate and upgrade to bcrypt
      passwordValid = storedHash == password;
      if (passwordValid) {
        final hashed = BCrypt.hashpw(password, BCrypt.gensalt());
        final updated = account.copyWith(
          passwordHash: hashed,
          updatedAt: DateTime.now(),
        );
        await UserAccount.db.updateRow(session, updated);
      }
    }

    if (!passwordValid) return null;

    // Lazily provision idp credentials so `emailIdp.login` can issue a
    // token for pre-migration accounts (seeds, legacy signups).
    await IdpProvisioning.ensureAccount(
      session,
      email: normalizedEmail,
      password: password,
    );

    return account;
  }

  /// Register a new patient account with bcrypt-hashed password.
  ///
  /// Also provisions the email-idp account so the client can immediately
  /// sign in through `emailIdp.login` and receive a JWT session.
  Future<UserAccount> signup(
    Session session,
    String email,
    String password,
    String displayName,
  ) async {
    Validators.validateEmail(email);
    Validators.validatePassword(password);
    Validators.validateStringLength(displayName, 'Display name');

    final normalizedEmail = email.trim().toLowerCase();

    // Check for existing account
    final existing = await UserAccount.db.find(
      session,
      where: (t) => t.email.equals(normalizedEmail),
    );
    if (existing.isNotEmpty) {
      throw ConflictException('An account with that email already exists.');
    }

    final hashedPassword = BCrypt.hashpw(password, BCrypt.gensalt());

    final account = UserAccount(
      email: normalizedEmail,
      passwordHash: hashedPassword,
      displayName: displayName.trim(),
      isPractitioner: false,
      isVerified: false,
      accountType: 'patient',
      createdAt: DateTime.now(),
    );

    final created = await UserAccount.db.insertRow(session, account);

    await IdpProvisioning.ensureAccount(
      session,
      email: normalizedEmail,
      password: password,
    );

    return created;
  }

  /// Register as a practitioner (doctor/nurse). Creates a pending verification.
  ///
  /// Identity is bound to the authenticated session: [userAccountId] must
  /// match the caller's own account id (the parameter is kept for protocol
  /// compatibility but is never trusted on its own).
  ///
  /// NOTE: `licenseNumber`/`specialization` are still not persisted — the
  /// UserAccount model has no fields for them yet. Adding credential
  /// evidence requires a protocol change + migration (tracked follow-up).
  Future<UserAccount> registerPractitioner(
    Session session,
    int userAccountId,
    String practitionerType,
    String licenseNumber,
    String specialization,
  ) async {
    final caller = await AuthGuard.requireUser(session);

    if (userAccountId != caller.id) {
      throw UnauthorizedException(
        'You can only register your own account as a practitioner.',
      );
    }
    if (caller.isPractitioner) {
      throw ConflictException('This account is already registered.');
    }

    final updated = caller.copyWith(
      isPractitioner: true,
      isVerified: false,
      practitionerType: practitionerType,
      updatedAt: DateTime.now(),
    );

    final saved = await UserAccount.db.updateRow(session, updated);

    await ServerAudit.record(
      session,
      type: 'user-auth',
      action: 'C',
      agent: caller,
      entityRef: saved.id?.toString(),
      entityType: 'UserAccount',
      detail: 'practitioner-registration-submitted type=$practitionerType',
    );

    return saved;
  }

  /// Get user account by email. Restricted to the caller's own account;
  /// admins may look up any account.
  Future<UserAccount?> getByEmail(Session session, String email) async {
    final caller = await AuthGuard.requireUser(session);
    final normalized = email.trim().toLowerCase();

    final isSelf = caller.email == normalized;
    final isAdmin = caller.accountType == 'admin';
    if (!isSelf && !isAdmin) {
      throw UnauthorizedException('You can only look up your own account.');
    }

    final accounts = await UserAccount.db.find(
      session,
      where: (t) => t.email.equals(normalized),
    );
    return accounts.isEmpty ? null : accounts.first;
  }

  /// Get user account by ID. Restricted to the caller's own account;
  /// admins may look up any account.
  Future<UserAccount?> getById(Session session, int id) async {
    final caller = await AuthGuard.requireUser(session);
    if (id != caller.id && caller.accountType != 'admin') {
      throw UnauthorizedException('You can only look up your own account.');
    }
    return await UserAccount.db.findById(session, id);
  }

  /// Update user-editable profile fields only.
  ///
  /// The client-supplied row is treated as a patch for a fixed allowlist
  /// applied to the CALLER's own row; privilege fields (`accountType`,
  /// `isVerified`, `isPractitioner`, `passwordHash`, FHIR ids) can never be
  /// mass-assigned here, and other users' rows can never be targeted.
  Future<UserAccount> updateProfile(
    Session session,
    UserAccount account,
  ) async {
    final caller = await AuthGuard.requireUser(session);

    if (account.id != null && account.id != caller.id) {
      throw UnauthorizedException('You can only update your own profile.');
    }

    final updated = caller.copyWith(
      displayName: account.displayName.trim(),
      avatarUrl: account.avatarUrl,
      healthId: account.healthId,
      updatedAt: DateTime.now(),
    );
    return await UserAccount.db.updateRow(session, updated);
  }

  /// Change password for the authenticated user — hashes with bcrypt.
  ///
  /// Keeps the email-idp credential in sync and revokes all existing tokens
  /// for the user, forcing re-authentication on other devices/sessions.
  Future<bool> changePassword(
    Session session,
    int userId,
    String currentPassword,
    String newPassword,
  ) async {
    final caller = await AuthGuard.requireUser(session);

    if (userId != caller.id) {
      throw UnauthorizedException('You can only change your own password.');
    }
    Validators.validatePassword(newPassword);

    // Verify current password
    final storedHash = caller.passwordHash;
    bool currentValid;
    if (storedHash == null) {
      currentValid = false;
    } else if (storedHash.startsWith('\$2')) {
      currentValid = BCrypt.checkpw(currentPassword, storedHash);
    } else {
      currentValid = storedHash == currentPassword;
    }

    if (!currentValid) {
      await ServerAudit.record(
        session,
        type: 'user-auth',
        action: 'U',
        agent: caller,
        outcome: 'failure',
        detail: 'password-change-rejected',
      );
      return false;
    }

    final newHash = BCrypt.hashpw(newPassword, BCrypt.gensalt());
    final updated = caller.copyWith(
      passwordHash: newHash,
      updatedAt: DateTime.now(),
    );
    await UserAccount.db.updateRow(session, updated);

    // Keep the idp credential in sync and invalidate existing sessions.
    try {
      final idp = AuthServices.instance.emailIdp;
      await idp.admin.setPassword(
        session,
        email: caller.email,
        password: newPassword,
      );
      await AuthServices.instance.tokenManager.revokeAllTokens(
        session,
        authUserId: AuthGuard.authUserIdOf(session),
        method: 'email',
      );
    } catch (e) {
      session.log(
        'changePassword: idp sync/revoke failed for ${caller.email}: $e',
        level: LogLevel.warning,
      );
    }

    await ServerAudit.record(
      session,
      type: 'user-auth',
      action: 'U',
      agent: caller,
      detail: 'password-changed',
    );
    return true;
  }
}