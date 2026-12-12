import 'package:flutter/material.dart';

import 'package:cc_core/constants/app_colors.dart';
import 'package:cc_core/constants/app_radius.dart';
import 'package:cc_core/constants/app_spacing.dart';

/// Consent marker row: shield icon + "Recording consent captured" + timestamp.
class ConsentMarkerRow extends StatelessWidget {
  final String capturedAt;

  const ConsentMarkerRow({super.key, required this.capturedAt});

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: AppSpacing.md, vertical: AppSpacing.sm),
      decoration: BoxDecoration(
        color: AppColors.successContainer,
        borderRadius: AppRadius.chipRadius,
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          const Icon(Icons.shield_outlined, size: 16, color: AppColors.success),
          const SizedBox(width: AppSpacing.sm),
          const Text(
            'Recording consent captured',
            style: TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: AppColors.success),
          ),
          const SizedBox(width: AppSpacing.sm),
          Text(
            '· $capturedAt',
            style: const TextStyle(
              fontSize: 12,
              fontWeight: FontWeight.w500,
              color: AppColors.inkSecondary,
              fontFeatures: [FontFeature.tabularFigures()],
            ),
          ),
        ],
      ),
    );
  }
}
