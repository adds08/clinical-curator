import 'package:serverpod/serverpod.dart';
import 'package:serverpod_auth_idp_server/core.dart';
import 'package:serverpod_auth_idp_server/providers/email.dart';

import '../errors/app_exceptions.dart';
import '../generated/protocol.dart';

/// Session-based authentication guards and app-user resolution.
///
/// Every endpoint that touches PHI, user accounts, or admin functions must
/// call one of the guards below before doing any work. Guards fail closed:
/// anonymous calls are rejected, and an authenticated session that cannot be
/// mapped to an app [UserAccount] is rejected as well.
///
/// Identity model: clients authenticate through the email identity provider
/// (`emailIdp.login` issues a JWT whose subject is the auth-user id). The
/// app's own `user_accounts` table remains the profile/role store and is
/// linked to the idp account by email. [requireUser] resolves that link:
/// JWT subject -> `EmailAccount` -> `UserAccount`.
class AuthGuard {
  const AuthGuard._();

  /// Rejects the call unless it carries a valid authentication token.
  ///
  /// Cheap check (no database access) for endpoints that only need to know
  /// "is this a signed-in user".
  static void requireAuthenticated(Session session) {
    if (session.authenticated == null) {
      throw UnauthorizedException('Authentication required.');
    }
  }

  /// Resolves the [UserAccount] behind the authenticated session.
  ///
  /// The resolution is cached on the session for the remainder of the call.
  /// Throws [UnauthorizedException] when the session is anonymous, when the
  /// token subject is malformed, or when no app account matches the
  /// session's email identity.
  static Future<UserAccount> requireUser(Session session) async {
    final cached = session.userObject;
    if (cached is UserAccount) return cached;

    requireAuthenticated(session);

    final identifier = session.authenticated!.userIdentifier;
    final UuidValue authUserId;
    try {
      authUserId = UuidValue.fromString(identifier);
    } on FormatException {
      throw UnauthorizedException('Malformed authentication token.');
    }

    final emailAccounts = await EmailAccount.db.find(
      session,
      where: (t) => t.authUserId.equals(authUserId),
      limit: 1,
    );
    if (emailAccounts.isEmpty) {
      throw UnauthorizedException(
        'Session is not linked to an app account.',
      );
    }

    final accounts = await UserAccount.db.find(
      session,
      where: (t) => t.email.equals(emailAccounts.first.email),
      limit: 1,
    );
    if (accounts.isEmpty) {
      throw UnauthorizedException('App account not found for session.');
    }

    final user = accounts.first;
    session.userObject = user;
    return user;
  }

  /// Resolves the caller and requires `accountType == 'admin'`.
  static Future<UserAccount> requireAdmin(Session session) async {
    final user = await requireUser(session);
    if (user.accountType != 'admin') {
      throw UnauthorizedException('Admin access required.');
    }
    return user;
  }

  /// The auth-user id (JWT subject) of the current session.
  ///
  /// Must only be called after [requireUser] (or [requireAuthenticated])
  /// succeeded. Useful for token lifecycle calls such as revocation.
  static UuidValue authUserIdOf(Session session) {
    final identifier = session.authenticated?.userIdentifier;
    if (identifier == null) {
      throw UnauthorizedException('Authentication required.');
    }
    try {
      return UuidValue.fromString(identifier);
    } on FormatException {
      throw UnauthorizedException('Malformed authentication token.');
    }
  }
}

/// Lazily provisions email-idp credentials for app users.
///
/// App accounts created before the auth migration (seeds, custom
/// `auth.signup`, legacy rows) have no row in the idp's email-account table,
/// so `emailIdp.login` cannot issue tokens for them. [ensureAccount] creates
/// the missing idp user + email account on first successful credential
/// check, using the plaintext password the caller already supplied. The idp
/// hashes the password itself; no password policy is applied here (the app
/// validates policy at signup, and legacy users keep their existing password
/// until they change it).
class IdpProvisioning {
  const IdpProvisioning._();

  static Future<void> ensureAccount(
    Session session, {
    required String email,
    required String password,
  }) async {
    final idp = AuthServices.instance.emailIdp;
    final normalized = email.trim().toLowerCase();

    final existing = await idp.admin.findAccount(session, email: normalized);
    if (existing != null) return;

    final authUser = await AuthServices.instance.authUsers.create(session);
    await idp.admin.createEmailAuthentication(
      session,
      authUserId: authUser.id,
      email: normalized,
      password: password,
    );
  }
}