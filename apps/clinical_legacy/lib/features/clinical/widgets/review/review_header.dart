import 'package:flutter/material.dart';

import 'package:cc_core/constants/app_colors.dart';
import 'package:cc_core/constants/app_radius.dart';
import 'package:cc_core/constants/app_spacing.dart';

/// Header row for the review page: patient tag pill + meta, "Draft saved"
/// label, ghost "Save draft" and the pine "Sign and save →" CTA (disabled
/// until every section is reviewed; shows a signed state once signed).
class ReviewHeader extends StatelessWidget {
  final String patientName;
  final String patientMeta;
  final String tagLabel;
  final String draftSavedLabel;
  final bool signEnabled;
  final bool signed;
  final VoidCallback? onSaveDraft;
  final VoidCallback? onSign;

  const ReviewHeader({
    super.key,
    required this.patientName,
    required this.patientMeta,
    required this.tagLabel,
    required this.draftSavedLabel,
    required this.signEnabled,
    required this.signed,
    this.onSaveDraft,
    this.onSign,
  });

  @override
  Widget build(BuildContext context) {
    return Wrap(
      spacing: AppSpacing.lg,
      runSpacing: AppSpacing.md,
      crossAxisAlignment: WrapCrossAlignment.center,
      children: [
        Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            Container(
              padding: const EdgeInsets.symmetric(horizontal: AppSpacing.sm, vertical: 3),
              decoration: BoxDecoration(
                color: AppColors.primaryContainer,
                borderRadius: AppRadius.chipRadius,
              ),
              child: Text(
                tagLabel,
                style: const TextStyle(
                  fontSize: 10,
                  fontWeight: FontWeight.w700,
                  letterSpacing: 0.5,
                  color: AppColors.primary,
                ),
              ),
            ),
            const SizedBox(width: AppSpacing.sm),
            Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              mainAxisSize: MainAxisSize.min,
              children: [
                Text(
                  patientName,
                  style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w700, color: AppColors.ink),
                ),
                Text(
                  patientMeta,
                  style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w500, color: AppColors.inkMuted),
                ),
              ],
            ),
          ],
        ),
        Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            const Icon(Icons.cloud_done_outlined, size: 14, color: AppColors.inkMuted),
            const SizedBox(width: AppSpacing.xs),
            Text(
              'Draft saved · $draftSavedLabel',
              style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w500, color: AppColors.inkMuted),
            ),
          ],
        ),
        Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            OutlinedButton(
              onPressed: onSaveDraft,
              style: OutlinedButton.styleFrom(
                foregroundColor: AppColors.inkSecondary,
                side: const BorderSide(color: AppColors.borderStrong),
                shape: const StadiumBorder(),
                padding: const EdgeInsets.symmetric(horizontal: AppSpacing.lg, vertical: AppSpacing.md),
              ),
              child: const Text('Save draft', style: TextStyle(fontSize: 13, fontWeight: FontWeight.w600)),
            ),
            const SizedBox(width: AppSpacing.sm),
            FilledButton(
              onPressed: (signEnabled && !signed) ? onSign : null,
              style: FilledButton.styleFrom(
                backgroundColor: signed ? AppColors.success : AppColors.primary,
                foregroundColor: AppColors.onPrimary,
                disabledBackgroundColor: AppColors.mutedSurface,
                disabledForegroundColor: AppColors.inkMuted,
                shape: const StadiumBorder(),
                padding: const EdgeInsets.symmetric(horizontal: AppSpacing.lg, vertical: AppSpacing.md),
              ),
              child: Text(
                signed ? 'Signed ✓' : 'Sign and save →',
                style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w700),
              ),
            ),
          ],
        ),
      ],
    );
  }
}
