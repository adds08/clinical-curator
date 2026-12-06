import 'package:shadcn_flutter/shadcn_flutter.dart';

import '../theme/motion.dart';

/// Thin progress steps for multi-screen flows. [current] is 0-based.
class StepHeader extends StatelessWidget {
  const StepHeader({super.key, required this.steps, required this.current});

  final List<String> steps;
  final int current;

  @override
  Widget build(BuildContext context) {
    final colors = Theme.of(context).colorScheme;
    return Padding(
      padding: const EdgeInsets.fromLTRB(16, 8, 16, 12),
      child: Row(
        children: [
          for (var i = 0; i < steps.length; i++) ...[
            if (i > 0) const SizedBox(width: 8),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  AnimatedContainer(
                    duration: AppMotion.base,
                    curve: AppMotion.enter,
                    height: 4,
                    decoration: BoxDecoration(
                      color: i <= current ? colors.primary : colors.border,
                      borderRadius: BorderRadius.circular(2),
                    ),
                  ),
                  const SizedBox(height: 6),
                  Text(
                    steps[i],
                    style: TextStyle(
                      fontSize: 11.5,
                      fontWeight: i == current ? FontWeight.w600 : FontWeight.w500,
                      color: i <= current ? colors.foreground : colors.mutedForeground,
                    ),
                  ),
                ],
              ),
            ),
          ],
        ],
      ),
    );
  }
}
