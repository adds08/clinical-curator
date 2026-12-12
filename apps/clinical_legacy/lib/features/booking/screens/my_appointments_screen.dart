import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:shadcn_flutter/shadcn_flutter.dart' show Gap, LucideIcons;

import 'package:cc_core/constants/app_colors.dart';
import 'package:cc_core/constants/app_radius.dart';
import 'package:cc_core/constants/app_spacing.dart';
import 'package:cc_core/widgets/sub_page_scaffold.dart';
import 'package:cc_fhir_models/collections/appointment_collection.dart';

import '../../../domain/providers/appointment_provider.dart';
import '../../../domain/providers/auth_provider.dart';
import '../../shared/widgets/practitioner_verified_badge.dart';
import '../widgets/status_pill.dart';

/// Patient-side appointment list (Upcoming / Past / Cancelled tabs).
///
/// Loads through `appointment.listForPatient` (server-first, Hive cache
/// fallback via [AppointmentNotifier.loadAppointments]); taps open the
/// appointment detail screen.
class MyAppointmentsScreen extends ConsumerStatefulWidget {
  const MyAppointmentsScreen({super.key});

  @override
  ConsumerState<MyAppointmentsScreen> createState() =>
      _MyAppointmentsScreenState();
}

class _MyAppointmentsScreenState
    extends ConsumerState<MyAppointmentsScreen> {
  int _selectedTab = 0;
  static const _tabs = ['Upcoming', 'Past', 'Cancelled'];

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) => _load());
  }

  void _load() {
    final patientId =
        ref.read(authProvider).user?.fhirPatientId ?? '';
    if (patientId.isEmpty) return;
    ref
        .read(appointmentProvider.notifier)
        .loadAppointments('Patient/$patientId');
  }

  Future<void> _refresh() async {
    final patientId =
        ref.read(authProvider).user?.fhirPatientId ?? '';
    if (patientId.isEmpty) return;
    await ref
        .read(appointmentProvider.notifier)
        .loadAppointments('Patient/$patientId');
  }

  @override
  Widget build(BuildContext context) {
    final appointmentState = ref.watch(appointmentProvider);
    final patientId = ref.watch(authProvider).user?.fhirPatientId ?? '';
    final patientRef =
        patientId.isNotEmpty ? 'Patient/$patientId' : '';

    final now = DateTime.now();
    final all = appointmentState.appointments
        .where((a) => a.patientRef == patientRef)
        .toList();

    final upcoming = all
        .where((a) =>
            a.scheduledAt.isAfter(now) &&
            a.status != 'cancelled' &&
            a.status != 'completed')
        .toList()
      ..sort((a, b) => a.scheduledAt.compareTo(b.scheduledAt));

    final past = all
        .where((a) =>
            a.scheduledAt.isBefore(now) || a.status == 'completed')
        .where((a) => a.status != 'cancelled')
        .toList()
      ..sort((a, b) => b.scheduledAt.compareTo(a.scheduledAt));

    final cancelled = all.where((a) => a.status == 'cancelled').toList()
      ..sort((a, b) => b.scheduledAt.compareTo(a.scheduledAt));

    final lists = [upcoming, past, cancelled];
    final currentList = lists[_selectedTab];

    return SubPageScaffold(
      title: 'My Appointments',
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Padding(
            padding: const EdgeInsets.symmetric(
              horizontal: AppSpacing.xl,
              vertical: AppSpacing.md,
            ),
            child: Row(
              children: List.generate(_tabs.length, (i) {
                final selected = _selectedTab == i;
                return Expanded(
                  child: GestureDetector(
                    onTap: () => setState(() => _selectedTab = i),
                    child: Container(
                      margin: EdgeInsets.only(
                        right:
                            i < _tabs.length - 1 ? AppSpacing.sm : 0,
                      ),
                      padding:
                          const EdgeInsets.symmetric(vertical: 10),
                      decoration: BoxDecoration(
                        color: selected
                            ? AppColors.primary
                            : AppColors.card,
                        borderRadius: BorderRadius.circular(AppRadius.md),
                        border: Border.all(
                          color: selected
                              ? AppColors.primary
                              : AppColors.border,
                        ),
                      ),
                      child: Center(
                        child: Text(
                          '${_tabs[i]} (${lists[i].length})',
                          style: TextStyle(
                            fontSize: 13,
                            fontWeight: FontWeight.w600,
                            color: selected
                                ? AppColors.onPrimary
                                : AppColors.ink,
                          ),
                        ),
                      ),
                    ),
                  ),
                );
              }),
            ),
          ),
          if (appointmentState.usedCache)
            const Padding(
              padding:
                  EdgeInsets.symmetric(horizontal: AppSpacing.xl),
              child: _CacheBanner(
                message:
                    'Showing cached appointments — server unreachable.',
              ),
            ),
          if (appointmentState.errorMessage != null &&
              !appointmentState.usedCache)
            Padding(
              padding: const EdgeInsets.symmetric(
                horizontal: AppSpacing.xl,
                vertical: AppSpacing.xs,
              ),
              child: Text(
                appointmentState.errorMessage!,
                style: const TextStyle(
                  fontSize: 12,
                  color: AppColors.critical,
                ),
              ),
            ),
          Expanded(
            child: appointmentState.isLoading && currentList.isEmpty
                ? const _AppointmentsLoading()
                : currentList.isEmpty
                    ? _EmptyAppointments(
                        tab: _tabs[_selectedTab],
                        onBook: _selectedTab == 0
                            ? () => context.push('/booking')
                            : null,
                      )
                    : RefreshIndicator(
                        onRefresh: _refresh,
                        child: ListView.separated(
                          padding: const EdgeInsets.symmetric(
                            horizontal: AppSpacing.xl,
                            vertical: AppSpacing.sm,
                          ),
                          itemCount: currentList.length,
                          separatorBuilder: (_, _) =>
                              const Gap(AppSpacing.md),
                          itemBuilder: (context, index) {
                            final appt = currentList[index];
                            return _AppointmentCard(
                              appointment: appt,
                              onTap: () {
                                context.push(
                                  '/booking/appointment/${appt.key}',
                                );
                              },
                            );
                          },
                        ),
                      ),
          ),
        ],
      ),
    );
  }
}

class _AppointmentCard extends StatelessWidget {
  final AppointmentLocal appointment;
  final VoidCallback onTap;

  const _AppointmentCard({
    required this.appointment,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    return GestureDetector(
      onTap: onTap,
      child: Card(
        margin: EdgeInsets.zero,
        child: Padding(
          padding: const EdgeInsets.all(AppSpacing.lg),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                children: [
                  Container(
                    width: 44,
                    height: 44,
                    decoration: BoxDecoration(
                      color: AppColors.primaryContainer,
                      borderRadius: AppRadius.iconRadius,
                    ),
                    child: Center(
                      child: Text(
                        _initials(appointment.practitionerName),
                        style: const TextStyle(
                          fontSize: 16,
                          fontWeight: FontWeight.w700,
                          color: AppColors.primary,
                        ),
                      ),
                    ),
                  ),
                  const Gap(14),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          'Dr. ${appointment.practitionerName}',
                          style: const TextStyle(
                            fontSize: 15,
                            fontWeight: FontWeight.w700,
                            color: AppColors.ink,
                          ),
                        ),
                        const Gap(2),
                        Text(
                          appointment.specialty ?? 'General',
                          style: const TextStyle(
                            fontSize: 13,
                            fontWeight: FontWeight.w500,
                            color: AppColors.primary,
                          ),
                        ),
                        const Gap(4),
                        PractitionerVerifiedBadge(
                          practitionerRef: appointment.practitionerRef,
                        ),
                      ],
                    ),
                  ),
                  StatusPill.forAppointmentStatus(appointment.status),
                ],
              ),
              const Gap(AppSpacing.md),
              Row(
                children: [
                  const Icon(
                    LucideIcons.calendar,
                    size: 14,
                    color: AppColors.inkMuted,
                  ),
                  const Gap(6),
                  Text(
                    _formatDate(appointment.scheduledAt),
                    style: const TextStyle(
                      fontSize: 13,
                      color: AppColors.inkSecondary,
                    ),
                  ),
                  const Gap(AppSpacing.lg),
                  const Icon(
                    LucideIcons.clock,
                    size: 14,
                    color: AppColors.inkMuted,
                  ),
                  const Gap(6),
                  Text(
                    _formatTime(appointment.scheduledAt),
                    style: const TextStyle(
                      fontSize: 13,
                      color: AppColors.inkSecondary,
                    ),
                  ),
                  const Gap(AppSpacing.lg),
                  const Icon(
                    LucideIcons.timer,
                    size: 14,
                    color: AppColors.inkMuted,
                  ),
                  const Gap(6),
                  Text(
                    '${appointment.durationMinutes} min',
                    style: const TextStyle(
                      fontSize: 13,
                      color: AppColors.inkSecondary,
                    ),
                  ),
                ],
              ),
            ],
          ),
        ),
      ),
    );
  }

  String _initials(String name) {
    final parts = name.trim().split(' ');
    if (parts.length >= 2) {
      return '${parts.first[0]}${parts.last[0]}'.toUpperCase();
    }
    return parts.first.isNotEmpty ? parts.first[0].toUpperCase() : '?';
  }

  String _formatDate(DateTime date) {
    const months = [
      'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
      'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
    ];
    return '${months[date.month - 1]} ${date.day}, ${date.year}';
  }

  String _formatTime(DateTime date) {
    final hour = date.hour;
    final minute = date.minute.toString().padLeft(2, '0');
    if (hour == 0) return '12:$minute AM';
    if (hour < 12) return '$hour:$minute AM';
    if (hour == 12) return '12:$minute PM';
    return '${hour - 12}:$minute PM';
  }
}

class _AppointmentsLoading extends StatelessWidget {
  const _AppointmentsLoading();

  @override
  Widget build(BuildContext context) {
    return ListView.separated(
      padding: const EdgeInsets.symmetric(
        horizontal: AppSpacing.xl,
        vertical: AppSpacing.sm,
      ),
      itemCount: 3,
      separatorBuilder: (_, _) => const Gap(AppSpacing.md),
      itemBuilder: (context, index) => Container(
        height: 120,
        decoration: BoxDecoration(
          color: AppColors.mutedSurface,
          borderRadius: AppRadius.cardRadius,
        ),
      ),
    );
  }
}

class _EmptyAppointments extends StatelessWidget {
  final String tab;
  final VoidCallback? onBook;

  const _EmptyAppointments({required this.tab, this.onBook});

  @override
  Widget build(BuildContext context) {
    return Center(
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          const Icon(
            LucideIcons.calendar,
            size: 48,
            color: AppColors.inkMuted,
          ),
          const Gap(AppSpacing.md),
          Text(
            'No ${tab.toLowerCase()} appointments',
            style: const TextStyle(
              fontSize: 16,
              fontWeight: FontWeight.w700,
              color: AppColors.inkSecondary,
            ),
          ),
          if (onBook != null) ...[
            const Gap(AppSpacing.lg),
            FilledButton(
              onPressed: onBook,
              child: const Text('Book an Appointment'),
            ),
          ],
        ],
      ),
    );
  }
}

class _CacheBanner extends StatelessWidget {
  final String message;

  const _CacheBanner({required this.message});

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(AppSpacing.md),
      decoration: BoxDecoration(
        color: AppColors.warningContainer,
        borderRadius: BorderRadius.circular(AppRadius.md),
        border: Border.all(
          color: AppColors.warning.withValues(alpha: 0.3),
        ),
      ),
      child: Row(
        children: [
          const Icon(
            LucideIcons.wifiOff,
            size: 16,
            color: AppColors.warning,
          ),
          const Gap(AppSpacing.sm),
          Expanded(
            child: Text(
              message,
              style: const TextStyle(
                fontSize: 12,
                fontWeight: FontWeight.w500,
                color: AppColors.warning,
              ),
            ),
          ),
        ],
      ),
    );
  }
}