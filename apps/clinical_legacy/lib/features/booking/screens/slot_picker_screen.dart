import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:shadcn_flutter/shadcn_flutter.dart' show Gap, LucideIcons;

import 'package:cc_core/constants/app_colors.dart';
import 'package:cc_core/constants/app_radius.dart';
import 'package:cc_core/constants/app_spacing.dart';
import 'package:cc_core/theme/motion.dart';
import 'package:cc_core/widgets/step_header.dart';
import 'package:cc_core/widgets/sub_page_scaffold.dart';
import 'package:cc_fhir_models/collections/schedule_slot_collection.dart';

import '../../../domain/providers/booking_flow_provider.dart';
import '../../../domain/providers/slot_availability_provider.dart';
import '../widgets/status_pill.dart';

/// Patient booking step 2 — pick a time slot for the selected practitioner.
///
/// Slots come from `schedule.listAvailableSlots` (server-first, Hive cache
/// fallback via [availableSlotsByDateProvider]); selecting a slot hands it
/// to [bookingFlowProvider] and opens the confirmation screen.
class SlotPickerScreen extends ConsumerStatefulWidget {
  final String practitionerRef;

  const SlotPickerScreen({super.key, required this.practitionerRef});

  @override
  ConsumerState<SlotPickerScreen> createState() => _SlotPickerScreenState();
}

class _SlotPickerScreenState extends ConsumerState<SlotPickerScreen> {
  DateTime _selectedDate = DateTime.now();
  int? _selectedSlotKey;

  @override
  Widget build(BuildContext context) {
    final availability = ref.watch(availableSlotsByDateProvider((
      practitionerRef: widget.practitionerRef,
      date: _selectedDate,
    )));
    final availableDates =
        ref.watch(availableDatesProvider(widget.practitionerRef));
    final slots = availability.value?.slots ?? const <ScheduleSlotLocal>[];

    return SubPageScaffold(
      title: 'Select Time Slot',
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const StepHeader(steps: ['Doctor', 'Time', 'Confirm'], current: 1),
          _DateStrip(
            selectedDate: _selectedDate,
            availableDates: availableDates,
            onSelect: (date) {
              setState(() {
                _selectedDate = date;
                _selectedSlotKey = null;
              });
            },
          ),
          Padding(
            padding: const EdgeInsets.symmetric(horizontal: AppSpacing.xl),
            child: Text(
              _formatFullDate(_selectedDate),
              style: const TextStyle(
                fontSize: 16,
                fontWeight: FontWeight.w700,
                color: AppColors.ink,
                letterSpacing: -0.3,
              ),
            ),
          ),
          const Gap(AppSpacing.md),
          if (availability.value?.usedCache ?? false)
            const _CacheBanner(
              message:
                  'Showing cached slots — server unreachable. Availability '
                  'may have changed.',
            ),
          Expanded(
            child: availability.isLoading
                ? const _SlotsLoading()
                : slots.isEmpty
                    ? const _EmptySlots()
                    : _SlotList(
                        slots: slots,
                        selectedSlotKey: _selectedSlotKey,
                        onSelect: (key) =>
                            setState(() => _selectedSlotKey = key),
                      ),
          ),
          Padding(
            padding: const EdgeInsets.all(AppSpacing.xl),
            child: SizedBox(
              width: double.infinity,
              child: FilledButton(
                onPressed: _selectedSlotKey != null ? _continue : null,
                child: const Text('Continue to Confirmation'),
              ),
            ),
          ),
        ],
      ),
    );
  }

  void _continue() {
    final availability = ref.read(availableSlotsByDateProvider((
      practitionerRef: widget.practitionerRef,
      date: _selectedDate,
    )));
    final slots = availability.value?.slots ?? const <ScheduleSlotLocal>[];
    final matches =
        slots.where((s) => s.key == _selectedSlotKey).toList();
    if (matches.isEmpty) return;
    final slot = matches.first;
    ref
        .read(bookingFlowProvider.notifier)
        .selectSlot(slot, _selectedDate, slot.startTime);
    context.push('/booking/confirm');
  }

  String _formatFullDate(DateTime date) {
    const months = [
      'January', 'February', 'March', 'April', 'May', 'June',
      'July', 'August', 'September', 'October', 'November', 'December',
    ];
    const days = [
      'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday',
      'Sunday',
    ];
    return '${days[date.weekday - 1]}, ${months[date.month - 1]} ${date.day}';
  }
}

/// Horizontal 14-day picker; days with cached availability get a dot.
class _DateStrip extends StatelessWidget {
  final DateTime selectedDate;
  final Set<DateTime> availableDates;
  final ValueChanged<DateTime> onSelect;

  const _DateStrip({
    required this.selectedDate,
    required this.availableDates,
    required this.onSelect,
  });

  @override
  Widget build(BuildContext context) {
    return SizedBox(
      height: 88,
      child: ListView.builder(
        scrollDirection: Axis.horizontal,
        padding: const EdgeInsets.symmetric(
          horizontal: AppSpacing.xl,
          vertical: AppSpacing.sm,
        ),
        itemCount: 14,
        itemBuilder: (context, index) {
          final date =
              DateTime.now().add(Duration(days: index));
          final dateOnly =
              DateTime(date.year, date.month, date.day);
          final isSelected = selectedDate.year == dateOnly.year &&
              selectedDate.month == dateOnly.month &&
              selectedDate.day == dateOnly.day;
          final hasSlots = availableDates.contains(dateOnly);

          return Padding(
            padding: EdgeInsets.only(
              right: index < 13 ? AppSpacing.sm : 0,
            ),
            child: GestureDetector(
              onTap: () => onSelect(dateOnly),
              child: AnimatedContainer(
                duration: AppMotion.fast,
                width: 56,
                decoration: BoxDecoration(
                  color: isSelected
                      ? AppColors.primary
                      : AppColors.card,
                  borderRadius: AppRadius.cardRadius,
                  border: Border.all(
                    color: isSelected ? AppColors.primary : AppColors.border,
                  ),
                ),
                child: Column(
                  mainAxisAlignment: MainAxisAlignment.center,
                  children: [
                    Text(
                      _dayName(dateOnly),
                      style: TextStyle(
                        fontSize: 11,
                        fontWeight: FontWeight.w600,
                        color: isSelected
                            ? AppColors.onPrimary
                            : AppColors.inkMuted,
                      ),
                    ),
                    const Gap(4),
                    Text(
                      '${dateOnly.day}',
                      style: TextStyle(
                        fontSize: 18,
                        fontWeight: FontWeight.w700,
                        color: isSelected
                            ? AppColors.onPrimary
                            : AppColors.ink,
                      ),
                    ),
                    if (hasSlots && !isSelected) ...[
                      const Gap(4),
                      Container(
                        width: 6,
                        height: 6,
                        decoration: const BoxDecoration(
                          color: AppColors.success,
                          shape: BoxShape.circle,
                        ),
                      ),
                    ],
                  ],
                ),
              ),
            ),
          );
        },
      ),
    );
  }

  String _dayName(DateTime date) {
    const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
    return days[date.weekday - 1];
  }
}

/// Selectable time-slot cards with capacity pill and telehealth marker.
class _SlotList extends StatelessWidget {
  final List<ScheduleSlotLocal> slots;
  final int? selectedSlotKey;
  final ValueChanged<int?> onSelect;

  const _SlotList({
    required this.slots,
    required this.selectedSlotKey,
    required this.onSelect,
  });

  @override
  Widget build(BuildContext context) {
    return ListView.builder(
      padding: const EdgeInsets.symmetric(horizontal: AppSpacing.xl),
      itemCount: slots.length,
      itemBuilder: (context, index) {
        final slot = slots[index];
        final remaining = slot.maxPatients - slot.bookedCount;
        final isSelected = selectedSlotKey == slot.key;

        return Padding(
          padding: const EdgeInsets.only(bottom: AppSpacing.sm),
          child: GestureDetector(
            onTap: () => onSelect(slot.key),
            child: AnimatedContainer(
              duration: AppMotion.fast,
              padding: const EdgeInsets.all(AppSpacing.lg),
              decoration: BoxDecoration(
                color: isSelected
                    ? AppColors.primaryContainer
                    : AppColors.card,
                borderRadius: AppRadius.cardRadius,
                border: Border.all(
                  color: isSelected
                      ? AppColors.primary
                      : AppColors.border,
                  width: isSelected ? 1.5 : 1,
                ),
              ),
              child: Row(
                children: [
                  Container(
                    width: 44,
                    height: 44,
                    decoration: BoxDecoration(
                      color: isSelected
                          ? AppColors.primary
                          : AppColors.mutedSurface,
                      borderRadius: AppRadius.iconRadius,
                    ),
                    child: Icon(
                      LucideIcons.clock,
                      color: isSelected
                          ? AppColors.onPrimary
                          : AppColors.inkSecondary,
                      size: 20,
                    ),
                  ),
                  const Gap(14),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          '${slot.startTime} – ${slot.endTime}',
                          style: const TextStyle(
                            fontSize: 15,
                            fontWeight: FontWeight.w700,
                            color: AppColors.ink,
                          ),
                        ),
                        const Gap(4),
                        Row(
                          children: [
                            Text(
                              '${slot.slotDurationMinutes} min',
                              style: const TextStyle(
                                fontSize: 12,
                                color: AppColors.inkSecondary,
                              ),
                            ),
                            const Gap(10),
                            StatusPill(
                              label: remaining <= 2
                                  ? 'Only $remaining left'
                                  : '$remaining open',
                              tone: remaining <= 2
                                  ? StatusPillTone.warning
                                  : StatusPillTone.success,
                            ),
                            if (slot.isTelehealth) ...[
                              const Gap(8),
                              const Icon(
                                LucideIcons.video,
                                size: 14,
                                color: AppColors.info,
                              ),
                            ],
                          ],
                        ),
                      ],
                    ),
                  ),
                  if (isSelected)
                    const Icon(
                      LucideIcons.circleCheck,
                      color: AppColors.primary,
                      size: 22,
                    ),
                ],
              ),
            ),
          ),
        );
      },
    );
  }
}

/// Loading skeleton for the slot list (design v3 checklist: >=1 loading
/// skeleton per page).
class _SlotsLoading extends StatelessWidget {
  const _SlotsLoading();

  @override
  Widget build(BuildContext context) {
    return ListView.builder(
      padding: const EdgeInsets.symmetric(horizontal: AppSpacing.xl),
      itemCount: 4,
      itemBuilder: (context, index) => Padding(
        padding: const EdgeInsets.only(bottom: AppSpacing.sm),
        child: Container(
          height: 76,
          decoration: BoxDecoration(
            color: AppColors.mutedSurface,
            borderRadius: AppRadius.cardRadius,
          ),
        ),
      ),
    );
  }
}

class _EmptySlots extends StatelessWidget {
  const _EmptySlots();

  @override
  Widget build(BuildContext context) {
    return Center(
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          const Icon(
            LucideIcons.calendarX,
            size: 48,
            color: AppColors.inkMuted,
          ),
          const Gap(AppSpacing.md),
          const Text(
            'No slots available',
            style: TextStyle(
              fontSize: 16,
              fontWeight: FontWeight.w700,
              color: AppColors.inkSecondary,
            ),
          ),
          const Gap(4),
          const Text(
            'Try selecting a different date',
            style: TextStyle(
              fontSize: 13,
              color: AppColors.inkMuted,
            ),
          ),
        ],
      ),
    );
  }
}

/// Pale warning banner shown when the list fell back to the Hive cache.
class _CacheBanner extends StatelessWidget {
  final String message;

  const _CacheBanner({required this.message});

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.symmetric(horizontal: AppSpacing.xl),
      child: Container(
        padding: const EdgeInsets.all(AppSpacing.md),
        decoration: BoxDecoration(
          color: AppColors.warningContainer,
          borderRadius: BorderRadius.circular(AppRadius.md),
          border: Border.all(color: AppColors.warning.withValues(alpha: 0.3)),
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
      ),
    );
  }
}