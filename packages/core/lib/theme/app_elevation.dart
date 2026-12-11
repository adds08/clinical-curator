import 'package:flutter/painting.dart';

/// Elevation / shadow tokens (UIUX_PLAN §3.3).
///
/// Two shadows only — borders carry surface separation; shadows are reserved
/// for genuine float (cards/sheets) and heroes.
class AppElevation {
  AppElevation._();

  /// `0 2px 10px rgba(0,0,0,.06)` — cards and sheets.
  static const Color shadowSoftColor = Color(0x0F000000);
  static const List<BoxShadow> shadowSoft = <BoxShadow>[
    BoxShadow(
      color: shadowSoftColor,
      offset: Offset(0, 2),
      blurRadius: 10,
    ),
  ];

  /// `0 8px 28px rgba(0,74,198,.28)` — hero panels (login brand panel,
  /// future HeroCard).
  static const Color shadowHeroColor = Color(0x47004AC6);
  static const List<BoxShadow> shadowHero = <BoxShadow>[
    BoxShadow(
      color: shadowHeroColor,
      offset: Offset(0, 8),
      blurRadius: 28,
    ),
  ];
}