import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:intl/intl.dart';
import 'package:shadcn_flutter/shadcn_flutter.dart';
import 'package:fhir/r4.dart' as fhir;

import 'package:cc_core/router/route_names.dart';
import 'package:cc_core/widgets/health_ui.dart';
import 'package:cc_core/widgets/motion/fade_slide_in.dart';
import 'package:cc_data/database/isar_service.dart';
import 'package:cc_fhir_models/collections/appointment_collection.dart';
import '../../../domain/providers/auth_provider.dart';
import '../../../domain/providers/patient_data_provider.dart';

/// Upcoming booked appointment for the signed-in patient, if any.
final _upcomingAppointmentProvider =
    Provider.family<AppointmentLocal?, String>((ref, patientRef) {
  if (patientRef.isEmpty) return null;
  final now = DateTime.now();
  final upcoming = DatabaseService.appointments.values
      .where((a) =>
          a.patientRef == patientRef &&
          a.status != 'cancelled' &&
          a.scheduledAt.isAfter(now))
      .toList()
    ..sort((a, b) => a.scheduledAt.compareTo(b.scheduledAt));
  if (upcoming.isNotEmpty) return upcoming.first;
  return null;
});

/// Patient home — light, airy, health-companion layout inspired by the
/// reference medical app: navy type, white cards, soft blue tiles, one blue
/// appointment card and green “healthy” cues.
class PatientHomeScreen extends ConsumerWidget {
  const PatientHomeScreen({super.key});

  String _greeting() {
    final hour = DateTime.now().hour;
    if (hour < 12) return 'Good Morning';
    if (hour < 17) return 'Good Afternoon';
    return 'Good Evening';
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final user = ref.watch(authProvider).user;
    final userName = user?.displayName ?? 'User';
    final firstName = userName.split(' ').first;
    final rawPatientId = user?.fhirPatientId ?? '';
    final patientRef = rawPatientId.isNotEmpty ? 'Patient/$rawPatientId' : '';

    final heartRate = patientRef.isNotEmpty
        ? ref.watch(latestHeartRateProvider(patientRef))
        : '--';
    final bloodPressure = patientRef.isNotEmpty
        ? ref.watch(latestBloodPressureProvider(patientRef))
        : '--/--';
    final appointment = ref.watch(_upcomingAppointmentProvider(patientRef));
    final medications = patientRef.isNotEmpty
        ? ref.watch(patientMedicationsProvider(patientRef))
        : const <fhir.MedicationRequest>[];

    final colors = Theme.of(context).colorScheme;

    return Scaffold(
      backgroundColor: HealthPalette.canvas,
      child: Stack(
        children: [
          Positioned(
            top: -18,
            right: -30,
            child: IgnorePointer(
              child: SizedBox(
                width: 190,
                height: 190,
                child: DottedGrid(color: HealthPalette.cardBorder),
              ),
            ),
          ),
          SafeArea(
            child: SingleChildScrollView(
              padding: const EdgeInsets.fromLTRB(20, 18, 20, 36),
              child: Center(
                child: ConstrainedBox(
                  constraints: const BoxConstraints(maxWidth: 1180),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                  FadeSlideIn(
                    index: 0,
                    child: _HomeHeader(
                      greeting: _greeting(),
                      firstName: firstName,
                      fullName: userName,
                    ),
                  ),
                  const SizedBox(height: 22),
                  FadeSlideIn(
                    index: 1,
                    child: _UpcomingAppointmentCard(
                      appointment: appointment,
                      onBook: () => context.push(RouteNames.booking),
                    ),
                  ),
                  const SizedBox(height: 24),
                  const FadeSlideIn(index: 2, child: _QuickActionsGrid()),
                  const SizedBox(height: 28),
                  FadeSlideIn(
                    index: 3,
                    child: _HealthOverview(
                      heartRate: heartRate,
                      bloodPressure: bloodPressure,
                    ),
                  ),
                  const SizedBox(height: 28),
                  FadeSlideIn(
                    index: 4,
                    child: _MedicationsCard(
                      medications: medications,
                      onOpen: () => context.push(RouteNames.servicePharmacy),
                    ),
                  ),
                  const SizedBox(height: 28),
                  const FadeSlideIn(index: 5, child: _HealthAlerts()),
                  const SizedBox(height: 28),
                  const FadeSlideIn(index: 6, child: _Services()),
                  const SizedBox(height: 18),
                    Center(
                      child: Text(
                        'Your health, in your hands.',
                        style: TextStyle(
                          fontSize: 11,
                          fontWeight: FontWeight.w600,
                          color: colors.mutedForeground.withValues(alpha: 0.7),
                        ),
                      ),
                    ),
                    ],
                  ),
                ),
              ),
            ),
          ),
        ],
      ),
    );
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Header
// ─────────────────────────────────────────────────────────────────────────────

class _HomeHeader extends StatelessWidget {
  final String greeting;
  final String firstName;
  final String fullName;
  const _HomeHeader({
    required this.greeting,
    required this.firstName,
    required this.fullName,
  });



  @override
  Widget build(BuildContext context) {
    final colors = Theme.of(context).colorScheme;
    return Row(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(greeting,
                  style: TextStyle(
                      fontSize: 13,
                      fontWeight: FontWeight.w600,
                      color: colors.mutedForeground)),
              const SizedBox(height: 2),
              Text(firstName,
                  style: const TextStyle(
                      fontSize: 30,
                      height: 1.05,
                      fontWeight: FontWeight.w800,
                      letterSpacing: -0.9,
                      color: HealthPalette.ink)),
              const SizedBox(height: 4),
              Text('Here is your health today.',
                  style: TextStyle(
                      fontSize: 12,
                      fontWeight: FontWeight.w500,
                      color: colors.mutedForeground)),
            ],
          ),
        ),
        GestureDetector(
          onTap: () => context.go(RouteNames.patientAlerts),
          child: Container(
            width: 42,
            height: 42,
            decoration: BoxDecoration(
              color: colors.card,
              borderRadius: BorderRadius.circular(14),
              border: Border.all(color: HealthPalette.cardBorder),
            ),
            child: Icon(LucideIcons.bell,
                size: 18, color: colors.foreground),
          ),
        ),
        const SizedBox(width: 10),
        Avatar(
          initials: Avatar.getInitials(fullName),
          size: 44,
          backgroundColor: const Color(0xFFDBEAFE),
        ),
      ],
    );
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Upcoming appointment
// ─────────────────────────────────────────────────────────────────────────────

class _UpcomingAppointmentCard extends StatelessWidget {
  final AppointmentLocal? appointment;
  final VoidCallback onBook;
  const _UpcomingAppointmentCard({
    required this.appointment,
    required this.onBook,
  });

  @override
  Widget build(BuildContext context) {
    if (appointment == null) {
      return HealthCard(
        child: Row(
          children: [
            const HealthIconBadge(
              icon: LucideIcons.calendar,
              color: HealthPalette.primary,
              size: 44,
            ),
            const SizedBox(width: 12),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  const Text('No upcoming appointment',
                      style: TextStyle(
                          fontSize: 14, fontWeight: FontWeight.w700)),
                  const SizedBox(height: 2),
                  Text('Book a visit with your care team.',
                      style: TextStyle(
                          fontSize: 11.5,
                          color: Theme.of(context).colorScheme.mutedForeground)),
                ],
              ),
            ),
            GhostButton(
              onPressed: onBook,
              child: const Text('Book'),
            ),
          ],
        ),
      );
    }

    final appt = appointment!;
    final date = DateFormat('MMM d, yyyy').format(appt.scheduledAt);
    final time = DateFormat('hh:mm a').format(appt.scheduledAt);
    final doctorInitials = appt.practitionerName
        .replaceAll('Dr. ', '')
        .split(' ')
        .where((p) => p.isNotEmpty)
        .take(2)
        .map((p) => p[0].toUpperCase())
        .join();

    return HealthHero(
      padding: const EdgeInsets.all(20),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Icon(LucideIcons.clock,
                  size: 15, color: Colors.white.withValues(alpha: 0.8)),
              const SizedBox(width: 6),
              Text('Upcoming Appointment',
                  style: TextStyle(
                      fontSize: 11.5,
                      fontWeight: FontWeight.w700,
                      letterSpacing: 0.2,
                      color: Colors.white.withValues(alpha: 0.82))),
              const Spacer(),
              Container(
                padding:
                    const EdgeInsets.symmetric(horizontal: 9, vertical: 4),
                decoration: BoxDecoration(
                  color: Colors.white.withValues(alpha: 0.16),
                  borderRadius: BorderRadius.circular(999),
                ),
                child: Text(appt.specialty ?? 'Consultation',
                    style: const TextStyle(
                        fontSize: 9.5,
                        fontWeight: FontWeight.w700,
                        color: Colors.white)),
              ),
            ],
          ),
          const SizedBox(height: 16),
          Row(
            children: [
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(appt.practitionerName,
                        style: const TextStyle(
                            fontSize: 19,
                            fontWeight: FontWeight.w800,
                            letterSpacing: -0.3,
                            color: Colors.white)),
                    const SizedBox(height: 3),
                    Text(appt.notes ?? 'Follow-up consultation',
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: TextStyle(
                            fontSize: 11.5,
                            color: Colors.white.withValues(alpha: 0.75))),
                    const SizedBox(height: 14),
                    Row(
                      children: [
                        _HeroTag(
                            icon: LucideIcons.calendar, label: date),
                        const SizedBox(width: 8),
                        _HeroTag(
                            icon: LucideIcons.clock, label: time),
                      ],
                    ),
                  ],
                ),
              ),
              const SizedBox(width: 12),
              Container(
                width: 54,
                height: 54,
                decoration: BoxDecoration(
                  color: Colors.white.withValues(alpha: 0.16),
                  shape: BoxShape.circle,
                  border: Border.all(
                      color: Colors.white.withValues(alpha: 0.25)),
                ),
                child: Center(
                  child: Text(doctorInitials,
                      style: const TextStyle(
                          color: Colors.white,
                          fontSize: 15,
                          fontWeight: FontWeight.w800)),
                ),
              ),
            ],
          ),
          const SizedBox(height: 16),
          Row(
            children: [
              Expanded(
                child: GestureDetector(
                  onTap: () => context.push(RouteNames.booking),
                  child: Container(
                    padding: const EdgeInsets.symmetric(vertical: 10),
                    decoration: BoxDecoration(
                      color: Colors.white,
                      borderRadius: BorderRadius.circular(13),
                    ),
                    child: const Center(
                      child: Text('View appointment',
                          style: TextStyle(
                              color: HealthPalette.primaryDeep,
                              fontSize: 12,
                              fontWeight: FontWeight.w800)),
                    ),
                  ),
                ),
              ),
              const SizedBox(width: 10),
              Container(
                width: 40,
                height: 40,
                decoration: BoxDecoration(
                  color: Colors.white.withValues(alpha: 0.16),
                  borderRadius: BorderRadius.circular(13),
                ),
                child: const Icon(LucideIcons.video,
                    color: Colors.white, size: 18),
              ),
            ],
          ),
        ],
      ),
    );
  }
}

class _HeroTag extends StatelessWidget {
  final IconData icon;
  final String label;
  const _HeroTag({required this.icon, required this.label});

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 5),
      decoration: BoxDecoration(
        color: Colors.white.withValues(alpha: 0.14),
        borderRadius: BorderRadius.circular(999),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Icon(icon, size: 11, color: Colors.white.withValues(alpha: 0.8)),
          const SizedBox(width: 4),
          Text(label,
              style: TextStyle(
                  color: Colors.white.withValues(alpha: 0.9),
                  fontSize: 10,
                  fontWeight: FontWeight.w600)),
        ],
      ),
    );
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Quick actions
// ─────────────────────────────────────────────────────────────────────────────

class _QuickActionsGrid extends StatelessWidget {
  const _QuickActionsGrid();

  @override
  Widget build(BuildContext context) {
    final items = [
      _ActionItem(LucideIcons.calendarPlus, 'Appointments', 'Book a visit',
          HealthPalette.primary, () => context.push(RouteNames.booking)),
      _ActionItem(LucideIcons.messageCircle, 'Messages', 'Talk to your doctor',
          HealthPalette.teal, () => context.push(RouteNames.serviceTelemedicine)),
      _ActionItem(LucideIcons.pill, 'Medications', 'Refill & reminders',
          const Color(0xFF6366F1), () => context.push(RouteNames.servicePharmacy)),
      _ActionItem(LucideIcons.folder, 'Health Records', 'Reports & history',
          HealthPalette.mint, () => context.go(RouteNames.patientRecords)),
    ];

    return LayoutBuilder(
      builder: (context, constraints) {
        final columns = constraints.maxWidth > 620 ? 4 : 2;
        return GridView(
          shrinkWrap: true,
          physics: const NeverScrollableScrollPhysics(),
          gridDelegate: SliverGridDelegateWithFixedCrossAxisCount(
            crossAxisCount: columns,
            mainAxisSpacing: 12,
            crossAxisSpacing: 12,
            mainAxisExtent: columns == 4 ? 88 : 84,
          ),
          children: items.map((item) {
            return HealthCard(
              padding: const EdgeInsets.all(13),
              onTap: item.onTap,
              child: Row(
                children: [
                  HealthIconBadge(
                      icon: item.icon, color: item.color, size: 38),
                  const SizedBox(width: 10),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      mainAxisAlignment: MainAxisAlignment.center,
                      children: [
                        Text(item.label,
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: const TextStyle(
                                fontSize: 12.5,
                                fontWeight: FontWeight.w700)),
                        const SizedBox(height: 2),
                        Text(item.subtitle,
                            maxLines: 2,
                            overflow: TextOverflow.ellipsis,
                            style: TextStyle(
                                fontSize: 9.5,
                                height: 1.25,
                                color:
                                    Theme.of(context).colorScheme.mutedForeground)),
                      ],
                    ),
                  ),
                ],
              ),
            );
          }).toList(),
        );
      },
    );
  }
}

class _ActionItem {
  final IconData icon;
  final String label;
  final String subtitle;
  final Color color;
  final VoidCallback onTap;
  _ActionItem(this.icon, this.label, this.subtitle, this.color, this.onTap);
}

// ─────────────────────────────────────────────────────────────────────────────
// Health overview
// ─────────────────────────────────────────────────────────────────────────────

class _HealthOverview extends StatelessWidget {
  final String heartRate;
  final String bloodPressure;
  const _HealthOverview({
    required this.heartRate,
    required this.bloodPressure,
  });

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        const HealthSectionHeader(
          title: 'Health overview',
          subtitle: 'Latest readings from your care team',
        ),
        const SizedBox(height: 12),
        LayoutBuilder(
          builder: (context, constraints) {
            final wide = constraints.maxWidth > 560;
            final heart = _HeartRateCard(heartRate: heartRate, wide: wide);
            final pressure = _VitalCard(
              icon: LucideIcons.activity,
              color: HealthPalette.primary,
              value: bloodPressure,
              unit: 'mmHg',
              label: 'Blood pressure',
              status: 'Healthy',
            );
            final oxygen = _VitalCard(
              icon: LucideIcons.wind,
              color: HealthPalette.teal,
              value: '98',
              unit: '%',
              label: 'Oxygen',
              status: 'Normal',
            );
            final temp = _VitalCard(
              icon: LucideIcons.thermometer,
              color: HealthPalette.amber,
              value: '98.6',
              unit: '°F',
              label: 'Temperature',
              status: 'Normal',
            );
            if (wide) {
              return Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Expanded(
                      flex: 2, child: SizedBox(height: 176, child: heart)),
                  const SizedBox(width: 12),
                  Expanded(child: SizedBox(height: 176, child: pressure)),
                  const SizedBox(width: 12),
                  Expanded(child: SizedBox(height: 176, child: oxygen)),
                  const SizedBox(width: 12),
                  Expanded(child: SizedBox(height: 176, child: temp)),
                ],
              );
            }
            return Column(
              children: [
                heart,
                const SizedBox(height: 12),
                Row(
                  children: [
                    Expanded(child: pressure),
                    const SizedBox(width: 12),
                    Expanded(child: oxygen),
                  ],
                ),
                const SizedBox(height: 12),
                temp,
              ],
            );
          },
        ),
      ],
    );
  }
}

class _HeartRateCard extends StatelessWidget {
  final String heartRate;
  final bool wide;
  const _HeartRateCard({required this.heartRate, required this.wide});

  @override
  Widget build(BuildContext context) {
    final colors = Theme.of(context).colorScheme;
    return HealthCard(
      padding: const EdgeInsets.all(16),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              const HealthIconBadge(
                icon: LucideIcons.heart,
                color: HealthPalette.mint,
                size: 36,
              ),
              const Spacer(),
              Icon(LucideIcons.heart,
                  size: 15, color: colors.mutedForeground),
            ],
          ),
          const SizedBox(height: 12),
          Text('Heart Rate',
              style: TextStyle(
                  fontSize: 11,
                  fontWeight: FontWeight.w600,
                  color: colors.mutedForeground)),
          const SizedBox(height: 2),
          Row(
            crossAxisAlignment: CrossAxisAlignment.baseline,
            textBaseline: TextBaseline.alphabetic,
            children: [
              Text(heartRate,
                  style: const TextStyle(
                      fontSize: 28,
                      fontWeight: FontWeight.w800,
                      height: 1,
                      letterSpacing: -0.8)),
              const SizedBox(width: 3),
              Text('BPM',
                  style: TextStyle(
                      fontSize: 9,
                      fontWeight: FontWeight.w700,
                      color: colors.mutedForeground)),
            ],
          ),
          const SizedBox(height: 8),
          HealthSparkline(
            values: const [70, 74, 69, 76, 72, 78, 73, 75],
            color: HealthPalette.mint,
            height: wide ? 46 : 38,
          ),
          const SizedBox(height: 6),
          Text('Normal Range',
              style: TextStyle(
                  fontSize: 8.5,
                  fontWeight: FontWeight.w600,
                  color: colors.mutedForeground)),
          const SizedBox(height: 1),
          const Text('60 – 100 BPM',
              style: TextStyle(
                  fontSize: 10,
                  fontWeight: FontWeight.w700,
                  color: HealthPalette.mint)),
        ],
      ),
    );
  }
}

class _VitalCard extends StatelessWidget {
  final IconData icon;
  final Color color;
  final String value;
  final String unit;
  final String label;
  final String status;
  const _VitalCard({
    required this.icon,
    required this.color,
    required this.value,
    required this.unit,
    required this.label,
    required this.status,
  });

  @override
  Widget build(BuildContext context) {
    final colors = Theme.of(context).colorScheme;
    return HealthCard(
      padding: const EdgeInsets.all(15),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        mainAxisAlignment: MainAxisAlignment.spaceBetween,
        children: [
          Row(
            children: [
              HealthIconBadge(icon: icon, color: color, size: 34),
              const Spacer(),
              Container(
                width: 7,
                height: 7,
                decoration: const BoxDecoration(
                  color: HealthPalette.mint,
                  shape: BoxShape.circle,
                ),
              ),
            ],
          ),
          const SizedBox(height: 12),
          Row(
            crossAxisAlignment: CrossAxisAlignment.baseline,
            textBaseline: TextBaseline.alphabetic,
            children: [
              Flexible(
                child: Text(value,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: const TextStyle(
                        fontSize: 19,
                        fontWeight: FontWeight.w800,
                        letterSpacing: -0.4,
                        height: 1)),
              ),
              const SizedBox(width: 3),
              Text(unit,
                  style: TextStyle(
                      fontSize: 8.5,
                      fontWeight: FontWeight.w600,
                      color: colors.mutedForeground)),
            ],
          ),
          const SizedBox(height: 3),
          Text(label,
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
              style: TextStyle(
                  fontSize: 10,
                  fontWeight: FontWeight.w600,
                  color: colors.mutedForeground)),
          const SizedBox(height: 4),
          Text(status,
              style: const TextStyle(
                  fontSize: 9,
                  fontWeight: FontWeight.w700,
                  color: HealthPalette.mint)),
        ],
      ),
    );
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Medications
// ─────────────────────────────────────────────────────────────────────────────

class _MedicationsCard extends StatelessWidget {
  final List<fhir.MedicationRequest> medications;
  final VoidCallback onOpen;
  const _MedicationsCard({
    required this.medications,
    required this.onOpen,
  });

  @override
  Widget build(BuildContext context) {
    final shown = medications.take(3).toList();
    final colors = Theme.of(context).colorScheme;

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        HealthSectionHeader(
          title: 'Medications',
          subtitle: 'Active prescriptions',
          action: 'See all',
          onAction: onOpen,
        ),
        const SizedBox(height: 10),
        HealthCard(
          padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 6),
          child: shown.isEmpty
              ? Padding(
                  padding: const EdgeInsets.symmetric(vertical: 12),
                  child: Row(
                    children: [
                      const HealthIconBadge(
                          icon: LucideIcons.pill,
                          color: HealthPalette.teal,
                          size: 38),
                      const SizedBox(width: 12),
                      Expanded(
                        child: Text('No active medications on file.',
                            style: TextStyle(
                                fontSize: 12,
                                color: colors.mutedForeground)),
                      ),
                    ],
                  ),
                )
              : Column(
                  children: [
                    for (var i = 0; i < shown.length; i++) ...[
                      _MedicationRow(medication: shown[i]),
                      if (i != shown.length - 1)
                        Divider(
                            height: 1,
                            color: colors.border.withValues(alpha: 0.6)),
                    ],
                  ],
                ),
        ),
      ],
    );
  }
}

class _MedicationRow extends StatelessWidget {
  final fhir.MedicationRequest medication;
  const _MedicationRow({required this.medication});

  @override
  Widget build(BuildContext context) {
    final colors = Theme.of(context).colorScheme;
    final name = medication.medicationCodeableConcept?.text ??
        medication.medicationReference?.display ??
        'Prescribed medication';
    final dosage = medication.dosageInstruction?.firstOrNull?.text ??
        'As directed by your clinician';
    final active = medication.status?.value != 'stopped';

    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 12),
      child: Row(
        children: [
          const HealthIconBadge(
            icon: LucideIcons.pill,
            color: HealthPalette.teal,
            size: 40,
          ),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(name,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: const TextStyle(
                        fontSize: 12.5, fontWeight: FontWeight.w700)),
                const SizedBox(height: 2),
                Text(dosage,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: TextStyle(
                        fontSize: 10,
                        color: colors.mutedForeground)),
              ],
            ),
          ),
          const SizedBox(width: 8),
          Container(
            padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
            decoration: BoxDecoration(
              color: (active ? HealthPalette.mint : HealthPalette.slate)
                  .withValues(alpha: 0.1),
              borderRadius: BorderRadius.circular(999),
            ),
            child: Text(active ? 'Active' : 'Stopped',
                style: TextStyle(
                    fontSize: 9,
                    fontWeight: FontWeight.w700,
                    color:
                        active ? HealthPalette.mint : HealthPalette.slate)),
          ),
        ],
      ),
    );
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Alerts
// ─────────────────────────────────────────────────────────────────────────────

class _HealthAlerts extends StatelessWidget {
  const _HealthAlerts();

  @override
  Widget build(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        HealthSectionHeader(
          title: 'Health updates',
          subtitle: 'Alerts and programs near you',
          action: 'See all',
          onAction: () => context.go(RouteNames.patientAlerts),
        ),
        const SizedBox(height: 10),
        const _AlertTile(
          icon: LucideIcons.triangleAlert,
          title: 'Dengue alert',
          subtitle: 'High mosquito activity in your area.',
          tone: HealthPalette.amber,
        ),
        const SizedBox(height: 10),
        const _AlertTile(
          icon: LucideIcons.syringe,
          title: 'Vaccination drive',
          subtitle: 'Free flu and COVID boosters are available.',
          tone: HealthPalette.teal,
        ),
      ],
    );
  }
}

class _AlertTile extends StatelessWidget {
  final IconData icon;
  final String title;
  final String subtitle;
  final Color tone;
  const _AlertTile({
    required this.icon,
    required this.title,
    required this.subtitle,
    required this.tone,
  });

  @override
  Widget build(BuildContext context) {
    final colors = Theme.of(context).colorScheme;
    return HealthCard(
      padding: const EdgeInsets.all(14),
      onTap: () => context.go(RouteNames.patientAlerts),
      child: Row(
        children: [
          HealthIconBadge(icon: icon, color: tone, size: 40),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(title,
                    style: const TextStyle(
                        fontSize: 13, fontWeight: FontWeight.w700)),
                const SizedBox(height: 2),
                Text(subtitle,
                    style: TextStyle(
                        fontSize: 11,
                        color: colors.mutedForeground,
                        height: 1.35)),
              ],
            ),
          ),
          const SizedBox(width: 8),
          Icon(LucideIcons.chevronRight,
              size: 17, color: colors.mutedForeground),
        ],
      ),
    );
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Services
// ─────────────────────────────────────────────────────────────────────────────

class _Services extends StatelessWidget {
  const _Services();

  @override
  Widget build(BuildContext context) {
    final colors = Theme.of(context).colorScheme;
    final items = [
      _SvcItem(LucideIcons.calendar, 'Book', HealthPalette.primary,
          () => context.push(RouteNames.booking)),
      _SvcItem(LucideIcons.folder, 'Records', HealthPalette.teal,
          () => context.go(RouteNames.patientRecords)),
      _SvcItem(LucideIcons.hospital, 'Hospitals', HealthPalette.mint,
          () => context.push(RouteNames.serviceHospitals)),
      _SvcItem(LucideIcons.video, 'Virtual', const Color(0xFF6366F1),
          () => context.push(RouteNames.serviceTelemedicine)),
      _SvcItem(LucideIcons.siren, 'SOS', HealthPalette.coral,
          () => context.push(RouteNames.serviceAmbulance)),
      _SvcItem(LucideIcons.bookOpen, 'Tips', HealthPalette.amber,
          () => context.push(RouteNames.serviceHealthTips)),
      _SvcItem(LucideIcons.microscope, 'Labs', const Color(0xFFF59E0B),
          () => context.push(RouteNames.serviceLabBooking)),
      _SvcItem(LucideIcons.pill, 'Pharmacy', HealthPalette.mint,
          () => context.push(RouteNames.servicePharmacy)),
    ];

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        const HealthSectionHeader(
          title: 'Services',
          subtitle: 'Everything you need, nearby',
        ),
        const SizedBox(height: 12),
        HealthCard(
          padding: const EdgeInsets.all(14),
          child: LayoutBuilder(
            builder: (context, constraints) {
              final columns = constraints.maxWidth > 640 ? 8 : 4;
              return GridView.count(
                shrinkWrap: true,
                physics: const NeverScrollableScrollPhysics(),
                crossAxisCount: columns,
                mainAxisSpacing: 14,
                crossAxisSpacing: 8,
                childAspectRatio: columns == 8 ? 0.9 : 0.82,
                children: items.map((s) {
                  return GestureDetector(
                    onTap: s.onTap,
                    child: Column(
                      mainAxisAlignment: MainAxisAlignment.center,
                      children: [
                        HealthIconBadge(
                            icon: s.icon, color: s.color, size: 44),
                        const SizedBox(height: 7),
                        Text(s.label,
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            textAlign: TextAlign.center,
                            style: TextStyle(
                                fontSize: 10.5,
                                fontWeight: FontWeight.w600,
                                color: colors.foreground)),
                      ],
                    ),
                  );
                }).toList(),
              );
            },
          ),
        ),
      ],
    );
  }
}

class _SvcItem {
  final IconData icon;
  final String label;
  final Color color;
  final VoidCallback onTap;
  _SvcItem(this.icon, this.label, this.color, this.onTap);
}
