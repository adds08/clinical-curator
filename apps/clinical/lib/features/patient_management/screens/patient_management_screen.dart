import 'package:cc_core/router/route_names.dart';
import 'package:fhir/r4.dart' as fhir;
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:shadcn_flutter/shadcn_flutter.dart';

import 'package:cc_core/constants/app_spacing.dart';
import 'package:cc_core/constants/app_radius.dart';
import '../../../domain/providers/patient_data_provider.dart';
import 'package:cc_data/providers/practitioner_data_provider.dart';

class PatientManagementScreen extends ConsumerStatefulWidget {
  const PatientManagementScreen({super.key});

  @override
  ConsumerState<PatientManagementScreen> createState() => _PatientManagementScreenState();
}

class _PatientManagementScreenState extends ConsumerState<PatientManagementScreen> {
  String _searchQuery = '';
  String _sortBy = 'latest';
  bool _gridView = false;
  final _searchController = TextEditingController();

  @override
  void dispose() {
    _searchController.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final colors = Theme.of(context).colorScheme;
    final patients = ref.watch(allPatientsProvider);

    // Build display data from FHIR Patient resources
    var displayPatients = patients.map((p) {
      final fhirId = p.fhirId?.toString() ?? '';
      final patientRef = 'Patient/$fhirId';
      final name = _extractName(p);
      final initials = name.split(' ').where((w) => w.isNotEmpty).take(2).map((w) => w[0].toUpperCase()).join();
      final gender = p.gender?.toString() ?? '';
      final birthDate = p.birthDate?.toString() ?? '';
      final pid = _extractPid(p);

      // Get latest vitals from providers
      final hr = ref.watch(latestHeartRateProvider(patientRef));
      final bp = ref.watch(latestBloodPressureProvider(patientRef));

      return _PatientData(fhirId: fhirId, name: name, initials: initials, pid: pid, gender: gender, birthDate: birthDate, hr: hr, bp: bp);
    }).toList();

    // Search filter
    if (_searchQuery.isNotEmpty) {
      final q = _searchQuery.toLowerCase();
      displayPatients = displayPatients.where((p) => p.name.toLowerCase().contains(q) || p.pid.toLowerCase().contains(q)).toList();
    }

    // Sort
    switch (_sortBy) {
      case 'name_asc':
        displayPatients.sort((a, b) => a.name.compareTo(b.name));
        break;
      case 'name_desc':
        displayPatients.sort((a, b) => b.name.compareTo(a.name));
        break;
      default:
        break;
    }

    return Scaffold(
      backgroundColor: colors.background,
      child: SafeArea(
        child: Container(
          padding: const EdgeInsets.fromLTRB(AppSpacing.xl, AppSpacing.xl, AppSpacing.xl, 0),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              _buildHeader(context, displayPatients.length),
              const SizedBox(height: AppSpacing.xl),
              Row(
                children: [
                  Expanded(child: _buildSearchBar()),
                  const SizedBox(width: AppSpacing.sm),
                  _buildSortRow(),
                  const SizedBox(width: AppSpacing.sm),
                  _buildViewToggle(),
                ],
              ),
              const SizedBox(height: AppSpacing.xl),
              Expanded(
                child: LayoutBuilder(
                  builder: (context, constraints) {
                    if (displayPatients.isEmpty) {
                      return SingleChildScrollView(
                        child: _buildEmptyState(),
                      );
                    }
                    if (_gridView) {
                      return SingleChildScrollView(
                        padding: const EdgeInsets.only(bottom: AppSpacing.xxl),
                        child: _buildPatientGrid(
                          context,
                          displayPatients,
                          constraints.maxWidth,
                        ),
                      );
                    }
                    final wide = constraints.maxWidth >= 900;
                    return SingleChildScrollView(
                      padding: const EdgeInsets.only(bottom: AppSpacing.xxl),
                      child: wide
                          ? _buildPatientTable(context, displayPatients)
                          : Column(
                              children: displayPatients
                                  .map(
                                    (p) => Padding(
                                      padding: const EdgeInsets.only(
                                          bottom: AppSpacing.md),
                                      child: _buildPatientCard(context, p),
                                    ),
                                  )
                                  .toList(),
                            ),
                    );
                  },
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }

  Widget _buildHeader(BuildContext context, int patientCount) {
    final colors = Theme.of(context).colorScheme;
    return Row(
      mainAxisAlignment: MainAxisAlignment.spaceBetween,
      children: [
        Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              'Patient Directory',
              style: TextStyle(fontSize: 22, fontWeight: FontWeight.w800, color: colors.foreground, letterSpacing: -0.5),
            ),
            const SizedBox(height: AppSpacing.xs),
            Text(
              'Manage clinical intakes, assigned patient records, and real-time medical updates.',
              style: TextStyle(fontSize: 12, color: colors.mutedForeground, height: 1.4),
            ),
            const SizedBox(height: AppSpacing.sm),
            PrimaryBadge(
              child: Text('$patientCount Patients', style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w700)),
            ),
          ],
        ),
        PrimaryButton(
          onPressed: () => context.push(RouteNames.addPatient),
          child: const Row(
            mainAxisSize: MainAxisSize.min,
            children: [
              Icon(LucideIcons.userPlus, size: 18),
              SizedBox(width: AppSpacing.sm),
              Text('New Intake', style: TextStyle(fontSize: 14, fontWeight: FontWeight.w700)),
            ],
          ),
        ),
      ],
    );
  }

  Widget _buildSearchBar() {
    final colors = Theme.of(context).colorScheme;
    return TextField(
      controller: _searchController,
      placeholder: const Text('Search by name or ID...'),
      filled: true,
      borderRadius: AppRadius.cardRadius,
      features: [InputFeature.leading(Icon(LucideIcons.search, color: colors.mutedForeground, size: 20))],
      onChanged: (value) => setState(() => _searchQuery = value),
    );
  }

  String get _sortLabel {
    switch (_sortBy) {
      case 'name_asc':
        return 'Name A-Z';
      case 'name_desc':
        return 'Name Z-A';
      default:
        return 'Latest';
    }
  }

  static const _sortCycle = ['latest', 'name_asc', 'name_desc'];

  // Shared type scale for every directory layout (table, grid, mobile list).
  static const double _nameFont = 14;
  static const double _metaFont = 11.5;
  static const double _buttonFont = 13;

  Widget _buildSortRow() {
    return OutlineButton(
      density: ButtonDensity.normal,
      onPressed: () {
        final i = _sortCycle.indexOf(_sortBy);
        setState(() => _sortBy = _sortCycle[(i + 1) % _sortCycle.length]);
      },
      leading: const Icon(LucideIcons.arrowUpDown, size: 14),
      child: Text(_sortLabel,
          style: const TextStyle(fontSize: 12.5, fontWeight: FontWeight.w600)),
    );
  }

  Widget _buildViewToggle() {
    final colors = Theme.of(context).colorScheme;
    return Card(
      padding: const EdgeInsets.all(3),
      filled: true,
      fillColor: colors.card,
      borderRadius: BorderRadius.circular(AppRadius.md),
      borderColor: colors.border,
      borderWidth: 1,
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          _gridView
              ? IconButton.ghost(
                  icon: const Icon(LucideIcons.list, size: 16),
                  density: ButtonDensity.icon,
                  onPressed: () => setState(() => _gridView = false),
                )
              : IconButton.primary(
                  icon: const Icon(LucideIcons.list, size: 16),
                  density: ButtonDensity.icon,
                  onPressed: () => setState(() => _gridView = false),
                ),
          _gridView
              ? IconButton.primary(
                  icon: const Icon(LucideIcons.layoutGrid, size: 16),
                  density: ButtonDensity.icon,
                  onPressed: () => setState(() => _gridView = true),
                )
              : IconButton.ghost(
                  icon: const Icon(LucideIcons.layoutGrid, size: 16),
                  density: ButtonDensity.icon,
                  onPressed: () => setState(() => _gridView = true),
                ),
        ],
      ),
    );
  }

  Widget _buildEmptyState() {
    final colors = Theme.of(context).colorScheme;
    return Card(
      padding: const EdgeInsets.all(AppSpacing.xxl),
      fillColor: colors.card,
      borderRadius: AppRadius.cardRadius,
      child: Center(
        child: Column(
          children: [
            Icon(LucideIcons.searchX, size: 40, color: colors.mutedForeground.withValues(alpha: 0.5)),
            const SizedBox(height: AppSpacing.md),
            Text(
              'No patients found',
              style: TextStyle(fontSize: 14, fontWeight: FontWeight.w600, color: colors.mutedForeground),
            ),
            const SizedBox(height: AppSpacing.sm),
            Text('Add a new intake to get started', style: TextStyle(fontSize: 12, color: colors.mutedForeground)),
          ],
        ),
      ),
    );
  }

  // ── Grid view (web + mobile) ───────────────────────────────────────────
  Widget _buildPatientGrid(
    BuildContext context,
    List<_PatientData> patients,
    double width,
  ) {
    final columns = width >= 1280
        ? 4
        : width >= 980
            ? 3
            : width >= 600
                ? 2
                : 1;

    return GridView.builder(
      shrinkWrap: true,
      physics: const NeverScrollableScrollPhysics(),
      itemCount: patients.length,
      gridDelegate: SliverGridDelegateWithFixedCrossAxisCount(
        crossAxisCount: columns,
        mainAxisSpacing: AppSpacing.md,
        crossAxisSpacing: AppSpacing.md,
        mainAxisExtent: 196,
      ),
      itemBuilder: (context, i) => _buildPatientGridCard(context, patients[i]),
    );
  }

  Widget _buildPatientGridCard(BuildContext context, _PatientData patient) {
    final colors = Theme.of(context).colorScheme;

    return GestureDetector(
      onTap: () => context.push('/patient-detail/${patient.fhirId}'),
      child: Card(
        padding: const EdgeInsets.all(AppSpacing.md),
        filled: true,
        fillColor: colors.card,
        borderRadius: BorderRadius.circular(AppRadius.lg),
        borderColor: colors.border,
        borderWidth: 1,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                Avatar(
                  initials: patient.initials,
                  size: 40,
                  backgroundColor: colors.primary.withValues(alpha: 0.1),
                ),
                const SizedBox(width: AppSpacing.sm),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        patient.name,
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: TextStyle(
                          fontSize: _nameFont,
                          fontWeight: FontWeight.w700,
                          color: colors.foreground,
                        ),
                      ),
                      const SizedBox(height: 2),
                      Text(
                        patient.gender.isEmpty
                            ? patient.pid
                            : '${patient.pid} · ${patient.gender[0].toUpperCase()}${patient.gender.substring(1)}',
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: TextStyle(
                          fontSize: _metaFont,
                          color: colors.mutedForeground,
                        ),
                      ),
                    ],
                  ),
                ),
              ],
            ),
            const SizedBox(height: AppSpacing.sm),
            _buildVitalsBadges(patient),
            const Spacer(),
            Row(
              children: [
                Expanded(
                  child: SizedBox(
                    height: 38,
                    child: OutlineButton(
                      density: ButtonDensity.normal,
                      onPressed: () =>
                          context.push('/patient-detail/${patient.fhirId}'),
                      child: _buttonContent(LucideIcons.fileText, 'Summary'),
                    ),
                  ),
                ),
                const SizedBox(width: AppSpacing.sm),
                Expanded(
                  child: SizedBox(
                    height: 38,
                    child: PrimaryButton(
                      density: ButtonDensity.normal,
                      onPressed: () =>
                          context.push('/patient-detail/${patient.fhirId}'),
                      child:
                          _buttonContent(LucideIcons.briefcaseMedical, 'Checkup'),
                    ),
                  ),
                ),
              ],
            ),
          ],
        ),
      ),
    );
  }

  Widget _buttonContent(IconData icon, String label) {
    return Row(
      mainAxisSize: MainAxisSize.min,
      mainAxisAlignment: MainAxisAlignment.center,
      crossAxisAlignment: CrossAxisAlignment.center,
      children: [
        Icon(icon, size: 16),
        const SizedBox(width: 8),
        Text(
          label,
          style: const TextStyle(
            fontSize: _buttonFont,
            fontWeight: FontWeight.w600,
            height: 1.1,
          ),
        ),
      ],
    );
  }

  // ── Desktop: one table-like card, compact rows (web-friendly) ──────────
  Widget _buildPatientTable(BuildContext context, List<_PatientData> patients) {
    final colors = Theme.of(context).colorScheme;

    return Card(
      padding: EdgeInsets.zero,
      filled: true,
      fillColor: colors.card,
      borderRadius: BorderRadius.circular(AppRadius.lg),
      borderColor: colors.border,
      borderWidth: 1,
      clipBehavior: Clip.antiAlias,
      child: Column(
        children: [
          Container(
            padding: const EdgeInsets.symmetric(
                horizontal: AppSpacing.lg, vertical: AppSpacing.md),
            color: colors.muted.withValues(alpha: 0.55),
            child: Row(
              children: [
                const Expanded(flex: 4, child: _TableHeading('Patient')),
                const Expanded(flex: 2, child: _TableHeading('ID / Sex')),
                const Expanded(flex: 3, child: _TableHeading('Latest vitals')),
                SizedBox(
                  width: 290,
                  child: _TableHeading('Actions', alignRight: true),
                ),
              ],
            ),
          ),
          for (var i = 0; i < patients.length; i++) ...[
            _buildPatientRow(context, patients[i]),
            if (i != patients.length - 1)
              Divider(height: 1, color: colors.border.withValues(alpha: 0.6)),
          ],
        ],
      ),
    );
  }

  Widget _buildPatientRow(BuildContext context, _PatientData patient) {
    final colors = Theme.of(context).colorScheme;
    return GestureDetector(
      behavior: HitTestBehavior.opaque,
      onTap: () => context.push('/patient-detail/${patient.fhirId}'),
      child: Padding(
        padding: const EdgeInsets.symmetric(
            horizontal: AppSpacing.lg, vertical: AppSpacing.md),
        child: Row(
          children: [
            Expanded(
              flex: 4,
              child: Row(
                children: [
                  Avatar(
                    initials: patient.initials,
                    size: 38,
                    backgroundColor: colors.primary.withValues(alpha: 0.1),
                  ),
                  const SizedBox(width: AppSpacing.sm),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(patient.name,
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: TextStyle(
                                fontSize: _nameFont,
                                fontWeight: FontWeight.w700,
                                color: colors.foreground)),
                        const SizedBox(height: 2),
                        Text(
                          patient.gender.isEmpty
                              ? patient.pid
                              : '${patient.pid}  ·  ${patient.gender[0].toUpperCase()}${patient.gender.substring(1)}',
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: TextStyle(
                              fontSize: _metaFont, color: colors.mutedForeground),
                        ),
                      ],
                    ),
                  ),
                ],
              ),
            ),
            Expanded(
              flex: 2,
              child: Text(patient.birthDate.isEmpty ? '—' : patient.birthDate,
                  style: TextStyle(
                      fontSize: _metaFont, color: colors.mutedForeground)),
            ),
            Expanded(
              flex: 3,
              child: _buildVitalsBadges(patient),
            ),
            SizedBox(
              width: 290,
              child: Row(
                mainAxisAlignment: MainAxisAlignment.end,
                children: [
                  SizedBox(
                    width: 128,
                    height: 40,
                    child: OutlineButton(
                      density: ButtonDensity.normal,
                      onPressed: () =>
                          context.push('/patient-detail/${patient.fhirId}'),
                      child: _buttonContent(LucideIcons.fileText, 'Summary'),
                    ),
                  ),
                  const SizedBox(width: AppSpacing.sm),
                  SizedBox(
                    width: 128,
                    height: 40,
                    child: PrimaryButton(
                      density: ButtonDensity.normal,
                      onPressed: () =>
                          context.push('/patient-detail/${patient.fhirId}'),
                      child: _buttonContent(LucideIcons.briefcaseMedical, 'Checkup'),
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

  // ── Mobile: compact card list ──────────────────────────────────────────
  Widget _buildPatientCard(BuildContext context, _PatientData patient) {
    final colors = Theme.of(context).colorScheme;

    return GestureDetector(
      onTap: () => context.push('/patient-detail/${patient.fhirId}'),
      child: Card(
        padding: const EdgeInsets.all(AppSpacing.md),
        filled: true,
        fillColor: colors.card,
        borderRadius: BorderRadius.circular(AppRadius.lg),
        borderColor: colors.border,
        borderWidth: 1,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                Avatar(
                  initials: patient.initials,
                  size: 38,
                  backgroundColor: colors.primary.withValues(alpha: 0.1),
                ),
                const SizedBox(width: AppSpacing.sm),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(patient.name,
                          style: TextStyle(
                              fontSize: _nameFont,
                              fontWeight: FontWeight.w700,
                              color: colors.foreground)),
                      const SizedBox(height: 2),
                      Text(
                        patient.gender.isEmpty
                            ? patient.pid
                            : '${patient.pid}  ·  ${patient.gender[0].toUpperCase()}${patient.gender.substring(1)}',
                        style: TextStyle(
                            fontSize: _metaFont, color: colors.mutedForeground),
                      ),
                    ],
                  ),
                ),
              ],
            ),
            if (patient.hr != '--' || patient.bp != '--/--') ...[
              const SizedBox(height: AppSpacing.sm),
              _buildVitalsBadges(patient),
            ],
            const SizedBox(height: AppSpacing.sm),
            Row(
              children: [
                Expanded(
                  child: SizedBox(
                    height: 42,
                    child: OutlineButton(
                      density: ButtonDensity.normal,
                      onPressed: () =>
                          context.push('/patient-detail/${patient.fhirId}'),
                      child: _buttonContent(LucideIcons.fileText, 'Summary'),
                    ),
                  ),
                ),
                const SizedBox(width: AppSpacing.sm),
                Expanded(
                  child: SizedBox(
                    height: 42,
                    child: PrimaryButton(
                      density: ButtonDensity.normal,
                      onPressed: () =>
                          context.push('/patient-detail/${patient.fhirId}'),
                      child:
                          _buttonContent(LucideIcons.briefcaseMedical, 'Checkup'),
                    ),
                  ),
                ),
              ],
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildVitalsBadges(_PatientData patient) {
    final colors = Theme.of(context).colorScheme;
    final hr = int.tryParse(patient.hr);
    final abnormal = hr != null && (hr > 100 || hr < 50);

    return Wrap(
      spacing: 6,
      runSpacing: 6,
      children: [
        if (patient.hr != '--')
          abnormal
              ? DestructiveBadge(child: Text('HR ${patient.hr}'))
              : SecondaryBadge(child: Text('HR ${patient.hr}')),
        if (patient.bp != '--/--')
          OutlineBadge(
            child: Text(
              'BP ${patient.bp}',
              style: TextStyle(
                  color: colors.foreground,
                  fontSize: 11,
                  fontWeight: FontWeight.w700),
            ),
          ),
        if (patient.hr == '--' && patient.bp == '--/--')
          Text('No vitals recorded',
              style: TextStyle(fontSize: 11, color: colors.mutedForeground)),
      ],
    );
  }
  String _extractName(fhir.Patient p) {
    if (p.name != null && p.name!.isNotEmpty) {
      final n = p.name!.first;
      if (n.text != null) return n.text!;
      final given = n.given?.join(' ') ?? '';
      final family = n.family ?? '';
      return '$given $family'.trim();
    }
    return 'Unknown';
  }

  String _extractPid(fhir.Patient p) {
    if (p.identifier != null) {
      for (final id in p.identifier!) {
        if (id.system?.toString() == 'urn:clinical-curator:patient-id') {
          return id.value ?? 'No ID';
        }
      }
    }
    return p.fhirId?.toString() ?? 'No ID';
  }
}

class _TableHeading extends StatelessWidget {
  final String label;
  final bool alignRight;
  const _TableHeading(this.label, {this.alignRight = false});

  @override
  Widget build(BuildContext context) {
    return Text(
      label.toUpperCase(),
      textAlign: alignRight ? TextAlign.right : TextAlign.left,
      style: TextStyle(
        fontSize: 10,
        fontWeight: FontWeight.w700,
        letterSpacing: 0.7,
        color: Theme.of(context).colorScheme.mutedForeground,
      ),
    );
  }
}
class _PatientData {
  final String fhirId;
  final String name;
  final String initials;
  final String pid;
  final String gender;
  final String birthDate;
  final String hr;
  final String bp;

  const _PatientData({
    required this.fhirId,
    required this.name,
    required this.initials,
    required this.pid,
    required this.gender,
    required this.birthDate,
    required this.hr,
    required this.bp,
  });
}
