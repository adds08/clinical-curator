import 'dart:ui';

/// Clinical Precision Framework — Color Token System
/// Derived from Stitch HTML prototypes and DESIGN.md
class AppColors {
  AppColors._();

  // Primary
  static const Color primary = Color(0xFF2563EB);
  static const Color primaryContainer = Color(0xFF1D4ED8);
  static const Color onPrimary = Color(0xFFFFFFFF);
  static const Color onPrimaryContainer = Color(0xFFEFF6FF);

  // Secondary
  static const Color secondary = Color(0xFF16A34A);
  static const Color secondaryContainer = Color(0xFFE0F2FE);
  static const Color onSecondary = Color(0xFFFFFFFF);
  static const Color onSecondaryContainer = Color(0xFF0F172A);

  // Error
  static const Color error = Color(0xFFDC2626);
  static const Color errorContainer = Color(0xFFFEE2E2);
  static const Color onError = Color(0xFFFFFFFF);
  static const Color onErrorContainer = Color(0xFF7F1D1D);

  // Success (stable/normal indicators)
  static const Color success = Color(0xFF16A34A);
  static const Color successContainer = Color(0xFFF0FDF4);

  // Warning (pending/amber indicators)
  static const Color warning = Color(0xFFF59E0B);
  static const Color warningContainer = Color(0xFFFEF3C7);

  // Surface hierarchy — "No-Line" tonal layering
  static const Color surface = Color(0xFFF8FAFC);
  static const Color surfaceContainerLowest = Color(0xFFFFFFFF);
  static const Color surfaceContainerLow = Color(0xFFF1F5F9);
  static const Color surfaceContainer = Color(0xFFF1F5F9);
  static const Color surfaceContainerHigh = Color(0xFFE2E8F0);
  static const Color surfaceContainerHighest = Color(0xFFCBD5E1);

  // Text colors
  static const Color onSurface = Color(0xFF0F172A);
  static const Color onSurfaceVariant = Color(0xFF64748B);
  static const Color outline = Color(0xFF94A3B8);
  static const Color outlineVariant = Color(0xFFE2E8F0);

  // Semantic status colors
  static const Color critical = Color(0xFFDC2626);
  static const Color stable = Color(0xFF16A34A);
  static const Color pending = Color(0xFFF59E0B);
  static const Color active = Color(0xFF2563EB);

  // Dark theme overrides
  static const Color darkSurface = Color(0xFF0B1220);
  static const Color darkSurfaceContainer = Color(0xFF1E293B);
  static const Color darkSurfaceContainerHigh = Color(0xFF1E293B);
  static const Color darkOnSurface = Color(0xFFE2E8F0);
  static const Color darkOnSurfaceVariant = Color(0xFF94A3B8);
}
