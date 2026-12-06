import 'package:flutter/material.dart' show InkWell, Material;
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:shadcn_flutter/shadcn_flutter.dart';

import 'package:cc_core/router/route_names.dart';
import 'package:cc_core/utils/validators.dart';
import 'package:cc_core/widgets/health_ui.dart';
import 'package:cc_core/widgets/brand/brand_mark.dart';
import 'package:cc_core/widgets/motion/fade_slide_in.dart';
import '../../../domain/providers/auth_provider.dart';
import '../../../domain/providers/connectivity_provider.dart';

class LoginScreen extends ConsumerStatefulWidget {
  const LoginScreen({super.key});

  @override
  ConsumerState<LoginScreen> createState() => _LoginScreenState();
}

class _LoginScreenState extends ConsumerState<LoginScreen> {
  final _emailController = TextEditingController(text: 'arjun@example.com');
  final _passwordController = TextEditingController(text: 'password123');
  String? _emailError;
  String? _passwordError;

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

  Future<void> _demoLogin(String email, String password) async {
    _emailController.text = email;
    _passwordController.text = password;
    await _handleLogin();
  }

  @override
  Widget build(BuildContext context) {
    final authState = ref.watch(authProvider);

    return Scaffold(
      backgroundColor: HealthPalette.canvas,
      child: LayoutBuilder(
        builder: (context, constraints) {
          final isWide = constraints.maxWidth >= 980;
          if (isWide) {
            return _WideLayout(
              authState: authState,
              emailController: _emailController,
              passwordController: _passwordController,
              emailError: _emailError,
              passwordError: _passwordError,
              onLogin: _handleLogin,
              onDemo: _demoLogin,
              fieldLabel: _buildFieldLabel,
            );
          }
          return _NarrowLayout(
            authState: authState,
            emailController: _emailController,
            passwordController: _passwordController,
            emailError: _emailError,
            passwordError: _passwordError,
            onLogin: _handleLogin,
            onDemo: _demoLogin,
            fieldLabel: _buildFieldLabel,
          );
        },
      ),
    );
  }

  Widget _buildFieldLabel(String label, ColorScheme colors) {
    return Padding(
      padding: const EdgeInsets.only(left: 2),
      child: Text(
        label,
        style: TextStyle(
          fontSize: 11,
          fontWeight: FontWeight.w700,
          letterSpacing: 0.7,
          color: colors.mutedForeground,
        ),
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
  final Future<void> Function() onLogin;
  final Future<void> Function(String, String) onDemo;
  final Widget Function(String, ColorScheme) fieldLabel;

  const _WideLayout({
    required this.authState,
    required this.emailController,
    required this.passwordController,
    required this.emailError,
    required this.passwordError,
    required this.onLogin,
    required this.onDemo,
    required this.fieldLabel,
  });

  @override
  Widget build(BuildContext context) {
    return SafeArea(
      child: Padding(
        padding: const EdgeInsets.all(24),
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            const Expanded(flex: 11, child: _BrandPanel()),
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
                      onLogin: onLogin,
                      onDemo: onDemo,
                      fieldLabel: fieldLabel,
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
    return HealthHero(
      padding: const EdgeInsets.all(36),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Container(
                width: 48,
                height: 48,
                decoration: BoxDecoration(
                  color: Colors.white.withValues(alpha: 0.16),
                  borderRadius: BorderRadius.circular(16),
                  border: Border.all(color: Colors.white.withValues(alpha: 0.22)),
                ),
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
                          color: const Color(0xB3FFFFFF),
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
            icon: LucideIcons.shieldCheck,
            title: 'Consent-first records',
            subtitle: 'You decide who sees your health story.',
          ),
          const SizedBox(height: 14),
          const _FeatureRow(
            icon: LucideIcons.activity,
            title: 'Vitals that make sense',
            subtitle: 'Blood pressure, heart rate and trends at a glance.',
          ),
          const SizedBox(height: 14),
          const _FeatureRow(
            icon: LucideIcons.calendarHeart,
            title: 'Care without the queue',
            subtitle: 'Book, consult and refill from one place.',
          ),
          const Spacer(),
          Container(
            padding: const EdgeInsets.all(16),
            decoration: BoxDecoration(
              color: Colors.white.withValues(alpha: 0.12),
              borderRadius: BorderRadius.circular(20),
              border: Border.all(color: Colors.white.withValues(alpha: 0.16)),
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
                const Icon(LucideIcons.sparkles,
                    color: const Color(0xB3FFFFFF), size: 20),
              ],
            ),
          ),
        ],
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
            borderRadius: BorderRadius.circular(12),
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
  final Future<void> Function() onLogin;
  final Future<void> Function(String, String) onDemo;
  final Widget Function(String, ColorScheme) fieldLabel;

  const _NarrowLayout({
    required this.authState,
    required this.emailController,
    required this.passwordController,
    required this.emailError,
    required this.passwordError,
    required this.onLogin,
    required this.onDemo,
    required this.fieldLabel,
  });

  @override
  Widget build(BuildContext context) {
    return SafeArea(
      child: SingleChildScrollView(
        padding: const EdgeInsets.all(16),
        child: Column(
          children: [
            HealthHero(
              padding: const EdgeInsets.all(24),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    children: [
                      Container(
                        width: 42,
                        height: 42,
                        decoration: BoxDecoration(
                          color: Colors.white.withValues(alpha: 0.16),
                          borderRadius: BorderRadius.circular(14),
                        ),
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
                        padding: const EdgeInsets.symmetric(
                            horizontal: 10, vertical: 5),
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
            const SizedBox(height: 14),
            _LoginCard(
              authState: authState,
              emailController: emailController,
              passwordController: passwordController,
              emailError: emailError,
              passwordError: passwordError,
              onLogin: onLogin,
              onDemo: onDemo,
              fieldLabel: fieldLabel,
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
          borderRadius: BorderRadius.circular(14),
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
  final Future<void> Function() onLogin;
  final Future<void> Function(String, String) onDemo;
  final Widget Function(String, ColorScheme) fieldLabel;

  const _LoginCard({
    required this.authState,
    required this.emailController,
    required this.passwordController,
    required this.emailError,
    required this.passwordError,
    required this.onLogin,
    required this.onDemo,
    required this.fieldLabel,
  });

  @override
  Widget build(BuildContext context) {
    final colors = Theme.of(context).colorScheme;

    return HealthCard(
      padding: const EdgeInsets.all(26),
      child: FadeSlideIn(
        index: 0,
        child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            children: [
              Container(
                width: 42,
                height: 42,
                decoration: BoxDecoration(
                  color: colors.primary.withValues(alpha: 0.1),
                  borderRadius: BorderRadius.circular(14),
                ),
                child: Icon(LucideIcons.logIn, color: colors.primary, size: 20),
              ),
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
                            color: colors.foreground)),
                    const SizedBox(height: 2),
                    Text('Sign in to continue your care journey.',
                        style: TextStyle(
                            fontSize: 12.5,
                            color: colors.mutedForeground,
                            height: 1.35)),
                  ],
                ),
              ),
            ],
          ),
          const SizedBox(height: 22),
          if (authState.errorMessage != null) ...[
            Alert(
              destructive: true,
              leading: const Icon(LucideIcons.circleAlert, size: 18),
              title: Text(authState.errorMessage!),
            ),
            const SizedBox(height: 14),
          ],
          fieldLabel('EMAIL', colors),
          const SizedBox(height: 6),
          TextField(
            controller: emailController,
            keyboardType: TextInputType.emailAddress,
            placeholder: Row(
              children: [
                Icon(LucideIcons.mail, size: 16, color: colors.mutedForeground),
                const SizedBox(width: 8),
                const Text('name@medical-center.org'),
              ],
            ),
            filled: true,
            borderRadius: BorderRadius.circular(14),
          ),
          if (emailError != null) ...[
            const SizedBox(height: 4),
            Text(emailError!,
                style: TextStyle(fontSize: 12, color: colors.destructive)),
          ],
          const SizedBox(height: 14),
          fieldLabel('PASSWORD', colors),
          const SizedBox(height: 6),
          TextField(
            controller: passwordController,
            obscureText: true,
            placeholder: Row(
              children: [
                Icon(LucideIcons.lock, size: 16, color: colors.mutedForeground),
                const SizedBox(width: 8),
                const Text('Enter your password'),
              ],
            ),
            filled: true,
            borderRadius: BorderRadius.circular(14),
            features: [
              InputFeature.passwordToggle(mode: PasswordPeekMode.toggle),
            ],
          ),
          if (passwordError != null) ...[
            const SizedBox(height: 4),
            Text(passwordError!,
                style: TextStyle(fontSize: 12, color: colors.destructive)),
          ],
          const SizedBox(height: 20),
          SizedBox(
            width: double.infinity,
            child: PrimaryButton(
              onPressed: authState.isLoading ? null : () => onLogin(),
              size: const ButtonSize(1.2),
              child: authState.isLoading
                  ? const SizedBox(
                      width: 20,
                      height: 20,
                      child: CircularProgressIndicator(
                          strokeWidth: 2, color: Colors.white),
                    )
                  : const Text('Sign In',
                      style: TextStyle(
                          fontSize: 15, fontWeight: FontWeight.w700)),
            ),
          ),
          const SizedBox(height: 18),
          Row(
            children: [
              Expanded(
                  child: Divider(color: colors.border.withValues(alpha: 0.6))),
              Padding(
                padding: const EdgeInsets.symmetric(horizontal: 10),
                child: Text('TRY A DEMO',
                    style: TextStyle(
                        fontSize: 9.5,
                        letterSpacing: 1.2,
                        fontWeight: FontWeight.w700,
                        color: colors.mutedForeground)),
              ),
              Expanded(
                  child: Divider(color: colors.border.withValues(alpha: 0.6))),
            ],
          ),
          const SizedBox(height: 12),
          Row(
            children: [
              Expanded(
                child: _DemoChip(
                  icon: LucideIcons.user,
                  label: 'Patient',
                  color: HealthPalette.teal,
                  onTap: () => onDemo('arjun@example.com', 'password123'),
                ),
              ),
              const SizedBox(width: 10),
              Expanded(
                child: _DemoChip(
                  icon: LucideIcons.stethoscope,
                  label: 'Clinician',
                  color: HealthPalette.primary,
                  onTap: () => onDemo('arpan@example.com', 'password123'),
                ),
              ),
            ],
          ),
          const SizedBox(height: 20),
          Row(
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              Text('New here? ',
                  style: TextStyle(
                      fontSize: 13,
                      fontWeight: FontWeight.w500,
                      color: colors.mutedForeground)),
              GhostButton(
                density: ButtonDensity.compact,
                onPressed: () => context.go(RouteNames.signup),
                child: Text('Create an account',
                    style: TextStyle(
                        fontSize: 13,
                        fontWeight: FontWeight.w700,
                        color: colors.primary)),
              ),
            ],
          ),
          const SizedBox(height: 6),
          OutlineButton(
            onPressed: () => context.go(RouteNames.register),
            size: const ButtonSize(1.05),
            child: const Column(
              children: [
                Text('Register as Practitioner',
                    style: TextStyle(
                        fontSize: 13, fontWeight: FontWeight.w700)),
                SizedBox(height: 1),
                Text('Includes a patient account',
                    style: TextStyle(
                        fontSize: 10.5, fontWeight: FontWeight.w500)),
              ],
            ),
          ),
          const SizedBox(height: 18),
          Row(
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              Icon(LucideIcons.shieldCheck,
                  size: 14,
                  color: colors.mutedForeground.withValues(alpha: 0.7)),
              const SizedBox(width: 6),
              Text('Your health data stays yours',
                  style: TextStyle(
                      fontSize: 10.5,
                      fontWeight: FontWeight.w600,
                      color: colors.mutedForeground.withValues(alpha: 0.8))),
            ],
          ),
        ],
        ),
      ),
    );
  }
}

class _DemoChip extends StatelessWidget {
  final IconData icon;
  final String label;
  final Color color;
  final VoidCallback onTap;

  const _DemoChip({
    required this.icon,
    required this.label,
    required this.color,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    final colors = Theme.of(context).colorScheme;
    return Material(
      color: Colors.transparent,
      child: InkWell(
        borderRadius: BorderRadius.circular(14),
        onTap: onTap,
        child: Container(
          padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
          decoration: BoxDecoration(
            color: color.withValues(alpha: 0.08),
            borderRadius: BorderRadius.circular(14),
            border: Border.all(color: color.withValues(alpha: 0.18)),
          ),
          child: Row(
            children: [
              Icon(icon, size: 16, color: color),
              const SizedBox(width: 7),
              Text(label,
                  style: TextStyle(
                      fontSize: 12,
                      fontWeight: FontWeight.w700,
                      color: colors.foreground)),
              const Spacer(),
              Icon(LucideIcons.arrowRight,
                  size: 14, color: color.withValues(alpha: 0.8)),
            ],
          ),
        ),
      ),
    );
  }
}
