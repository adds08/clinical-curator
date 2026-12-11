import 'dart:ui';

/// Clinical Precision Framework — Color Token System
/// Values per docs/UIUX_PLAN.md §3.1 (locked 2026-12-10).
///
/// This semantic layer is the only set of colors widgets may use directly.
/// Brand: deep blue #004AC6; #2563EB survives only as `primaryContainer`
/// and as the gradient end on the login brand panel.
class AppColors {
  AppColors._();

  // ──────────────────────────── Brand / primary ────────────────────────────

  static const Color primary = Color(0xFF004AC6);
  static const Color primaryContainer = Color(0xFF2563EB);
  static const Color onPrimary = Color(0xFFFFFFFF);
  static const Color onPrimaryContainer = Color(0xFFEFF6FF);

  // ──────────────────────────── Secondary ──────────────────────────────────

  static const Color secondary = Color(0xFF0EA5E9);
  static const Color secondaryContainer = Color(0xFFE0F2FE);
  static const Color onSecondary = Color(0xFFFFFFFF);
  static const Color onSecondaryContainer = Color(0xFF0F172A);

  // ──────────────────────────── Error / critical ───────────────────────────

  static const Color error = Color(0xFFBA1A1A);
  static const Color errorContainer = Color(0xFFFEF2F2);
  static const Color onError = Color(0xFFFFFFFF);
  static const Color onErrorContainer = Color(0xFF7F1D1D);

  // ──────────────────────────── Semantic status ────────────────────────────

  /// Stable / normal indicators.
  static const Color success = Color(0xFF16A34A);
  static const Color successContainer = Color(0xFFF0FDF4);

  /// Pending / amber indicators.
  static const Color warning = Color(0xFFF59E0B);
  static const Color warningText = Color(0xFFD97706);
  static const Color warningContainer = Color(0xFFFFFBEB);

  static const Color critical = Color(0xFFBA1A1A);
  static const Color criticalContainer = Color(0xFFFEF2F2);
  static const Color stable = Color(0xFF16A34A);
  static const Color pending = Color(0xFFF59E0B);
  static const Color active = Color(0xFF004AC6);

  // ──────────────────────────── Surfaces ("No-Line" layering) ──────────────

  /// Page canvas — faint off-white so cards lift off it.
  static const Color canvas = Color(0xFFF8FAFC);

  /// Card / popover surface — pure white.
  static const Color card = Color(0xFFFFFFFF);

  /// Muted surface for inputs, tiles and section blocks.
  static const Color mutedSurface = Color(0xFFF1F5F9);

  /// 1px separator / card border.
  static const Color border = Color(0xFFE2E8F0);

  static const Color surface = Color(0xFFF8FAFC);
  static const Color surfaceContainerLowest = Color(0xFFFFFFFF);
  static const Color surfaceContainerLow = Color(0xFFF1F5F9);
  static const Color surfaceContainer = Color(0xFFF1F5F9);
  static const Color surfaceContainerHigh = Color(0xFFE2E8F0);
  static const Color surfaceContainerHighest = Color(0xFFCBD5E1);

  // ──────────────────────────── Ink (text) ─────────────────────────────────

  /// Primary text.
  static const Color ink = Color(0xFF191C1E);

  /// De-emphasised text.
  static const Color inkSecondary = Color(0xFF64748B);

  /// Placeholder / disabled text.
  static const Color inkMuted = Color(0xFF94A3B8);

  static const Color onSurface = Color(0xFF191C1E);
  static const Color onSurfaceVariant = Color(0xFF64748B);
  static const Color outline = Color(0xFF94A3B8);
  static const Color outlineVariant = Color(0xFFE2E8F0);

  // ──────────────────────────── Service accents ────────────────────────────
  // One accent per screen as the "accent moment" (UIUX_PLAN §3.4).

  static const Color accentBlue = Color(0xFF004AC6);
  static const Color accentTeal = Color(0xFF0D9488);
  static const Color accentViolet = Color(0xFF7C3AED);
  static const Color accentIndigo = Color(0xFF4F46E5);
  static const Color accentAmber = Color(0xFFF59E0B);
  static const Color accentRose = Color(0xFFE11D48);

  // ──────────────────────────── Dark theme overrides ───────────────────────

  static const Color darkSurface = Color(0xFF0B1220);
  static const Color darkSurfaceContainer = Color(0xFF1E293B);
  static const Color darkSurfaceContainerHigh = Color(0xFF1E293B);
  static const Color darkOnSurface = Color(0xFFE2E8F0);
  static const Color darkOnSurfaceVariant = Color(0xFF94A3B8);
}