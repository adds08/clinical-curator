import 'package:flutter/material.dart' show SelectionArea;
import 'package:go_router/go_router.dart';
import 'package:shadcn_flutter/shadcn_flutter.dart';

/// A scaffold for sub-pages that pushes full-screen (no bottom nav).
/// Shows an AppBar with back button + title.
class SubPageScaffold extends StatelessWidget {
  final String title;
  final String? subtitle;
  final Widget child;
  final List<Widget> trailing;
  final double maxContentWidth;

  const SubPageScaffold({
    super.key,
    required this.title,
    required this.child,
    this.subtitle,
    this.trailing = const [],
    this.maxContentWidth = 1200,
  });

  @override
  Widget build(BuildContext context) {
    final colors = Theme.of(context).colorScheme;

    return Scaffold(
      headers: [
        AppBar(
          padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
          backgroundColor: colors.background,
          leading: [
            IconButton.ghost(
              icon: const Icon(LucideIcons.arrowLeft, size: 20),
              onPressed: () {
                if (context.canPop()) {
                  context.pop();
                }
              },
            ),
            const SizedBox(width: 4),
            Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              mainAxisSize: MainAxisSize.min,
              children: [
                Text(
                  title,
                  style: TextStyle(
                    fontSize: 17,
                    fontWeight: FontWeight.w600,
                    color: colors.foreground,
                  ),
                ),
                if (subtitle != null)
                  Text(
                    subtitle!,
                    style: TextStyle(fontSize: 12.5, color: colors.mutedForeground),
                  ),
              ],
            ),
          ],
          trailing: trailing,
        ),
        Container(height: 1, color: colors.border),
      ],
      child: LayoutBuilder(
        builder: (context, constraints) {
          final width = constraints.maxWidth > maxContentWidth
              ? maxContentWidth
              : constraints.maxWidth;
          return Align(
            alignment: Alignment.topCenter,
            child: SizedBox(
              width: width,
              height: constraints.hasBoundedHeight ? constraints.maxHeight : null,
              child: SelectionArea(child: child),
            ),
          );
        },
      ),
    );
  }
}
