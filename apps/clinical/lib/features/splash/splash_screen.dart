import 'dart:async';

import 'package:cc_core/constants/brand_colors.dart';
import 'package:cc_core/theme/motion.dart';
import 'package:cc_core/widgets/brand/brand_mark.dart';
import 'package:shadcn_flutter/shadcn_flutter.dart';

class SplashScreen extends StatefulWidget {
  const SplashScreen({super.key});

  @override
  State<SplashScreen> createState() => _SplashScreenState();
}

class _SplashScreenState extends State<SplashScreen> with SingleTickerProviderStateMixin {
  late final AnimationController _c = AnimationController(
    vsync: this,
    duration: const Duration(milliseconds: 1100),
  );

  late final Animation<double> _beat = TweenSequence<double>([
    TweenSequenceItem(tween: Tween(begin: 1.0, end: 1.05), weight: 1),
    TweenSequenceItem(tween: Tween(begin: 1.05, end: 1.0), weight: 1),
  ]).animate(CurvedAnimation(parent: _c, curve: const Interval(0.0, 0.45, curve: Curves.easeInOut)));

  late final Animation<double> _glow =
      CurvedAnimation(parent: _c, curve: const Interval(0.05, 0.60, curve: Curves.easeInOut));

  late final Animation<double> _lift = Tween<double>(begin: 0, end: -8)
      .animate(CurvedAnimation(parent: _c, curve: const Interval(0.45, 0.85, curve: Curves.easeOutCubic)));

  late final Animation<double> _word =
      CurvedAnimation(parent: _c, curve: const Interval(0.50, 1.0, curve: Curves.easeOutCubic));

  Timer? _slowTimer;
  bool _showSpinner = false;
  bool _started = false;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (_started) return;
    _started = true;
    if (AppMotion.reduced(context)) {
      _c.value = 1;
    } else {
      _c.forward();
    }
    _slowTimer = Timer(const Duration(milliseconds: 1600), () {
      if (mounted) setState(() => _showSpinner = true);
    });
  }

  @override
  void dispose() {
    _slowTimer?.cancel();
    _c.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(child: DecoratedBox(
      decoration: const BoxDecoration(
        gradient: LinearGradient(
          begin: Alignment.topLeft,
          end: Alignment.bottomRight,
          colors: [BrandColors.blue, BrandColors.teal],
        ),
      ),
      child: Center(
        child: AnimatedBuilder(
          animation: _c,
          builder: (context, _) {
            final g = _glow.value;
            return Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                Transform.translate(
                  offset: Offset(0, _lift.value),
                  child: Transform.scale(
                    scale: _beat.value,
                    child: BrandMark(size: 88, showTile: false, pulseHighlight: (g > 0 && g < 1) ? g : null),
                  ),
                ),
                const SizedBox(height: 20),
                Opacity(
                  opacity: _word.value,
                  child: Transform.translate(
                    offset: Offset(0, 8 * (1 - _word.value)),
                    child: const BrandWordmark(fontSize: 22, color: Color(0xFFFFFFFF)),
                  ),
                ),
                const SizedBox(height: 28),
                SizedBox(
                  height: 18,
                  child: AnimatedOpacity(
                    opacity: _showSpinner ? 1 : 0,
                    duration: AppMotion.base,
                    child: const IconTheme(
                      data: IconThemeData(color: Color(0xFFFFFFFF)),
                      child: SizedBox.square(
                        dimension: 18,
                        child: CircularProgressIndicator(strokeWidth: 2),
                      ),
                    ),
                  ),
                ),
              ],
            );
          },
        ),
      ),
    ));
  }
}
