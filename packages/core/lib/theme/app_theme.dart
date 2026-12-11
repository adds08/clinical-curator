import 'package:flutter/material.dart';
import 'package:shadcn_flutter/shadcn_flutter.dart' as shadcn;
import '../constants/app_colors.dart';
import '../constants/app_radius.dart';
import '../constants/app_typography.dart';
import 'app_elevation.dart';

/// Fallback font families applied to every `Typography.sans` style —
/// lets the engine render Devanagari (Nepali) input + emoji without the
/// "Could not find a set of Noto fonts" warning. Order matters: Devanagari
/// first (user-entered Nepali patient names/notes), then broad multi-script
/// coverage for anything else.
const List<String> _appFontFallback = <String>[
  'Noto Sans Devanagari',
  'Noto Sans',
  'Noto Color Emoji',
  'Apple Color Emoji',
];

shadcn.Typography _sansFallbackTypography() {
  // Plus Jakarta Sans (bundled in each app, UIUX_PLAN §3.2) replaces the
  // old Geist default, one step bolder than default for a confident
  // enterprise feel, with Devanagari/emoji fallbacks so Nepali names and
  // notes keep rendering. `mono` stays GeistMono (bundled with
  // shadcn_flutter, works offline).
  return shadcn.Typography.geist(
    sans: const TextStyle(
      fontFamily: AppTypography.fontFamily,
      fontWeight: FontWeight.w500,
    ).copyWith(
      fontFamilyFallback: _appFontFallback,
    ),
  );
}

/// Builds the shadcn_flutter theme data with Veyra (v3) tokens, and the
/// Material 3 [ThemeData]s that stock M3 widgets read inside `ShadcnApp`
/// (wired via `ShadcnApp.materialTheme`).
///
/// Key mapping notes (light theme):
///   primary      — deep pine (#0C3A31); buttons, active nav, sidebar rail
///   muted        — mutedSurface (#EEF1F0), inputs/tiles/section blocks
///   mutedFg      — inkSecondary (#4F5A5C), de-emphasised text
///   border/input — border (#DDE3E1), 1px separator lines
///   background   — canvas (#F6F7F6), calm off-white so cards lift off it
///   foreground   — ink (#040B0C)
///   radius       — 0.5 (shadcn corner scale; M3 radii live in AppRadius)
class AppTheme {
  AppTheme._();

  // ──────────────────────────── Light (shadcn) ─────────────────────────────

  static shadcn.ThemeData light() {
    return shadcn.ThemeData(
      colorScheme: shadcn.ColorScheme(
        brightness: Brightness.light,

        // Primary — deep pine (Veyra v3)
        primary: AppColors.primary,
        primaryForeground: AppColors.onPrimary,

        // Secondary
        secondary: AppColors.secondary,
        secondaryForeground: AppColors.onSecondary,

        // Destructive — critical red
        destructive: AppColors.error,
        destructiveForeground: AppColors.onError,

        // Background & foreground — canvas + ink
        background: AppColors.canvas,
        foreground: AppColors.ink,

        // Muted — mutedSurface / inkSecondary
        muted: AppColors.mutedSurface,
        mutedForeground: AppColors.inkSecondary,

        // Card / popover — pure white so they lift off the background
        card: AppColors.card,
        cardForeground: AppColors.onSurface,
        popover: AppColors.card,
        popoverForeground: AppColors.onSurface,

        // Accent — sage tint (Veyra v3), foreground pine
        accent: const Color(0xFFEDF1E4),
        accentForeground: AppColors.primary,

        // Border / input — soft clinical line
        border: AppColors.border,
        input: AppColors.border,

        // Ring — focus ring color
        ring: AppColors.primary,

        // Chart palette
        chart1: AppColors.primary,
        chart2: const Color(0xFF2F6B5C),
        chart3: AppColors.warning,
        chart4: AppColors.inkSecondary,
        chart5: const Color(0xFF7A6A8F),
      ),
      typography: _sansFallbackTypography(),
      radius: 0.5, // 8px corners: enterprise-sharp, not square
    );
  }

  // ──────────────────────────── Dark (shadcn) ──────────────────────────────

  static shadcn.ThemeData dark() {
    return shadcn.ThemeData(
      colorScheme: shadcn.ColorScheme(
        brightness: Brightness.dark,

        // Primary
        primary: const Color(0xFF7FBFA9),
        primaryForeground: const Color(0xFF04120D),

        // Secondary
        secondary: AppColors.secondary,
        secondaryForeground: AppColors.onSecondary,

        // Destructive
        destructive: const Color(0xFFF97066),
        destructiveForeground: AppColors.onError,

        // Background & foreground — near-black navy / soft white
        background: AppColors.darkSurface,
        foreground: AppColors.darkOnSurface,

        // Muted — near-black / gray
        muted: AppColors.darkSurfaceContainer,
        mutedForeground: AppColors.darkOnSurfaceVariant,

        // Card / popover — very dark gray
        card: AppColors.darkSurfaceContainer,
        cardForeground: AppColors.darkOnSurface,
        popover: AppColors.darkSurfaceContainer,
        popoverForeground: AppColors.darkOnSurface,

        // Accent — dark pine tint
        accent: const Color(0xFF16241F),
        accentForeground: AppColors.accentSage,

        // Border / input — dark pine-gray
        border: const Color(0xFF2A3B36),
        input: const Color(0xFF2A3B36),

        // Ring
        ring: AppColors.primaryContainer,

        // Chart palette (slightly brighter for dark bg)
        chart1: const Color(0xFF7FBFA9),
        chart2: const Color(0xFF9AD1BF),
        chart3: const Color(0xFFE3B878),
        chart4: const Color(0xFFB0A3C4),
        chart5: AppColors.accentSage,
      ),
      typography: _sansFallbackTypography(),
      radius: 0.5,
    );
  }

  // ──────────────────── Material 3 ThemeData (light) ───────────────────────

  /// Full Material 3 ThemeData (UIUX_PLAN §3) for stock M3 widgets
  /// (Card, FilledButton, TextField, …) rendered inside `ShadcnApp` —
  /// wire it through `ShadcnApp.materialTheme`. Fixed brand scheme
  /// (`ColorScheme.fromSeed`, dynamic color off), Plus Jakarta Sans type
  /// scale, and the §3.3 component themes.
  static ThemeData materialLight() => _materialData(Brightness.light);

  // ──────────────────── Material 3 ThemeData (dark) ────────────────────────

  /// Dark counterpart of [materialLight]. Dark mode is not shipped in the
  /// UI until the toggle lands — every color is a semantic token so this
  /// stays a drop-in (UIUX_PLAN §1).
  static ThemeData materialDark() => _materialData(Brightness.dark);

  static ThemeData _materialData(Brightness brightness) {
    final bool isDark = brightness == Brightness.dark;
    final ColorScheme colorScheme = ColorScheme.fromSeed(
      seedColor: AppColors.primary,
      brightness: brightness,
      // Brand overrides apply to light; the dark scheme keeps the seed's
      // derived (lighter) primaries until the dark pass lands.
      primary: isDark ? null : AppColors.primary,
      onPrimary: isDark ? null : AppColors.onPrimary,
      primaryContainer: isDark ? null : AppColors.primaryContainer,
      onPrimaryContainer: isDark ? null : AppColors.onPrimaryContainer,
      secondary: isDark ? null : AppColors.secondary,
      onSecondary: isDark ? null : AppColors.onSecondary,
      error: isDark ? null : AppColors.error,
      onError: isDark ? null : AppColors.onError,
      errorContainer: isDark ? null : AppColors.errorContainer,
      onErrorContainer: isDark ? null : AppColors.onErrorContainer,
      surface: isDark ? AppColors.darkSurface : AppColors.canvas,
      onSurface: isDark ? AppColors.darkOnSurface : AppColors.ink,
      onSurfaceVariant: isDark
          ? AppColors.darkOnSurfaceVariant
          : AppColors.inkSecondary,
      outline: AppColors.outline,
      outlineVariant: AppColors.outlineVariant,
    );

    return ThemeData(
      useMaterial3: true,
      colorScheme: colorScheme,
      fontFamily: AppTypography.fontFamily,
      textTheme: AppTypography.textTheme,
      scaffoldBackgroundColor:
          isDark ? AppColors.darkSurface : AppColors.canvas,

      // Card — flat (elevation 0), 16px radius, 1px Veyra border. The
      // border rides on the shape because CardThemeData has no `side`
      // param in this Flutter version; shadows stay hairline-only (v3).
      cardTheme: CardThemeData(
        elevation: 0,
        color: isDark ? AppColors.darkSurfaceContainer : AppColors.card,
        shadowColor: AppElevation.shadowHairlineColor,
        surfaceTintColor: Colors.transparent,
        shape: RoundedRectangleBorder(
          borderRadius: AppRadius.cardRadius,
          side: BorderSide(
            color: isDark ? const Color(0xFF24312B) : AppColors.border,
          ),
        ),
      ),

      // Buttons — radius 10, brand colors, generous targets.
      filledButtonTheme: FilledButtonThemeData(
        style: ButtonStyle(
          backgroundColor: WidgetStateProperty.resolveWith(
            (states) => states.contains(WidgetState.disabled)
                ? AppColors.border
                : AppColors.primary,
          ),
          foregroundColor: WidgetStateProperty.resolveWith(
            (states) => states.contains(WidgetState.disabled)
                ? AppColors.inkMuted
                : AppColors.onPrimary,
          ),
          shape: WidgetStatePropertyAll(
            RoundedRectangleBorder(borderRadius: AppRadius.buttonRadius),
          ),
          padding: WidgetStatePropertyAll(
            const EdgeInsets.symmetric(horizontal: 20, vertical: 14),
          ),
          minimumSize: WidgetStatePropertyAll(const Size.fromHeight(50)),
          textStyle: WidgetStatePropertyAll(
            const TextStyle(fontSize: 15, fontWeight: FontWeight.w700),
          ),
        ),
      ),
      outlinedButtonTheme: OutlinedButtonThemeData(
        style: ButtonStyle(
          foregroundColor: WidgetStateProperty.resolveWith(
            (states) => states.contains(WidgetState.disabled)
                ? AppColors.inkMuted
                : AppColors.primary,
          ),
          side: WidgetStatePropertyAll(
            const BorderSide(color: AppColors.border),
          ),
          shape: WidgetStatePropertyAll(
            RoundedRectangleBorder(borderRadius: AppRadius.buttonRadius),
          ),
          padding: WidgetStatePropertyAll(
            const EdgeInsets.symmetric(horizontal: 20, vertical: 14),
          ),
          minimumSize: WidgetStatePropertyAll(const Size.fromHeight(48)),
          textStyle: WidgetStatePropertyAll(
            const TextStyle(fontSize: 14, fontWeight: FontWeight.w700),
          ),
        ),
      ),
      textButtonTheme: TextButtonThemeData(
        style: ButtonStyle(
          foregroundColor: WidgetStateProperty.resolveWith(
            (states) => states.contains(WidgetState.disabled)
                ? AppColors.inkMuted
                : AppColors.primary,
          ),
          shape: WidgetStatePropertyAll(
            RoundedRectangleBorder(borderRadius: AppRadius.buttonRadius),
          ),
          textStyle: WidgetStatePropertyAll(
            const TextStyle(fontSize: 14, fontWeight: FontWeight.w600),
          ),
        ),
      ),

      // Navigation — brand indicator at 12% alpha, 11px labels.
      navigationBarTheme: NavigationBarThemeData(
        elevation: 0,
        indicatorColor: AppColors.primary.withValues(alpha: 0.12),
        labelTextStyle: WidgetStatePropertyAll(
          const TextStyle(fontSize: 11, fontWeight: FontWeight.w600),
        ),
      ),
      navigationRailTheme: NavigationRailThemeData(
        elevation: 0,
        backgroundColor:
            isDark ? AppColors.darkSurfaceContainer : AppColors.card,
        indicatorColor: AppColors.primary.withValues(alpha: 0.12),
        selectedLabelTextStyle: TextStyle(
          fontSize: 11,
          fontWeight: FontWeight.w700,
          color: isDark ? AppColors.darkOnSurface : AppColors.ink,
        ),
        unselectedLabelTextStyle: const TextStyle(
          fontSize: 11,
          fontWeight: FontWeight.w600,
          color: AppColors.inkSecondary,
        ),
      ),

      // Inputs — filled muted surface, radius 10, no underline.
      inputDecorationTheme: InputDecorationThemeData(
        filled: true,
        fillColor:
            isDark ? AppColors.darkSurfaceContainer : AppColors.mutedSurface,
        border: OutlineInputBorder(
          borderRadius: AppRadius.inputRadius,
          borderSide: BorderSide.none,
        ),
        enabledBorder: OutlineInputBorder(
          borderRadius: AppRadius.inputRadius,
          borderSide: BorderSide.none,
        ),
        focusedBorder: OutlineInputBorder(
          borderRadius: AppRadius.inputRadius,
          borderSide: BorderSide(color: colorScheme.primary, width: 1.5),
        ),
        errorBorder: OutlineInputBorder(
          borderRadius: AppRadius.inputRadius,
          borderSide: BorderSide(color: colorScheme.error),
        ),
        focusedErrorBorder: OutlineInputBorder(
          borderRadius: AppRadius.inputRadius,
          borderSide: BorderSide(color: colorScheme.error, width: 1.5),
        ),
        contentPadding: const EdgeInsets.symmetric(
          horizontal: 14,
          vertical: 14,
        ),
        hintStyle: const TextStyle(
          fontSize: 13.5,
          fontWeight: FontWeight.w500,
          color: AppColors.inkMuted,
        ),
        prefixIconColor: AppColors.inkMuted,
        suffixIconColor: AppColors.inkMuted,
      ),

      // Tabs — 2px brand indicator, 13px w600 labels.
      tabBarTheme: TabBarThemeData(
        indicatorColor: AppColors.primary,
        dividerColor: AppColors.border,
        dividerHeight: 1.0,
        labelColor: AppColors.primary,
        unselectedLabelColor: AppColors.inkSecondary,
        labelStyle: const TextStyle(
          fontSize: 13,
          fontWeight: FontWeight.w600,
        ),
        unselectedLabelStyle: const TextStyle(
          fontSize: 13,
          fontWeight: FontWeight.w600,
        ),
      ),

      // Dialogs — radius 20.
      dialogTheme: DialogThemeData(
        backgroundColor:
            isDark ? AppColors.darkSurfaceContainer : AppColors.card,
        surfaceTintColor: Colors.transparent,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(AppRadius.xl), // 20
        ),
      ),

      // Snack bars — radius 12, ink surface.
      snackBarTheme: SnackBarThemeData(
        backgroundColor: AppColors.ink,
        contentTextStyle: const TextStyle(
          fontSize: 13,
          fontWeight: FontWeight.w500,
          color: Colors.white,
        ),
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(AppRadius.md), // 12
        ),
      ),

      // Chips — radius 8, 1px border. (Badge has no shape/side param in
      // BadgeThemeData; its 8px-radius look arrives with the Phase 1 kit.)
      chipTheme: ChipThemeData(
        side: const BorderSide(color: AppColors.border),
        shape: RoundedRectangleBorder(borderRadius: AppRadius.chipRadius),
        labelStyle: const TextStyle(
          fontSize: 12,
          fontWeight: FontWeight.w600,
        ),
      ),
      badgeTheme: BadgeThemeData(
        textStyle: const TextStyle(
          fontSize: 10,
          fontWeight: FontWeight.w700,
        ),
      ),
    );
  }
}