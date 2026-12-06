import 'package:flutter_animate/flutter_animate.dart';
import 'package:shadcn_flutter/shadcn_flutter.dart';

import '../../theme/motion.dart';

/// Entrance animation: fade + 12px rise. Use [index] for stagger (capped at 8).
/// Use ONLY on non-lazy children (Column sections, the first cards on a page).
/// Do NOT wrap every item of a long ListView.builder.
class FadeSlideIn extends StatelessWidget {
  const FadeSlideIn({super.key, required this.child, this.index = 0, this.offsetY = 12});

  final Widget child;
  final int index;
  final double offsetY;

  @override
  Widget build(BuildContext context) {
    if (AppMotion.reduced(context)) return child;
    final i = index.clamp(0, 8);
    return child
        .animate(delay: AppMotion.stagger * i)
        .fadeIn(duration: AppMotion.slow, curve: AppMotion.enter)
        .moveY(begin: offsetY, end: 0, duration: AppMotion.slow, curve: AppMotion.enter);
  }
}
