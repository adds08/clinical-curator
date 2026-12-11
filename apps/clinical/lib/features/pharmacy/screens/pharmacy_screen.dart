import 'dart:convert';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:shadcn_flutter/shadcn_flutter.dart';

import 'package:cc_core/theme/clinical_colors.dart';
import 'package:cc_fhir_models/collections/pharmacy_order_collection.dart';
import 'package:cc_fhir_models/models/user_role.dart';
import '../../../domain/providers/auth_provider.dart';
import '../../../domain/providers/pharmacy_order_provider.dart';
import 'package:cc_data/providers/organization_provider.dart';
import 'package:cc_core/widgets/sub_page_scaffold.dart';

class _Pharmacy {
  final String name;
  final String address;
  final String distance;
  final String hours;
  final bool isOpen;
  final bool hasDelivery;
  final String phone;
  const _Pharmacy({required this.name, required this.address, required this.distance, required this.hours, required this.isOpen, this.hasDelivery = false, required this.phone});
}

/// One entry of the offline reference medicine catalog (no server catalog
/// exists yet — prices are indicative, the pharmacy confirms at order time).
class _Medication {
  final String name;
  final String dosage;
  final String price;
  const _Medication({required this.name, required this.dosage, required this.price});
}

class PharmacyScreen extends ConsumerStatefulWidget {
  const PharmacyScreen({super.key});

  @override
  ConsumerState<PharmacyScreen> createState() => _PharmacyScreenState();
}

class _PharmacyScreenState extends ConsumerState<PharmacyScreen> {
  int _tab = 0; // 0 = nearby, 1 = order, 2 = my orders

  List<_Pharmacy> get _pharmacies {
    final orgs = ref.watch(pharmaciesProvider);
    return orgs.map((o) => _Pharmacy(
      name: o.name,
      address: o.address,
      distance: '',
      hours: o.openHours ?? 'N/A',
      isOpen: o.isOpen24Hours,
      hasDelivery: false,
      phone: o.phone ?? '',
    )).toList();
  }

  /// Reference catalog — kept local because no server medicine catalog
  /// exists. Prices are indicative, not live pharmacy stock.
  static const _medications = [
    _Medication(name: 'Paracetamol 500mg', dosage: 'Strip of 10 tablets', price: 'Rs. 25'),
    _Medication(name: 'Amoxicillin 500mg', dosage: 'Strip of 10 capsules', price: 'Rs. 120'),
    _Medication(name: 'Metformin 500mg', dosage: 'Strip of 10 tablets', price: 'Rs. 45'),
    _Medication(name: 'Omeprazole 20mg', dosage: 'Strip of 10 capsules', price: 'Rs. 80'),
    _Medication(name: 'Cetirizine 10mg', dosage: 'Strip of 10 tablets', price: 'Rs. 35'),
    _Medication(name: 'Azithromycin 500mg', dosage: 'Strip of 3 tablets', price: 'Rs. 150'),
    _Medication(name: 'Losartan 50mg', dosage: 'Strip of 10 tablets', price: 'Rs. 90'),
    _Medication(name: 'Ibuprofen 400mg', dosage: 'Strip of 10 tablets', price: 'Rs. 30'),
  ];

  String get _patientRef {
    final user = ref.read(authProvider).user;
    return user?.fhirPatientId ?? user?.id ?? '';
  }

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      ref.read(pharmacyOrderProvider.notifier).loadOrders(_patientRef);
    });
  }

  @override
  Widget build(BuildContext context) {
    final colors = Theme.of(context).colorScheme;

    return SubPageScaffold(
      title: 'Pharmacy',
      child: SingleChildScrollView(
        padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            // Tab switcher
            Container(
              padding: const EdgeInsets.all(4),
              decoration: BoxDecoration(color: colors.muted, borderRadius: BorderRadius.circular(12)),
              child: Row(
                children: [
                  Expanded(child: _TabBtn(label: 'Nearby', active: _tab == 0, onTap: () => setState(() => _tab = 0))),
                  Expanded(child: _TabBtn(label: 'Order', active: _tab == 1, onTap: () => setState(() => _tab = 1))),
                  Expanded(child: _TabBtn(label: 'My Orders', active: _tab == 2, onTap: () => setState(() => _tab = 2))),
                ],
              ),
            ),
            const SizedBox(height: 20),
            if (_tab == 0) ...[
              if (_pharmacies.isEmpty)
                const _ListMessage(
                  icon: LucideIcons.pill,
                  title: 'No pharmacies on file',
                  message: 'Pharmacy locations come from the organization directory.',
                )
              else
                ..._pharmacies.map((p) => _PharmacyCard(pharmacy: p)),
            ] else if (_tab == 1) ...[
              Text(
                'Reference catalog',
                style: TextStyle(fontSize: 15, fontWeight: FontWeight.w700, color: colors.foreground),
              ),
              const SizedBox(height: 2),
              Text(
                'Indicative prices — the pharmacy confirms stock and price when your order is accepted.',
                style: TextStyle(fontSize: 12, color: colors.mutedForeground),
              ),
              const SizedBox(height: 12),
              ..._medications.map((m) => _MedicationCard(
                medication: m,
                onOrder: () => _orderMedication(m),
              )),
            ] else
              const _OrdersTab(),
            const SizedBox(height: 40),
          ],
        ),
      ),
    );
  }

  Future<void> _orderMedication(_Medication med) async {
    final pharmacies = _pharmacies;
    if (pharmacies.isEmpty) {
      if (!mounted) return;
      showToast(
        context: context,
        builder: (c, o) => SurfaceCard(
          child: Basic(title: const Text('No pharmacy available to order from')),
        ),
      );
      return;
    }
    await openDrawer(
      context: context,
      position: OverlayPosition.bottom,
      showDragHandle: true,
      draggable: true,
      builder: (ctx) => _OrderSheet(
        medication: med,
        pharmacies: pharmacies,
        onConfirm: (pharmacyName, price) async {
          final ok = await ref.read(pharmacyOrderProvider.notifier).createOrder(
            patientRef: _patientRef,
            pharmacyName: pharmacyName,
            itemsJson: jsonEncode([
              {'name': med.name, 'dosage': med.dosage, 'price': price, 'qty': 1},
            ]),
            totalPrice: price,
          );
          if (!ctx.mounted) return;
          closeDrawer(ctx);
          if (!mounted) return;
          if (ok) {
            showToast(
              context: context,
              builder: (c, o) => SurfaceCard(
                child: Basic(
                  title: Text('${med.name} ordered'),
                  subtitle: Text('Sent to $pharmacyName — track it under My Orders'),
                  leading: Icon(LucideIcons.circleCheck, size: 18, color: Theme.of(context).colorScheme.success),
                ),
              ),
            );
          } else {
            setState(() => _tab = 2);
            showToast(
              context: context,
              builder: (c, o) => SurfaceCard(
                child: Basic(
                  title: Text('${med.name} queued'),
                  subtitle: const Text('Saved on this device — retry from My Orders when connected'),
                  leading: Icon(LucideIcons.cloudOff, size: 18, color: Theme.of(context).colorScheme.warning),
                ),
              ),
            );
          }
        },
      ),
    );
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

class _PharmacyCard extends StatelessWidget {
  final _Pharmacy pharmacy;
  const _PharmacyCard({required this.pharmacy});

  @override
  Widget build(BuildContext context) {
    final colors = Theme.of(context).colorScheme;
    return Container(
      margin: const EdgeInsets.only(bottom: 12),
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(color: colors.card, borderRadius: BorderRadius.circular(14)),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Container(
                width: 40, height: 40,
                decoration: BoxDecoration(color: colors.success.withValues(alpha: 0.1), borderRadius: BorderRadius.circular(10)),
                child: Icon(LucideIcons.pill, color: colors.success, size: 20),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(pharmacy.name, style: TextStyle(fontSize: 15, fontWeight: FontWeight.w700, color: colors.foreground)),
                    Text(pharmacy.address, style: TextStyle(fontSize: 12, color: colors.mutedForeground)),
                  ],
                ),
              ),
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                decoration: BoxDecoration(
                  color: pharmacy.isOpen ? colors.success.withValues(alpha: 0.1) : colors.destructive.withValues(alpha: 0.1),
                  borderRadius: BorderRadius.circular(6),
                ),
                child: Text(pharmacy.isOpen ? 'Open' : 'Closed', style: TextStyle(fontSize: 11, fontWeight: FontWeight.w600, color: pharmacy.isOpen ? colors.success : colors.destructive)),
              ),
            ],
          ),
          const SizedBox(height: 10),
          Row(
            children: [
              Icon(LucideIcons.mapPin, size: 13, color: colors.mutedForeground),
              const SizedBox(width: 3),
              Text(pharmacy.distance, style: TextStyle(fontSize: 12, color: colors.mutedForeground)),
              const SizedBox(width: 12),
              Icon(LucideIcons.clock, size: 13, color: colors.mutedForeground),
              const SizedBox(width: 3),
              Text(pharmacy.hours, style: TextStyle(fontSize: 12, color: colors.mutedForeground)),
              if (pharmacy.hasDelivery) ...[
                const SizedBox(width: 12),
                Icon(LucideIcons.bike, size: 13, color: colors.primary),
                const SizedBox(width: 3),
                Text('Delivery', style: TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: colors.primary)),
              ],
            ],
          ),
        ],
      ),
    );
  }
}

class _MedicationCard extends StatelessWidget {
  final _Medication medication;
  final VoidCallback? onOrder;
  const _MedicationCard({required this.medication, this.onOrder});

  @override
  Widget build(BuildContext context) {
    final colors = Theme.of(context).colorScheme;
    return Container(
      margin: const EdgeInsets.only(bottom: 10),
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(color: colors.card, borderRadius: BorderRadius.circular(14)),
      child: Row(
        children: [
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(medication.name, style: TextStyle(fontSize: 14, fontWeight: FontWeight.w600, color: colors.foreground)),
                const SizedBox(height: 2),
                Text(medication.dosage, style: TextStyle(fontSize: 12, color: colors.mutedForeground)),
              ],
            ),
          ),
          Column(
            crossAxisAlignment: CrossAxisAlignment.end,
            children: [
              Text(medication.price, style: TextStyle(fontSize: 14, fontWeight: FontWeight.w700, color: colors.foreground)),
              const SizedBox(height: 4),
              GestureDetector(
                onTap: onOrder,
                child: Container(
                  padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
                  decoration: BoxDecoration(
                    color: colors.primary.withValues(alpha: 0.1),
                    borderRadius: BorderRadius.circular(8),
                  ),
                  child: Text(
                    'Order',
                    style: TextStyle(fontSize: 11, fontWeight: FontWeight.w600, color: colors.primary),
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

/// Bottom sheet to pick which nearby pharmacy receives the order.
class _OrderSheet extends ConsumerStatefulWidget {
  final _Medication medication;
  final List<_Pharmacy> pharmacies;
  final Future<void> Function(String pharmacyName, double price) onConfirm;

  const _OrderSheet({
    required this.medication,
    required this.pharmacies,
    required this.onConfirm,
  });

  @override
  ConsumerState<_OrderSheet> createState() => _OrderSheetState();
}

class _OrderSheetState extends ConsumerState<_OrderSheet> {
  late int _selected = 0;

  double get _price =>
      double.tryParse(widget.medication.price.replaceAll(RegExp(r'[^0-9.]'), '')) ?? 0;

  @override
  Widget build(BuildContext context) {
    final colors = Theme.of(context).colorScheme;
    final isSaving = ref.watch(pharmacyOrderProvider).isSaving;
    return SingleChildScrollView(
      padding: const EdgeInsets.fromLTRB(20, 8, 20, 32),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text('Order ${widget.medication.name}',
              style: TextStyle(fontSize: 18, fontWeight: FontWeight.w700, color: colors.foreground)),
          const SizedBox(height: 2),
          Text('${widget.medication.dosage} · ${widget.medication.price} (indicative)',
              style: TextStyle(fontSize: 12, color: colors.mutedForeground)),
          const SizedBox(height: 16),
          Text('Deliver to pharmacy',
              style: TextStyle(fontSize: 12, fontWeight: FontWeight.w700, color: colors.mutedForeground)),
          const SizedBox(height: 8),
          ...widget.pharmacies.asMap().entries.map((entry) {
            final selected = _selected == entry.key;
            final p = entry.value;
            return GestureDetector(
              onTap: () => setState(() => _selected = entry.key),
              child: Container(
                margin: const EdgeInsets.only(bottom: 8),
                padding: const EdgeInsets.all(12),
                decoration: BoxDecoration(
                  color: selected ? colors.primary.withValues(alpha: 0.06) : colors.card,
                  borderRadius: BorderRadius.circular(10),
                  border: Border.all(color: selected ? colors.primary : colors.border),
                ),
                child: Row(
                  children: [
                    Icon(selected ? LucideIcons.circleCheck : LucideIcons.circle,
                        size: 16, color: selected ? colors.primary : colors.mutedForeground),
                    const SizedBox(width: 10),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(p.name, style: TextStyle(fontSize: 13, fontWeight: FontWeight.w600, color: colors.foreground)),
                          Text(p.address, style: TextStyle(fontSize: 11, color: colors.mutedForeground)),
                        ],
                      ),
                    ),
                  ],
                ),
              ),
            );
          }),
          const SizedBox(height: 12),
          SizedBox(
            width: double.infinity,
            child: Button.primary(
              onPressed: isSaving
                  ? null
                  : () => widget.onConfirm(
                        widget.pharmacies[_selected].name,
                        _price,
                      ),
              child: Text(isSaving ? 'Sending…' : 'Place order'),
            ),
          ),
        ],
      ),
    );
  }
}

/// Server-backed order list with loading / empty / error+retry states and
/// practitioner status actions (pending → dispensed).
class _OrdersTab extends ConsumerWidget {
  const _OrdersTab();

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final colors = Theme.of(context).colorScheme;
    final state = ref.watch(pharmacyOrderProvider);
    final notifier = ref.read(pharmacyOrderProvider.notifier);
    final user = ref.watch(authProvider).user;
    final patientRef = user?.fhirPatientId ?? user?.id ?? '';
    final canManage =
        user != null && (user.isPractitioner || user.activeRole == UserRole.admin);
    final queued =
        state.orders.where((o) => o.syncStatus == 1 && o.id == null).length;

    if (state.isLoading && state.orders.isEmpty) {
      return const Padding(
        padding: EdgeInsets.symmetric(vertical: 48),
        child: Center(child: CircularProgressIndicator()),
      );
    }

    if (state.errorMessage != null && state.orders.isEmpty) {
      return _ListMessage(
        icon: LucideIcons.cloudOff,
        title: 'Could not load orders',
        message: state.errorMessage!,
        actionLabel: 'Retry',
        onAction: () => notifier.loadOrders(patientRef),
      );
    }

    if (state.orders.isEmpty) {
      return const _ListMessage(
        icon: LucideIcons.receipt,
        title: 'No orders yet',
        message: 'Medicines you order will appear here with live status.',
      );
    }

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        if (state.usedCache)
          _Banner(
            colors: colors,
            icon: LucideIcons.wifiOff,
            message: 'Showing cached orders — server unreachable.',
          ),
        if (queued > 0)
          _Banner(
            colors: colors,
            icon: LucideIcons.cloudOff,
            message: '$queued order${queued == 1 ? '' : 's'} queued on this device.',
            actionLabel: 'Retry',
            onAction: () async {
              final synced = await notifier.retryPending(patientRef);
              if (context.mounted) {
                showToast(
                  context: context,
                  builder: (c, o) => SurfaceCard(
                    child: Basic(
                      title: Text(synced > 0
                          ? '$synced order${synced == 1 ? '' : 's'} sent'
                          : 'Still offline — orders stay queued'),
                    ),
                  ),
                );
              }
            },
          ),
        ...state.orders.map((order) {
          return _OrderCard(
            order: order,
            canManage: canManage,
            onMarkDispensed: canManage && order.status == 'pending'
                ? () async {
                    final ok = await notifier.updateStatus(order.key, 'dispensed');
                    if (context.mounted) {
                      showToast(
                        context: context,
                        builder: (c, o) => SurfaceCard(
                          child: Basic(
                            title: Text(ok
                                ? 'Marked dispensed'
                                : 'Marked dispensed — queued for sync'),
                          ),
                        ),
                      );
                    }
                  }
                : null,
          );
        }),
      ],
    );
  }
}

class _OrderCard extends StatelessWidget {
  final PharmacyOrderLocal order;
  final bool canManage;
  final VoidCallback? onMarkDispensed;
  const _OrderCard({required this.order, required this.canManage, this.onMarkDispensed});

  String _itemsSummary() {
    try {
      final decoded = jsonDecode(order.itemsJson);
      if (decoded is List && decoded.isNotEmpty && decoded.first is Map) {
        final first = decoded.first as Map;
        final name = first['name']?.toString() ?? 'Item';
        return decoded.length > 1 ? '$name +${decoded.length - 1} more' : name;
      }
    } catch (_) {
      // Fall through to raw summary.
    }
    return order.itemsJson;
  }

  @override
  Widget build(BuildContext context) {
    final colors = Theme.of(context).colorScheme;
    final d = order.createdAt;
    const months = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
    final dateStr = '${months[d.month - 1]} ${d.day}, ${d.year}';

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
                child: Text(order.pharmacyName,
                    style: TextStyle(fontSize: 14, fontWeight: FontWeight.w600, color: colors.foreground)),
              ),
              _StatusPill(status: order.status),
              if (order.syncStatus == 1) ...[
                const SizedBox(width: 6),
                _SyncPill(queued: order.id == null),
              ],
            ],
          ),
          const SizedBox(height: 4),
          Text(_itemsSummary(), style: TextStyle(fontSize: 12, color: colors.mutedForeground)),
          const SizedBox(height: 8),
          Row(
            children: [
              Text('Rs. ${order.totalPrice.toStringAsFixed(0)}',
                  style: TextStyle(fontSize: 14, fontWeight: FontWeight.w700, color: colors.foreground)),
              const SizedBox(width: 10),
              Text(dateStr, style: TextStyle(fontSize: 12, color: colors.mutedForeground)),
              const Spacer(),
              if (onMarkDispensed != null)
                GestureDetector(
                  onTap: onMarkDispensed,
                  child: Container(
                    padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
                    decoration: BoxDecoration(
                      color: colors.primary.withValues(alpha: 0.1),
                      borderRadius: BorderRadius.circular(8),
                    ),
                    child: Text('Mark dispensed',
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
    if (s == 'dispensed' || s == 'delivered' || s == 'completed') {
      color = colors.success;
    } else if (s == 'cancelled' || s == 'rejected') {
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