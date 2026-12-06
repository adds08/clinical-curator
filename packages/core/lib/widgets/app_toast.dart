import 'package:shadcn_flutter/shadcn_flutter.dart';

import '../theme/clinical_colors.dart';
import '../utils/responsive.dart';

/// Consistent toasts. Use for NEW code and for any toast in files you already touch.
/// Do NOT mass-migrate the existing showToast calls.
class AppToast {
  AppToast._();

  static void success(BuildContext context, String message) =>
      _show(context, message, LucideIcons.circleCheck, Theme.of(context).colorScheme.success);

  static void error(BuildContext context, String message) =>
      _show(context, message, LucideIcons.circleAlert, Theme.of(context).colorScheme.destructive);

  static void info(BuildContext context, String message) =>
      _show(context, message, LucideIcons.info, Theme.of(context).colorScheme.primary);

  static void _show(BuildContext context, String message, IconData icon, Color color) {
    final wide = MediaQuery.sizeOf(context).width >= Breakpoints.compact;
    showToast(
      context: context,
      location: wide ? ToastLocation.bottomRight : ToastLocation.bottomCenter,
      builder: (ctx, overlay) => SurfaceCard(
        child: Basic(
          leading: Icon(icon, size: 18, color: color),
          title: Text(message),
        ),
      ),
    );
  }
}
