import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:shadcn_flutter/shadcn_flutter.dart';

import 'package:cc_core/utils/validators.dart';

import '../../../domain/providers/auth_provider.dart';
import '../../../domain/providers/serverpod_provider.dart';
import '../../../domain/services/audit_logger.dart';

/// Change-password dialog.
///
/// Calls `auth.changePassword(userId, current, new)` on the Serverpod
/// client. The server verifies the current password (bcrypt), updates the
/// hash, syncs the email-idp credential and REVOKES ALL TOKENS — so on
/// success the caller must sign the user out and force a fresh login.
/// Pops with `true` when the password was changed, `null` otherwise.
class ChangePasswordDialog extends ConsumerStatefulWidget {
  const ChangePasswordDialog({super.key});

  static Future<bool?> show(BuildContext context) {
    return showDialog<bool>(
      context: context,
      builder: (_) => const ChangePasswordDialog(),
    );
  }

  @override
  ConsumerState<ChangePasswordDialog> createState() => _ChangePasswordDialogState();
}

class _ChangePasswordDialogState extends ConsumerState<ChangePasswordDialog> {
  final _currentController = TextEditingController();
  final _newController = TextEditingController();
  final _confirmController = TextEditingController();

  String? _error;
  bool _submitting = false;

  @override
  void dispose() {
    _currentController.dispose();
    _newController.dispose();
    _confirmController.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    if (_submitting) return;

    final current = _currentController.text;
    final next = _newController.text;
    final confirm = _confirmController.text;

    // Client-side mirror of the server rules (validators.dart: required,
    // min 8, max 128) plus the app-wide "at least 1 number" convention
    // used by signup — fail fast before hitting the endpoint.
    if (current.isEmpty) {
      setState(() => _error = 'Enter your current password.');
      return;
    }
    if (next.isEmpty || next.length < 8) {
      setState(() => _error = 'New password must be at least 8 characters.');
      return;
    }
    if (next.length > 128) {
      setState(() => _error = 'New password is too long.');
      return;
    }
    final strengthError = Validators.validatePassword(next);
    if (strengthError != null) {
      setState(() => _error = strengthError);
      return;
    }
    if (next != confirm) {
      setState(() => _error = 'New password and confirmation do not match.');
      return;
    }

    final user = ref.read(authProvider).user;
    final userId = int.tryParse(user?.id ?? '');
    if (userId == null) {
      setState(() => _error = 'Your account is not linked to a server identity.');
      return;
    }

    setState(() {
      _submitting = true;
      _error = null;
    });

    try {
      final client = ref.read(serverpodClientProvider);
      // Returns false when the current password is wrong (the server does
      // not throw in that case); throws on validation/network errors.
      final ok = await client.auth.changePassword(userId, current, next);
      if (!ok) {
        if (!mounted) return;
        setState(() {
          _submitting = false;
          _error = 'Current password is incorrect.';
        });
        return;
      }

      await AuditLogger.log(
        type: 'user-auth',
        action: 'U',
        agentRef: 'User/${user!.email}',
        agentName: user.displayName,
        entityRef: 'User/${user.id}',
        entityType: 'UserAccount',
        detail: 'password-changed',
      );

      if (!mounted) return;
      // The server revoked all tokens — the caller signs out and routes
      // to login. Popping with true signals the change happened.
      Navigator.of(context).pop(true);
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _submitting = false;
        _error = 'Could not change password: $e';
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final colors = Theme.of(context).colorScheme;

    return AlertDialog(
      title: const Text('Change password'),
      content: SizedBox(
        width: 360,
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              'You will be signed out on this device and all other devices after changing your password.',
              style: TextStyle(fontSize: 12, color: colors.mutedForeground),
            ),
            const SizedBox(height: 16),
            TextField(
              controller: _currentController,
              obscureText: true,
              placeholder: const Text('Current password'),
              enabled: !_submitting,
              features: const [
                InputFeature.passwordToggle(mode: PasswordPeekMode.toggle),
              ],
            ),
            const SizedBox(height: 12),
            TextField(
              controller: _newController,
              obscureText: true,
              placeholder: const Text('New password (min 8 characters, 1 number)'),
              enabled: !_submitting,
              features: const [
                InputFeature.passwordToggle(mode: PasswordPeekMode.toggle),
              ],
            ),
            const SizedBox(height: 12),
            TextField(
              controller: _confirmController,
              obscureText: true,
              placeholder: const Text('Confirm new password'),
              enabled: !_submitting,
              features: const [
                InputFeature.passwordToggle(mode: PasswordPeekMode.toggle),
              ],
            ),
            if (_error != null) ...[
              const SizedBox(height: 12),
              Text(
                _error!,
                style: TextStyle(fontSize: 12, color: colors.destructive),
              ),
            ],
          ],
        ),
      ),
      actions: [
        OutlineButton(
          onPressed: _submitting ? null : () => Navigator.of(context).pop(),
          child: const Text('Cancel'),
        ),
        PrimaryButton(
          onPressed: _submitting ? null : _submit,
          child: Text(_submitting ? 'Changing…' : 'Change password'),
        ),
      ],
    );
  }
}