import 'package:cc_core/theme/motion.dart';
import 'package:cc_core/widgets/brand/brand_mark.dart';
import 'package:shadcn_flutter/shadcn_flutter.dart';

class NavEntry {
  const NavEntry({required this.icon, required this.label, required this.short});
  final IconData icon;
  final String label;
  final String short;
}

/// Sidebar (240px) or collapsed rail (72px) with a sliding active indicator.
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

  static const double _itemHeight = 40;
  static const double _gap = 4;

  @override
  Widget build(BuildContext context) {
    final colors = Theme.of(context).colorScheme;
    return AnimatedContainer(
      duration: AppMotion.base,
      curve: AppMotion.standard,
      width: collapsed ? 72 : 240,
      decoration: BoxDecoration(
        color: colors.card,
        border: Border(right: BorderSide(color: colors.border)),
      ),
      child: ClipRect(
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Padding(
              padding: EdgeInsets.fromLTRB(collapsed ? 20 : 18, 20, 12, 16),
              child: Row(
                children: [
                  const BrandMark(size: 32),
                  if (!collapsed) ...[
                    const SizedBox(width: 10),
                    const Expanded(child: BrandWordmark(fontSize: 15)),
                  ],
                ],
              ),
            ),
            if (onSearch != null)
              Padding(
                padding: const EdgeInsets.fromLTRB(12, 0, 12, 12),
                child: _SearchButton(collapsed: collapsed, onTap: onSearch!),
              ),
            Expanded(
              child: SingleChildScrollView(
                padding: const EdgeInsets.symmetric(horizontal: 12),
                child: Stack(
                  children: [
                    AnimatedPositioned(
                      duration: AppMotion.base,
                      curve: AppMotion.standard,
                      top: selectedIndex * (_itemHeight + _gap),
                      left: 0,
                      right: 0,
                      height: _itemHeight,
                      child: DecoratedBox(
                        decoration: BoxDecoration(
                          color: colors.primary.withValues(alpha: 0.10),
                          borderRadius: BorderRadius.circular(10),
                        ),
                      ),
                    ),
                    Column(
                      children: [
                        for (var i = 0; i < entries.length; i++)
                          Padding(
                            padding: const EdgeInsets.only(bottom: _gap),
                            child: _SideNavTile(
                              entry: entries[i],
                              selected: i == selectedIndex,
                              collapsed: collapsed,
                              onTap: () => onSelect(i),
                            ),
                          ),
                      ],
                    ),
                  ],
                ),
              ),
            ),
            if (onToggleCollapsed != null)
              Padding(
                padding: const EdgeInsets.all(12),
                child: _SideNavTile(
                  entry: NavEntry(
                    icon: collapsed ? LucideIcons.panelLeftOpen : LucideIcons.panelLeftClose,
                    label: 'Collapse',
                    short: 'Collapse',
                  ),
                  selected: false,
                  collapsed: collapsed,
                  onTap: onToggleCollapsed!,
                ),
              ),
          ],
        ),
      ),
    );
  }
}

class _SideNavTile extends StatefulWidget {
  const _SideNavTile({
    required this.entry,
    required this.selected,
    required this.collapsed,
    required this.onTap,
  });

  final NavEntry entry;
  final bool selected;
  final bool collapsed;
  final VoidCallback onTap;

  @override
  State<_SideNavTile> createState() => _SideNavTileState();
}

class _SideNavTileState extends State<_SideNavTile> {
  bool _hover = false;

  @override
  Widget build(BuildContext context) {
    final colors = Theme.of(context).colorScheme;
    final fg = widget.selected
        ? colors.primary
        : (_hover ? colors.foreground : colors.mutedForeground);
    return Semantics(
      button: true,
      selected: widget.selected,
      label: widget.entry.label,
      child: MouseRegion(
        cursor: SystemMouseCursors.click,
        onEnter: (_) => setState(() => _hover = true),
        onExit: (_) => setState(() => _hover = false),
        child: GestureDetector(
          behavior: HitTestBehavior.opaque,
          onTap: widget.onTap,
          child: AnimatedContainer(
            duration: AppMotion.fast,
            height: AppSideNav._itemHeight,
            padding: const EdgeInsets.symmetric(horizontal: 12),
            decoration: BoxDecoration(
              color: (_hover && !widget.selected) ? colors.muted : const Color(0x00000000),
              borderRadius: BorderRadius.circular(10),
            ),
            child: Row(
              mainAxisAlignment:
                  widget.collapsed ? MainAxisAlignment.center : MainAxisAlignment.start,
              children: [
                Icon(widget.entry.icon, size: 18, color: fg),
                if (!widget.collapsed) ...[
                  const SizedBox(width: 12),
                  Expanded(
                    child: Text(
                      widget.entry.label,
                      maxLines: 1,
                      softWrap: false,
                      overflow: TextOverflow.clip,
                      style: TextStyle(
                        fontSize: 14,
                        fontWeight: widget.selected ? FontWeight.w600 : FontWeight.w500,
                        color: fg,
                      ),
                    ),
                  ),
                ],
              ],
            ),
          ),
        ),
      ),
    );
  }
}

class _SearchButton extends StatelessWidget {
  const _SearchButton({required this.collapsed, required this.onTap});
  final bool collapsed;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final colors = Theme.of(context).colorScheme;
    return MouseRegion(
      cursor: SystemMouseCursors.click,
      child: GestureDetector(
        onTap: onTap,
        child: Container(
          height: 36,
          padding: const EdgeInsets.symmetric(horizontal: 10),
          decoration: BoxDecoration(
            color: colors.muted,
            borderRadius: BorderRadius.circular(10),
            border: Border.all(color: colors.border),
          ),
          child: Row(
            mainAxisAlignment: collapsed ? MainAxisAlignment.center : MainAxisAlignment.start,
            children: [
              Icon(LucideIcons.search, size: 16, color: colors.mutedForeground),
              if (!collapsed) ...[
                const SizedBox(width: 8),
                Expanded(
                  child: Text('Search…',
                      maxLines: 1,
                      softWrap: false,
                      overflow: TextOverflow.clip,
                      style: TextStyle(fontSize: 13, color: colors.mutedForeground)),
                ),
                Text('Ctrl K', style: TextStyle(fontSize: 11, color: colors.mutedForeground)),
              ],
            ],
          ),
        ),
      ),
    );
  }
}
