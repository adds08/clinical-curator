import 'package:flutter/material.dart';

import 'package:cc_core/constants/app_colors.dart';
import 'package:cc_core/constants/app_radius.dart';
import 'package:cc_core/constants/app_spacing.dart';

enum ReviewStatTone { sage, warning, info, neutral }

class ReviewSummaryStat {
  final IconData icon;
  final String value;
  final String label;
  final ReviewStatTone tone;

  const ReviewSummaryStat({
    required this.icon,
    required this.value,
    required this.label,
    required this.tone,
  });
}

/// Review summary strip: small stat chips with icons (sections reviewed,
/// needs review, missing information, verify against source).
class ReviewSummaryStrip extends StatelessWidget {
  final List<ReviewSummaryStat> stats;

  const ReviewSummaryStrip({super.key, required this.stats});

  static (Color, Color) _toneColors(ReviewStatTone tone) => switch (tone) {
        ReviewStatTone.sage => (AppColors.successContainer, AppColors.success),
        ReviewStatTone.warning => (AppColors.warningContainer, AppColors.warning),
        ReviewStatTone.info => (AppColors.primaryContainer, AppColors.info),
        ReviewStatTone.neutral => (AppColors.mutedSurface, AppColors.inkSecondary),
      };

  @override
  Widget build(BuildContext context) {
    return Wrap(
      spacing: AppSpacing.sm,
      runSpacing: AppSpacing.sm,
      children: [
        for (final stat in stats)
          Container(
            padding: const EdgeInsets.symmetric(horizontal: AppSpacing.md, vertical: AppSpacing.sm),
            decoration: BoxDecoration(
              color: AppColors.card,
              borderRadius: AppRadius.chipRadius,
              border: Border.all(color: AppColors.border),
            ),
            child: Row(
              mainAxisSize: MainAxisSize.min,
              children: [
                Container(
                  padding: const EdgeInsets.all(5),
                  decoration: BoxDecoration(
                    color: _toneColors(stat.tone).$1,
                    shape: BoxShape.circle,
                  ),
                  child: Icon(stat.icon, size: 13, color: _toneColors(stat.tone).$2),
                ),
                const SizedBox(width: AppSpacing.sm),
                Text(
                  stat.value,
                  style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w700, color: AppColors.ink),
                ),
                const SizedBox(width: AppSpacing.xs),
                Text(
                  stat.label,
                  style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w500, color: AppColors.inkSecondary),
                ),
              ],
            ),
          ),
      ],
    );
  }
}
