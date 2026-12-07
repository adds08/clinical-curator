import 'package:flutter/material.dart';
import 'package:shadcn_flutter/shadcn_flutter.dart' as shadcn;
import '../constants/app_colors.dart';
import '../constants/app_typography.dart';
import '../constants/app_radius.dart';

/// Fallback font families applied to every shadcn `Typography.sans` style —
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
  // Geist (bundled with shadcn_flutter, works offline), one step bolder than
  // default for a confident enterprise feel, with Devanagari/emoji
  // fallbacks so Nepali names and notes keep rendering.
  return shadcn.Typography.geist(
    sans: const TextStyle(
      fontFamily: 'GeistSans',
      package: 'shadcn_flutter',
      fontWeight: FontWeight.w500,
    ).copyWith(
      fontFamilyFallback: _appFontFallback,
    ),
  );
}

/// Builds the shadcn_flutter theme data with Clinical Precision Framework tokens.
///
/// Key mapping notes (light theme):
///   muted        — slate-100 (#F1F5F9), a very light neutral for muted surfaces
///   mutedFg      — slate-500 (#64748B), readable but de-emphasised text
///   accent       — blue-50  (#EFF6FF), the lightest primary tint for highlights
///   accentFg     — primary blue, so accented text pops
///   border       — slate-200 (#E2E8F0), almost invisible separator lines
///   input        — slate-300 (#CBD5E1), subtle input field borders
///   background   — very faint off-white (#F8FAFC) so cards lift off it
///   radius       — 0.5 (tighter corners = more professional feel)
class AppTheme {
  AppTheme._();

  // ──────────────────────────── Light ────────────────────────────

  static shadcn.ThemeData light() {
    return shadcn.ThemeData(
      colorScheme: shadcn.ColorScheme(
        brightness: Brightness.light,

        // Primary
        primary: const Color(0xFF2563EB),
        primaryForeground: AppColors.onPrimary,

        // Secondary
        secondary: AppColors.secondary,
        secondaryForeground: AppColors.onSecondary,

        // Destructive
        destructive: AppColors.error,
        destructiveForeground: AppColors.onError,

        // Background & foreground — faint off-white (slate-50)
        background: const Color(0xFFF8FAFC),
        foreground: AppColors.onSurface,

        // Muted — light neutral (slate-100 / slate-500)
        muted: const Color(0xFFF1F5F9),
        mutedForeground: const Color(0xFF64748B),

        // Card / popover — pure white so they lift off the background
        card: Colors.white,
        cardForeground: AppColors.onSurface,
        popover: Colors.white,
        popoverForeground: AppColors.onSurface,

        // Accent — very light primary tint (blue-50)
        accent: const Color(0xFFDBEAFE),
        accentForeground: AppColors.primary,

        // Border / input — almost invisible for no-line rule
        border: const Color(0xFFE2E8F0), // soft clinical line
        input: const Color(0xFFE2E8F0), // soft input border

        // Ring — focus ring color
        ring: AppColors.primary,

        // Chart palette
        chart1: const Color(0xFF2563EB),
        chart2: const Color(0xFF14B8A6),
        chart3: const Color(0xFFF59E0B),
        chart4: const Color(0xFF64748B),
        chart5: const Color(0xFF7C3AED),
      ),
      typography: _sansFallbackTypography(),
      radius: 0.5, // 8px corners: enterprise-sharp, not square
    );
  }

  // ──────────────────────────── Dark ─────────────────────────────

  static shadcn.ThemeData dark() {
    return shadcn.ThemeData(
      colorScheme: shadcn.ColorScheme(
        brightness: Brightness.dark,

        // Primary
        primary: const Color(0xFF3B82F6),
        primaryForeground: AppColors.onPrimary,

        // Secondary
        secondary: AppColors.secondary,
        secondaryForeground: AppColors.onSecondary,

        // Destructive
        destructive: const Color(0xFFF87171),
        destructiveForeground: AppColors.onError,

        // Background & foreground — pure black / white
        background: const Color(0xFF0B1220),
        foreground: const Color(0xFFE2E8F0),

        // Muted — near-black / gray
        muted: const Color(0xFF1E293B),
        mutedForeground: const Color(0xFF94A3B8),

        // Card / popover — very dark gray
        card: const Color(0xFF1E293B),
        cardForeground: const Color(0xFFE2E8F0),
        popover: const Color(0xFF1E293B),
        popoverForeground: const Color(0xFFE2E8F0),

        // Accent — dark blue
        accent: const Color(0xFF1E293B),
        accentForeground: const Color(0xFFBFDBFE),

        // Border / input — dark gray
        border: const Color(0xFF334155),
        input: const Color(0xFF334155),

        // Ring
        ring: AppColors.primaryContainer,

        // Chart palette (slightly brighter for dark bg)
        chart1: const Color(0xFF3B82F6),
        chart2: const Color(0xFF22D3EE),
        chart3: const Color(0xFFFBBF24),
        chart4: const Color(0xFFA78BFA),
        chart5: const Color(0xFF34D399),
      ),
      typography: _sansFallbackTypography(),
      radius: 0.5,
    );
  }

  // ──────────────────── Material fallback (light) ────────────────

  /// Material ThemeData for widgets that need it (e.g., flutter_map, fl_chart).
  static ThemeData materialLight() {
    return ThemeData(
      useMaterial3: true,
      colorScheme: ColorScheme.fromSeed(
        seedColor: AppColors.primary,
        primary: const Color(0xFF2563EB),
        secondary: AppColors.secondary,
        error: AppColors.error,
        surface: const Color(0xFFF8FAFC),
        onSurface: AppColors.onSurface,
        brightness: Brightness.light,
      ),
      textTheme: AppTypography.textTheme,
      scaffoldBackgroundColor: const Color(0xFFF8FAFC),
      cardTheme: CardThemeData(
        elevation: 0,
        color: const Color(0xFFF1F5F9),
        shape: RoundedRectangleBorder(
          borderRadius: AppRadius.cardRadius,
        ),
      ),
    );
  }

  // ──────────────────── Material fallback (dark) ─────────────────

  static ThemeData materialDark() {
    return ThemeData(
      useMaterial3: true,
      colorScheme: ColorScheme.fromSeed(
        seedColor: AppColors.primary,
        primary: const Color(0xFF3B82F6),
        secondary: AppColors.secondary,
        error: AppColors.error,
        surface: const Color(0xFF0B1220),
        onSurface: const Color(0xFFE2E8F0),
        brightness: Brightness.dark,
      ),
      textTheme: AppTypography.textTheme,
      scaffoldBackgroundColor: const Color(0xFF0B1220),
      cardTheme: CardThemeData(
        elevation: 0,
        color: const Color(0xFF1E293B),
        shape: RoundedRectangleBorder(
          borderRadius: AppRadius.cardRadius,
        ),
      ),
    );
  }
}
