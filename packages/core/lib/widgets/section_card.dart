import 'package:shadcn_flutter/shadcn_flutter.dart';

/// Titled bordered section used on dashboards/tabs. Optional trailing action (e.g. "View all").
class SectionCard extends StatelessWidget {
  const SectionCard({
    super.key,
    required this.title,
    required this.child,
    this.icon,
    this.badge,
    this.actionLabel,
    this.onAction,
    this.padding = const EdgeInsets.all(16),
  });

  final String title;
  final Widget child;
  final IconData? icon;
  final Widget? badge;
  final String? actionLabel;
  final VoidCallback? onAction;
  final EdgeInsets padding;

  @override
  Widget build(BuildContext context) {
    final colors = Theme.of(context).colorScheme;
    return Container(
      decoration: BoxDecoration(
        color: colors.card,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: colors.border),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 14, 8, 10),
            child: Row(
              children: [
                if (icon != null) ...[
                  Icon(icon, size: 16, color: colors.mutedForeground),
                  const SizedBox(width: 8),
                ],
                Text(title, style: TextStyle(fontSize: 15, fontWeight: FontWeight.w600, color: colors.foreground)),
                if (badge != null) ...[const SizedBox(width: 8), badge!],
                const Spacer(),
                if (actionLabel != null && onAction != null)
                  GhostButton(
                    onPressed: onAction,
                    child: Row(mainAxisSize: MainAxisSize.min, children: [
                      Text(actionLabel!, style: const TextStyle(fontSize: 13)),
                      const SizedBox(width: 4),
                      const Icon(LucideIcons.chevronRight, size: 14),
                    ]),
                  ),
              ],
            ),
          ),
          Container(height: 1, color: colors.border),
          Padding(padding: padding, child: child),
        ],
      ),
    );
  }
}
