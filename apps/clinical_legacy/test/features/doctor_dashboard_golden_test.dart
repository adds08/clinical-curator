import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:cc_core/theme/app_theme.dart';
import 'package:clinical_curator/features/doctor_dashboard/screens/doctor_dashboard_screen.dart';

/// Login-free visual verification of the design-v3 template page: renders
/// [DoctorDashboardScreen] (mock-first data) at desktop and phone widths and
/// writes goldens so the layout/tokens can be reviewed without a live server.
///
/// Run with: flutter test test/features/doctor_dashboard_golden_test.dart
/// --update-goldens  (PNGs land in test/features/goldens/).
void main() {
  setUpAll(() {
    TestWidgetsFlutterBinding.ensureInitialized();
    // The auth/connectivity stack activates this channel on first pump;
    // stub it so golden runs don't die on a missing platform plugin.
    const channel =
        MethodChannel('dev.fluttercommunity.plus/connectivity_status');
    TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger
        .setMockMethodCallHandler(channel, (call) async => true);
  });
  Future<void> pumpDashboard(WidgetTester tester, Size size) async {
    await tester.binding.setSurfaceSize(size);
    addTearDown(() => tester.binding.setSurfaceSize(null));
    await tester.pumpWidget(
      ProviderScope(
        child: MaterialApp(
          theme: AppTheme.materialLight(),
          home: const DoctorDashboardScreen(),
        ),
      ),
    );
    await tester.pumpAndSettle(const Duration(seconds: 1));
  }

  testWidgets('dashboard composes at desktop width', (tester) async {
    await pumpDashboard(tester, const Size(1440, 960));
    await expectLater(
      find.byType(DoctorDashboardScreen),
      matchesGoldenFile('goldens/dashboard-1440.png'),
    );
  });

  testWidgets('dashboard stacks at phone width', (tester) async {
    await pumpDashboard(tester, const Size(390, 852));
    await expectLater(
      find.byType(DoctorDashboardScreen),
      matchesGoldenFile('goldens/dashboard-390.png'),
    );
  });
}
