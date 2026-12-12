import 'dart:async';
import 'dart:math' as math;

import 'package:cc_core/theme/motion.dart';
import 'package:cc_core/widgets/brand/brand_mark.dart';
import 'package:shadcn_flutter/shadcn_flutter.dart';

const _white = Color(0xFFFFFFFF);

/// Branded splash: deep gradient with drifting light, a heartbeat line that
/// draws across the screen, a frosted mark tile with sonar rings, and the
/// wordmark + tagline rising in. Honours reduce-motion.
class SplashScreen extends StatefulWidget {
  const SplashScreen({super.key});

  @override
  State<SplashScreen> createState() => _SplashScreenState();
}

class _SplashScreenState extends State<SplashScreen> with TickerProviderStateMixin {
  // One-shot intro.
  late final AnimationController _c = AnimationController(
    vsync: this,
    duration: const Duration(milliseconds: 1400),
  );
  // Ambient loop (rings + drifting light).
  late final AnimationController _loop = AnimationController(
    vsync: this,
    duration: const Duration(milliseconds: 2600),
  );

  late final Animation<double> _line =
      CurvedAnimation(parent: _c, curve: const Interval(0.0, 0.55, curve: Curves.easeInOutCubic));
  late final Animation<double> _tile =
      CurvedAnimation(parent: _c, curve: const Interval(0.15, 0.55, curve: Curves.easeOutBack));
  late final Animation<double> _glow =
      CurvedAnimation(parent: _c, curve: const Interval(0.35, 0.85, curve: Curves.easeInOut));
  late final Animation<double> _word =
      CurvedAnimation(parent: _c, curve: const Interval(0.55, 0.9, curve: Curves.easeOutCubic));
  late final Animation<double> _tag =
      CurvedAnimation(parent: _c, curve: const Interval(0.7, 1.0, curve: Curves.easeOutCubic));

  Timer? _slowTimer;
  bool _showProgress = false;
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
      _loop.repeat();
    }
    _slowTimer = Timer(const Duration(milliseconds: 1600), () {
      if (mounted) setState(() => _showProgress = true);
    });
  }

  @override
  void dispose() {
    _slowTimer?.cancel();
    _c.dispose();
    _loop.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final reduced = AppMotion.reduced(context);
    return Scaffold(
      child: AnimatedBuilder(
        animation: Listenable.merge([_c, _loop]),
        builder: (context, _) {
          final t = _loop.value;
          final drift = math.sin(t * 2 * math.pi);
          final g = _glow.value;
          return Stack(
            fit: StackFit.expand,
            children: [
              // Base gradient.
              const DecoratedBox(
                decoration: BoxDecoration(
                  gradient: LinearGradient(
                    begin: Alignment.topLeft,
                    end: Alignment.bottomRight,
                    colors: [Color(0xFF1E40AF), Color(0xFF2563EB), Color(0xFF14B8A6)],
                    stops: [0.0, 0.5, 1.0],
                  ),
                ),
              ),
              // Drifting soft light.
              Align(
                alignment: Alignment(-0.7 + drift * 0.08, -0.75),
                child: const _Orb(size: 420, color: Color(0x3360A5FA)),
              ),
              Align(
                alignment: Alignment(0.8 - drift * 0.08, 0.8),
                child: const _Orb(size: 480, color: Color(0x3314B8A6)),
              ),
              // Heartbeat line across the screen.
              CustomPaint(painter: _EcgPainter(progress: _line.value)),
              // Centre content.
              Center(
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    SizedBox.square(
                      dimension: 200,
                      child: Stack(
                        alignment: Alignment.center,
                        children: [
                          if (!reduced) ...[
                            _Ring(progress: t),
                            _Ring(progress: (t + 0.5) % 1),
                          ],
                          Transform.scale(
                            scale: 0.6 + 0.4 * _tile.value,
                            child: Opacity(
                              opacity: _tile.value.clamp(0.0, 1.0),
                              child: Container(
                                width: 112,
                                height: 112,
                                decoration: BoxDecoration(
                                  color: _white.withValues(alpha: 0.14),
                                  borderRadius: BorderRadius.circular(30),
                                  border: Border.all(color: _white.withValues(alpha: 0.28)),
                                  boxShadow: const [
                                    BoxShadow(color: Color(0x330B1220), blurRadius: 40, offset: Offset(0, 16)),
                                  ],
                                ),
                                alignment: Alignment.center,
                                child: BrandMark(
                                  size: 76,
                                  showTile: false,
                                  pulseHighlight: (g > 0 && g < 1) ? g : null,
                                ),
                              ),
                            ),
                          ),
                        ],
                      ),
                    ),
                    const SizedBox(height: 8),
                    Opacity(
                      opacity: _word.value,
                      child: Transform.translate(
                        offset: Offset(0, 10 * (1 - _word.value)),
                        child: const BrandWordmark(fontSize: 28, color: _white),
                      ),
                    ),
                    const SizedBox(height: 10),
                    Opacity(
                      opacity: _tag.value * 0.8,
                      child: Transform.translate(
                        offset: Offset(0, 8 * (1 - _tag.value)),
                        child: const Text(
                          'Your care, connected.',
                          style: TextStyle(fontSize: 14, color: _white, letterSpacing: 0.2),
                        ),
                      ),
                    ),
                  ],
                ),
              ),
              // Bottom: progress (only if startup is slow) + footnote.
              Positioned(
                left: 0,
                right: 0,
                bottom: 48,
                child: Column(
                  children: [
                    AnimatedOpacity(
                      opacity: _showProgress ? 1 : 0,
                      duration: AppMotion.base,
                      child: _ProgressBar(t: t),
                    ),
                    const SizedBox(height: 16),
                    Opacity(
                      opacity: _tag.value * 0.6,
                      child: const Row(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          Icon(LucideIcons.shieldCheck, size: 13, color: _white),
                          SizedBox(width: 6),
                          Text('Secure clinical workspace',
                              style: TextStyle(fontSize: 12, color: _white)),
                        ],
                      ),
                    ),
                  ],
                ),
              ),
            ],
          );
        },
      ),
    );
  }
}

class _Orb extends StatelessWidget {
  const _Orb({required this.size, required this.color});
  final double size;
  final Color color;

  @override
  Widget build(BuildContext context) => IgnorePointer(
        child: Container(
          width: size,
          height: size,
          decoration: BoxDecoration(
            shape: BoxShape.circle,
            gradient: RadialGradient(colors: [color, color.withValues(alpha: 0)]),
          ),
        ),
      );
}

class _Ring extends StatelessWidget {
  const _Ring({required this.progress});
  final double progress;

  @override
  Widget build(BuildContext context) {
    final size = 112 + 88 * progress;
    return Container(
      width: size,
      height: size,
      decoration: BoxDecoration(
        borderRadius: BorderRadius.circular(30 + 30 * progress),
        border: Border.all(color: _white.withValues(alpha: 0.22 * (1 - progress))),
      ),
    );
  }
}

class _ProgressBar extends StatelessWidget {
  const _ProgressBar({required this.t});
  final double t;

  @override
  Widget build(BuildContext context) => ClipRRect(
        borderRadius: BorderRadius.circular(2),
        child: Container(
          width: 120,
          height: 3,
          color: _white.withValues(alpha: 0.22),
          alignment: Alignment(-1.6 + 3.2 * t, 0),
          child: FractionallySizedBox(
            widthFactor: 0.4,
            child: Container(color: _white),
          ),
        ),
      );
}

/// Faint ECG trace across the full width, spiking behind the logo.
class _EcgPainter extends CustomPainter {
  _EcgPainter({required this.progress});
  final double progress;

  @override
  void paint(Canvas canvas, Size size) {
    if (progress <= 0) return;
    final cy = size.height / 2 - 40;
    final cx = size.width / 2;
    final path = Path()
      ..moveTo(0, cy)
      ..lineTo(cx - 150, cy)
      ..lineTo(cx - 130, cy - 14)
      ..lineTo(cx - 115, cy)
      ..lineTo(cx - 100, cy)
      ..lineTo(cx - 88, cy + 26)
      ..lineTo(cx - 72, cy - 70)
      ..lineTo(cx - 56, cy + 40)
      ..lineTo(cx - 44, cy)
      ..lineTo(cx + 110, cy)
      ..lineTo(cx + 128, cy - 18)
      ..lineTo(cx + 146, cy)
      ..lineTo(size.width, cy);
    final metric = path.computeMetrics().first;
    final drawn = metric.extractPath(0, metric.length * progress);
    canvas.drawPath(
      drawn,
      Paint()
        ..color = _white.withValues(alpha: 0.16)
        ..style = PaintingStyle.stroke
        ..strokeWidth = 2
        ..strokeJoin = StrokeJoin.round
        ..strokeCap = StrokeCap.round,
    );
    // Bright head travelling along the line.
    if (progress < 1) {
      final tan = metric.getTangentForOffset(metric.length * progress);
      if (tan != null) {
        canvas.drawCircle(
          tan.position,
          4,
          Paint()
            ..color = _white.withValues(alpha: 0.9)
            ..maskFilter = const MaskFilter.blur(BlurStyle.normal, 4),
        );
      }
    }
  }

  @override
  bool shouldRepaint(_EcgPainter old) => old.progress != progress;
}
