import 'package:cc_core/config/app_config.dart';
import 'package:cc_data/database/isar_service.dart';
import 'package:cc_data/mock/mock_seed.dart';
import 'package:cc_data/mock/reference_seed.dart';
import 'package:cc_rbac/can_provider.dart';
import 'package:flutter_dotenv/flutter_dotenv.dart';
import 'package:google_fonts/google_fonts.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:shadcn_flutter/shadcn_flutter.dart';

import 'app.dart';
import 'domain/providers/auth_provider.dart';

void main() async {
  WidgetsFlutterBinding.ensureInitialized();

  try {
    await GoogleFonts.pendingFonts([
      GoogleFonts.plusJakartaSans(fontWeight: FontWeight.w500),
      GoogleFonts.plusJakartaSans(fontWeight: FontWeight.w700),
    ]).timeout(const Duration(seconds: 3));
  } catch (_) {}

  // Load .env (bundled as an asset — see pubspec.yaml `assets:`). Done
  // before anything that may read AppConfig (DB path, seed picker, the
  // Serverpod client provider).
  // .env is optional and is not bundled as an asset. A clean checkout
  // therefore falls back to --dart-define and development defaults.
  try {
    await dotenv.load(fileName: '.env');
  } catch (_) {
    // No .env asset - expected on a clean checkout.
  }

  await DatabaseService.initialize();

  // ENV is one of {mock, dev, staging, prod}. AppConfig.env checks
  // --dart-define first, then an optional .env, then defaults to 'dev'.
  final env = AppConfig.env;
  if (env == 'mock') {
    await MockSeed.seedIfEmpty();
  } else {
    await ReferenceSeed.seedIfEmpty();
  }

  runApp(
    ProviderScope(
      overrides: [
        // Wire cc_rbac's app-agnostic role-code hook to the clinical app's
        // auth layer so Can / canProvider see the real user.
        clinicianRoleCodeProvider.overrideWith((ref) {
          final user = ref.watch(authProvider).user;
          if (user == null || !user.isPractitioner) return null;
          return user.practitionerType;
        }),
      ],
      child: const ClinicalCuratorApp(),
    ),
  );
}
