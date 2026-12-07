import 'dart:math' as math;

import 'package:cc_core/constants/brand_colors.dart';
import 'package:cc_core/theme/motion.dart';
import 'package:shadcn_flutter/shadcn_flutter.dart';

import '../data/patient_onboarding_data.dart';

const _white = Color(0xFFFFFFFF);

/// Brand-gradient illustration panel: frosted icon tile, pulsing rings and
/// slowly orbiting accent dots. Same visual language as the splash/login.
class OnboardingHero extends StatefulWidget {
  const OnboardingHero({super.key, required this.icon, this.rounded = true});

  final IconData icon;
  final bool rounded;

  @override
  State<OnboardingHero> createState() => _OnboardingHeroState();
}

class _OnboardingHeroState extends State<OnboardingHero> with TickerProviderStateMixin {
  late final AnimationController _loop =
      AnimationController(vsync: this, duration: const Duration(milliseconds: 6000));
  late final AnimationController _enter =
      AnimationController(vsync: this, duration: const Duration(milliseconds: 600));
  bool _started = false;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (_started) return;
    _started = true;
    if (AppMotion.reduced(context)) {
      _enter.value = 1;
    } else {
      _enter.forward();
      _loop.repeat();
    }
  }

  @override
  void didUpdateWidget(OnboardingHero old) {
    super.didUpdateWidget(old);
    if (old.icon != widget.icon && !AppMotion.reduced(context)) {
      _enter.forward(from: 0);
    }
  }

  @override
  void dispose() {
    _loop.dispose();
    _enter.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return ClipRRect(
      borderRadius: BorderRadius.circular(widget.rounded ? 28 : 0),
      child: DecoratedBox(
        decoration: const BoxDecoration(
          gradient: LinearGradient(
            begin: Alignment.topLeft,
            end: Alignment.bottomRight,
            colors: [Color(0xFF1E40AF), BrandColors.blue, BrandColors.teal],
            stops: [0.0, 0.55, 1.0],
          ),
        ),
        child: AnimatedBuilder(
          animation: Listenable.merge([_loop, _enter]),
          builder: (context, _) {
            final t = _loop.value;
            final e = Curves.easeOutBack.transform(_enter.value);
            return Stack(
              fit: StackFit.expand,
              children: [
                // Soft light.
                Align(
                  alignment: Alignment(-0.8 + 0.1 * math.sin(t * 2 * math.pi), -0.9),
                  child: const _Glow(size: 360, color: Color(0x3360A5FA)),
                ),
                Align(
                  alignment: Alignment(0.9, 0.9 + 0.1 * math.cos(t * 2 * math.pi)),
                  child: const _Glow(size: 380, color: Color(0x3314B8A6)),
                ),
                // Subtle dot grid.
                const CustomPaint(painter: _DotGridPainter()),
                Center(
                  child: SizedBox.square(
                    dimension: 280,
                    child: Stack(
                      alignment: Alignment.center,
                      children: [
                        // Static concentric rings.
                        for (final s in [280.0, 210.0])
                          Container(
                            width: s,
                            height: s,
                            decoration: BoxDecoration(
                              shape: BoxShape.circle,
                              border: Border.all(color: _white.withValues(alpha: 0.10)),
                            ),
                          ),
                        // Orbiting accent dots.
                        for (var i = 0; i < 3; i++)
                          _Orbit(
                            radius: i.isEven ? 140 : 105,
                            angle: (t + i / 3) * 2 * math.pi * (i.isEven ? 1 : -1),
                            size: 8.0 - i * 1.5,
                          ),
                        // Icon tile.
                        Opacity(
                          opacity: _enter.value,
                          child: Transform.scale(
                            scale: 0.7 + 0.3 * e,
                            child: Container(
                              width: 128,
                              height: 128,
                              decoration: BoxDecoration(
                                color: _white.withValues(alpha: 0.16),
                                borderRadius: BorderRadius.circular(34),
                                border: Border.all(color: _white.withValues(alpha: 0.30)),
                                boxShadow: const [
                                  BoxShadow(color: Color(0x330B1220), blurRadius: 40, offset: Offset(0, 18)),
                                ],
                              ),
                              child: Icon(widget.icon, size: 56, color: _white),
                            ),
                          ),
                        ),
                      ],
                    ),
                  ),
                ),
              ],
            );
          },
        ),
      ),
    );
  }
}

class _Orbit extends StatelessWidget {
  const _Orbit({required this.radius, required this.angle, required this.size});
  final double radius;
  final double angle;
  final double size;

  @override
  Widget build(BuildContext context) => Transform.translate(
        offset: Offset(math.cos(angle) * radius, math.sin(angle) * radius),
        child: Container(
          width: size,
          height: size,
          decoration: BoxDecoration(
            color: _white.withValues(alpha: 0.85),
            shape: BoxShape.circle,
            boxShadow: [BoxShadow(color: _white.withValues(alpha: 0.6), blurRadius: 8)],
          ),
        ),
      );
}

class _Glow extends StatelessWidget {
  const _Glow({required this.size, required this.color});
  final double size;
  final Color color;

  @override
  Widget build(BuildContext context) => Container(
        width: size,
        height: size,
        decoration: BoxDecoration(
          shape: BoxShape.circle,
          gradient: RadialGradient(colors: [color, color.withValues(alpha: 0)]),
        ),
      );
}

class _DotGridPainter extends CustomPainter {
  const _DotGridPainter();

  @override
  void paint(Canvas canvas, Size size) {
    final p = Paint()..color = _white.withValues(alpha: 0.07);
    const gap = 28.0;
    for (var x = gap / 2; x < size.width; x += gap) {
      for (var y = gap / 2; y < size.height; y += gap) {
        canvas.drawCircle(Offset(x, y), 1.2, p);
      }
    }
  }

  @override
  bool shouldRepaint(_DotGridPainter old) => false;
}

/// Step label, title and subtitle.
class OnboardingCopy extends StatelessWidget {
  const OnboardingCopy({
    super.key,
    required this.data,
    required this.index,
    required this.total,
    this.center = false,
  });

  final OnboardingPageData data;
  final int index;
  final int total;
  final bool center;

  @override
  Widget build(BuildContext context) {
    final colors = Theme.of(context).colorScheme;
    final align = center ? TextAlign.center : TextAlign.start;
    return Column(
      mainAxisSize: MainAxisSize.min,
      crossAxisAlignment: center ? CrossAxisAlignment.center : CrossAxisAlignment.start,
      children: [
        Container(
          padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
          decoration: BoxDecoration(
            color: colors.primary.withValues(alpha: 0.10),
            borderRadius: BorderRadius.circular(999),
          ),
          child: Text(
            'STEP ${index + 1} OF $total',
            style: TextStyle(
              fontSize: 11,
              fontWeight: FontWeight.w700,
              letterSpacing: 0.8,
              color: colors.primary,
            ),
          ),
        ),
        const SizedBox(height: 16),
        Text(
          data.title,
          textAlign: align,
          style: TextStyle(
            fontSize: center ? 28 : 40,
            height: 1.1,
            fontWeight: FontWeight.w700,
            letterSpacing: -0.8,
            color: colors.foreground,
          ),
        ),
        const SizedBox(height: 14),
        ConstrainedBox(
          constraints: const BoxConstraints(maxWidth: 440),
          child: Text(
            data.subtitle,
            textAlign: align,
            style: TextStyle(fontSize: 16, height: 1.5, color: colors.mutedForeground),
          ),
        ),
      ],
    );
  }
}

/// Kept for API compatibility: hero above, copy below (compact layout).
class OnboardingPage extends StatelessWidget {
  final OnboardingPageData data;
  final int index;
  final int total;

  const OnboardingPage({super.key, required this.data, this.index = 0, this.total = 1});

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.symmetric(horizontal: 16),
      child: Column(
        children: [
          Expanded(flex: 55, child: OnboardingHero(icon: data.icon)),
          Expanded(
            flex: 45,
            child: Padding(
              padding: const EdgeInsets.fromLTRB(12, 28, 12, 8),
              child: Align(
                alignment: Alignment.topCenter,
                child: OnboardingCopy(data: data, index: index, total: total, center: true),
              ),
            ),
          ),
        ],
      ),
    );
  }
}
