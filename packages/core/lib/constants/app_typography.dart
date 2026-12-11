import 'package:flutter/material.dart';

/// Fallback font families applied to every text style — lets the engine
/// render Devanagari (Nepali) input + emoji without the "Could not find a
/// set of Noto fonts" warning. Order matters: Devanagari first (user-entered
/// Nepali patient names/notes), then broad multi-script coverage for
/// anything else.
const List<String> _fontFallback = <String>[
  'Noto Sans Devanagari',
  'Noto Sans',
  'Noto Color Emoji',
  'Apple Color Emoji',
];

/// Clinical Precision Framework — Typography Scale
/// Font: Plus Jakarta Sans (bundled static weights, OFL — UIUX_PLAN §3.2).
///
/// Scale roles: page title 22–26/w800/ls−0.3 · section 15–16/w700 ·
/// body 13–14/w500 · caption 10–12/w600 · micro-label 10/w700 uppercase
/// ls0.9 · bento stat 33/w800.
class AppTypography {
  AppTypography._();

  /// Bundled font family (declared in each app's `fonts:` pubspec section).
  static const String fontFamily = 'Plus Jakarta Sans';

  static TextTheme get textTheme => _plusJakartaSans(
        const TextTheme(
          displayLarge: TextStyle(
            fontSize: 57,
            fontWeight: FontWeight.w800,
            letterSpacing: -0.25,
            height: 1.12,
          ),
          displayMedium: TextStyle(
            fontSize: 45,
            fontWeight: FontWeight.w800,
            letterSpacing: -0.5,
            height: 1.16,
          ),
          // Bento stat role (33/w800 per UIUX_PLAN §3.2).
          displaySmall: TextStyle(
            fontSize: 33,
            fontWeight: FontWeight.w800,
            letterSpacing: -0.5,
            height: 1.22,
          ),
          headlineLarge: TextStyle(
            fontSize: 28,
            fontWeight: FontWeight.w800,
            letterSpacing: -0.3,
            height: 1.25,
          ),
          // Page title upper bound (26/w800/ls−0.3).
          headlineMedium: TextStyle(
            fontSize: 26,
            fontWeight: FontWeight.w800,
            letterSpacing: -0.3,
            height: 1.29,
          ),
          // Page title (24/w800/ls−0.3).
          headlineSmall: TextStyle(
            fontSize: 24,
            fontWeight: FontWeight.w800,
            letterSpacing: -0.3,
            height: 1.33,
          ),
          // Page title lower bound (22/w800/ls−0.3).
          titleLarge: TextStyle(
            fontSize: 22,
            fontWeight: FontWeight.w800,
            letterSpacing: -0.3,
            height: 1.27,
          ),
          // Section (16/w700).
          titleMedium: TextStyle(
            fontSize: 16,
            fontWeight: FontWeight.w700,
            letterSpacing: 0.1,
            height: 1.5,
          ),
          // Section (15/w700).
          titleSmall: TextStyle(
            fontSize: 15,
            fontWeight: FontWeight.w700,
            letterSpacing: 0.1,
            height: 1.43,
          ),
          // Body (14/w500).
          bodyLarge: TextStyle(
            fontSize: 14,
            fontWeight: FontWeight.w500,
            letterSpacing: 0.15,
            height: 1.5,
          ),
          // Body (14/w500).
          bodyMedium: TextStyle(
            fontSize: 14,
            fontWeight: FontWeight.w500,
            letterSpacing: 0.2,
            height: 1.43,
          ),
          // Body (13/w500).
          bodySmall: TextStyle(
            fontSize: 13,
            fontWeight: FontWeight.w500,
            letterSpacing: 0.2,
            height: 1.33,
          ),
          // Caption (12/w600).
          labelLarge: TextStyle(
            fontSize: 12,
            fontWeight: FontWeight.w600,
            letterSpacing: 0.4,
            height: 1.33,
          ),
          // Caption (11/w600).
          labelMedium: TextStyle(
            fontSize: 11,
            fontWeight: FontWeight.w600,
            letterSpacing: 0.5,
            height: 1.33,
          ),
          // Caption (10/w600).
          labelSmall: TextStyle(
            fontSize: 10,
            fontWeight: FontWeight.w600,
            letterSpacing: 0.5,
            height: 1.45,
          ),
        ),
      );

  /// Micro-label (UIUX_PLAN §3.2): 10 / w700 / uppercase / ls 0.9.
  /// TextStyle has no case transform — apply `.toUpperCase()` at the
  /// call site.
  static const TextStyle microLabel = TextStyle(
    fontSize: 10,
    fontWeight: FontWeight.w700,
    letterSpacing: 0.9,
  );
}

TextTheme _plusJakartaSans(TextTheme t) => t.apply(
      fontFamily: AppTypography.fontFamily,
      fontFamilyFallback: _fontFallback,
    );