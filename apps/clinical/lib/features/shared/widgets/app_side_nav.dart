import 'package:cc_core/constants/app_colors.dart';
import 'package:cc_core/theme/motion.dart';
import 'package:cc_core/widgets/brand/brand_mark.dart';
import 'package:shadcn_flutter/shadcn_flutter.dart';

class NavEntry {
  const NavEntry({
    required this.icon,
    required this.label,
    required this.short,
    this.badge,
    this.group,
  });
  final IconData icon;
  final String label;
  final String short;

  /// Optional count badge shown beside the label in the expanded panel.
  final int? badge;

  /// Optional section-group label for the expanded panel (Halden grouping).
  /// Entries without a group fall under the default "Workspace" header.
  final String? group;
}

/// Shell nav column (Veyra v3): a dark pine icon rail when collapsed
/// (64px, white icons, sage-tinted active tile) and a light nav panel when
/// expanded (240px, section label, count badges, pine-tinted selection).
class AppSideNav extends StatelessWidget {
  const AppSideNav({
    super.key,
    required this.entries,
    required this.selectedIndex,
    required this.onSelect,
    required this.collapsed,
    this.onToggleCollapsed,
    this.onSearch,
  });

  final List<NavEntry> entries;
  final int selectedIndex;
  final ValueChanged<int> onSelect;
  final bool collapsed;
  final VoidCallback? onToggleCollapsed;
  final VoidCallback? onSearch;

  static const double _railWidth = 64;
  static const double _panelWidth = 240;
  static const double _itemHeight = 40;
  static const double _gap = 4;

  /// Micro-label style for nav section headers (v3: 10 w700 uppercase ls .8).
  static const TextStyle _sectionLabelStyle = TextStyle(
    fontSize: 10,
    fontWeight: FontWeight.w700,
    letterSpacing: 0.8,
    color: AppColors.inkMuted,
  );

  String _groupLabel(NavEntry entry) =>
      (entry.group ?? 'Workspace').toUpperCase();

  @override
  Widget build(BuildContext context) {
    final rail = collapsed;
    return AnimatedContainer(
      duration: AppMotion.base,
      curve: AppMotion.standard,
      width: rail ? _railWidth : _panelWidth,
      decoration: BoxDecoration(
        color: rail ? AppColors.primary : AppColors.card,
        border: rail
            ? null
            : const Border(right: BorderSide(color: AppColors.border)),
      ),
      child: ClipRect(
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Padding(
              padding: EdgeInsets.fromLTRB(rail ? 16 : 18, 20, rail ? 16 : 12, 16),
              child: Row(
                children: [
                  if (rail)
                    // Glyph-only mark in white on the pine rail (the blue
                    // gradient tile belongs to the light panel).
                    const BrandMark(size: 32, showTile: false)
                  else ...[
                    const BrandMark(size: 32),
                    const SizedBox(width: 10),
                    const Expanded(child: BrandWordmark(fontSize: 15)),
                  ],
                ],
              ),
            ),
            if (onSearch != null)
              Padding(
                padding: const EdgeInsets.fromLTRB(12, 0, 12, 12),
                child: _SearchButton(rail: rail, onTap: onSearch!),
              ),
            Expanded(
              child: SingleChildScrollView(
                padding: const EdgeInsets.symmetric(horizontal: 12),
                child: Column(
                  children: [
                    for (var i = 0; i < entries.length; i++) ...[
                      if (!rail && (i == 0 || _groupLabel(entries[i]) != _groupLabel(entries[i - 1])))
                        Padding(
                          padding: EdgeInsets.only(
                              left: 4, bottom: 6, top: i == 0 ? 0 : 12),
                          child: Align(
                            alignment: Alignment.centerLeft,
                            child: Text(
                              _groupLabel(entries[i]),
                              style: _sectionLabelStyle,
                            ),
                          ),
                        ),
                      Padding(
                        padding: const EdgeInsets.only(bottom: _gap),
                        child: _SideNavTile(
                          entry: entries[i],
                          selected: i == selectedIndex,
                          rail: rail,
                          onTap: () => onSelect(i),
                        ),
                      ),
                    ],
                  ],
                ),
              ),
            ),
            if (onToggleCollapsed != null)
              Padding(
                padding: const EdgeInsets.all(12),
                child: _SideNavTile(
                  entry: NavEntry(
                    icon: rail ? LucideIcons.panelLeftOpen : LucideIcons.panelLeftClose,
                    label: 'Collapse',
                    short: 'Collapse',
                  ),
                  selected: false,
                  rail: rail,
                  onTap: onToggleCollapsed!,
                ),
              ),
          ],
        ),
      ),
    );
  }
}


class _SearchButton extends StatelessWidget {
  const _SearchButton({required this.rail, required this.onTap});
  final bool rail;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final fg =
        rail ? Colors.white.withValues(alpha: 0.65) : AppColors.inkMuted;
    return MouseRegion(
      cursor: SystemMouseCursors.click,
      child: GestureDetector(
        onTap: onTap,
        child: Container(
          height: 36,
          padding: const EdgeInsets.symmetric(horizontal: 10),
          decoration: BoxDecoration(
            color: rail
                ? Colors.white.withValues(alpha: 0.08)
                : AppColors.mutedSurface,
            borderRadius: BorderRadius.circular(10),
            border: rail
                ? Border.all(color: Colors.white.withValues(alpha: 0.12))
                : null,
          ),
          child: Row(
            mainAxisAlignment: rail ? MainAxisAlignment.center : MainAxisAlignment.start,
            children: [
              Icon(LucideIcons.search, size: 16, color: fg),
              if (!rail) ...[
                const SizedBox(width: 8),
                const Expanded(
                  child: Text('Search…',
                      maxLines: 1,
                      softWrap: false,
                      overflow: TextOverflow.clip,
                      style: TextStyle(fontSize: 13, color: AppColors.inkMuted)),
                ),
                const Text(
                  '⌘K',
                  style: TextStyle(
                    fontSize: 10.5,
                    fontWeight: FontWeight.w700,
                    color: AppColors.inkMuted,
                  ),
                ),
              ],
            ],
          ),
        ),
      ),
    );
  }
}

/// One sidebar item, built on shadcn's [Button] so hover/press/focus states
/// come from the design system (no hand-rolled hover state = no flicker).
/// On the pine rail the selected tile is a sage-tinted rounded square with a
/// pine icon; on the light panel the selected row is a pine-tinted pill with
/// a count badge.
class _SideNavTile extends StatelessWidget {
  const _SideNavTile({
    required this.entry,
    required this.selected,
    required this.rail,
    required this.onTap,
  });

  final NavEntry entry;
  final bool selected;
  final bool rail;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final Color iconColor;
    final Color labelColor;
    final Color bg;
    final Color hover;
    if (rail) {
      iconColor = selected
          ? AppColors.primary
          : Colors.white.withValues(alpha: 0.72);
      labelColor = Colors.white;
      bg = selected ? AppColors.accentSage : Colors.transparent;
      hover = selected
          ? AppColors.accentSage
          : Colors.white.withValues(alpha: 0.08);
    } else {
      iconColor = selected ? AppColors.primary : AppColors.inkSecondary;
      labelColor = selected ? AppColors.primary : AppColors.ink;
      bg = selected ? AppColors.primaryContainer : Colors.transparent;
      hover = selected
          ? AppColors.primary.withValues(alpha: 0.16)
          : AppColors.mutedSurface;
    }
    final style = ButtonStyle.ghost().withBackgroundColor(
      color: bg,
      hoverColor: hover,
    );
    return Semantics(
      selected: selected,
      child: SizedBox(
        height: AppSideNav._itemHeight,
        child: Button(
          style: style,
          onPressed: onTap,
          alignment: rail ? Alignment.center : Alignment.centerLeft,
          child: Row(
            mainAxisSize: rail ? MainAxisSize.min : MainAxisSize.max,
            children: [
              Icon(entry.icon, size: 18, color: iconColor),
              if (!rail) ...[
                const SizedBox(width: 12),
                Expanded(
                  child: Text(
                    entry.label,
                    maxLines: 1,
                    softWrap: false,
                    overflow: TextOverflow.clip,
                    style: TextStyle(
                      fontSize: 13.5,
                      fontWeight: selected ? FontWeight.w600 : FontWeight.w500,
                      color: labelColor,
                    ),
                  ),
                ),
                if (entry.badge != null) ...[
                  const SizedBox(width: 6),
                  Container(
                    padding: const EdgeInsets.symmetric(
                        horizontal: 6, vertical: 1.5),
                    decoration: BoxDecoration(
                      color: selected ? AppColors.card : AppColors.mutedSurface,
                      borderRadius: BorderRadius.circular(8),
                    ),
                    child: Text(
                      '${entry.badge}',
                      style: TextStyle(
                        fontSize: 10.5,
                        fontWeight: FontWeight.w700,
                        color: selected
                            ? AppColors.primary
                            : AppColors.inkSecondary,
                      ),
                    ),
                  ),
                ],
              ],
            ],
          ),
        ),
      ),
    );
  }
}