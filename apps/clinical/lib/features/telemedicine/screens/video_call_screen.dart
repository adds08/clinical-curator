import 'package:go_router/go_router.dart';
import 'package:shadcn_flutter/shadcn_flutter.dart';

import 'package:cc_core/constants/app_spacing.dart';

/// Honest placeholder: video consultations are not implemented yet.
/// No signaling, timers, or mock call surfaces — real WebRTC calling is
/// planned for a future release.
class VideoCallScreen extends StatelessWidget {
  final String? practitionerName;
  final String? specialty;

  const VideoCallScreen({super.key, this.practitionerName, this.specialty});

  @override
  Widget build(BuildContext context) {
    final colors = Theme.of(context).colorScheme;
    final who = practitionerName != null
        ? ' with $practitionerName${specialty != null && specialty!.isNotEmpty ? ' ($specialty)' : ''}'
        : '';

    return Container(
      color: colors.background,
      child: SafeArea(
        child: Column(
          children: [
            Padding(
              padding: const EdgeInsets.symmetric(
                  horizontal: AppSpacing.sm, vertical: AppSpacing.sm),
              child: Row(
                children: [
                  IconButton.ghost(
                    icon: const Icon(LucideIcons.arrowLeft, size: 22),
                    onPressed: () => context.pop(),
                  ),
                ],
              ),
            ),
            Expanded(
              child: Center(
                child: Padding(
                  padding: const EdgeInsets.all(AppSpacing.xxl),
                  child: Column(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      Icon(LucideIcons.videoOff,
                          size: 48, color: colors.mutedForeground),
                      const SizedBox(height: AppSpacing.lg),
                      Text(
                        'Video consultations are not yet available',
                        textAlign: TextAlign.center,
                        style: TextStyle(
                          fontSize: 16,
                          fontWeight: FontWeight.w700,
                          color: colors.foreground,
                        ),
                      ),
                      const SizedBox(height: AppSpacing.sm),
                      Text(
                        'Real-time video calls$who are planned for a future '
                        'release. Book an appointment with a specialist in '
                        'the meantime.',
                        textAlign: TextAlign.center,
                        style: TextStyle(
                          fontSize: 13,
                          color: colors.mutedForeground,
                          height: 1.5,
                        ),
                      ),
                    ],
                  ),
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}