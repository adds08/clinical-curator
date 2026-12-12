import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import 'package:cc_core/config/app_config.dart';
import 'package:cc_core/constants/app_colors.dart';
import 'package:cc_core/constants/app_radius.dart';
import 'package:cc_core/constants/app_typography.dart';
import 'package:cc_core/router/route_names.dart';
import 'package:cc_core/theme/app_elevation.dart';
import 'package:cc_core/utils/validators.dart';
import 'package:cc_core/widgets/brand/brand_mark.dart';
import 'package:cc_core/widgets/health_ui.dart';
import 'package:cc_core/widgets/motion/fade_slide_in.dart';

import '../../../domain/providers/auth_provider.dart';
import '../../../domain/providers/connectivity_provider.dart';

/// Login screen — the Material 3 pilot (UIUX_PLAN §5.1, §7 Phase 0).
///
/// Stock M3 widgets (Card, FilledButton, OutlinedButton, TextField) render
/// inside `ShadcnApp` on the §3 theme tokens, proving M3/shadcn
/// coexistence before the screen-by-screen migration.
class LoginScreen extends ConsumerStatefulWidget {
  const LoginScreen({super.key});

  @override
  ConsumerState<LoginScreen> createState() => _LoginScreenState();
}

class _LoginScreenState extends ConsumerState<LoginScreen> {
  final _emailController = TextEditingController();
  final _passwordController = TextEditingController();
  String? _emailError;
  String? _passwordError;
  bool _obscurePassword = true;

  @override
  void dispose() {
    _emailController.dispose();
    _passwordController.dispose();
    super.dispose();
  }

  bool _validate() {
    final emailErr = Validators.validateEmail(_emailController.text);
    final passwordErr = Validators.validatePassword(_passwordController.text);
    setState(() {
      _emailError = emailErr;
      _passwordError = passwordErr;
    });
    return emailErr == null && passwordErr == null;
  }

  Future<void> _handleLogin() async {
    if (!_validate()) return;
    final isOnline = ref.read(isOnlineProvider);
    await ref.read(authProvider.notifier).login(
          _emailController.text.trim(),
          _passwordController.text,
          isOnline: isOnline,
        );
    // go_router redirect handles navigation on success.
  }

  void _togglePassword() {
    setState(() => _obscurePassword = !_obscurePassword);
  }

  @override
  Widget build(BuildContext context) {
    final authState = ref.watch(authProvider);

    return Scaffold(
      backgroundColor: Theme.of(context).colorScheme.surface,
      body: LayoutBuilder(
        builder: (context, constraints) {
          final isWide = constraints.maxWidth >= 980;
          if (isWide) {
            return _WideLayout(
              authState: authState,
              emailController: _emailController,
              passwordController: _passwordController,
              emailError: _emailError,
              passwordError: _passwordError,
              obscurePassword: _obscurePassword,
              onTogglePassword: _togglePassword,
              onLogin: _handleLogin,
            );
          }
          return _NarrowLayout(
            authState: authState,
            emailController: _emailController,
            passwordController: _passwordController,
            emailError: _emailError,
            passwordError: _passwordError,
            obscurePassword: _obscurePassword,
            onTogglePassword: _togglePassword,
            onLogin: _handleLogin,
          );
        },
      ),
    );
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Wide (desktop / tablet landscape) — brand panel + form panel
// ─────────────────────────────────────────────────────────────────────────────

class _WideLayout extends StatelessWidget {
  final AuthState authState;
  final TextEditingController emailController;
  final TextEditingController passwordController;
  final String? emailError;
  final String? passwordError;
  final bool obscurePassword;
  final VoidCallback onTogglePassword;
  final Future<void> Function() onLogin;

  const _WideLayout({
    required this.authState,
    required this.emailController,
    required this.passwordController,
    required this.emailError,
    required this.passwordError,
    required this.obscurePassword,
    required this.onTogglePassword,
    required this.onLogin,
  });

  @override
  Widget build(BuildContext context) {
    return SafeArea(
      child: Padding(
        padding: const EdgeInsets.all(24),
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            const Expanded(
              flex: 11,
              child: FadeSlideIn(index: 0, child: _BrandPanel()),
            ),
            const SizedBox(width: 24),
            Expanded(
              flex: 9,
              child: Center(
                child: SingleChildScrollView(
                  child: ConstrainedBox(
                    constraints: const BoxConstraints(maxWidth: 460),
                    child: _LoginCard(
                      authState: authState,
                      emailController: emailController,
                      passwordController: passwordController,
                      emailError: emailError,
                      passwordError: passwordError,
                      obscurePassword: obscurePassword,
                      onTogglePassword: onTogglePassword,
                      onLogin: onLogin,
                    ),
                  ),
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _BrandPanel extends StatelessWidget {
  const _BrandPanel();

  @override
  Widget build(BuildContext context) {
    return Container(
      decoration: BoxDecoration(
        // The one surviving gradient (UIUX_PLAN §3.4).
        gradient: const LinearGradient(
          begin: Alignment.topLeft,
          end: Alignment.bottomRight,
          colors: [AppColors.primary, AppColors.primaryContainer],
        ),
        borderRadius: AppRadius.heroRadius,
        boxShadow: AppElevation.shadowHero,
      ),
      clipBehavior: Clip.antiAlias,
      child: Padding(
        padding: const EdgeInsets.all(36),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                CircleAvatar(
                  radius: 24,
                  backgroundColor: Colors.white.withValues(alpha: 0.16),
                  child: const BrandMark(size: 32, showTile: false),
                ),
                const SizedBox(width: 12),
                const Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text('Clinical Curator',
                        style: TextStyle(
                            color: Colors.white,
                            fontSize: 18,
                            fontWeight: FontWeight.w800,
                            letterSpacing: -0.3)),
                    Text('Nepal Health Companion',
                        style: TextStyle(
                            color: Colors.white,
                            fontSize: 11,
                            fontWeight: FontWeight.w600,
                            letterSpacing: 0.6)),
                  ],
                ),
              ],
            ),
            const Spacer(),
            const Text(
              'Care that\nfollows you.',
              style: TextStyle(
                color: Colors.white,
                fontSize: 46,
                height: 1.02,
                fontWeight: FontWeight.w800,
                letterSpacing: -1.6,
              ),
            ),
            const SizedBox(height: 16),
            Text(
              'One calm place for records, vitals, appointments and the people '
              'who care for you — designed for Nepal, built around your health.',
              style: TextStyle(
                color: Colors.white.withValues(alpha: 0.82),
                fontSize: 14,
                height: 1.55,
                fontWeight: FontWeight.w500,
              ),
            ),
            const SizedBox(height: 28),
            const _FeatureRow(
              icon: Icons.verified_user,
              title: 'Consent-first records',
              subtitle: 'You decide who sees your health story.',
            ),
            const SizedBox(height: 14),
            const _FeatureRow(
              icon: Icons.monitor_heart,
              title: 'Vitals that make sense',
              subtitle: 'Blood pressure, heart rate and trends at a glance.',
            ),
            const SizedBox(height: 14),
            const _FeatureRow(
              icon: Icons.calendar_month,
              title: 'Care without the queue',
              subtitle: 'Book, consult and refill from one place.',
            ),
            const Spacer(),
            Container(
              padding: const EdgeInsets.all(16),
              decoration: BoxDecoration(
                color: Colors.white.withValues(alpha: 0.12),
                borderRadius: BorderRadius.circular(AppRadius.xl),
                border:
                    Border.all(color: Colors.white.withValues(alpha: 0.16)),
              ),
              child: Row(
                children: [
                  const HealthRing(
                    value: 0.86,
                    size: 54,
                    strokeWidth: 6,
                    color: Colors.white,
                    child: Text('86',
                        style: TextStyle(
                            color: Colors.white,
                            fontSize: 14,
                            fontWeight: FontWeight.w800)),
                  ),
                  const SizedBox(width: 14),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        const Text('Health snapshot',
                            style: TextStyle(
                                color: Colors.white,
                                fontSize: 12,
                                fontWeight: FontWeight.w700)),
                        const SizedBox(height: 2),
                        Text(
                          'Your last vitals are in a healthy range. Keep it up.',
                          style: TextStyle(
                              color: Colors.white.withValues(alpha: 0.75),
                              fontSize: 11,
                              height: 1.4),
                        ),
                      ],
                    ),
                  ),
                  const Icon(Icons.auto_awesome,
                      color: Colors.white, size: 20),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _FeatureRow extends StatelessWidget {
  final IconData icon;
  final String title;
  final String subtitle;
  const _FeatureRow({
    required this.icon,
    required this.title,
    required this.subtitle,
  });

  @override
  Widget build(BuildContext context) {
    return Row(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Container(
          width: 38,
          height: 38,
          decoration: BoxDecoration(
            color: Colors.white.withValues(alpha: 0.14),
            borderRadius: BorderRadius.circular(AppRadius.md),
          ),
          child: Icon(icon, color: Colors.white, size: 18),
        ),
        const SizedBox(width: 12),
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(title,
                  style: const TextStyle(
                      color: Colors.white,
                      fontSize: 13,
                      fontWeight: FontWeight.w700)),
              const SizedBox(height: 1),
              Text(subtitle,
                  style: TextStyle(
                      color: Colors.white.withValues(alpha: 0.72),
                      fontSize: 11.5,
                      height: 1.35)),
            ],
          ),
        ),
      ],
    );
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Narrow (mobile) — hero header + form card
// ─────────────────────────────────────────────────────────────────────────────

class _NarrowLayout extends StatelessWidget {
  final AuthState authState;
  final TextEditingController emailController;
  final TextEditingController passwordController;
  final String? emailError;
  final String? passwordError;
  final bool obscurePassword;
  final VoidCallback onTogglePassword;
  final Future<void> Function() onLogin;

  const _NarrowLayout({
    required this.authState,
    required this.emailController,
    required this.passwordController,
    required this.emailError,
    required this.passwordError,
    required this.obscurePassword,
    required this.onTogglePassword,
    required this.onLogin,
  });

  @override
  Widget build(BuildContext context) {
    return SafeArea(
      child: SingleChildScrollView(
        padding: const EdgeInsets.all(16),
        child: Column(
          children: [
            const FadeSlideIn(index: 0, child: _BrandHero()),
            const SizedBox(height: 14),
            _LoginCard(
              authState: authState,
              emailController: emailController,
              passwordController: passwordController,
              emailError: emailError,
              passwordError: passwordError,
              obscurePassword: obscurePassword,
              onTogglePassword: onTogglePassword,
              onLogin: onLogin,
            ),
          ],
        ),
      ),
    );
  }
}

class _BrandHero extends StatelessWidget {
  const _BrandHero();

  @override
  Widget build(BuildContext context) {
    return Container(
      decoration: BoxDecoration(
        // The one surviving gradient (UIUX_PLAN §3.4).
        gradient: const LinearGradient(
          begin: Alignment.topLeft,
          end: Alignment.bottomRight,
          colors: [AppColors.primary, AppColors.primaryContainer],
        ),
        borderRadius: AppRadius.heroRadius,
        boxShadow: AppElevation.shadowHero,
      ),
      clipBehavior: Clip.antiAlias,
      child: Padding(
        padding: const EdgeInsets.all(24),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                CircleAvatar(
                  radius: 21,
                  backgroundColor: Colors.white.withValues(alpha: 0.16),
                  child: const BrandMark(size: 28, showTile: false),
                ),
                const SizedBox(width: 10),
                const Text('Clinical Curator',
                    style: TextStyle(
                        color: Colors.white,
                        fontSize: 16,
                        fontWeight: FontWeight.w800)),
                const Spacer(),
                Container(
                  padding:
                      const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
                  decoration: BoxDecoration(
                    color: Colors.white.withValues(alpha: 0.14),
                    borderRadius: BorderRadius.circular(999),
                  ),
                  child: const Text('Nepal',
                      style: TextStyle(
                          color: Colors.white,
                          fontSize: 10,
                          fontWeight: FontWeight.w700)),
                ),
              ],
            ),
            const SizedBox(height: 22),
            const Text('Care that\nfollows you.',
                style: TextStyle(
                    color: Colors.white,
                    fontSize: 32,
                    height: 1.04,
                    fontWeight: FontWeight.w800,
                    letterSpacing: -1)),
            const SizedBox(height: 8),
            Text(
              'Records, vitals and care in one calm place.',
              style: TextStyle(
                  color: Colors.white.withValues(alpha: 0.8),
                  fontSize: 12.5,
                  height: 1.4),
            ),
            const SizedBox(height: 16),
            Row(
              children: [
                _MiniStat(label: 'BP', value: '120/80'),
                const SizedBox(width: 10),
                _MiniStat(label: 'HR', value: '72 bpm'),
                const SizedBox(width: 10),
                _MiniStat(label: 'SpO2', value: '98%'),
              ],
            ),
          ],
        ),
      ),
    );
  }
}

class _MiniStat extends StatelessWidget {
  final String label;
  final String value;
  const _MiniStat({required this.label, required this.value});

  @override
  Widget build(BuildContext context) {
    return Expanded(
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 9),
        decoration: BoxDecoration(
          color: Colors.white.withValues(alpha: 0.12),
          borderRadius: BorderRadius.circular(AppRadius.md + 2),
          border: Border.all(color: Colors.white.withValues(alpha: 0.14)),
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(label,
                style: TextStyle(
                    color: Colors.white.withValues(alpha: 0.65),
                    fontSize: 9,
                    fontWeight: FontWeight.w700,
                    letterSpacing: 0.6)),
            const SizedBox(height: 2),
            Text(value,
                style: const TextStyle(
                    color: Colors.white,
                    fontSize: 12.5,
                    fontWeight: FontWeight.w700)),
          ],
        ),
      ),
    );
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Shared login card
// ─────────────────────────────────────────────────────────────────────────────

class _LoginCard extends StatelessWidget {
  final AuthState authState;
  final TextEditingController emailController;
  final TextEditingController passwordController;
  final String? emailError;
  final String? passwordError;
  final bool obscurePassword;
  final VoidCallback onTogglePassword;
  final Future<void> Function() onLogin;

  const _LoginCard({
    required this.authState,
    required this.emailController,
    required this.passwordController,
    required this.emailError,
    required this.passwordError,
    required this.obscurePassword,
    required this.onTogglePassword,
    required this.onLogin,
  });

  @override
  Widget build(BuildContext context) {
    final colors = Theme.of(context).colorScheme;

    // Stock M3 [Card] on the themed CardThemeData (elevation 0, radius 16);
    // the 1px border + soft shadow come from the wrapper until the Phase 1
    // kit owns card surfaces (CardThemeData has no `side` param).
    return Container(
      decoration: BoxDecoration(
        borderRadius: AppRadius.cardRadius,
        border: Border.all(color: AppColors.border),
        boxShadow: AppElevation.shadowSoft,
      ),
      child: Card(
        margin: EdgeInsets.zero,
        child: Padding(
          padding: const EdgeInsets.all(26),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              FadeSlideIn(
                index: 0,
                child: Row(
                  children: [
                    const BrandMark(size: 44),
                    const SizedBox(width: 12),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text('Welcome back',
                              style: TextStyle(
                                  fontSize: 22,
                                  fontWeight: FontWeight.w800,
                                  letterSpacing: -0.5,
                                  color: colors.onSurface)),
                          const SizedBox(height: 2),
                          Text('Sign in to continue your care journey.',
                              style: TextStyle(
                                  fontSize: 12.5,
                                  color: colors.onSurfaceVariant,
                                  height: 1.35)),
                        ],
                      ),
                    ),
                  ],
                ),
              ),
              const SizedBox(height: 22),
              if (authState.errorMessage != null) ...[
                _ErrorBanner(message: authState.errorMessage!),
                const SizedBox(height: 14),
              ],
              FadeSlideIn(
                index: 1,
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    _DemoAccountPicker(
                      emailController: emailController,
                      passwordController: passwordController,
                    ),
                    const _MicroLabel('Email'),
                    const SizedBox(height: 6),
                    TextField(
                      controller: emailController,
                      keyboardType: TextInputType.emailAddress,
                      textInputAction: TextInputAction.next,
                      decoration: const InputDecoration(
                        hintText: 'name@medical-center.org',
                        prefixIcon: Icon(Icons.mail, size: 18),
                      ),
                    ),
                    if (emailError != null) ...[
                      const SizedBox(height: 4),
                      Text(emailError!,
                          style:
                              TextStyle(fontSize: 12, color: colors.error)),
                    ],
                    const SizedBox(height: 14),
                    const _MicroLabel('Password'),
                    const SizedBox(height: 6),
                    TextField(
                      controller: passwordController,
                      obscureText: obscurePassword,
                      textInputAction: TextInputAction.done,
                      onSubmitted: (_) => onLogin(),
                      decoration: InputDecoration(
                        hintText: 'Enter your password',
                        prefixIcon: const Icon(Icons.lock, size: 18),
                        suffixIcon: IconButton(
                          onPressed: onTogglePassword,
                          tooltip: obscurePassword
                              ? 'Show password'
                              : 'Hide password',
                          icon: Icon(
                            obscurePassword
                                ? Icons.visibility
                                : Icons.visibility_off,
                            size: 20,
                            color: AppColors.inkMuted,
                          ),
                        ),
                      ),
                    ),
                    if (passwordError != null) ...[
                      const SizedBox(height: 4),
                      Text(passwordError!,
                          style:
                              TextStyle(fontSize: 12, color: colors.error)),
                    ],
                  ],
                ),
              ),
              const SizedBox(height: 20),
              FadeSlideIn(
                index: 2,
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    FilledButton(
                      onPressed: authState.isLoading ? null : onLogin,
                      child: authState.isLoading
                          ? const SizedBox.square(
                              dimension: 20,
                              child: CircularProgressIndicator(
                                strokeWidth: 2,
                                color: AppColors.inkSecondary,
                              ),
                            )
                          : const Text('Sign In'),
                    ),
                    const SizedBox(height: 18),
                    Row(
                      mainAxisAlignment: MainAxisAlignment.center,
                      children: [
                        Text('New here? ',
                            style: TextStyle(
                                fontSize: 13,
                                fontWeight: FontWeight.w500,
                                color: colors.onSurfaceVariant)),
                        TextButton(
                          onPressed: () => context.go(RouteNames.signup),
                          child: const Text('Create an account'),
                        ),
                      ],
                    ),
                    const SizedBox(height: 6),
                    OutlinedButton(
                      onPressed: () => context.go(RouteNames.register),
                      child: const Column(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          Text('Register as Practitioner',
                              style: TextStyle(
                                  fontSize: 13,
                                  fontWeight: FontWeight.w700)),
                          SizedBox(height: 1),
                          Text('Includes a patient account',
                              style: TextStyle(
                                  fontSize: 10.5,
                                  fontWeight: FontWeight.w500)),
                        ],
                      ),
                    ),
                    const SizedBox(height: 18),
                    Row(
                      mainAxisAlignment: MainAxisAlignment.center,
                      children: [
                        const Icon(Icons.verified_user,
                            size: 14, color: AppColors.inkMuted),
                        const SizedBox(width: 6),
                        Text(
                          'HIPAA · FHIR R4 · Offline-first',
                          style: TextStyle(
                            fontSize: 10.5,
                            fontWeight: FontWeight.w600,
                            letterSpacing: 0.4,
                            color: AppColors.inkMuted,
                          ),
                        ),
                      ],
                    ),
                  ],
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _DemoAccount {
  final String label;
  final String email;
  final String password;
  const _DemoAccount(this.label, this.email, this.password);
}

const _demoAccounts = <_DemoAccount>[
  _DemoAccount('Patient — Arjun', 'arjun@example.com', 'password123'),
  _DemoAccount('Clinician — Dr. Arpan', 'arpan@example.com', 'password123'),
];

/// Local-dev convenience: prefills the login form with a seeded demo account
/// so demos don't require typing credentials. Hidden outside dev/mock envs.
class _DemoAccountPicker extends StatefulWidget {
  const _DemoAccountPicker({
    required this.emailController,
    required this.passwordController,
  });

  final TextEditingController emailController;
  final TextEditingController passwordController;

  @override
  State<_DemoAccountPicker> createState() => _DemoAccountPickerState();
}

class _DemoAccountPickerState extends State<_DemoAccountPicker> {
  String? _selected;

  @override
  Widget build(BuildContext context) {
    if (!AppConfig.isDev) return const SizedBox.shrink();
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        DropdownButtonFormField<String>(
          value: _selected,
          isExpanded: true,
          decoration: const InputDecoration(
            labelText: 'Demo account (local dev)',
            prefixIcon: Icon(Icons.people_outline, size: 18),
          ),
          items: [
            for (final a in _demoAccounts)
              DropdownMenuItem(
                value: a.email,
                child: Text(a.label, overflow: TextOverflow.ellipsis),
              ),
          ],
          onChanged: (email) {
            if (email == null) return;
            final account = _demoAccounts.firstWhere((a) => a.email == email);
            widget.emailController.text = account.email;
            widget.passwordController.text = account.password;
            setState(() => _selected = email);
          },
        ),
        const SizedBox(height: 14),
      ],
    );
  }
}

class _MicroLabel extends StatelessWidget {
  const _MicroLabel(this.text);

  final String text;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.only(left: 2),
      child: Text(
        text.toUpperCase(),
        style: AppTypography.microLabel.copyWith(
          color: Theme.of(context).colorScheme.onSurfaceVariant,
        ),
      ),
    );
  }
}

class _ErrorBanner extends StatelessWidget {
  const _ErrorBanner({required this.message});

  final String message;

  @override
  Widget build(BuildContext context) {
    final colors = Theme.of(context).colorScheme;
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
      decoration: BoxDecoration(
        color: colors.errorContainer,
        borderRadius: AppRadius.inputRadius,
        border: Border.all(color: colors.error.withValues(alpha: 0.25)),
      ),
      child: Row(
        children: [
          Icon(Icons.error_outline, size: 18, color: colors.error),
          const SizedBox(width: 10),
          Expanded(
            child: Text(
              message,
              style: TextStyle(
                fontSize: 12.5,
                fontWeight: FontWeight.w600,
                color: colors.onErrorContainer,
                height: 1.35,
              ),
            ),
          ),
        ],
      ),
    );
  }
}