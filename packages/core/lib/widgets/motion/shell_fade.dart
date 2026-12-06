import 'package:shadcn_flutter/shadcn_flutter.dart';

import '../../theme/motion.dart';

/// Fades its child in whenever [index] changes. Keeps the same child element
/// (no key change), so IndexedStack/StatefulShellRoute state is preserved.
class ShellFade extends StatefulWidget {
  const ShellFade({super.key, required this.index, required this.child});

  final int index;
  final Widget child;

  @override
  State<ShellFade> createState() => _ShellFadeState();
}

class _ShellFadeState extends State<ShellFade> with SingleTickerProviderStateMixin {
  late final AnimationController _c = AnimationController(
    vsync: this,
    duration: AppMotion.base,
    value: 1,
  );
  late final Animation<double> _opacity = Tween<double>(begin: 0.35, end: 1)
      .animate(CurvedAnimation(parent: _c, curve: AppMotion.enter));

  @override
  void didUpdateWidget(ShellFade oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.index != widget.index && !AppMotion.reduced(context)) {
      _c.forward(from: 0);
    }
  }

  @override
  void dispose() {
    _c.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) =>
      FadeTransition(opacity: _opacity, child: widget.child);
}
