import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import 'package:cc_core/constants/app_colors.dart';
import 'package:cc_core/constants/app_radius.dart';
import 'package:cc_core/constants/app_spacing.dart';
import 'package:cc_core/theme/app_elevation.dart';

import '../../../domain/providers/auth_provider.dart';
import 'doctor_dashboard_mock.dart';

/// Clinician Overview — design v3 "template page" (mock-first).
///
/// VISUAL = MediSense dashboard signature (editorial greeting, oversized stat
/// cards with one warm card, dark AI-summary card, floating pill toggles,
/// big rounded cards) on Veyra-calm tokens (pine primary, sage + bronze
/// accents, off-white canvas). UTILITY = Veyra workflow shape (day-at-a-glance
/// timeline, attention queue, time-to-sign metric).
///
/// All data comes from `doctor_dashboard_mock.dart` until this page passes
/// the design review; live providers are wired afterwards.
class DoctorDashboardScreen extends ConsumerWidget {
  const DoctorDashboardScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final user = ref.watch(authProvider).user;
    final name = user?.displayName ?? 'Dr. Arpan Shrestha';

    return Container(
      color: AppColors.canvas,
      child: SafeArea(
        child: SingleChildScrollView(
          padding: const EdgeInsets.symmetric(horizontal: 24, vertical: 20),
          child: Center(
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 1320),
              child: LayoutBuilder(
                builder: (context, constraints) {
                  final wide = constraints.maxWidth >= 1180;
                  final left = _LeftColumn(wide: wide);
                  final right = const _RightColumn();

                  return Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      _GreetingHeader(name: name),
                      const SizedBox(height: AppSpacing.lg),
                      if (wide)
                        Row(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Expanded(child: left),
                            const SizedBox(width: AppSpacing.lg),
                            SizedBox(width: 380, child: right),
                          ],
                        )
                      else ...[
                        left,
                        const SizedBox(height: AppSpacing.lg),
                        right,
                      ],
                    ],
                  );
                },
              ),
            ),
          ),
        ),
      ),
    );
  }
}

// ═══════════════════════════════ Greeting ══════════════════════════════════

class _GreetingHeader extends StatelessWidget {
  final String name;
  const _GreetingHeader({required this.name});

  @override
  Widget build(BuildContext context) {
    return LayoutBuilder(
      builder: (context, c) {
        final compact = c.maxWidth < 720;
        final heading = Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              'Good morning, $name',
              style: const TextStyle(
                fontSize: 34,
                fontWeight: FontWeight.w700,
                letterSpacing: -1.2,
                height: 1.1,
                color: AppColors.ink,
              ),
            ),
            const SizedBox(height: 2),
            const Text(
              "here's today at a glance.",
              style: TextStyle(
                fontSize: 26,
                fontWeight: FontWeight.w500,
                letterSpacing: -0.8,
                height: 1.15,
                color: AppColors.inkMuted,
              ),
            ),
            const SizedBox(height: 10),
            Wrap(
              spacing: 10,
              runSpacing: 6,
              crossAxisAlignment: WrapCrossAlignment.center,
              children: const [
                _MetaDot(),
                Text(
                  'Friday, Dec 11',
                  style: _metaStyle,
                ),
                _MetaDot(),
                Text('8 appointments today', style: _metaStyle),
                _MetaDot(),
                Text('6 notes awaiting approval', style: _metaStyle),
              ],
            ),
          ],
        );

        final actions = Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            _PinePill(
              label: 'Start rounds',
              icon: Icons.arrow_forward_rounded,
              onTap: () {},
            ),
            const SizedBox(width: 10),
            _IconChip(
              icon: Icons.calendar_today_outlined,
              onTap: () {},
            ),
          ],
        );

        if (compact) {
          return Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [heading, const SizedBox(height: 14), actions],
          );
        }
        return Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Expanded(child: heading),
            const SizedBox(width: 16),
            actions,
          ],
        );
      },
    );
  }

  static const TextStyle _metaStyle = TextStyle(
    fontSize: 12.5,
    fontWeight: FontWeight.w600,
    color: AppColors.inkSecondary,
  );
}

class _MetaDot extends StatelessWidget {
  const _MetaDot();

  @override
  Widget build(BuildContext context) {
    return Container(
      width: 5,
      height: 5,
      decoration: const BoxDecoration(
        color: AppColors.accentBronze,
        shape: BoxShape.circle,
      ),
    );
  }
}

// ═══════════════════════════════ Left column ═══════════════════════════════

class _LeftColumn extends StatelessWidget {
  final bool wide;
  const _LeftColumn({required this.wide});

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        _StatRow(wide: wide),
        const SizedBox(height: AppSpacing.lg),
        const _EncountersCard(),
        const SizedBox(height: AppSpacing.lg),
        const _ScheduleCard(),
        const SizedBox(height: AppSpacing.lg),
        const _AttentionCard(),
      ],
    );
  }
}

// ─────────────────────────────── Stat row ──────────────────────────────────

class _StatRow extends StatelessWidget {
  final bool wide;
  const _StatRow({required this.wide});

  @override
  Widget build(BuildContext context) {
    final cards = [
      for (var i = 0; i < mockStats.length; i++)
        _StatCard(stat: mockStats[i], warm: i == 1, showDots: i == 0),
    ];

    if (wide) {
      return Row(
        children: [
          for (var i = 0; i < cards.length; i++) ...[
            if (i > 0) const SizedBox(width: AppSpacing.md),
            Expanded(child: cards[i]),
          ],
        ],
      );
    }
    return LayoutBuilder(
      builder: (context, c) {
        final twoUp = c.maxWidth >= 560;
        if (!twoUp) {
          return Column(
            children: [
              for (var i = 0; i < cards.length; i++) ...[
                if (i > 0) const SizedBox(height: AppSpacing.md),
                cards[i],
              ],
            ],
          );
        }
        return Column(
          children: [
            Row(children: [
              Expanded(child: cards[0]),
              const SizedBox(width: AppSpacing.md),
              Expanded(child: cards[1]),
            ]),
            const SizedBox(height: AppSpacing.md),
            Row(children: [
              Expanded(child: cards[2]),
              const SizedBox(width: AppSpacing.md),
              Expanded(child: cards[3]),
            ]),
          ],
        );
      },
    );
  }
}

class _StatCard extends StatelessWidget {
  final MockStat stat;
  final bool warm;
  final bool showDots;
  const _StatCard({
    required this.stat,
    required this.warm,
    required this.showDots,
  });

  @override
  Widget build(BuildContext context) {
    final ink = warm ? Colors.white : AppColors.ink;
    final label = warm ? Colors.white.withValues(alpha: 0.82) : AppColors.inkMuted;
    final deltaColor = warm
        ? Colors.white.withValues(alpha: 0.9)
        : (stat.deltaUp ? AppColors.success : AppColors.critical);

    return Container(
      padding: const EdgeInsets.all(AppSpacing.md),
      decoration: BoxDecoration(
        color: warm ? AppColors.accentBronze : AppColors.card,
        borderRadius: AppRadius.cardRadius,
        border: warm ? null : Border.all(color: AppColors.border),
        boxShadow: warm ? AppElevation.shadowSoft : null,
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Expanded(
                child: Text(
                  stat.label,
                  style: TextStyle(
                    fontSize: 12,
                    fontWeight: FontWeight.w600,
                    color: label,
                  ),
                ),
              ),
              Icon(Icons.insights_rounded, size: 15, color: label),
            ],
          ),
          const SizedBox(height: 10),
          Text(
            stat.value,
            style: TextStyle(
              fontSize: 30,
              fontWeight: FontWeight.w700,
              height: 1.0,
              letterSpacing: -0.6,
              color: ink,
            ),
          ),
          const SizedBox(height: 8),
          Row(
            children: [
              Icon(
                stat.deltaUp
                    ? Icons.arrow_upward_rounded
                    : Icons.arrow_downward_rounded,
                size: 13,
                color: deltaColor,
              ),
              const SizedBox(width: 3),
              Expanded(
                child: Text(
                  stat.delta,
                  style: TextStyle(
                    fontSize: 11,
                    fontWeight: FontWeight.w600,
                    color: deltaColor,
                  ),
                  overflow: TextOverflow.ellipsis,
                ),
              ),
              if (showDots) const _SparkDots(),
            ],
          ),
        ],
      ),
    );
  }
}

class _SparkDots extends StatelessWidget {
  const _SparkDots();

  static const _values = [0.35, 0.55, 0.4, 0.75, 0.6, 0.95];

  @override
  Widget build(BuildContext context) {
    return Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        for (final v in _values)
          Container(
            width: 4,
            height: 4 + (v * 10),
            margin: const EdgeInsets.only(left: 3),
            decoration: BoxDecoration(
              color: AppColors.accentSage.withValues(alpha: 0.6 + v * 0.4),
              borderRadius: BorderRadius.circular(2),
            ),
          ),
      ],
    );
  }
}

// ─────────────────────────────── Encounter chart ───────────────────────────

class _EncountersCard extends StatelessWidget {
  const _EncountersCard();

  static const _days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

  @override
  Widget build(BuildContext context) {
    final maxV = mockEncounterWeek.reduce((a, b) => a > b ? a : b);
    return _V3Card(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              const Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      'Encounters this week',
                      style: TextStyle(
                        fontSize: 14,
                        fontWeight: FontWeight.w700,
                        color: AppColors.ink,
                      ),
                    ),
                    SizedBox(height: 2),
                    Text(
                      'Completed and in-progress visits',
                      style: TextStyle(
                        fontSize: 11.5,
                        color: AppColors.inkMuted,
                      ),
                    ),
                  ],
                ),
              ),
              const _PillTabs(labels: ['Week', 'Month']),
            ],
          ),
          const SizedBox(height: 18),
          Row(
            crossAxisAlignment: CrossAxisAlignment.end,
            children: [
              const Text(
                '26',
                style: TextStyle(
                  fontSize: 28,
                  fontWeight: FontWeight.w700,
                  letterSpacing: -0.6,
                  color: AppColors.ink,
                ),
              ),
              const SizedBox(width: 8),
              const Expanded(
                child: Padding(
                  padding: EdgeInsets.only(bottom: 4),
                  child: Text(
                    'encounters · 12 today',
                    overflow: TextOverflow.ellipsis,
                    style: TextStyle(fontSize: 11.5, color: AppColors.inkMuted),
                  ),
                ),
              ),
              _Tag(
                label: 'Peak Thu · 6',
                bg: AppColors.accentSage.withValues(alpha: 0.35),
                fg: AppColors.ink,
              ),
            ],
          ),
          const SizedBox(height: 14),
          SizedBox(
            height: 96,
            child: Row(
              crossAxisAlignment: CrossAxisAlignment.end,
              children: [
                for (var i = 0; i < mockEncounterWeek.length; i++) ...[
                  if (i > 0) const SizedBox(width: 10),
                  Expanded(
                    child: _BarColumn(
                      value: mockEncounterWeek[i],
                      max: maxV,
                      label: _days[i],
                      isToday: i == 4,
                    ),
                  ),
                ],
              ],
            ),
          ),
        ],
      ),
    );
  }
}

class _BarColumn extends StatelessWidget {
  final double value;
  final double max;
  final String label;
  final bool isToday;
  const _BarColumn({
    required this.value,
    required this.max,
    required this.label,
    required this.isToday,
  });

  @override
  Widget build(BuildContext context) {
    final h = 72 * (value / max);
    return Column(
      mainAxisAlignment: MainAxisAlignment.end,
      children: [
        Container(
          height: h.clamp(8, 72),
          decoration: BoxDecoration(
            color: isToday
                ? AppColors.accentBronze
                : AppColors.accentSage.withValues(alpha: 0.75),
            borderRadius: BorderRadius.circular(5),
          ),
        ),
        const SizedBox(height: 6),
        Text(
          label,
          style: TextStyle(
            fontSize: 10,
            fontWeight: isToday ? FontWeight.w700 : FontWeight.w600,
            color: isToday ? AppColors.ink : AppColors.inkMuted,
          ),
        ),
      ],
    );
  }
}

// ─────────────────────────────── Timeline ──────────────────────────────────

class _ScheduleCard extends StatelessWidget {
  const _ScheduleCard();

  @override
  Widget build(BuildContext context) {
    const completed = 1;
    const total = 8;
    return _V3Card(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Wrap(
            spacing: 10,
            runSpacing: 8,
            crossAxisAlignment: WrapCrossAlignment.center,
            children: [
              const Text(
                "Today's schedule",
                style: TextStyle(
                  fontSize: 14,
                  fontWeight: FontWeight.w700,
                  color: AppColors.ink,
                ),
              ),
              Text(
                '$completed of $total completed',
                style: const TextStyle(
                  fontSize: 11.5,
                  fontWeight: FontWeight.w600,
                  color: AppColors.inkMuted,
                ),
              ),
              _SegmentProgress(done: completed, total: total),
              _TextLink(label: 'View all', onTap: () {}),
            ],
          ),
          const SizedBox(height: 14),
          for (var i = 0; i < mockSchedule.length; i++) ...[
            if (i > 0) const SizedBox(height: 8),
            _AppointmentRow(appt: mockSchedule[i]),
          ],
        ],
      ),
    );
  }
}

class _SegmentProgress extends StatelessWidget {
  final int done;
  final int total;
  const _SegmentProgress({required this.done, required this.total});

  @override
  Widget build(BuildContext context) {
    return Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        for (var i = 0; i < total; i++) ...[
          if (i > 0) const SizedBox(width: 3),
          Container(
            width: 10,
            height: 4,
            decoration: BoxDecoration(
              color: i < done
                  ? AppColors.success
                  : AppColors.borderStrong.withValues(alpha: 0.6),
              borderRadius: BorderRadius.circular(2),
            ),
          ),
        ],
      ],
    );
  }
}

class _AppointmentRow extends StatelessWidget {
  final MockAppointment appt;
  const _AppointmentRow({required this.appt});

  @override
  Widget build(BuildContext context) {
    final (tint, border, pillBg, pillInk) = switch (appt.status) {
      MockApptStatus.completed => (
          AppColors.successContainer.withValues(alpha: 0.5),
          null,
          AppColors.successContainer,
          AppColors.success,
        ),
      MockApptStatus.inProgress => (
          AppColors.warningContainer.withValues(alpha: 0.7),
          AppColors.warning,
          AppColors.warningContainer,
          AppColors.warningText,
        ),
      MockApptStatus.upNext => (
          AppColors.card,
          AppColors.ink,
          AppColors.mutedSurface,
          AppColors.ink,
        ),
      MockApptStatus.upcoming => (
          AppColors.card,
          null,
          AppColors.mutedSurface,
          AppColors.inkSecondary,
        ),
    };

    final pillLabel = switch (appt.status) {
      MockApptStatus.completed => 'Completed',
      MockApptStatus.inProgress => 'In progress',
      MockApptStatus.upNext => 'Up next',
      MockApptStatus.upcoming => 'Upcoming',
    };

    final isActive = appt.status == MockApptStatus.inProgress ||
        appt.status == MockApptStatus.upNext;

    return Row(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        SizedBox(
          width: 62,
          child: Padding(
            padding: const EdgeInsets.only(top: 8),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  appt.start,
                  style: TextStyle(
                    fontSize: 12,
                    fontWeight: FontWeight.w700,
                    color: isActive ? AppColors.accentBronze : AppColors.ink,
                  ),
                ),
                Text(
                  appt.end,
                  style: const TextStyle(
                    fontSize: 10.5,
                    color: AppColors.inkMuted,
                  ),
                ),
              ],
            ),
          ),
        ),
        Expanded(
          child: Container(
            padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
            decoration: BoxDecoration(
              color: tint,
              borderRadius: AppRadius.inputRadius,
              border: Border.all(
                color: border ?? AppColors.border,
                width: border == AppColors.ink ? 1.2 : 1,
              ),
            ),
            child: Row(
              children: [
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        appt.name,
                        style: TextStyle(
                          fontSize: 13,
                          fontWeight: FontWeight.w700,
                          color: appt.isBreak
                              ? AppColors.inkSecondary
                              : AppColors.ink,
                        ),
                      ),
                      const SizedBox(height: 1),
                      Text(
                        appt.meta,
                        style: const TextStyle(
                          fontSize: 11,
                          color: AppColors.inkMuted,
                        ),
                        overflow: TextOverflow.ellipsis,
                      ),
                    ],
                  ),
                ),
                const SizedBox(width: 8),
                _Tag(label: pillLabel, bg: pillBg, fg: pillInk),
                if (appt.status == MockApptStatus.upNext) ...[
                  const SizedBox(width: 10),
                  GestureDetector(
                    onTap: () {},
                    child: Container(
                      padding: const EdgeInsets.symmetric(
                          horizontal: 12, vertical: 6),
                      decoration: BoxDecoration(
                        color: AppColors.primary,
                        borderRadius: BorderRadius.circular(999),
                      ),
                      child: const Row(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          Text(
                            'Start',
                            style: TextStyle(
                              fontSize: 11.5,
                              fontWeight: FontWeight.w700,
                              color: Colors.white,
                            ),
                          ),
                          SizedBox(width: 4),
                          Icon(Icons.arrow_forward_rounded,
                              size: 13, color: Colors.white),
                        ],
                      ),
                    ),
                  ),
                ],
              ],
            ),
          ),
        ),
      ],
    );
  }
}

// ─────────────────────────────── Attention ─────────────────────────────────

class _AttentionCard extends StatelessWidget {
  const _AttentionCard();

  @override
  Widget build(BuildContext context) {
    const total = 12;
    return _V3Card(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              const Expanded(
                child: Text(
                  'Needs your attention',
                  style: TextStyle(
                    fontSize: 14,
                    fontWeight: FontWeight.w700,
                    color: AppColors.ink,
                  ),
                ),
              ),
              Text(
                '$total items',
                style: const TextStyle(
                  fontSize: 11.5,
                  fontWeight: FontWeight.w600,
                  color: AppColors.inkMuted,
                ),
              ),
            ],
          ),
          const SizedBox(height: 12),
          ClipRRect(
            borderRadius: BorderRadius.circular(3),
            child: Row(
              children: [
                for (final item in MockDashboard.attention)
                  Expanded(
                    flex: item.count,
                    child: Container(
                      height: 6,
                      color: item.ink,
                      margin: const EdgeInsets.only(right: 2),
                    ),
                  ),
              ],
            ),
          ),
          const SizedBox(height: 12),
          for (var i = 0; i < MockDashboard.attention.length; i++) ...[
            if (i > 0)
              const Divider(height: 16, thickness: 1, color: AppColors.border),
            _AttentionRow(item: MockDashboard.attention[i]),
          ],
          const SizedBox(height: 14),
          SizedBox(
            width: double.infinity,
            child: OutlinedButton(
              onPressed: () {},
              style: OutlinedButton.styleFrom(
                side: const BorderSide(color: AppColors.borderStrong),
                foregroundColor: AppColors.ink,
                shape: RoundedRectangleBorder(
                  borderRadius: BorderRadius.circular(10),
                ),
                padding: const EdgeInsets.symmetric(vertical: 12),
              ),
              child: const Row(
                mainAxisAlignment: MainAxisAlignment.center,
                children: [
                  Text(
                    'View all pending',
                    style: TextStyle(fontSize: 12.5, fontWeight: FontWeight.w700),
                  ),
                  SizedBox(width: 6),
                  Icon(Icons.chevron_right_rounded, size: 16),
                ],
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class _AttentionRow extends StatelessWidget {
  final MockAttentionItem item;
  const _AttentionRow({required this.item});

  @override
  Widget build(BuildContext context) {
    return Row(
      children: [
        Container(
          width: 30,
          height: 30,
          decoration: BoxDecoration(
            color: item.tint,
            borderRadius: BorderRadius.circular(9),
          ),
          child: Icon(item.icon, size: 15, color: item.ink),
        ),
        const SizedBox(width: 10),
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                item.label,
                style: const TextStyle(
                  fontSize: 12.5,
                  fontWeight: FontWeight.w600,
                  color: AppColors.ink,
                ),
              ),
              Text(
                item.sub,
                style: const TextStyle(
                  fontSize: 11,
                  color: AppColors.inkMuted,
                ),
              ),
            ],
          ),
        ),
        Text(
          '${item.count}',
          style: const TextStyle(
            fontSize: 13,
            fontWeight: FontWeight.w700,
            color: AppColors.ink,
          ),
        ),
        const Icon(Icons.chevron_right_rounded,
            size: 16, color: AppColors.inkMuted),
      ],
    );
  }
}

// ═══════════════════════════════ Right column ══════════════════════════════

class _RightColumn extends StatelessWidget {
  const _RightColumn();

  @override
  Widget build(BuildContext context) {
    return const Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        _AiSummaryCard(),
        SizedBox(height: AppSpacing.lg),
        _TimeToSignCard(),
        SizedBox(height: AppSpacing.lg),
        _SavedThisWeekCard(),
      ],
    );
  }
}

class _AiSummaryCard extends StatelessWidget {
  const _AiSummaryCard();

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(20),
      decoration: BoxDecoration(
        color: AppColors.ink,
        borderRadius: AppRadius.cardRadius,
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              const Expanded(
                child: Text(
                  'AI Daily Summary',
                  style: TextStyle(
                    fontSize: 13,
                    fontWeight: FontWeight.w700,
                    color: Colors.white,
                  ),
                ),
              ),
              Container(
                padding:
                    const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                decoration: BoxDecoration(
                  color: Colors.white.withValues(alpha: 0.1),
                  borderRadius: BorderRadius.circular(8),
                ),
                child: Row(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Container(
                      width: 5,
                      height: 5,
                      decoration: const BoxDecoration(
                        color: AppColors.accentBronze,
                        shape: BoxShape.circle,
                      ),
                    ),
                    const SizedBox(width: 5),
                    Text(
                      'Updated 2m ago',
                      style: TextStyle(
                        fontSize: 10,
                        fontWeight: FontWeight.w600,
                        color: Colors.white.withValues(alpha: 0.75),
                      ),
                    ),
                  ],
                ),
              ),
            ],
          ),
          const SizedBox(height: 18),
          Row(
            crossAxisAlignment: CrossAxisAlignment.end,
            children: [
              const Text(
                '03',
                style: TextStyle(
                  fontSize: 46,
                  fontWeight: FontWeight.w700,
                  height: 1.0,
                  letterSpacing: -1.5,
                  color: Colors.white,
                ),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: Padding(
                  padding: const EdgeInsets.only(bottom: 6),
                  child: Text(
                    'patients need\nyour attention today',
                    style: TextStyle(
                      fontSize: 12,
                      height: 1.35,
                      color: Colors.white.withValues(alpha: 0.6),
                    ),
                  ),
                ),
              ),
            ],
          ),
          const SizedBox(height: 16),
          for (var i = 0; i < MockDashboard.insights.length; i++) ...[
            if (i > 0)
              Divider(
                height: 18,
                thickness: 1,
                color: Colors.white.withValues(alpha: 0.12),
              ),
            _AiInsightRow(insight: MockDashboard.insights[i]),
          ],
          const SizedBox(height: 16),
          Row(
            children: [
              Expanded(
                child: GestureDetector(
                  onTap: () {},
                  child: Container(
                    padding: const EdgeInsets.symmetric(vertical: 11),
                    decoration: BoxDecoration(
                      color: Colors.white,
                      borderRadius: BorderRadius.circular(999),
                    ),
                    child: Row(
                      mainAxisAlignment: MainAxisAlignment.center,
                      children: [
                        Flexible(
                          child: Text(
                            'Review with AI',
                            overflow: TextOverflow.ellipsis,
                            style: const TextStyle(
                              fontSize: 12,
                              fontWeight: FontWeight.w700,
                              color: AppColors.ink,
                            ),
                          ),
                        ),
                        const SizedBox(width: 5),
                        const Icon(Icons.arrow_forward_rounded,
                            size: 14, color: AppColors.ink),
                      ],
                    ),
                  ),
                ),
              ),
              const SizedBox(width: 8),
              GestureDetector(
                onTap: () {},
                child: Container(
                  padding: const EdgeInsets.symmetric(
                      horizontal: 14, vertical: 11),
                  decoration: BoxDecoration(
                    border: Border.all(
                        color: Colors.white.withValues(alpha: 0.25)),
                    borderRadius: BorderRadius.circular(999),
                  ),
                  child: Text(
                    'View report',
                    style: TextStyle(
                      fontSize: 12,
                      fontWeight: FontWeight.w600,
                      color: Colors.white.withValues(alpha: 0.85),
                    ),
                  ),
                ),
              ),
            ],
          ),
        ],
      ),
    );
  }
}

class _AiInsightRow extends StatelessWidget {
  final MockAiInsight insight;
  const _AiInsightRow({required this.insight});

  @override
  Widget build(BuildContext context) {
    return Row(
      children: [
        Container(
          width: 26,
          height: 26,
          decoration: BoxDecoration(
            color: Colors.white.withValues(alpha: 0.08),
            borderRadius: BorderRadius.circular(8),
          ),
          child: const Icon(Icons.auto_awesome, size: 13,
              color: AppColors.accentSage),
        ),
        const SizedBox(width: 9),
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                insight.title,
                style: const TextStyle(
                  fontSize: 12,
                  fontWeight: FontWeight.w600,
                  color: Colors.white,
                ),
              ),
              Text(
                insight.source,
                style: TextStyle(
                  fontSize: 10.5,
                  color: Colors.white.withValues(alpha: 0.55),
                ),
              ),
            ],
          ),
        ),
        Icon(Icons.chevron_right_rounded,
            size: 16, color: Colors.white.withValues(alpha: 0.35)),
      ],
    );
  }
}

class _TimeToSignCard extends StatelessWidget {
  const _TimeToSignCard();

  @override
  Widget build(BuildContext context) {
    return _V3Card(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              const Expanded(
                child: Text(
                  'Time to sign',
                  style: TextStyle(
                    fontSize: 13,
                    fontWeight: FontWeight.w700,
                    color: AppColors.ink,
                  ),
                ),
              ),
              Text(
                'Last 7 days',
                style: TextStyle(
                  fontSize: 10.5,
                  color: AppColors.inkMuted.withValues(alpha: 0.9),
                ),
              ),
            ],
          ),
          const SizedBox(height: 10),
          Row(
            crossAxisAlignment: CrossAxisAlignment.end,
            children: [
              const Text(
                MockDashboard.timeToSign,
                style: TextStyle(
                  fontSize: 30,
                  fontWeight: FontWeight.w700,
                  letterSpacing: -0.6,
                  height: 1,
                  color: AppColors.ink,
                ),
              ),
              const SizedBox(width: 8),
              const Expanded(
                child: Padding(
                  padding: EdgeInsets.only(bottom: 3),
                  child: Text(
                    'avg · encounter → signed note',
                    overflow: TextOverflow.ellipsis,
                    style: TextStyle(fontSize: 10.5, color: AppColors.inkMuted),
                  ),
                ),
              ),
            ],
          ),
          const SizedBox(height: 6),
          const Row(
            children: [
              Icon(Icons.arrow_downward_rounded,
                  size: 12, color: AppColors.success),
              SizedBox(width: 3),
              Text(
                MockDashboard.timeToSignDelta,
                style: TextStyle(
                  fontSize: 11,
                  fontWeight: FontWeight.w600,
                  color: AppColors.success,
                ),
              ),
            ],
          ),
          const SizedBox(height: 12),
          Row(
            crossAxisAlignment: CrossAxisAlignment.end,
            children: [
              for (var i = 0; i < MockDashboard.timeToSignDots.length; i++) ...[
                if (i > 0) const SizedBox(width: 12),
                Column(
                  children: [
                    Container(
                      width: 7,
                      height: 7,
                      decoration: BoxDecoration(
                        color: i == MockDashboard.timeToSignDots.length - 1
                            ? AppColors.accentBronze
                            : AppColors.ink,
                        shape: BoxShape.circle,
                      ),
                    ),
                    SizedBox(
                        height: 26 *
                            (MockDashboard.timeToSignDots[i] /
                                MockDashboard.timeToSignDots.first)),
                    Container(
                      width: 2,
                      height: 4,
                      color: AppColors.border,
                    ),
                  ],
                ),
              ],
            ],
          ),
          const Divider(height: 18, thickness: 1, color: AppColors.border),
          Row(
            children: [
              Container(
                width: 6,
                height: 6,
                decoration: const BoxDecoration(
                  color: AppColors.accentBronze,
                  shape: BoxShape.circle,
                ),
              ),
              const SizedBox(width: 8),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: const [
                    Text(
                      'Sunita Thapa · note open',
                      style: TextStyle(
                        fontSize: 12,
                        fontWeight: FontWeight.w600,
                        color: AppColors.ink,
                      ),
                    ),
                    Text(
                      MockDashboard.openNoteMeta,
                      style:
                          TextStyle(fontSize: 10.5, color: AppColors.inkMuted),
                    ),
                  ],
                ),
              ),
              _TextLink(label: 'Review', onTap: () {}),
            ],
          ),
        ],
      ),
    );
  }
}

class _SavedThisWeekCard extends StatelessWidget {
  const _SavedThisWeekCard();

  @override
  Widget build(BuildContext context) {
    final maxV = MockDashboard.savedBars.reduce((a, b) => a > b ? a : b);
    return _V3Card(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Expanded(
                child: Text(
                  'This week with Clinical Curator',
                  style: TextStyle(
                    fontSize: 12,
                    fontWeight: FontWeight.w600,
                    color: AppColors.inkSecondary.withValues(alpha: 0.9),
                  ),
                ),
              ),
              const Icon(Icons.visibility_outlined,
                  size: 15, color: AppColors.inkMuted),
            ],
          ),
          const SizedBox(height: 8),
          Row(
            crossAxisAlignment: CrossAxisAlignment.end,
            children: [
              const Text(
                MockDashboard.savedThisWeek,
                style: TextStyle(
                  fontSize: 26,
                  fontWeight: FontWeight.w700,
                  letterSpacing: -0.5,
                  height: 1,
                  color: AppColors.ink,
                ),
              ),
              const SizedBox(width: 6),
              const Padding(
                padding: EdgeInsets.only(bottom: 2),
                child: Text(
                  'saved',
                  style: TextStyle(fontSize: 12, color: AppColors.inkMuted),
                ),
              ),
              const Spacer(),
              Row(
                crossAxisAlignment: CrossAxisAlignment.end,
                children: [
                  for (var i = 0; i < MockDashboard.savedBars.length; i++) ...[
                    if (i > 0) const SizedBox(width: 4),
                    Container(
                      width: 9,
                      height: 8 + (26 * (MockDashboard.savedBars[i] / maxV)),
                      decoration: BoxDecoration(
                        color: i == MockDashboard.savedBars.length - 1
                            ? AppColors.accentBronze
                            : AppColors.accentSage,
                        borderRadius: BorderRadius.circular(3),
                      ),
                    ),
                  ],
                ],
              ),
            ],
          ),
          const SizedBox(height: 8),
          const Text(
            MockDashboard.savedFootnote,
            style: TextStyle(fontSize: 10.5, color: AppColors.inkMuted),
          ),
        ],
      ),
    );
  }
}

// ═══════════════════════════════ Shared bits ═══════════════════════════════

class _V3Card extends StatelessWidget {
  final Widget child;
  const _V3Card({required this.child});

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(AppSpacing.lg),
      decoration: BoxDecoration(
        color: AppColors.card,
        borderRadius: AppRadius.cardRadius,
        border: Border.all(color: AppColors.border),
      ),
      child: child,
    );
  }
}

class _Tag extends StatelessWidget {
  final String label;
  final Color bg;
  final Color fg;
  const _Tag({required this.label, required this.bg, required this.fg});

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
      decoration: BoxDecoration(
        color: bg,
        borderRadius: BorderRadius.circular(8),
      ),
      child: Text(
        label,
        style: TextStyle(
          fontSize: 10,
          fontWeight: FontWeight.w700,
          color: fg,
        ),
      ),
    );
  }
}

class _PinePill extends StatelessWidget {
  final String label;
  final IconData icon;
  final VoidCallback onTap;
  const _PinePill({
    required this.label,
    required this.icon,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    return GestureDetector(
      onTap: onTap,
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 11),
        decoration: BoxDecoration(
          color: AppColors.primary,
          borderRadius: BorderRadius.circular(999),
        ),
        child: Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            Text(
              label,
              style: const TextStyle(
                fontSize: 12.5,
                fontWeight: FontWeight.w700,
                color: Colors.white,
              ),
            ),
            const SizedBox(width: 6),
            Icon(icon, size: 14, color: Colors.white),
          ],
        ),
      ),
    );
  }
}

class _IconChip extends StatelessWidget {
  final IconData icon;
  final VoidCallback onTap;
  const _IconChip({required this.icon, required this.onTap});

  @override
  Widget build(BuildContext context) {
    return GestureDetector(
      onTap: onTap,
      child: Container(
        padding: const EdgeInsets.all(11),
        decoration: BoxDecoration(
          color: AppColors.card,
          borderRadius: BorderRadius.circular(999),
          border: Border.all(color: AppColors.border),
        ),
        child: Icon(icon, size: 16, color: AppColors.inkSecondary),
      ),
    );
  }
}

class _PillTabs extends StatefulWidget {
  final List<String> labels;
  const _PillTabs({required this.labels});

  @override
  State<_PillTabs> createState() => _PillTabsState();
}

class _PillTabsState extends State<_PillTabs> {
  int _selected = 0;

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(3),
      decoration: BoxDecoration(
        color: AppColors.mutedSurface,
        borderRadius: BorderRadius.circular(999),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          for (var i = 0; i < widget.labels.length; i++)
            GestureDetector(
              onTap: () => setState(() => _selected = i),
              child: AnimatedContainer(
                duration: const Duration(milliseconds: 160),
                padding:
                    const EdgeInsets.symmetric(horizontal: 12, vertical: 5),
                decoration: BoxDecoration(
                  color: i == _selected ? AppColors.card : Colors.transparent,
                  borderRadius: BorderRadius.circular(999),
                  boxShadow: i == _selected
                      ? AppElevation.shadowHairline
                      : null,
                ),
                child: Text(
                  widget.labels[i],
                  style: TextStyle(
                    fontSize: 11,
                    fontWeight: FontWeight.w700,
                    color: i == _selected ? AppColors.ink : AppColors.inkMuted,
                  ),
                ),
              ),
            ),
        ],
      ),
    );
  }
}

class _TextLink extends StatelessWidget {
  final String label;
  final VoidCallback onTap;
  const _TextLink({required this.label, required this.onTap});

  @override
  Widget build(BuildContext context) {
    return GestureDetector(
      onTap: onTap,
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Text(
            label,
            style: const TextStyle(
              fontSize: 11.5,
              fontWeight: FontWeight.w700,
              color: AppColors.primary,
            ),
          ),
          const Icon(Icons.chevron_right_rounded,
              size: 14, color: AppColors.primary),
        ],
      ),
    );
  }
}
