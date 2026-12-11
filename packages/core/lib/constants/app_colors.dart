import 'dart:ui';

/// Clinical Curator — Color Token System ("Veyra" calm-clinical language v3).
///
/// Re-tokened 2026-12-11 from the blue #004AC6 brand to the Veyra palette
/// approved from the "Veyra Health | Clinical AI Dashboard" design shot:
/// deep-pine brand, sage/bronze accents, pale-tint status displays.
///
/// This semantic layer is the only set of colors widgets may use directly.
/// Every pre-v3 token name is preserved (values retuned) so existing screens
/// keep compiling; new v3 tokens are additive.
class AppColors {
  AppColors._();

  // ──────────────────────────── Brand / primary ────────────────────────────

  /// Deep pine — buttons, active nav, sidebar rail, primary text accents.
  static const Color primary = Color(0xFF0C3A31);

  /// Pale pine tint — selected nav tiles, primary containers.
  static const Color primaryContainer = Color(0xFFDCEAE4);
  static const Color onPrimary = Color(0xFFFFFFFF);
  static const Color onPrimaryContainer = Color(0xFF0C3A31);

  // ──────────────────────────── Secondary ──────────────────────────────────

  /// Steel — secondary actions, info-adjacent fills.
  static const Color secondary = Color(0xFF5B7C99);
  static const Color secondaryContainer = Color(0xFFE5EBF0);
  static const Color onSecondary = Color(0xFFFFFFFF);
  static const Color onSecondaryContainer = Color(0xFF2E4657);

  // ──────────────────────────── Error / critical ───────────────────────────

  static const Color error = Color(0xFFB42318);
  static const Color errorContainer = Color(0xFFFDECEA);
  static const Color onError = Color(0xFFFFFFFF);
  static const Color onErrorContainer = Color(0xFFB42318);

  // ──────────────────────────── Semantic status ────────────────────────────
  // Status display rule (v3): pale tint background + colored text, optional
  // 3px left accent border. Never saturated blocks.

  /// Stable / normal indicators — success text.
  static const Color success = Color(0xFF2F7D5C);
  static const Color successContainer = Color(0xFFE9F5EE);

  /// Pending / attention indicators — clay-amber text + tint.
  static const Color warning = Color(0xFFB45309);
  static const Color warningText = Color(0xFFB45309);
  static const Color warningContainer = Color(0xFFFEF6E7);

  static const Color critical = Color(0xFFB42318);
  static const Color criticalContainer = Color(0xFFFDECEA);
  static const Color stable = Color(0xFF2F7D5C);
  static const Color pending = Color(0xFFB45309);
  static const Color active = Color(0xFF0C3A31);

  // ──────────────────────────── Surfaces ───────────────────────────────────

  /// Page canvas — calm off-white so white cards lift off it.
  static const Color canvas = Color(0xFFF6F7F6);

  /// Card / popover surface — pure white.
  static const Color card = Color(0xFFFFFFFF);

  /// Muted surface for inputs, tiles and section blocks.
  static const Color mutedSurface = Color(0xFFEEF1F0);

  /// 1px separator / card border.
  static const Color border = Color(0xFFDDE3E1);

  /// Stronger 1px line — outlines on "Up next" pills, emphasized borders.
  static const Color borderStrong = Color(0xFFC8D0D0);

  static const Color surface = Color(0xFFF6F7F6);
  static const Color surfaceContainerLowest = Color(0xFFFFFFFF);
  static const Color surfaceContainerLow = Color(0xFFEEF1F0);
  static const Color surfaceContainer = Color(0xFFEEF1F0);
  static const Color surfaceContainerHigh = Color(0xFFDDE3E1);
  static const Color surfaceContainerHighest = Color(0xFFC8D0D0);

  // ──────────────────────────── Ink (text) ─────────────────────────────────

  /// Primary text.
  static const Color ink = Color(0xFF040B0C);

  /// De-emphasised text.
  static const Color inkSecondary = Color(0xFF4F5A5C);

  /// Placeholder / meta / disabled text.
  static const Color inkMuted = Color(0xFF8C9795);

  static const Color onSurface = Color(0xFF040B0C);
  static const Color onSurfaceVariant = Color(0xFF4F5A5C);
  static const Color outline = Color(0xFF8C9795);
  static const Color outlineVariant = Color(0xFFDDE3E1);

  // ──────────────────────────── Veyra accents ──────────────────────────────

  /// Soft sage — soft fills, chart bars, icon chips, active rail tile.
  static const Color accentSage = Color(0xFFC7CEB5);

  /// Bronze — highlights, deltas, current time slot, "today" chart bar.
  static const Color accentBronze = Color(0xFFBC783D);

  /// Info / link — used sparingly.
  static const Color info = Color(0xFF3E6B8C);

  // ──────────────────────────── Service accents ────────────────────────────
  // Retuned to calm equivalents (v3) so service tiles stop screaming:
  // slate / pine / muted plum / steel / bronze / clay.

  static const Color accentBlue = Color(0xFF4F5A5C);
  static const Color accentTeal = Color(0xFF2F6B5C);
  static const Color accentViolet = Color(0xFF7A6A8F);
  static const Color accentIndigo = Color(0xFF5B7C99);
  static const Color accentAmber = Color(0xFFBC783D);
  static const Color accentRose = Color(0xFFB45309);

  // ──────────────────────────── Dark theme overrides ───────────────────────
  // Retuned from navy to pine-tinted charcoal to match the Veyra brand.

  static const Color darkSurface = Color(0xFF0B1411);
  static const Color darkSurfaceContainer = Color(0xFF14201B);
  static const Color darkSurfaceContainerHigh = Color(0xFF1C2A24);
  static const Color darkOnSurface = Color(0xFFE5EAE7);
  static const Color darkOnSurfaceVariant = Color(0xFF97A39E);
}