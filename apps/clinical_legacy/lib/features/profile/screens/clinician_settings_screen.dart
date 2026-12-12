import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:shadcn_flutter/shadcn_flutter.dart';

import 'package:cc_core/constants/app_spacing.dart';
import 'package:cc_core/constants/app_radius.dart';
import 'package:cc_core/theme/surface_theme.dart';
import '../../../domain/providers/auth_provider.dart';
import 'package:cc_core/widgets/sub_page_scaffold.dart';
import '../widgets/profile_preferences.dart';

class ClinicianSettingsScreen extends ConsumerStatefulWidget {
  const ClinicianSettingsScreen({super.key});

  @override
  ConsumerState<ClinicianSettingsScreen> createState() =>
      _ClinicianSettingsScreenState();
}

class _ClinicianSettingsScreenState
    extends ConsumerState<ClinicianSettingsScreen> {
  // Device-local specialty string. Follow-up: server-side persistence
  // needs a UserAccount model change (add a `specialty` field server-side).
  String _specialty = '';

  @override
  void initState() {
    super.initState();
    _loadSpecialty();
  }

  Future<void> _loadSpecialty() async {
    final prefs = await SharedPreferences.getInstance();
    if (!mounted) return;
    setState(() => _specialty =
        prefs.getString(ProfilePrefsKeys.specialty) ?? '');
  }

  Future<void> _editSpecialty() async {
    final controller = TextEditingController(text: _specialty);
    final saved = await showDialog<String>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Edit specialty'),
        content: SizedBox(
          width: 320,
          child: TextField(
            controller: controller,
            placeholder: const Text('e.g. Cardiology & Internal Medicine'),
          ),
        ),
        actions: [
          OutlineButton(
            onPressed: () => Navigator.of(ctx).pop(),
            child: const Text('Cancel'),
          ),
          PrimaryButton(
            onPressed: () => Navigator.of(ctx).pop(controller.text.trim()),
            child: const Text('Save'),
          ),
        ],
      ),
    );
    controller.dispose();
    if (saved == null || !mounted) return;
    setState(() => _specialty = saved);
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString(ProfilePrefsKeys.specialty, saved);
  }

  @override
  Widget build(BuildContext context) {
    final colors = Theme.of(context).colorScheme;
    final authState = ref.watch(authProvider);
    final user = authState.user;
    final displayName = user?.displayName ?? 'Dr. User';
    final initials = _extractInitials(displayName);

    return SubPageScaffold(
      title: 'Clinician Settings',
      child: SingleChildScrollView(
                padding: const EdgeInsets.all(AppSpacing.xl),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    // -- Doctor Profile Card --
                    Card(
                      padding: const EdgeInsets.all(AppSpacing.xl),
                      fillColor:
                          SurfaceTheme.colorFor(SurfaceLevel.lowest, context),
                      borderRadius: AppRadius.cardRadius,
                      child: Row(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Avatar(initials: initials, size: 60),
                          const SizedBox(width: AppSpacing.lg),
                          Expanded(
                            child: Column(
                              crossAxisAlignment:
                                  CrossAxisAlignment.start,
                              children: [
                                Text(
                                  displayName,
                                  style: TextStyle(
                                    fontSize: 17,
                                    fontWeight: FontWeight.w700,
                                    color: colors.foreground,
                                  ),
                                ),
                                const SizedBox(height: 2),
                                GestureDetector(
                                  onTap: _editSpecialty,
                                  child: Text(
                                    _specialty.isNotEmpty
                                        ? _specialty
                                        : 'Add your specialty',
                                    style: TextStyle(
                                      fontSize: 12,
                                      color: _specialty.isNotEmpty
                                          ? colors.mutedForeground
                                          : colors.primary,
                                    ),
                                  ),
                                ),
                                const SizedBox(height: AppSpacing.md),
                                Row(
                                  children: [
                                    if (user?.isVerified == true)
                                    const PrimaryBadge(
                                      child: Row(
                                        mainAxisSize: MainAxisSize.min,
                                        children: [
                                          Icon(LucideIcons.badgeCheck,
                                              size: 12,
                                              color: Colors.white),
                                          SizedBox(width: 4),
                                          Text('Identity Verified'),
                                        ],
                                      ),
                                    )
                                else
                                    const SecondaryBadge(
                                      child: Row(
                                        mainAxisSize: MainAxisSize.min,
                                        children: [
                                          Icon(LucideIcons.shieldAlert,
                                              size: 12),
                                          SizedBox(width: 4),
                                          Text('Not Verified'),
                                        ],
                                      ),
                                    ),
                                    const SizedBox(
                                        width: AppSpacing.sm),
                                    Button.ghost(
                                      onPressed: _editSpecialty,
                                      child: const Icon(LucideIcons.pencil,
                                          size: 16),
                                    ),
                                  ],
                                ),
                              ],
                            ),
                          ),
                        ],
                      ),
                    ),
                    const SizedBox(height: AppSpacing.xxl),


                    // -- Notification Preferences --
                    _buildSectionHeader(context, 'Notification Preferences'),
                    const SizedBox(height: AppSpacing.md),
                    _ClinicianNotificationToggles(),
                    const SizedBox(height: AppSpacing.xxl),


                    const SizedBox(height: AppSpacing.xxxl),
                  ],
                ),
              ),
    );
  }

  // -- Helpers --

  Widget _buildSectionHeader(BuildContext context, String title) {
      final colors = Theme.of(context).colorScheme;
    return Text(
      title,
      style: TextStyle(
        fontSize: 16,
        fontWeight: FontWeight.w700,
        color: colors.foreground,
        letterSpacing: -0.2,
      ),
    );
  }


  String _extractInitials(String name) {
    final cleaned =
        name.replaceAll('Dr. ', '').replaceAll('dr. ', '');
    final parts =
        cleaned.split(' ').where((p) => p.isNotEmpty).toList();
    if (parts.length >= 2) {
      return '${parts[0][0]}${parts[1][0]}'.toUpperCase();
    }
    if (parts.isNotEmpty) {
      return parts[0]
          .substring(0, parts[0].length >= 2 ? 2 : 1)
          .toUpperCase();
    }
    return 'U';
  }
}

/// Stateful notification toggle section extracted to manage local state
/// within a ConsumerWidget parent.
class _ClinicianNotificationToggles extends StatefulWidget {
  @override
  State<_ClinicianNotificationToggles> createState() =>
      _ClinicianNotificationTogglesState();
}

class _ClinicianNotificationTogglesState
    extends State<_ClinicianNotificationToggles> {
  bool _vitalSigns = true;
  bool _labResults = true;
  bool _dailySummaryEmails = false;

  @override
  void initState() {
    super.initState();
    _loadPrefs();
  }

  Future<void> _loadPrefs() async {
    final prefs = await SharedPreferences.getInstance();
    if (!mounted) return;
    setState(() {
      _vitalSigns = prefs.getBool(ProfilePrefsKeys.notifyVitalSigns) ?? true;
      _labResults = prefs.getBool(ProfilePrefsKeys.notifyLabResults) ?? true;
      _dailySummaryEmails =
          prefs.getBool(ProfilePrefsKeys.notifyDailyEmails) ?? false;
    });
  }

  Future<void> _setPref(String key, bool value) async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.setBool(key, value);
  }

  @override
  Widget build(BuildContext context) {
    return Card(
      padding: const EdgeInsets.all(AppSpacing.lg),
      fillColor: SurfaceTheme.colorFor(SurfaceLevel.lowest, context),
      borderRadius: AppRadius.cardRadius,
      child: Column(
        children: [
          _buildToggleRow(
            label: 'Vital signs alerts',
            value: _vitalSigns,
            onChanged: (v) {
              setState(() => _vitalSigns = v);
              _setPref(ProfilePrefsKeys.notifyVitalSigns, v);
              showToast(
                context: context,
                builder: (ctx, overlay) => SurfaceCard(
                  child: Basic(
                    title: Text(
                        'Vital signs alerts ${v ? "enabled" : "disabled"}'),
                    leading:
                        const Icon(LucideIcons.bell, size: 18),
                  ),
                ),
                location: ToastLocation.bottomRight,
              );
            },
          ),
          const SizedBox(height: AppSpacing.lg),
          _buildToggleRow(
            label: 'Lab results',
            value: _labResults,
            onChanged: (v) {
              setState(() => _labResults = v);
              _setPref(ProfilePrefsKeys.notifyLabResults, v);
              showToast(
                context: context,
                builder: (ctx, overlay) => SurfaceCard(
                  child: Basic(
                    title: Text(
                        'Lab results alerts ${v ? "enabled" : "disabled"}'),
                    leading:
                        const Icon(LucideIcons.bell, size: 18),
                  ),
                ),
                location: ToastLocation.bottomRight,
              );
            },
          ),
          const SizedBox(height: AppSpacing.lg),
          _buildToggleRow(
            label: 'Daily summary emails',
            value: _dailySummaryEmails,
            onChanged: (v) {
              setState(() => _dailySummaryEmails = v);
              _setPref(ProfilePrefsKeys.notifyDailyEmails, v);
              showToast(
                context: context,
                builder: (ctx, overlay) => SurfaceCard(
                  child: Basic(
                    title: Text(
                        'Daily summary emails ${v ? "enabled" : "disabled"}'),
                    leading: const Icon(LucideIcons.mail, size: 18),
                  ),
                ),
                location: ToastLocation.bottomRight,
              );
            },
          ),
        ],
      ),
    );
  }

  Widget _buildToggleRow({
    required String label,
    required bool value,
    required ValueChanged<bool> onChanged,
  }) {
    final colors = Theme.of(context).colorScheme;
    return Row(
      children: [
        Expanded(
          child: Text(
            label,
            style: TextStyle(
              fontSize: 14,
              fontWeight: FontWeight.w500,
              color: colors.foreground,
            ),
          ),
        ),
        Switch(
          value: value,
          onChanged: onChanged,
        ),
      ],
    );
  }
}
