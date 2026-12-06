import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:shadcn_flutter/shadcn_flutter.dart';

import 'package:cc_core/router/route_names.dart';
import 'package:cc_core/theme/clinical_colors.dart';
import 'package:cc_fhir_models/models/user_role.dart';
import '../../../domain/providers/ambulance_provider.dart';
import '../../../domain/providers/auth_provider.dart';
import '../../../domain/providers/role_provider.dart';

class _NavItem {
  final IconData selectedIcon;
  final IconData unselectedIcon;
  final String label;
  const _NavItem({required this.selectedIcon, required this.unselectedIcon, required this.label});
}

const _kDesktopBreak = 768.0;

class AppScaffold extends ConsumerWidget {
  final StatefulNavigationShell navigationShell;
  const AppScaffold({super.key, required this.navigationShell});

  List<_NavItem> _items(UserRole role) {
    switch (role) {
      case UserRole.patient:
        return const [
          _NavItem(selectedIcon: LucideIcons.house, unselectedIcon: LucideIcons.house, label: 'Home'),
          _NavItem(selectedIcon: LucideIcons.folder, unselectedIcon: LucideIcons.folder, label: 'Records'),
          _NavItem(selectedIcon: LucideIcons.briefcaseMedical, unselectedIcon: LucideIcons.briefcaseMedical, label: 'Services'),
          _NavItem(selectedIcon: LucideIcons.bell, unselectedIcon: LucideIcons.bell, label: 'Alerts'),
          _NavItem(selectedIcon: LucideIcons.user, unselectedIcon: LucideIcons.user, label: 'Profile'),
        ];
      case UserRole.clinician:
        return const [
          _NavItem(selectedIcon: LucideIcons.layoutDashboard, unselectedIcon: LucideIcons.layoutDashboard, label: 'Dashboard'),
          _NavItem(selectedIcon: LucideIcons.users, unselectedIcon: LucideIcons.users, label: 'Patients'),
          _NavItem(selectedIcon: LucideIcons.calendar, unselectedIcon: LucideIcons.calendar, label: 'Schedule'),
          _NavItem(selectedIcon: LucideIcons.briefcaseMedical, unselectedIcon: LucideIcons.briefcaseMedical, label: 'Services'),
          _NavItem(selectedIcon: LucideIcons.bell, unselectedIcon: LucideIcons.bell, label: 'Alerts'),
          _NavItem(selectedIcon: LucideIcons.user, unselectedIcon: LucideIcons.user, label: 'Profile'),
        ];
      case UserRole.admin:
        return const [
          _NavItem(selectedIcon: LucideIcons.shieldCheck, unselectedIcon: LucideIcons.shieldCheck, label: 'Verify'),
          _NavItem(selectedIcon: LucideIcons.building, unselectedIcon: LucideIcons.building, label: 'Facilities'),
          _NavItem(selectedIcon: LucideIcons.lightbulb, unselectedIcon: LucideIcons.lightbulb, label: 'Health Tips'),
        ];
    }
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final role = ref.watch(roleProvider);
    final items = _items(role);
    final idx = navigationShell.currentIndex;
    final isDesktop = MediaQuery.sizeOf(context).width >= _kDesktopBreak;

    if (isDesktop) return _buildDesktop(context, ref, items, idx);
    return _buildMobile(context, ref, items, idx);
  }

  // ── Mobile ──────────────────────────────────────────────────────────────

  Widget _buildMobile(BuildContext context, WidgetRef ref, List<_NavItem> items, int idx) {
    final activeAmbulance = ref.watch(activeAmbulanceRequestProvider);
    final user = ref.watch(authProvider).user;
    final showBanner = user != null && user.isPractitioner && !user.isVerified;

    return Scaffold(
      headers: [
        if (showBanner) const _UnverifiedBanner(),
      ],
      footers: [
        if (activeAmbulance != null)
          _ActiveAmbulanceCard(request: activeAmbulance),
        _buildBottomNav(context, items, idx),
      ],
      child: navigationShell,
    );
  }

  Widget _buildBottomNav(BuildContext context, List<_NavItem> items, int idx) {
    final colors = Theme.of(context).colorScheme;

    return SafeArea(
      top: false,
      child: NavigationBar(
        backgroundColor: colors.card,
        labelType: NavigationLabelType.all,
        labelSize: NavigationLabelSize.small,
        padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 6),
        children: List.generate(items.length, (i) {
          final item = items[i];
          final selected = idx == i;
          return NavigationItem(
            label: Text(item.label),
            selected: selected,
            selectedStyle: const ButtonStyle.primary(),
            onChanged: (value) {
              if (value) {
                navigationShell.goBranch(i, initialLocation: i == idx);
              }
            },
            child: Icon(
              selected ? item.selectedIcon : item.unselectedIcon,
              size: 20,
            ),
          );
        }),
      ),
    );
  }
  Widget _buildDesktop(BuildContext context, WidgetRef ref, List<_NavItem> items, int idx) {
    final colors = Theme.of(context).colorScheme;
    final activeAmbulance = ref.watch(activeAmbulanceRequestProvider);
    final user = ref.watch(authProvider).user;
    final showBanner = user != null && user.isPractitioner && !user.isVerified;

    return Scaffold(
      child: Row(
        children: [
          Container(
            width: 220,
            decoration: BoxDecoration(
              color: colors.card,
              border: Border(
                right: BorderSide(
                  color: colors.border.withValues(alpha: 0.8),
                ),
              ),
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Padding(
                  padding: const EdgeInsets.fromLTRB(20, 24, 20, 20),
                  child: Row(
                    children: [
                      Container(
                        width: 38,
                        height: 38,
                        decoration: BoxDecoration(
                          gradient: const LinearGradient(
                            colors: [Color(0xFF2563EB), Color(0xFF0EA5E9)],
                          ),
                          borderRadius: BorderRadius.circular(12),
                        ),
                        child: const Icon(LucideIcons.heartPulse,
                            color: Colors.white, size: 20),
                      ),
                      const SizedBox(width: 10),
                      Expanded(
                        child: Text(
                          'Clinical\nCurator',
                          style: TextStyle(
                            fontSize: 14, fontWeight: FontWeight.w800,
                            color: colors.foreground, height: 1.18, letterSpacing: -0.3,
                          ),
                        ),
                      ),
                    ],
                  ),
                ),
                const SizedBox(height: 8),
                Expanded(
                  child: NavigationSidebar(
                    backgroundColor: colors.card,
                    labelType: NavigationLabelType.all,
                    padding: const EdgeInsets.symmetric(horizontal: 8),
                    children: List.generate(items.length, (i) {
                      final item = items[i];
                      final selected = idx == i;
                      return NavigationItem(
                        label: Text(item.label),
                        selected: selected,
                        selectedStyle: const ButtonStyle.primary(),
                        onChanged: (value) {
                          if (value) {
                            navigationShell.goBranch(
                              i,
                              initialLocation: i == idx,
                            );
                          }
                        },
                        child: Icon(
                          selected ? item.selectedIcon : item.unselectedIcon,
                          size: 20,
                        ),
                      );
                    }),
                  ),
                ),
                // Ambulance card at bottom of sidebar on desktop
                if (activeAmbulance != null)
                  Padding(
                    padding: const EdgeInsets.all(12),
                    child: _ActiveAmbulanceCard(request: activeAmbulance),
                  ),
              ],
            ),
          ),
          Expanded(
            child: Column(
              children: [
                if (showBanner) const _UnverifiedBanner(),
                Expanded(child: navigationShell),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

/// Floating card that shows when an ambulance request is active.
/// Visible above the bottom nav on all tabbed pages.
class _ActiveAmbulanceCard extends StatelessWidget {
  final dynamic request; // AmbulanceRequestLocal
  const _ActiveAmbulanceCard({required this.request});

  bool get _isArrived => request.status == 'arrived';

  String get _statusLabel {
    switch (request.status) {
      case 'requested':
        return 'Dispatch Pending';
      case 'dispatched':
        return 'Dispatched';
      case 'enroute':
        return 'En route';
      case 'arrived':
        return 'Ambulance here';
      default:
        return 'In Progress';
    }
  }

  String get _statusDetail {
    if (_isArrived) {
      return 'Confirm patient received';
    }
    final eta = request.estimatedArrivalMinutes;
    if (request.status == 'enroute' && eta != null && eta > 0) {
      return 'ETA ~$eta min • ${request.assignedVehicleNumber ?? ''}';
    }
    if (request.status == 'dispatched') {
      return '${request.assignedDriverName ?? 'Driver'} assigned';
    }
    return 'Waiting for dispatch...';
  }

  IconData get _statusIcon {
    switch (request.status) {
      case 'arrived':
        return LucideIcons.mapPinCheck;
      case 'enroute':
        return LucideIcons.truck;
      case 'dispatched':
        return LucideIcons.circleCheck;
      default:
        return LucideIcons.clock;
    }
  }

  @override
  Widget build(BuildContext context) {
    final colors = Theme.of(context).colorScheme;
    final cardColor = _isArrived ? colors.success : colors.destructive;

    return GestureDetector(
      onTap: () => context.push(RouteNames.serviceAmbulanceConfirmation),
      child: Container(
        margin: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
        padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
        decoration: BoxDecoration(
          gradient: LinearGradient(
            colors: [
              cardColor,
              cardColor.withValues(alpha: 0.85),
            ],
          ),
          borderRadius: BorderRadius.circular(14),
          boxShadow: [
            BoxShadow(
              color: cardColor.withValues(alpha: 0.3),
              blurRadius: 12,
              offset: const Offset(0, 4),
            ),
          ],
        ),
        child: Row(
          children: [
            Container(
              width: 38,
              height: 38,
              decoration: BoxDecoration(
                color: Colors.white.withValues(alpha: 0.2),
                borderRadius: BorderRadius.circular(10),
              ),
              child: Icon(_statusIcon, color: Colors.white, size: 20),
            ),
            const SizedBox(width: 12),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                mainAxisSize: MainAxisSize.min,
                children: [
                  Text(
                    _statusLabel,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: const TextStyle(
                      fontSize: 12.5,
                      fontWeight: FontWeight.w700,
                      color: Colors.white,
                    ),
                  ),
                  const SizedBox(height: 1),
                  Text(
                    _statusDetail,
                    style: TextStyle(
                      fontSize: 10.5,
                      fontWeight: FontWeight.w500,
                      color: Colors.white.withValues(alpha: 0.85),
                    ),
                    maxLines: 2,
                    overflow: TextOverflow.ellipsis,
                  ),
                ],
              ),
            ),
            const SizedBox(width: 6),
            const Icon(LucideIcons.chevronRight,
                size: 16, color: Colors.white),
          ],
        ),
      ),
    );
  }
}

class _UnverifiedBanner extends StatelessWidget {
  const _UnverifiedBanner();

  @override
  Widget build(BuildContext context) {
    final colors = Theme.of(context).colorScheme;

    return Container(
      width: double.infinity,
      padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 10),
      decoration: BoxDecoration(
        color: colors.warning.withValues(alpha: 0.08),
        border: Border(
          bottom: BorderSide(color: colors.warning.withValues(alpha: 0.3)),
        ),
      ),
      child: Row(
        children: [
          Icon(LucideIcons.shieldAlert, size: 16, color: colors.warning),
          const SizedBox(width: 8),
          Expanded(
            child: Text(
              'Identity not verified \u2014 consent sharing restricted',
              style: TextStyle(
                fontSize: 12,
                fontWeight: FontWeight.w500,
                color: colors.warning,
              ),
            ),
          ),
        ],
      ),
    );
  }
}
