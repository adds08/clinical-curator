import 'package:flutter/material.dart';

import 'package:cc_core/constants/app_colors.dart';
import 'package:cc_core/constants/app_radius.dart';

/// Visual tone of a [StatusPill]; maps 1:1 onto the Veyra status tokens.
enum StatusPillTone { success, warning, critical, primary, neutral }

/// Pale status pill for booking/schedule lists (design v3 §1: pale tint
/// background + colored text, never saturated blocks). Tokens only.
class StatusPill extends StatelessWidget {
  final String label;
  final StatusPillTone tone;

  const StatusPill({
    super.key,
    required this.label,
    this.tone = StatusPillTone.neutral,
  });

  /// Convenience: map an appointment status string onto a pill.
  factory StatusPill.forAppointmentStatus(String status) {
    final StatusPillTone tone;
    switch (status) {
      case 'booked':
      case 'confirmed':
        tone = StatusPillTone.primary;
      case 'checked-in':
      case 'in-progress':
      case 'pending':
        tone = StatusPillTone.warning;
      case 'completed':
      case 'fulfilled':
        tone = StatusPillTone.success;
      case 'cancelled':
      case 'no-show':
        tone = StatusPillTone.critical;
      default:
        tone = StatusPillTone.neutral;
    }
    return StatusPill(label: _labelFor(status), tone: tone);
  }

  static String _labelFor(String status) {
    switch (status) {
      case 'booked':
        return 'Booked';
      case 'confirmed':
        return 'Confirmed';
      case 'checked-in':
        return 'Checked In';
      case 'in-progress':
        return 'In Progress';
      case 'completed':
        return 'Completed';
      case 'cancelled':
        return 'Cancelled';
      case 'no-show':
        return 'No Show';
      case 'pending':
        return 'Pending';
      default:
        return status;
    }
  }

  @override
  Widget build(BuildContext context) {
    final (Color background, Color foreground) = switch (tone) {
      StatusPillTone.success => (AppColors.successContainer, AppColors.success),
      StatusPillTone.warning => (AppColors.warningContainer, AppColors.warning),
      StatusPillTone.critical => (AppColors.criticalContainer, AppColors.critical),
      StatusPillTone.primary => (AppColors.primaryContainer, AppColors.primary),
      StatusPillTone.neutral => (AppColors.mutedSurface, AppColors.inkSecondary),
    };

    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
      decoration: BoxDecoration(
        color: background,
        borderRadius: AppRadius.chipRadius,
      ),
      child: Text(
        label,
        style: TextStyle(
          fontSize: 11,
          fontWeight: FontWeight.w700,
          color: foreground,
        ),
      ),
    );
  }
}