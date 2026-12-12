import 'package:flutter/material.dart';

import 'package:cc_core/constants/app_colors.dart';
import 'package:cc_core/constants/app_radius.dart';
import 'package:cc_core/constants/app_spacing.dart';

/// Veyra status stepper for the SOAP review flow:
/// Ready → Recording → In review → Signed.
/// Current step is pine-filled; past steps are sage-tinted; future steps are
/// outlined neutrals.
class ReviewStatusStepper extends StatelessWidget {
  /// 0 = Ready, 1 = Recording, 2 = In review, 3 = Signed.
  final int currentStep;

  const ReviewStatusStepper({super.key, required this.currentStep});

  static const List<(IconData, String)> _steps = [
    (Icons.flag_outlined, 'Ready'),
    (Icons.mic_outlined, 'Recording'),
    (Icons.fact_check_outlined, 'In review'),
    (Icons.draw_outlined, 'Signed'),
  ];

  @override
  Widget build(BuildContext context) {
    return Row(
      children: [
        for (int i = 0; i < _steps.length; i++) ...[
          if (i > 0)
            Container(
              width: AppSpacing.xl,
              height: 2,
              color: i <= currentStep ? AppColors.accentSage : AppColors.border,
            ),
          _StepChip(
            icon: _steps[i].$1,
            label: _steps[i].$2,
            state: i < currentStep
                ? _StepState.past
                : (i == currentStep ? _StepState.current : _StepState.future),
          ),
        ],
      ],
    );
  }
}

enum _StepState { past, current, future }

class _StepChip extends StatelessWidget {
  final IconData icon;
  final String label;
  final _StepState state;

  const _StepChip({required this.icon, required this.label, required this.state});

  @override
  Widget build(BuildContext context) {
    final Color bg;
    final Color fg;
    final Color? border;
    switch (state) {
      case _StepState.past:
        bg = AppColors.accentSage;
        fg = AppColors.ink;
        border = null;
      case _StepState.current:
        bg = AppColors.primary;
        fg = AppColors.onPrimary;
        border = null;
      case _StepState.future:
        bg = AppColors.card;
        fg = AppColors.inkMuted;
        border = AppColors.border;
    }
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: AppSpacing.md, vertical: AppSpacing.sm),
      decoration: BoxDecoration(
        color: bg,
        borderRadius: AppRadius.chipRadius,
        border: border == null ? null : Border.all(color: border),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Icon(icon, size: 14, color: fg),
          const SizedBox(width: AppSpacing.xs),
          Text(
            label,
            style: TextStyle(
              fontSize: 12,
              fontWeight: state == _StepState.current ? FontWeight.w700 : FontWeight.w600,
              color: fg,
            ),
          ),
        ],
      ),
    );
  }
}
