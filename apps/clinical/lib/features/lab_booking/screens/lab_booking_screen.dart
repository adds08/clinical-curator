import 'dart:convert';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:shadcn_flutter/shadcn_flutter.dart';

import 'package:cc_core/theme/clinical_colors.dart';
import 'package:cc_fhir_models/collections/lab_booking_collection.dart';
import 'package:cc_fhir_models/models/user_role.dart';
import '../../../domain/providers/auth_provider.dart';
import '../../../domain/providers/lab_booking_provider.dart';
import 'package:cc_core/widgets/sub_page_scaffold.dart';

class _LabTest {
  final String name;
  final String category;
  final String price;
  final String turnaround;
  final bool fastingRequired;
  const _LabTest({required this.name, required this.category, required this.price, required this.turnaround, this.fastingRequired = false});
}

class LabBookingScreen extends ConsumerStatefulWidget {
  const LabBookingScreen({super.key});

  @override
  ConsumerState<LabBookingScreen> createState() => _LabBookingScreenState();
}

class _LabBookingScreenState extends ConsumerState<LabBookingScreen> {
  final _searchController = TextEditingController();
  String _filter = 'All';
  int _tab = 0; // 0 = catalog, 1 = my bookings
  final _cart = <_LabTest>[];
  int _scheduleDays = 1; // collection day offset chosen in the cart

  /// Reference catalog — kept local because no server test catalog exists.
  /// Prices are indicative, not live lab prices.
  static const _tests = [
    _LabTest(name: 'Complete Blood Count (CBC)', category: 'Hematology', price: 'Rs. 500', turnaround: '4 hrs'),
    _LabTest(name: 'Full Lipid Panel', category: 'Biochemistry', price: 'Rs. 1,200', turnaround: '6 hrs', fastingRequired: true),
    _LabTest(name: 'HbA1c (Glycated Hemoglobin)', category: 'Diabetes', price: 'Rs. 800', turnaround: '24 hrs', fastingRequired: true),
    _LabTest(name: 'Thyroid Panel (TSH, T3, T4)', category: 'Endocrinology', price: 'Rs. 1,500', turnaround: '24 hrs'),
    _LabTest(name: 'Liver Function Test (LFT)', category: 'Biochemistry', price: 'Rs. 900', turnaround: '6 hrs', fastingRequired: true),
    _LabTest(name: 'Kidney Function Test (KFT)', category: 'Biochemistry', price: 'Rs. 850', turnaround: '6 hrs'),
    _LabTest(name: 'Urine Routine & Microscopy', category: 'Pathology', price: 'Rs. 300', turnaround: '2 hrs'),
    _LabTest(name: 'Dengue NS1 Antigen', category: 'Serology', price: 'Rs. 1,000', turnaround: '4 hrs'),
    _LabTest(name: 'Respiratory Panel RT-PCR', category: 'Molecular', price: 'Rs. 2,500', turnaround: '24 hrs'),
    _LabTest(name: 'Vitamin D (25-OH)', category: 'Biochemistry', price: 'Rs. 1,200', turnaround: '48 hrs'),
    _LabTest(name: 'Iron Studies (Fe, TIBC, Ferritin)', category: 'Hematology', price: 'Rs. 1,400', turnaround: '24 hrs', fastingRequired: true),
    _LabTest(name: 'ESR (Erythrocyte Sedimentation Rate)', category: 'Hematology', price: 'Rs. 200', turnaround: '2 hrs'),
  ];

  static const _categories = ['All', 'Hematology', 'Biochemistry', 'Diabetes', 'Endocrinology', 'Pathology', 'Serology', 'Molecular'];

  static const _scheduleOptions = [
    (1, 'Tomorrow'),
    (2, 'In 2 days'),
    (3, 'In 3 days'),
    (7, 'In a week'),
  ];

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      ref.read(labBookingProvider.notifier).loadBookings(_patientRef);
    });
  }

  @override
  void dispose() {
    _searchController.dispose();
    super.dispose();
  }

  String get _patientRef {
    final user = ref.read(authProvider).user;
    return user?.fhirPatientId ?? user?.id ?? '';
  }

  List<_LabTest> get _filtered {
    var list = _tests.toList();
    if (_filter != 'All') list = list.where((t) => t.category == _filter).toList();
    final q = _searchController.text.trim().toLowerCase();
    if (q.isNotEmpty) list = list.where((t) => t.name.toLowerCase().contains(q)).toList();
    return list;
  }

  @override
  Widget build(BuildContext context) {
    final colors = Theme.of(context).colorScheme;
    final results = _filtered;

    return SubPageScaffold(
      title: 'Lab Booking',
      trailing: [
        if (_tab == 0 && _cart.isNotEmpty)
          GestureDetector(
            onTap: () => _showCart(context),
            child: Container(
              padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
              decoration: BoxDecoration(color: colors.primary, borderRadius: BorderRadius.circular(12)),
              child: Row(
                mainAxisSize: MainAxisSize.min,
                children: [
                  const Icon(LucideIcons.shoppingCart, size: 16, color: Colors.white),
                  const SizedBox(width: 4),
                  Text('${_cart.length}', style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w700, color: Colors.white)),
                ],
              ),
            ),
          ),
      ],
      child: SingleChildScrollView(
        padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Container(
              padding: const EdgeInsets.all(4),
              decoration: BoxDecoration(color: colors.muted, borderRadius: BorderRadius.circular(12)),
              child: Row(
                children: [
                  Expanded(child: _TabBtn(label: 'Catalog', active: _tab == 0, onTap: () => setState(() => _tab = 0))),
                  Expanded(child: _TabBtn(label: 'My Bookings', active: _tab == 1, onTap: () => setState(() => _tab = 1))),
                ],
              ),
            ),
            const SizedBox(height: 16),
            if (_tab == 0) ...[
              TextField(
                controller: _searchController,
                placeholder: const Text('Search tests...'),
                onChanged: (_) => setState(() {}),
              ),
              const SizedBox(height: 12),
              SingleChildScrollView(
                scrollDirection: Axis.horizontal,
                child: Row(
                  children: _categories.map((c) {
                    final active = _filter == c;
                    return Padding(
                      padding: const EdgeInsets.only(right: 8),
                      child: GestureDetector(
                        onTap: () => setState(() => _filter = c),
                        child: Container(
                          padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 8),
                          decoration: BoxDecoration(
                            color: active ? colors.primary : Colors.transparent,
                            borderRadius: BorderRadius.circular(20),
                            border: Border.all(color: active ? colors.primary : colors.border),
                          ),
                          child: Text(c, style: TextStyle(fontSize: 13, fontWeight: FontWeight.w600, color: active ? Colors.white : colors.foreground)),
                        ),
                      ),
                    );
                  }).toList(),
                ),
              ),
              const SizedBox(height: 12),
              Text(
                'Reference catalog — indicative prices; the lab confirms at booking.',
                style: TextStyle(fontSize: 11.5, color: colors.mutedForeground),
              ),
              const SizedBox(height: 8),
              ...results.map((t) => _LabTestCard(
                test: t,
                inCart: _cart.contains(t),
                onToggle: () => setState(() {
                  if (_cart.contains(t)) { _cart.remove(t); } else { _cart.add(t); }
                }),
              )),
            ] else
              const _BookingsTab(),
            const SizedBox(height: 40),
          ],
        ),
      ),
    );
  }

  void _showCart(BuildContext context) {
    final colors = Theme.of(context).colorScheme;
    openDrawer(
      context: context,
      position: OverlayPosition.bottom,
      showDragHandle: true,
      draggable: true,
      builder: (ctx) => SingleChildScrollView(
        padding: const EdgeInsets.fromLTRB(20, 8, 20, 32),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text('Selected Tests (${_cart.length})', style: TextStyle(fontSize: 20, fontWeight: FontWeight.w700, color: colors.foreground)),
            const SizedBox(height: 16),
            ..._cart.map((t) => Padding(
              padding: const EdgeInsets.only(bottom: 8),
              child: Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  Flexible(child: Text(t.name, style: TextStyle(fontSize: 14, color: colors.foreground))),
                  Text(t.price, style: TextStyle(fontSize: 14, fontWeight: FontWeight.w600, color: colors.foreground)),
                ],
              ),
            )),
            const SizedBox(height: 16),
            Container(height: 1, color: colors.border),
            const SizedBox(height: 12),
            Row(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [
                Text('Total', style: TextStyle(fontSize: 16, fontWeight: FontWeight.w700, color: colors.foreground)),
                Text('Rs. ${_calculateTotal()}', style: TextStyle(fontSize: 16, fontWeight: FontWeight.w700, color: colors.primary)),
              ],
            ),
            const SizedBox(height: 16),
            Text('Collection day', style: TextStyle(fontSize: 12, fontWeight: FontWeight.w700, color: colors.mutedForeground)),
            const SizedBox(height: 8),
            Wrap(
              spacing: 8,
              children: _scheduleOptions.map((option) {
                final (days, label) = option;
                final selected = _scheduleDays == days;
                return GestureDetector(
                  onTap: () => setState(() => _scheduleDays = days),
                  child: Container(
                    padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 7),
                    decoration: BoxDecoration(
                      color: selected ? colors.primary.withValues(alpha: 0.1) : colors.muted,
                      borderRadius: BorderRadius.circular(8),
                      border: Border.all(color: selected ? colors.primary : colors.border),
                    ),
                    child: Text(label,
                        style: TextStyle(
                            fontSize: 12,
                            fontWeight: FontWeight.w600,
                            color: selected ? colors.primary : colors.foreground)),
                  ),
                );
              }).toList(),
            ),
            const SizedBox(height: 20),
            Consumer(
              builder: (context, ref, _) {
                final isSaving = ref.watch(labBookingProvider).isSaving;
                return SizedBox(
                  width: double.infinity,
                  child: Button.primary(
                    onPressed: isSaving
                        ? null
                        : () => _confirmBooking(ctx),
                    child: Text(isSaving ? 'Booking…' : 'Confirm Booking'),
                  ),
                );
              },
            ),
          ],
        ),
      ),
    );
  }

  Future<void> _confirmBooking(BuildContext drawerContext) async {
    final user = ref.read(authProvider).user;
    final patientRef = user?.fhirPatientId ?? user?.id ?? '';
    final testsJson = jsonEncode(
        _cart.map((t) => {'name': t.name, 'price': t.price, 'category': t.category}).toList());

    final ok = await ref.read(labBookingProvider.notifier).createBooking(
      patientRef: patientRef,
      testsJson: testsJson,
      totalPrice: _calculateTotal().toDouble(),
      scheduledAt: DateTime.now().add(Duration(days: _scheduleDays)),
    );

    if (drawerContext.mounted) closeDrawer(drawerContext);
    if (!mounted) return;
    setState(() {
      _cart.clear();
      if (!ok) _tab = 1;
    });
    showToast(
      context: context,
      builder: (c, o) => SurfaceCard(
        child: Basic(
          leading: Icon(
            ok ? LucideIcons.circleCheck : LucideIcons.cloudOff,
            size: 18,
            color: ok ? Theme.of(context).colorScheme.success : Theme.of(context).colorScheme.warning,
          ),
          title: Text(ok ? 'Booking confirmed!' : 'Booking queued'),
          subtitle: Text(ok
              ? 'Track it under My Bookings.'
              : 'Saved on this device — retry from My Bookings when connected.'),
        ),
      ),
    );
  }

  int _calculateTotal() {
    var total = 0;
    for (final t in _cart) {
      final num = t.price.replaceAll(RegExp(r'[^0-9]'), '');
      total += int.tryParse(num) ?? 0;
    }
    return total;
  }
}

class _TabBtn extends StatelessWidget {
  final String label;
  final bool active;
  final VoidCallback onTap;
  const _TabBtn({required this.label, required this.active, required this.onTap});

  @override
  Widget build(BuildContext context) {
    final colors = Theme.of(context).colorScheme;
    return GestureDetector(
      onTap: onTap,
      child: Container(
        padding: const EdgeInsets.symmetric(vertical: 10),
        decoration: BoxDecoration(
          color: active ? colors.primary : Colors.transparent,
          borderRadius: BorderRadius.circular(8),
        ),
        child: Center(
          child: Text(label, style: TextStyle(fontSize: 13, fontWeight: FontWeight.w600, color: active ? Colors.white : colors.mutedForeground)),
        ),
      ),
    );
  }
}

class _LabTestCard extends StatelessWidget {
  final _LabTest test;
  final bool inCart;
  final VoidCallback onToggle;
  const _LabTestCard({required this.test, required this.inCart, required this.onToggle});

  @override
  Widget build(BuildContext context) {
    final colors = Theme.of(context).colorScheme;
    return Container(
      margin: const EdgeInsets.only(bottom: 10),
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: colors.card,
        borderRadius: BorderRadius.circular(14),
        border: inCart ? Border.all(color: colors.primary.withValues(alpha: 0.3)) : null,
      ),
      child: Row(
        children: [
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(test.name, style: TextStyle(fontSize: 14, fontWeight: FontWeight.w600, color: colors.foreground)),
                const SizedBox(height: 4),
                Row(
                  children: [
                    Text(test.category, style: TextStyle(fontSize: 12, color: colors.mutedForeground)),
                    const SizedBox(width: 8),
                    Icon(LucideIcons.clock, size: 12, color: colors.mutedForeground),
                    const SizedBox(width: 2),
                    Text(test.turnaround, style: TextStyle(fontSize: 12, color: colors.mutedForeground)),
                    if (test.fastingRequired) ...[
                      const SizedBox(width: 8),
                      Container(
                        padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
                        decoration: BoxDecoration(color: colors.warningBackground, borderRadius: BorderRadius.circular(4)),
                        child: Text('Fasting', style: TextStyle(fontSize: 10, fontWeight: FontWeight.w600, color: colors.warning)),
                      ),
                    ],
                  ],
                ),
              ],
            ),
          ),
          const SizedBox(width: 8),
          Column(
            crossAxisAlignment: CrossAxisAlignment.end,
            children: [
              Text(test.price, style: TextStyle(fontSize: 14, fontWeight: FontWeight.w700, color: colors.foreground)),
              const SizedBox(height: 6),
              GestureDetector(
                onTap: onToggle,
                child: Container(
                  padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
                  decoration: BoxDecoration(
                    color: inCart ? colors.destructive.withValues(alpha: 0.1) : colors.primary.withValues(alpha: 0.1),
                    borderRadius: BorderRadius.circular(8),
                  ),
                  child: Text(
                    inCart ? 'Remove' : 'Add',
                    style: TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: inCart ? colors.destructive : colors.primary),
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

/// Server-backed booking list with loading / empty / error+retry states and
/// practitioner status actions (booked → completed).
class _BookingsTab extends ConsumerWidget {
  const _BookingsTab();

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final colors = Theme.of(context).colorScheme;
    final state = ref.watch(labBookingProvider);
    final notifier = ref.read(labBookingProvider.notifier);
    final user = ref.watch(authProvider).user;
    final patientRef = user?.fhirPatientId ?? user?.id ?? '';
    final canManage =
        user != null && (user.isPractitioner || user.activeRole == UserRole.admin);
    final queued =
        state.bookings.where((b) => b.syncStatus == 1 && b.id == null).length;

    if (state.isLoading && state.bookings.isEmpty) {
      return const Padding(
        padding: EdgeInsets.symmetric(vertical: 48),
        child: Center(child: CircularProgressIndicator()),
      );
    }

    if (state.errorMessage != null && state.bookings.isEmpty) {
      return _ListMessage(
        icon: LucideIcons.cloudOff,
        title: 'Could not load bookings',
        message: state.errorMessage!,
        actionLabel: 'Retry',
        onAction: () => notifier.loadBookings(patientRef),
      );
    }

    if (state.bookings.isEmpty) {
      return const _ListMessage(
        icon: LucideIcons.flaskConical,
        title: 'No bookings yet',
        message: 'Lab tests you book will appear here with live status.',
      );
    }

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        if (state.usedCache)
          _Banner(
            colors: colors,
            icon: LucideIcons.wifiOff,
            message: 'Showing cached bookings — server unreachable.',
          ),
        if (queued > 0)
          _Banner(
            colors: colors,
            icon: LucideIcons.cloudOff,
            message: '$queued booking${queued == 1 ? '' : 's'} queued on this device.',
            actionLabel: 'Retry',
            onAction: () async {
              final synced = await notifier.retryPending(patientRef);
              if (context.mounted) {
                showToast(
                  context: context,
                  builder: (c, o) => SurfaceCard(
                    child: Basic(
                      title: Text(synced > 0
                          ? '$synced booking${synced == 1 ? '' : 's'} sent'
                          : 'Still offline — bookings stay queued'),
                    ),
                  ),
                );
              }
            },
          ),
        ...state.bookings.map((booking) => _BookingCard(
              booking: booking,
              onMarkCompleted:
                  canManage && booking.status == 'booked'
                      ? () async {
                          final ok =
                              await notifier.updateStatus(booking.key, 'completed');
                          if (context.mounted) {
                            showToast(
                              context: context,
                              builder: (c, o) => SurfaceCard(
                                child: Basic(
                                  title: Text(ok
                                      ? 'Marked completed'
                                      : 'Marked completed — queued for sync'),
                                ),
                              ),
                            );
                          }
                        }
                      : null,
            )),
      ],
    );
  }
}

class _BookingCard extends StatelessWidget {
  final LabBookingLocal booking;
  final VoidCallback? onMarkCompleted;
  const _BookingCard({required this.booking, this.onMarkCompleted});

  String _testsSummary() {
    try {
      final decoded = jsonDecode(booking.testsJson);
      if (decoded is List && decoded.isNotEmpty && decoded.first is Map) {
        final first = decoded.first as Map;
        final name = first['name']?.toString() ?? 'Test';
        return decoded.length > 1 ? '$name +${decoded.length - 1} more' : name;
      }
    } catch (_) {
      // Fall through to raw summary.
    }
    return booking.testsJson;
  }

  @override
  Widget build(BuildContext context) {
    final colors = Theme.of(context).colorScheme;
    const months = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
    final d = booking.createdAt;
    final dateStr = '${months[d.month - 1]} ${d.day}, ${d.year}';
    final s = booking.scheduledAt;
    final scheduleStr = s == null
        ? null
        : 'Collection: ${months[s.month - 1]} ${s.day}, ${s.year}';

    return Container(
      margin: const EdgeInsets.only(bottom: 10),
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(color: colors.card, borderRadius: BorderRadius.circular(14)),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Expanded(
                child: Text(_testsSummary(),
                    style: TextStyle(fontSize: 14, fontWeight: FontWeight.w600, color: colors.foreground)),
              ),
              _StatusPill(status: booking.status),
              if (booking.syncStatus == 1) ...[
                const SizedBox(width: 6),
                _SyncPill(queued: booking.id == null),
              ],
            ],
          ),
          if (scheduleStr != null) ...[
            const SizedBox(height: 4),
            Text(scheduleStr, style: TextStyle(fontSize: 12, color: colors.mutedForeground)),
          ],
          const SizedBox(height: 8),
          Row(
            children: [
              Text('Rs. ${booking.totalPrice.toStringAsFixed(0)}',
                  style: TextStyle(fontSize: 14, fontWeight: FontWeight.w700, color: colors.foreground)),
              const SizedBox(width: 10),
              Text('Booked $dateStr', style: TextStyle(fontSize: 12, color: colors.mutedForeground)),
              const Spacer(),
              if (onMarkCompleted != null)
                GestureDetector(
                  onTap: onMarkCompleted,
                  child: Container(
                    padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
                    decoration: BoxDecoration(
                      color: colors.primary.withValues(alpha: 0.1),
                      borderRadius: BorderRadius.circular(8),
                    ),
                    child: Text('Mark completed',
                        style: TextStyle(fontSize: 11, fontWeight: FontWeight.w600, color: colors.primary)),
                  ),
                ),
            ],
          ),
        ],
      ),
    );
  }
}

class _StatusPill extends StatelessWidget {
  final String status;
  const _StatusPill({required this.status});

  @override
  Widget build(BuildContext context) {
    final colors = Theme.of(context).colorScheme;
    final s = status.toLowerCase();
    final Color color;
    if (s == 'completed' || s == 'done') {
      color = colors.success;
    } else if (s == 'cancelled') {
      color = colors.destructive;
    } else {
      color = colors.warning;
    }
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
      decoration: BoxDecoration(
        color: color.withValues(alpha: 0.1),
        borderRadius: BorderRadius.circular(6),
      ),
      child: Text(status,
          style: TextStyle(fontSize: 11, fontWeight: FontWeight.w600, color: color)),
    );
  }
}

class _SyncPill extends StatelessWidget {
  final bool queued;
  const _SyncPill({required this.queued});

  @override
  Widget build(BuildContext context) {
    final colors = Theme.of(context).colorScheme;
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
      decoration: BoxDecoration(
        color: colors.warning.withValues(alpha: 0.1),
        borderRadius: BorderRadius.circular(6),
      ),
      child: Text(queued ? 'Queued' : 'Unsynced',
          style: TextStyle(fontSize: 11, fontWeight: FontWeight.w600, color: colors.warning)),
    );
  }
}

class _Banner extends StatelessWidget {
  final ColorScheme colors;
  final IconData icon;
  final String message;
  final String? actionLabel;
  final VoidCallback? onAction;
  const _Banner({required this.colors, required this.icon, required this.message, this.actionLabel, this.onAction});

  @override
  Widget build(BuildContext context) {
    return Container(
      margin: const EdgeInsets.only(bottom: 12),
      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
      decoration: BoxDecoration(
        color: colors.warning.withValues(alpha: 0.08),
        borderRadius: BorderRadius.circular(10),
        border: Border.all(color: colors.warning.withValues(alpha: 0.3)),
      ),
      child: Row(
        children: [
          Icon(icon, size: 15, color: colors.warning),
          const SizedBox(width: 8),
          Expanded(
            child: Text(message,
                style: TextStyle(fontSize: 12, fontWeight: FontWeight.w500, color: colors.foreground)),
          ),
          if (actionLabel != null && onAction != null)
            GestureDetector(
              onTap: onAction,
              child: Container(
                padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
                decoration: BoxDecoration(
                  color: colors.primary.withValues(alpha: 0.1),
                  borderRadius: BorderRadius.circular(8),
                ),
                child: Text(actionLabel!,
                    style: TextStyle(fontSize: 11, fontWeight: FontWeight.w600, color: colors.primary)),
              ),
            ),
        ],
      ),
    );
  }
}

class _ListMessage extends StatelessWidget {
  final IconData icon;
  final String title;
  final String message;
  final String? actionLabel;
  final VoidCallback? onAction;
  const _ListMessage({required this.icon, required this.title, required this.message, this.actionLabel, this.onAction});

  @override
  Widget build(BuildContext context) {
    final colors = Theme.of(context).colorScheme;
    return Container(
      width: double.infinity,
      margin: const EdgeInsets.only(top: 8),
      padding: const EdgeInsets.all(32),
      decoration: BoxDecoration(color: colors.card, borderRadius: BorderRadius.circular(14)),
      child: Column(
        children: [
          Icon(icon, size: 28, color: colors.mutedForeground),
          const SizedBox(height: 12),
          Text(title,
              textAlign: TextAlign.center,
              style: TextStyle(fontSize: 15, fontWeight: FontWeight.w600, color: colors.foreground)),
          const SizedBox(height: 4),
          Text(message,
              textAlign: TextAlign.center,
              style: TextStyle(fontSize: 12.5, height: 1.4, color: colors.mutedForeground)),
          if (actionLabel != null && onAction != null) ...[
            const SizedBox(height: 16),
            GestureDetector(
              onTap: onAction,
              child: Container(
                padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 8),
                decoration: BoxDecoration(
                  color: colors.primary,
                  borderRadius: BorderRadius.circular(10),
                ),
                child: Text(actionLabel!,
                    style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: Colors.white)),
              ),
            ),
          ],
        ],
      ),
    );
  }
}