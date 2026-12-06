import 'dart:math' as math;

import 'package:shadcn_flutter/shadcn_flutter.dart';

import '../../theme/clinical_colors.dart';

/// Calm success animation: circle draws, then a check mark draws. ~700ms, plays once.
class SuccessCheck extends StatefulWidget {
  const SuccessCheck({super.key, this.size = 72, this.color});

  final double size;
  final Color? color;

  @override
  State<SuccessCheck> createState() => _SuccessCheckState();
}

class _SuccessCheckState extends State<SuccessCheck> with SingleTickerProviderStateMixin {
  late final AnimationController _c = AnimationController(
    vsync: this,
    duration: const Duration(milliseconds: 700),
  );
  bool _started = false;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (_started) return;
    _started = true;
    final reduced = MediaQuery.maybeDisableAnimationsOf(context) ?? false;
    if (reduced) {
      _c.value = 1;
    } else {
      _c.forward();
    }
  }

  @override
  void dispose() {
    _c.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final color = widget.color ?? Theme.of(context).colorScheme.success;
    return SizedBox.square(
      dimension: widget.size,
      child: AnimatedBuilder(
        animation: _c,
        builder: (context, _) => CustomPaint(
          painter: _CheckPainter(Curves.easeOutCubic.transform(_c.value), color),
        ),
      ),
    );
  }
}

class _CheckPainter extends CustomPainter {
  _CheckPainter(this.p, this.color);
  final double p;
  final Color color;

  @override
  void paint(Canvas canvas, Size size) {
    final w = size.width;
    final stroke = Paint()
      ..color = color
      ..style = PaintingStyle.stroke
      ..strokeWidth = w * 0.06
      ..strokeCap = StrokeCap.round
      ..strokeJoin = StrokeJoin.round;

    canvas.drawCircle(
      Offset(w / 2, w / 2),
      w * 0.46,
      Paint()..color = color.withValues(alpha: 0.10),
    );

    final circleT = (p / 0.55).clamp(0.0, 1.0);
    canvas.drawArc(
      Rect.fromCircle(center: Offset(w / 2, w / 2), radius: w * 0.40),
      -math.pi / 2,
      2 * math.pi * circleT,
      false,
      stroke,
    );

    final checkT = ((p - 0.45) / 0.55).clamp(0.0, 1.0);
    if (checkT > 0) {
      final path = Path()
        ..moveTo(w * 0.30, w * 0.52)
        ..lineTo(w * 0.44, w * 0.66)
        ..lineTo(w * 0.71, w * 0.38);
      final metric = path.computeMetrics().first;
      canvas.drawPath(metric.extractPath(0, metric.length * checkT), stroke);
    }
  }

  @override
  bool shouldRepaint(_CheckPainter old) => old.p != p || old.color != color;
}
