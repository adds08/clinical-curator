import 'dart:math' as math;
import 'dart:ui' show PathMetric, MaskFilter, BlurStyle;

import 'package:shadcn_flutter/shadcn_flutter.dart';

import '../../constants/app_colors.dart';

/// The Clinical Curator logo.
/// [showTile] true  → gradient rounded tile with white glyph (default).
/// [showTile] false → glyph only, painted in [glyphColor] (for dark/blue panels).
/// [pulseHighlight] 0..1 draws a soft glow travelling along the pulse line (splash only).
class BrandMark extends StatelessWidget {
  const BrandMark({
    super.key,
    this.size = 40,
    this.showTile = true,
    this.glyphColor = const Color(0xFFFFFFFF),
    this.pulseHighlight,
  });

  final double size;
  final bool showTile;
  final Color glyphColor;
  final double? pulseHighlight;

  @override
  Widget build(BuildContext context) {
    return Semantics(
      label: 'Clinical Curator',
      image: true,
      child: SizedBox.square(
        dimension: size,
        child: CustomPaint(
          painter: _BrandMarkPainter(
            showTile: showTile,
            glyphColor: glyphColor,
            pulseHighlight: pulseHighlight,
          ),
        ),
      ),
    );
  }
}

class _BrandMarkPainter extends CustomPainter {
  _BrandMarkPainter({
    required this.showTile,
    required this.glyphColor,
    required this.pulseHighlight,
  });

  final bool showTile;
  final Color glyphColor;
  final double? pulseHighlight;

  @override
  void paint(Canvas canvas, Size size) {
    final s = size.width / 96.0;
    final rect = Offset.zero & size;

    if (showTile) {
      final tile = Paint()
        ..shader = const LinearGradient(
          begin: Alignment.topLeft,
          end: Alignment.bottomRight,
          colors: [AppColors.primary, AppColors.accentTeal],
        ).createShader(rect);
      canvas.drawRRect(
        RRect.fromRectAndRadius(rect, Radius.circular(24 * s)),
        tile,
      );
    }

    final arcPaint = Paint()
      ..color = glyphColor
      ..style = PaintingStyle.stroke
      ..strokeWidth = 8 * s
      ..strokeCap = StrokeCap.round;
    canvas.drawArc(
      Rect.fromCircle(center: Offset(48 * s, 48 * s), radius: 25.5 * s),
      -math.pi / 4,
      -3 * math.pi / 2,
      false,
      arcPaint,
    );

    final pulse = Path()
      ..moveTo(34 * s, 48 * s)
      ..lineTo(44 * s, 48 * s)
      ..lineTo(49 * s, 38 * s)
      ..lineTo(55 * s, 58 * s)
      ..lineTo(60 * s, 48 * s)
      ..lineTo(70 * s, 48 * s);
    final pulsePaint = Paint()
      ..color = glyphColor
      ..style = PaintingStyle.stroke
      ..strokeWidth = 5 * s
      ..strokeCap = StrokeCap.round
      ..strokeJoin = StrokeJoin.round;
    canvas.drawPath(pulse, pulsePaint);

    final h = pulseHighlight;
    if (h != null && h > 0 && h < 1) {
      final PathMetric metric = pulse.computeMetrics().first;
      final len = metric.length;
      final seg = len * 0.3;
      final end = (len + seg) * h;
      final start = end - seg;
      final glow = metric.extractPath(
        start.clamp(0.0, len),
        end.clamp(0.0, len),
      );
      canvas.drawPath(
        glow,
        Paint()
          ..color = glyphColor.withValues(alpha: 0.9)
          ..style = PaintingStyle.stroke
          ..strokeWidth = 7 * s
          ..strokeCap = StrokeCap.round
          ..maskFilter = MaskFilter.blur(BlurStyle.normal, 3 * s),
      );
    }
  }

  @override
  bool shouldRepaint(_BrandMarkPainter old) =>
      old.showTile != showTile ||
      old.glyphColor != glyphColor ||
      old.pulseHighlight != pulseHighlight;
}

/// "Clinical Curator" wordmark. "Curator" is lighter and muted.
class BrandWordmark extends StatelessWidget {
  const BrandWordmark({super.key, this.fontSize = 18, this.color});

  final double fontSize;
  final Color? color;

  @override
  Widget build(BuildContext context) {
    final colors = Theme.of(context).colorScheme;
    final main = color ?? colors.foreground;
    return Text.rich(
      TextSpan(
        children: [
          TextSpan(
            text: 'Clinical ',
            style: TextStyle(fontWeight: FontWeight.w700, color: main),
          ),
          TextSpan(
            text: 'Curator',
            style: TextStyle(
              fontWeight: FontWeight.w500,
              color: color != null ? main.withValues(alpha: 0.75) : colors.mutedForeground,
            ),
          ),
        ],
      ),
      style: TextStyle(fontSize: fontSize, letterSpacing: -0.3, height: 1.1),
      maxLines: 1,
      softWrap: false,
      overflow: TextOverflow.clip,
    );
  }
}
