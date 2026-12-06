import 'package:shadcn_flutter/shadcn_flutter.dart';

import '../../theme/motion.dart';

/// Press feedback: scales to [pressedScale] while held, shows a click cursor on web.
class Pressable extends StatefulWidget {
  const Pressable({super.key, required this.child, this.onTap, this.pressedScale = 0.98});

  final Widget child;
  final VoidCallback? onTap;
  final double pressedScale;

  @override
  State<Pressable> createState() => _PressableState();
}

class _PressableState extends State<Pressable> {
  bool _down = false;

  void _set(bool v) {
    if (_down != v) setState(() => _down = v);
  }

  @override
  Widget build(BuildContext context) {
    if (widget.onTap == null) return widget.child;
    final reduced = AppMotion.reduced(context);
    return MouseRegion(
      cursor: SystemMouseCursors.click,
      child: GestureDetector(
        behavior: HitTestBehavior.opaque,
        onTapDown: (_) => _set(true),
        onTapUp: (_) => _set(false),
        onTapCancel: () => _set(false),
        onTap: widget.onTap,
        child: AnimatedScale(
          scale: (_down && !reduced) ? widget.pressedScale : 1.0,
          duration: AppMotion.fast,
          curve: AppMotion.enter,
          child: widget.child,
        ),
      ),
    );
  }
}
