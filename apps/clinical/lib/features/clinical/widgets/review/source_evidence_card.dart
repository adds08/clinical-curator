import 'package:flutter/material.dart';

import 'package:cc_core/constants/app_colors.dart';
import 'package:cc_core/constants/app_radius.dart';
import 'package:cc_core/constants/app_spacing.dart';

import '../../screens/soap_review_mock.dart';

/// Dark ink evidence card: source transcript excerpt with a "Source" tag,
/// timestamps, a ghost "View in full transcript" button and the standing
/// caveat about clinical judgement.
class SourceEvidenceCard extends StatelessWidget {
  final MockSourceExcerpt excerpt;
  final VoidCallback? onViewFullTranscript;

  const SourceEvidenceCard({
    super.key,
    required this.excerpt,
    this.onViewFullTranscript,
  });

  @override
  Widget build(BuildContext context) {
    return Container(
      width: double.infinity,
      padding: const EdgeInsets.all(AppSpacing.lg),
      decoration: BoxDecoration(
        color: AppColors.ink,
        borderRadius: AppRadius.cardRadius,
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Container(
                padding: const EdgeInsets.symmetric(horizontal: AppSpacing.sm, vertical: 3),
                decoration: BoxDecoration(
                  color: AppColors.onPrimary.withValues(alpha: 0.12),
                  borderRadius: AppRadius.chipRadius,
                ),
                child: const Row(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Icon(Icons.graphic_eq, size: 12, color: AppColors.accentSage),
                    SizedBox(width: 4),
                    Text(
                      'Source',
                      style: TextStyle(
                        fontSize: 10,
                        fontWeight: FontWeight.w700,
                        letterSpacing: 0.6,
                        color: AppColors.accentSage,
                      ),
                    ),
                  ],
                ),
              ),
              const Spacer(),
              Text(
                excerpt.timestamp,
                style: const TextStyle(
                  fontSize: 11,
                  fontWeight: FontWeight.w600,
                  color: AppColors.darkOnSurfaceVariant,
                  fontFeatures: [FontFeature.tabularFigures()],
                ),
              ),
            ],
          ),
          const SizedBox(height: AppSpacing.md),
          Text(
            excerpt.speaker,
            style: const TextStyle(
              fontSize: 11,
              fontWeight: FontWeight.w700,
              letterSpacing: 0.4,
              color: AppColors.accentBronze,
            ),
          ),
          const SizedBox(height: AppSpacing.xs),
          Text(
            '"${excerpt.text}"',
            style: const TextStyle(
              fontSize: 14,
              height: 1.5,
              fontStyle: FontStyle.italic,
              color: AppColors.darkOnSurface,
            ),
          ),
          const SizedBox(height: AppSpacing.lg),
          SizedBox(
            width: double.infinity,
            child: OutlinedButton(
              onPressed: onViewFullTranscript,
              style: OutlinedButton.styleFrom(
                foregroundColor: AppColors.darkOnSurface,
                side: BorderSide(color: AppColors.onPrimary.withValues(alpha: 0.25)),
                shape: const StadiumBorder(),
                padding: const EdgeInsets.symmetric(vertical: AppSpacing.md),
              ),
              child: const Text('View in full transcript', style: TextStyle(fontSize: 12, fontWeight: FontWeight.w600)),
            ),
          ),
          const SizedBox(height: AppSpacing.md),
          const Text(
            'The transcript shows what was said, not whether it is clinically accurate. Your clinical judgement decides.',
            style: TextStyle(fontSize: 11, height: 1.5, color: AppColors.darkOnSurfaceVariant),
          ),
        ],
      ),
    );
  }
}
