import 'package:shadcn_flutter/shadcn_flutter.dart';

/// Clinical Precision Framework — Border Radius Tokens
/// Radii per docs/UIUX_PLAN.md §3.3: card 16 / hero 20 / input 10 /
/// button 10 / chip 8 / sheet 20.
class AppRadius {
  AppRadius._();

  static const double xs = 6.0;
  static const double sm = 8.0;

  /// Form controls & buttons (inputs, filled/outlined/text buttons).
  static const double control = 10.0;

  static const double md = 12.0;
  static const double lg = 16.0;
  static const double xl = 20.0;
  static const double xxl = 24.0;
  static const double xxxl = 28.0;

  static BorderRadius get cardRadius => BorderRadius.circular(lg);      // 16
  static BorderRadius get bentoRadius => BorderRadius.circular(lg);     // 16
  static BorderRadius get buttonRadius => BorderRadius.circular(control); // 10 (was 12)
  static BorderRadius get chipRadius => BorderRadius.circular(sm);      // 8
  static BorderRadius get inputRadius => BorderRadius.circular(control);  // 10 (was 12)
  static BorderRadius get heroRadius => BorderRadius.circular(xl);      // 20 (new)
  static BorderRadius get iconRadius => BorderRadius.circular(md);      // 12
  static BorderRadius get sheetRadius => const BorderRadius.vertical(
        top: Radius.circular(20),
      );
}