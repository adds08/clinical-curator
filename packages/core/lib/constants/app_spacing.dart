/// Clinical Precision Framework — Spacing & Sizing Tokens
class AppSpacing {
  AppSpacing._();

  static const double xs = 4.0;
  static const double sm = 8.0;
  static const double md = 12.0;
  static const double lg = 16.0;
  static const double xl = 20.0;
  static const double xxl = 24.0;
  static const double xxxl = 32.0;
  static const double section = 40.0;

  /// Single max content width for every page body — replaces the
  /// 1180/1200/1440 drift (UIUX_PLAN §3.3).
  static const double contentMaxWidth = 1200.0;
}
