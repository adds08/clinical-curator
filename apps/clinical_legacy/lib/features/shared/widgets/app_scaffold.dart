import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:flutter/material.dart' show SelectionArea;
import 'package:shadcn_flutter/shadcn_flutter.dart';

import 'package:cc_core/router/route_names.dart';
import 'package:cc_core/theme/clinical_colors.dart';
import 'package:cc_core/utils/responsive.dart';
import 'package:cc_core/widgets/motion/fade_slide_in.dart';
import 'package:cc_core/widgets/motion/shell_fade.dart';
import 'package:connectivity_plus/connectivity_plus.dart';
import 'package:cc_fhir_models/models/user_role.dart';
import '../../../domain/providers/ambulance_provider.dart';
import '../../../domain/providers/auth_provider.dart';
import '../../../domain/providers/role_provider.dart';
import '../../../domain/providers/connectivity_provider.dart';
import '../../../domain/providers/sidebar_provider.dart';
import 'app_side_nav.dart';
import 'app_bottom_nav.dart';
import 'command_palette.dart';

class _NavItem {
  final IconData selectedIcon;
  final IconData unselectedIcon;
  final String label;
  final String short;

  /// Mock count badge for the expanded nav panel (design v3 shell);
  /// stays null for every role/item until real counts are wired.
  /// Clinician values mirror the dashboard mock: Schedule = 8 appointments
  /// today, Alerts = 3 patients needing attention (AI Daily Summary "03").
  final int? badge;

  /// Section-group header shown above the item in the expanded panel.
  final String? group;
  const _NavItem({
    required this.selectedIcon,
    required this.unselectedIcon,
    required this.label,
    this.short = '',
    this.badge,
    this.group,
  });
}

class AppScaffold extends ConsumerWidget {
  final StatefulNavigationShell navigationShell;
  const AppScaffold({super.key, required this.navigationShell});

  List<_NavItem> _items(UserRole role) {
    switch (role) {
      case UserRole.patient:
        return const [
          _NavItem(selectedIcon: LucideIcons.house, unselectedIcon: LucideIcons.house, label: 'Home', short: 'Home'),
          _NavItem(selectedIcon: LucideIcons.folder, unselectedIcon: LucideIcons.folder, label: 'Records', short: 'Records'),
          _NavItem(selectedIcon: LucideIcons.briefcaseMedical, unselectedIcon: LucideIcons.briefcaseMedical, label: 'Services', short: 'Services'),
          _NavItem(selectedIcon: LucideIcons.bell, unselectedIcon: LucideIcons.bell, label: 'Alerts', short: 'Alerts'),
          _NavItem(selectedIcon: LucideIcons.user, unselectedIcon: LucideIcons.user, label: 'Profile', short: 'Profile'),
        ];
      case UserRole.clinician:
        return const [
          _NavItem(selectedIcon: LucideIcons.layoutDashboard, unselectedIcon: LucideIcons.layoutDashboard, label: 'Dashboard', short: 'Home', group: 'Clinical'),
          _NavItem(selectedIcon: LucideIcons.users, unselectedIcon: LucideIcons.users, label: 'Patients', short: 'Patients', group: 'Clinical'),
          _NavItem(selectedIcon: LucideIcons.calendar, unselectedIcon: LucideIcons.calendar, label: 'Schedule', short: 'Schedule', badge: 8, group: 'Clinical'),
          _NavItem(selectedIcon: LucideIcons.briefcaseMedical, unselectedIcon: LucideIcons.briefcaseMedical, label: 'Services', short: 'Services', group: 'Workspace'),
          _NavItem(selectedIcon: LucideIcons.bell, unselectedIcon: LucideIcons.bell, label: 'Alerts', short: 'Alerts', badge: 3, group: 'Workspace'),
          _NavItem(selectedIcon: LucideIcons.user, unselectedIcon: LucideIcons.user, label: 'Profile', short: 'Profile', group: 'Account'),
        ];
      case UserRole.admin:
        return const [
          _NavItem(selectedIcon: LucideIcons.shieldCheck, unselectedIcon: LucideIcons.shieldCheck, label: 'Verify', short: 'Verify'),
          _NavItem(selectedIcon: LucideIcons.building, unselectedIcon: LucideIcons.building, label: 'Facilities', short: 'Facilities'),
          _NavItem(selectedIcon: LucideIcons.lightbulb, unselectedIcon: LucideIcons.lightbulb, label: 'Health Tips', short: 'Tips'),
        ];
    }
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final role = ref.watch(roleProvider);
    final entries = _items(role)
        .map((i) => NavEntry(icon: i.selectedIcon, label: i.label, short: i.short, badge: i.badge, group: i.group))
        .toList();
    final idx = navigationShell.currentIndex;
    final size = windowSizeOf(context);
    final user = ref.watch(authProvider).user;
    final showUnverified = user != null && user.isPractitioner && !user.isVerified;
    final activeAmbulance = ref.watch(activeAmbulanceRequestProvider);
    final offline = ref.watch(connectivityProvider).maybeWhen(
          data: (r) => r.contains(ConnectivityResult.none),
          orElse: () => false,
        );
    final body = SelectionArea(child: ShellFade(index: idx, child: navigationShell));

    void select(int i) => navigationShell.goBranch(i, initialLocation: i == idx);

    final banners = <Widget>[
      if (offline) const _OfflineBanner(),
      if (showUnverified) const _UnverifiedBanner(),
    ];

    if (size == WindowSize.compact) {
      return Scaffold(
        headers: banners,
        footers: [
          if (activeAmbulance != null) _ActiveAmbulanceCard(request: activeAmbulance),
          AppBottomNav(entries: entries, selectedIndex: idx, onSelect: select),
        ],
        child: body,
      );
    }

    final canToggle = size == WindowSize.expanded;
    final collapsed = !canToggle || ref.watch(sidebarCollapsedProvider);
    void openPalette() => showCommandPalette(context, _paletteActions(context, role, entries, select));

    return CommandPaletteShortcut(
      onOpen: openPalette,
      child: Scaffold(
        child: Row(
          children: [
            AppSideNav(
              entries: entries,
              selectedIndex: idx,
              onSelect: select,
              collapsed: collapsed,
              onToggleCollapsed:
                  canToggle ? () => ref.read(sidebarCollapsedProvider.notifier).toggle() : null,
              onSearch: openPalette,
            ),
            Expanded(
              child: Column(
                children: [
                  ...banners,
                  Expanded(child: body),
                  if (activeAmbulance != null)
                    Align(
                      alignment: Alignment.centerRight,
                      child: ConstrainedBox(
                        constraints: const BoxConstraints(maxWidth: 420),
                        child: _ActiveAmbulanceCard(request: activeAmbulance),
                      ),
                    ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }

  List<PaletteAction> _paletteActions(
    BuildContext context,
    UserRole role,
    List<NavEntry> entries,
    void Function(int) select,
  ) {
    final nav = [
      for (var i = 0; i < entries.length; i++)
        PaletteAction(icon: entries[i].icon, label: entries[i].label, run: () => select(i)),
    ];
    PaletteAction push(IconData icon, String label, String path) =>
        PaletteAction(icon: icon, label: label, group: 'Action', run: () => context.push(path));
    final extra = switch (role) {
      UserRole.patient => [
          push(LucideIcons.calendarPlus, 'Book appointment', '/booking'),
          push(LucideIcons.calendarCheck, 'My appointments', '/booking/my-appointments'),
          push(LucideIcons.siren, 'Request ambulance', '/service/ambulance'),
          push(LucideIcons.video, 'Telemedicine', '/service/telemedicine'),
          push(LucideIcons.hospital, 'Hospitals', '/service/hospitals'),
          push(LucideIcons.flaskConical, 'Lab booking', '/service/lab-booking'),
          push(LucideIcons.pill, 'Pharmacy', '/service/pharmacy'),
          push(LucideIcons.shieldCheck, 'Consent', '/consent'),
          push(LucideIcons.bookOpen, 'User manual', RouteNames.userManual),
        ],
      UserRole.clinician => [
          push(LucideIcons.userPlus, 'Add patient', '/add-patient'),
          push(LucideIcons.stethoscope, 'Start encounter', '/clinical/start-encounter'),
          push(LucideIcons.clipboardList, 'Encounters', '/clinical/encounters'),
          push(LucideIcons.calendarPlus, 'New schedule entry', '/schedule-entry'),
          push(LucideIcons.settings, 'Clinician settings', '/clinician-settings'),
          push(LucideIcons.bookOpen, 'User manual', RouteNames.userManual),
        ],
      UserRole.admin => <PaletteAction>[],
    };
    return [...nav, ...extra];
  }
}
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

    return FadeSlideIn(
      offsetY: -8,
      child: Container(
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
      ),
    );
  }
}

class _OfflineBanner extends StatelessWidget {
  const _OfflineBanner();

  @override
  Widget build(BuildContext context) {
    final colors = Theme.of(context).colorScheme;
    return FadeSlideIn(
      offsetY: -8,
      child: Container(
        width: double.infinity,
        padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 10),
        decoration: BoxDecoration(
          color: colors.muted,
          border: Border(bottom: BorderSide(color: colors.border)),
        ),
        child: Row(
          children: [
            Icon(LucideIcons.wifiOff, size: 16, color: colors.mutedForeground),
            const SizedBox(width: 8),
            Expanded(
              child: Text(
                'You are offline. Changes will sync when you reconnect.',
                style: TextStyle(
                  fontSize: 12,
                  fontWeight: FontWeight.w500,
                  color: colors.mutedForeground,
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}
