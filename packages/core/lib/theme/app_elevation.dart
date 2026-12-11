import 'package:flutter/painting.dart';

/// Elevation / shadow tokens (Veyra v3).
///
/// Borders carry surface separation; shadows are hairline-only. No heavy
/// shadows — cards stay flat with a 1px #DDE3E1 border plus an optional
/// `0 1px 2px rgba(4,11,12,.04)` hairline.
class AppElevation {
  AppElevation._();

  /// `0 1px 2px rgba(4,11,12,.04)` — the only shadow Veyra cards use.
  static const Color shadowHairlineColor = Color(0x0A040B0C);
  static const List<BoxShadow> shadowHairline = <BoxShadow>[
    BoxShadow(
      color: shadowHairlineColor,
      offset: Offset(0, 1),
      blurRadius: 2,
    ),
  ];

  /// `0 2px 8px rgba(4,11,12,.05)` — cards/sheets that opt into a lift.
  static const Color shadowSoftColor = Color(0x0D040B0C);
  static const List<BoxShadow> shadowSoft = <BoxShadow>[
    BoxShadow(
      color: shadowSoftColor,
      offset: Offset(0, 2),
      blurRadius: 8,
    ),
  ];

  /// `0 8px 28px` — hero panels (login brand panel, future HeroCard).
  /// Still brand-blue: the login gradient comes from `BrandColors` (not yet
  /// re-tokened), so this shadow keeps matching it until that pass lands.
  static const Color shadowHeroColor = Color(0x47004AC6);
  static const List<BoxShadow> shadowHero = <BoxShadow>[
    BoxShadow(
      color: shadowHeroColor,
      offset: Offset(0, 8),
      blurRadius: 28,
    ),
  ];
}