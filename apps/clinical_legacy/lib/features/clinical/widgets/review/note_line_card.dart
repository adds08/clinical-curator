import 'package:flutter/material.dart';

import 'package:cc_core/constants/app_colors.dart';
import 'package:cc_core/constants/app_radius.dart';
import 'package:cc_core/constants/app_spacing.dart';

import '../../screens/soap_review_mock.dart';

/// One AI-drafted note line: timestamp, statement, optional amber
/// "Differs from source" tag with a 3px left border, and per-line actions
/// (View source / Edit statement / Keep as written / Mark reviewed).
class NoteLineCard extends StatelessWidget {
  final MockNoteLine line;
  final VoidCallback? onViewSource;
  final VoidCallback? onEditStatement;
  final VoidCallback? onKeepAsWritten;
  final VoidCallback? onMarkReviewed;

  const NoteLineCard({
    super.key,
    required this.line,
    this.onViewSource,
    this.onEditStatement,
    this.onKeepAsWritten,
    this.onMarkReviewed,
  });

  @override
  Widget build(BuildContext context) {
    final flagged = line.differsFromSource;
    return Container(
      decoration: BoxDecoration(
        color: AppColors.card,
        borderRadius: AppRadius.cardRadius,
        border: Border.all(color: AppColors.border),
      ),
      child: IntrinsicHeight(
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            if (flagged)
              Container(width: 3, color: AppColors.warning)
            else
              const SizedBox(width: AppSpacing.sm),
            Expanded(
              child: Padding(
                padding: const EdgeInsets.all(AppSpacing.md),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      children: [
                        Text(
                          line.timestamp,
                          style: const TextStyle(
                            fontSize: 11,
                            fontWeight: FontWeight.w600,
                            color: AppColors.inkMuted,
                            fontFeatures: [FontFeature.tabularFigures()],
                          ),
                        ),
                        if (flagged) ...[
                          const SizedBox(width: AppSpacing.sm),
                          Container(
                            padding: const EdgeInsets.symmetric(horizontal: AppSpacing.sm, vertical: 2),
                            decoration: BoxDecoration(
                              color: AppColors.warningContainer,
                              borderRadius: AppRadius.chipRadius,
                            ),
                            child: const Row(
                              mainAxisSize: MainAxisSize.min,
                              children: [
                                Icon(Icons.warning_amber_rounded, size: 12, color: AppColors.warning),
                                SizedBox(width: 4),
                                Text(
                                  'Differs from source',
                                  style: TextStyle(
                                    fontSize: 10,
                                    fontWeight: FontWeight.w700,
                                    color: AppColors.warning,
                                  ),
                                ),
                              ],
                            ),
                          ),
                        ],
                        const Spacer(),
                        if (line.reviewed)
                          const Row(
                            children: [
                              Icon(Icons.check_circle, size: 13, color: AppColors.success),
                              SizedBox(width: 4),
                              Text(
                                'Reviewed',
                                style: TextStyle(fontSize: 11, fontWeight: FontWeight.w600, color: AppColors.success),
                              ),
                            ],
                          ),
                      ],
                    ),
                    const SizedBox(height: AppSpacing.xs),
                    Text(
                      line.statement,
                      style: const TextStyle(fontSize: 13, height: 1.45, color: AppColors.ink),
                    ),
                    const SizedBox(height: AppSpacing.sm),
                    Wrap(
                      spacing: AppSpacing.sm,
                      runSpacing: AppSpacing.xs,
                      children: [
                        if (line.sourceQuote != null)
                          _LineAction(
                            label: 'View source',
                            icon: Icons.format_quote,
                            onTap: onViewSource,
                          ),
                        _LineAction(
                          label: 'Edit statement',
                          icon: Icons.edit_outlined,
                          onTap: onEditStatement,
                        ),
                        _LineAction(
                          label: 'Keep as written',
                          icon: Icons.bookmark_border,
                          onTap: onKeepAsWritten,
                        ),
                        _LineAction(
                          label: line.reviewed ? 'Reviewed' : 'Mark reviewed',
                          icon: line.reviewed ? Icons.check : Icons.check_box_outline_blank,
                          highlighted: line.reviewed,
                          onTap: onMarkReviewed,
                        ),
                      ],
                    ),
                  ],
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _LineAction extends StatelessWidget {
  final String label;
  final IconData icon;
  final VoidCallback? onTap;
  final bool highlighted;

  const _LineAction({
    required this.label,
    required this.icon,
    this.onTap,
    this.highlighted = false,
  });

  @override
  Widget build(BuildContext context) {
    final enabled = onTap != null;
    return GestureDetector(
      onTap: onTap,
      behavior: HitTestBehavior.opaque,
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: AppSpacing.sm, vertical: 5),
        decoration: BoxDecoration(
          color: highlighted ? AppColors.successContainer : AppColors.mutedSurface,
          borderRadius: AppRadius.chipRadius,
        ),
        child: Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            Icon(icon, size: 12, color: highlighted ? AppColors.success : AppColors.inkSecondary),
            const SizedBox(width: 4),
            Text(
              label,
              style: TextStyle(
                fontSize: 11,
                fontWeight: FontWeight.w600,
                color: enabled
                    ? (highlighted ? AppColors.success : AppColors.inkSecondary)
                    : AppColors.inkMuted,
              ),
            ),
          ],
        ),
      ),
    );
  }
}
