import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:shadcn_flutter/shadcn_flutter.dart';

import 'package:cc_core/config/app_environment.dart';
import 'package:cc_core/theme/app_theme.dart';
import 'core/router/app_router.dart';
import 'domain/services/fhir_sync_service.dart';
import 'domain/providers/theme_provider.dart';
import 'domain/providers/auth_provider.dart';
import 'domain/providers/role_provider.dart';
import 'domain/providers/app_ready_provider.dart';
import 'domain/services/verification_watcher.dart';

class ClinicalCuratorApp extends ConsumerStatefulWidget {
  const ClinicalCuratorApp({super.key});

  @override
  ConsumerState<ClinicalCuratorApp> createState() => _ClinicalCuratorAppState();
}

class _ClinicalCuratorAppState extends ConsumerState<ClinicalCuratorApp>
    with WidgetsBindingObserver {
  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    WidgetsBinding.instance.addPostFrameCallback((_) => _bootstrap());
  }

  Future<void> _bootstrap() async {
    if (!mounted) return;
    final minSplash = Future<void>.delayed(const Duration(milliseconds: 1900));
    try {
      // Restore the previous session and the user's explicit role choice
      // before the router makes its first redirect decision.
      await ref.read(roleProvider.notifier).loadSavedRole();
      await ref.read(authProvider.notifier).checkAuthStatus();
      if (!mounted) return;
      final user = ref.read(authProvider).user;
      if (user != null) {
        await ref
            .read(roleProvider.notifier)
            .applyUserDefault(isPractitioner: user.isPractitioner);
      }
    } finally {
      await minSplash;
      if (mounted) ref.read(appReadyProvider.notifier).state = true;
    }
    _checkVerification();
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    super.dispose();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed) _checkVerification();
  }

  void _checkVerification() {
    if (!mounted) return;
    VerificationWatcher.check(context: context, ref: ref);
  }

  @override
  Widget build(BuildContext context) {
    final themeMode = ref.watch(themeProvider);
    final router = ref.watch(appRouterProvider);

    // Re-check whenever auth state flips from unauthenticated → authenticated
    // (e.g. fresh login) — covers the case where admin approved during the
    // previous session.
    ref.listen(authProvider, (prev, next) {
      if (next.isAuthenticated && (prev?.isAuthenticated != true)) {
        final user = next.user;
        if (user != null) {
          ref
              .read(roleProvider.notifier)
              .applyUserDefault(isPractitioner: user.isPractitioner);
        }
        WidgetsBinding.instance
            .addPostFrameCallback((_) => _checkVerification());
      }
    });

    // Eagerly instantiate the canonical FHIR sync service so the timer + lifecycle
    // observer start immediately.
    ref.watch(fhirSyncServiceProvider);

    // ShadcnApp derives a default Material theme from the shadcn scheme; pass
    // the full M3 ThemeData explicitly so stock M3 widgets (Card,
    // FilledButton, TextField, …) render with brand tokens inside ShadcnApp
    // (UIUX_PLAN §3/§7 Phase 0 pilot). Resolve dark mode the same way
    // ShadcnLayer does (themeMode, falling back to platform brightness).
    final bool platformDark = WidgetsBinding.instance.platformDispatcher
            .platformBrightness ==
        Brightness.dark;
    final bool isDark = themeMode == ThemeMode.dark ||
        (themeMode == ThemeMode.system && platformDark);

    Widget app = ShadcnApp.router(
      title: 'Clinical Curator',
      theme: AppTheme.light(),
      darkTheme: AppTheme.dark(),
      themeMode: themeMode,
      materialTheme: isDark ? AppTheme.materialDark() : AppTheme.materialLight(),
      routerConfig: router,
      debugShowCheckedModeBanner: false,
      builder: _wrapWithSystemChrome,
    );

    if (AppEnvironment.showDebugBanner && !AppEnvironment.isDev) {
      app = Directionality(
        textDirection: TextDirection.ltr,
        child: Banner(
          message: AppEnvironment.label,
          location: BannerLocation.topStart,
          color: AppEnvironment.isDev
              ? const Color(0xFF16A34A)
              : const Color(0xFFEA580C),
          child: app,
        ),
      );
    }

    return app;
  }
}

// Applied once at the app root so every route gets status-bar–safe insets
// and theme-correct status bar icon tinting — no per-screen SafeArea needed.
// ColoredBox paints the status-bar strip in the theme background so the
// OS window black doesn't bleed through behind the SafeArea.
Widget _wrapWithSystemChrome(BuildContext context, Widget? child) {
  final theme = Theme.of(context);
  final dark = theme.brightness == Brightness.dark;
  final overlay = (dark ? SystemUiOverlayStyle.light : SystemUiOverlayStyle.dark)
      .copyWith(
        statusBarColor: Colors.transparent,
        systemNavigationBarColor: theme.colorScheme.background,
        systemNavigationBarIconBrightness: dark ? Brightness.light : Brightness.dark,
      );
  return AnnotatedRegion<SystemUiOverlayStyle>(
    value: overlay,
    child: ColoredBox(
      color: theme.colorScheme.background,
      child: SafeArea(
        bottom: false,
        child: child ?? const SizedBox.shrink(),
      ),
    ),
  );
}
