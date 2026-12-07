import 'package:shadcn_flutter/shadcn_flutter.dart';

import '../utils/responsive.dart';

/// Standard page padding for top-level tab pages.
EdgeInsets pagePadding(BuildContext context) =>
    windowSizeOf(context) == WindowSize.compact
        ? const EdgeInsets.fromLTRB(16, 16, 16, 24)
        : const EdgeInsets.fromLTRB(32, 28, 32, 32);

/// Centres page content with a max width. Wrap the scrollable's child with this.
class PageBody extends StatelessWidget {
  const PageBody({super.key, required this.child, this.maxWidth = 1200});
  final Widget child;
  final double maxWidth;

  @override
  Widget build(BuildContext context) => LayoutBuilder(
        builder: (context, c) {
          final w = c.maxWidth.isFinite && c.maxWidth < maxWidth ? c.maxWidth : maxWidth;
          return Align(
            alignment: Alignment.topCenter,
            child: SizedBox(width: w, child: child),
          );
        },
      );
}

/// One action in a page header.
class PageAction {
  const PageAction({required this.label, required this.icon, required this.onPressed, this.primary = true});
  final String label;
  final IconData icon;
  final VoidCallback onPressed;
  final bool primary;
}

/// Standard top-level page header: title, optional subtitle/badge, actions on the right.
/// On compact widths actions collapse to icon-only buttons.
class PageHeader extends StatelessWidget {
  const PageHeader({
    super.key,
    required this.title,
    this.subtitle,
    this.badge,
    this.titleTrailing,
    this.actions = const [],
    this.trailing,
  });

  /// Non-button widget shown at the far right (e.g. a sync chip).
  final Widget? trailing;
  final String title;
  final String? subtitle;
  final Widget? badge;
  final Widget? titleTrailing;
  final List<PageAction> actions;

  @override
  Widget build(BuildContext context) {
    final colors = Theme.of(context).colorScheme;
    final compact = windowSizeOf(context) == WindowSize.compact;
    return Padding(
      padding: const EdgeInsets.only(bottom: 24),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.center,
        children: [
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              mainAxisSize: MainAxisSize.min,
              children: [
                Row(
                  children: [
                    Flexible(
                      child: Text(
                        title,
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: TextStyle(
                          fontSize: compact ? 22 : 26,
                          fontWeight: FontWeight.w700,
                          letterSpacing: -0.5,
                          color: colors.foreground,
                        ),
                      ),
                    ),
                    if (badge != null) ...[const SizedBox(width: 10), badge!],
                    if (titleTrailing != null) ...[const SizedBox(width: 6), titleTrailing!],
                  ],
                ),
                if (subtitle != null) ...[
                  const SizedBox(height: 4),
                  Text(
                    subtitle!,
                    maxLines: 2,
                    overflow: TextOverflow.ellipsis,
                    style: TextStyle(fontSize: 13.5, height: 1.4, color: colors.mutedForeground),
                  ),
                ],
              ],
            ),
          ),
          for (final a in actions) ...[
            const SizedBox(width: 8),
            _ActionButton(action: a, compact: compact),
          ],
          if (trailing != null) ...[const SizedBox(width: 8), trailing!],
        ],
      ),
    );
  }
}

class _ActionButton extends StatelessWidget {
  const _ActionButton({required this.action, required this.compact});
  final PageAction action;
  final bool compact;

  @override
  Widget build(BuildContext context) {
    final icon = Icon(action.icon, size: 16);
    if (compact) {
      return action.primary
          ? PrimaryButton(onPressed: action.onPressed, density: ButtonDensity.icon, child: icon)
          : OutlineButton(onPressed: action.onPressed, density: ButtonDensity.icon, child: icon);
    }
    final child = Row(
      mainAxisSize: MainAxisSize.min,
      children: [icon, const SizedBox(width: 8), Text(action.label)],
    );
    return action.primary
        ? PrimaryButton(onPressed: action.onPressed, child: child)
        : OutlineButton(onPressed: action.onPressed, child: child);
  }
}
