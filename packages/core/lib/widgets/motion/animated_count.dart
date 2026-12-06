import 'package:shadcn_flutter/shadcn_flutter.dart';

import '../../theme/motion.dart';

/// Number that counts up to [value]. Uses tabular figures so digits don't jitter.
class AnimatedCount extends StatelessWidget {
  const AnimatedCount({
    super.key,
    required this.value,
    this.decimals = 0,
    this.prefix = '',
    this.suffix = '',
    this.style,
  });

  final num value;
  final int decimals;
  final String prefix;
  final String suffix;
  final TextStyle? style;

  @override
  Widget build(BuildContext context) {
    final s = (style ?? const TextStyle()).copyWith(
      fontFeatures: const [FontFeature.tabularFigures()],
    );
    String fmt(double v) => '$prefix${v.toStringAsFixed(decimals)}$suffix';
    if (AppMotion.reduced(context)) return Text(fmt(value.toDouble()), style: s);
    return TweenAnimationBuilder<double>(
      tween: Tween<double>(begin: 0, end: value.toDouble()),
      duration: const Duration(milliseconds: 700),
      curve: AppMotion.enter,
      builder: (context, v, _) => Text(fmt(v), style: s),
    );
  }
}
