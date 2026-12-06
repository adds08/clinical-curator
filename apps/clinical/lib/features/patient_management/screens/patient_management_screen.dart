import 'package:cc_core/router/route_names.dart';
import 'package:fhir/r4.dart' as fhir;
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:shadcn_flutter/shadcn_flutter.dart' hide SortDirection;
import 'package:ultimate_grid/ultimate_grid.dart';
import 'package:cc_core/widgets/motion/pressable.dart';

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
              LayoutBuilder(
                builder: (context, constraints) {
                  if (constraints.maxWidth < 560) {
                    return Column(
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      children: [
                        _buildSearchBar(),
                        const SizedBox(height: AppSpacing.sm),
                        Row(
                          children: [
                            _buildSortRow(),
                            const Spacer(),
                            _buildViewToggle(),
                          ],
                        ),
                      ],
                    );
                  }
                  return Row(
                    children: [
                      Expanded(child: _buildSearchBar()),
                      const SizedBox(width: AppSpacing.sm),
                      _buildSortRow(),
                      const SizedBox(width: AppSpacing.sm),
                      _buildViewToggle(),
                    ],
                  );
                },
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
                    final wide = constraints.maxWidth >= 980;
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
        Expanded(
          child: Column(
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
        ),
        const SizedBox(width: AppSpacing.sm),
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
      borderRadius: BorderRadius.circular(AppRadius.sm),
      features: [
        InputFeature.leading(
          Icon(LucideIcons.search, color: colors.mutedForeground, size: 18),
        ),
        if (_searchQuery.isNotEmpty)
          InputFeature.trailing(
            IconButton.ghost(
              icon: const Icon(LucideIcons.x, size: 16),
              density: ButtonDensity.icon,
              onPressed: () {
                _searchController.clear();
                setState(() => _searchQuery = '');
              },
            ),
          ),
      ],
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
    return SizedBox(
      height: 40,
      child: OutlineButton(
        density: ButtonDensity.normal,
        onPressed: () {
          final i = _sortCycle.indexOf(_sortBy);
          setState(() => _sortBy = _sortCycle[(i + 1) % _sortCycle.length]);
        },
        leading: const Icon(LucideIcons.arrowUpDown, size: 14),
        child: Text(_sortLabel,
            style: const TextStyle(
                fontSize: 12.5, fontWeight: FontWeight.w600)),
      ),
    );
  }

  Widget _buildViewToggle() {
    final colors = Theme.of(context).colorScheme;
    return SizedBox(
      height: 40,
      child: Card(
      padding: const EdgeInsets.all(3),
      filled: true,
      fillColor: colors.card,
      borderRadius: BorderRadius.circular(AppRadius.sm),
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
      ),
    );
  }

  Widget _buildEmptyState() {
    final colors = Theme.of(context).colorScheme;
    final hasQuery = _searchQuery.trim().isNotEmpty;
    return Card(
      padding: const EdgeInsets.all(AppSpacing.xxl),
      fillColor: colors.card,
      borderRadius: BorderRadius.circular(AppRadius.sm),
      child: Center(
        child: Column(
          children: [
            Icon(
              hasQuery ? LucideIcons.searchX : LucideIcons.users,
              size: 38,
              color: colors.mutedForeground.withValues(alpha: 0.55),
            ),
            const SizedBox(height: AppSpacing.md),
            Text(
              hasQuery
                  ? 'No patients match “${_searchQuery.trim()}”'
                  : 'No patients yet',
              textAlign: TextAlign.center,
              style: TextStyle(
                fontSize: 14,
                fontWeight: FontWeight.w600,
                color: colors.foreground,
              ),
            ),
            const SizedBox(height: AppSpacing.sm),
            Text(
              hasQuery
                  ? 'Try a different name, patient ID, or clear the search.'
                  : 'Add a new intake to get started.',
              textAlign: TextAlign.center,
              style: TextStyle(
                fontSize: 12,
                color: colors.mutedForeground,
              ),
            ),
            if (hasQuery) ...[
              const SizedBox(height: AppSpacing.md),
              GhostButton(
                density: ButtonDensity.compact,
                onPressed: () {
                  _searchController.clear();
                  setState(() => _searchQuery = '');
                },
                child: const Text('Clear search'),
              ),
            ],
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

    return Pressable(
      onTap: () => context.push('/patient-detail/${patient.fhirId}'),
      child: Card(
        padding: const EdgeInsets.all(AppSpacing.md),
        filled: true,
        fillColor: colors.card,
        borderRadius: BorderRadius.circular(AppRadius.sm),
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
                    child: SecondaryButton(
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
    return _PatientUltimateGrid(
      patients: patients,
      searchQuery: _searchQuery,
      sortBy: _sortBy,
      onOpen: (patient) =>
          context.push('/patient-detail/${patient.fhirId}'),
    );
  }

  // ── Mobile: compact card list ──────────────────────────────────────────
  Widget _buildPatientCard(BuildContext context, _PatientData patient) {
    final colors = Theme.of(context).colorScheme;

    return Pressable(
      onTap: () => context.push('/patient-detail/${patient.fhirId}'),
      child: Card(
        padding: const EdgeInsets.all(AppSpacing.md),
        filled: true,
        fillColor: colors.card,
        borderRadius: BorderRadius.circular(AppRadius.sm),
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
                    child: SecondaryButton(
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

class _PatientUltimateGrid extends StatefulWidget {
  final List<_PatientData> patients;
  final String searchQuery;
  final String sortBy;
  final ValueChanged<_PatientData> onOpen;

  const _PatientUltimateGrid({
    required this.patients,
    required this.searchQuery,
    required this.sortBy,
    required this.onOpen,
  });

  @override
  State<_PatientUltimateGrid> createState() => _PatientUltimateGridState();
}

class _PatientUltimateGridState extends State<_PatientUltimateGrid> {
  late MapGridDataSource _source;
  late GridController _controller;
  final Map<String, _PatientData> _byId = {};
  String _signature = '';
  double _lastTableWidth = 0;

  void _scheduleWidths(double total) {
    if ((total - _lastTableWidth).abs() < 1) return;
    _lastTableWidth = total;
    final patient = (total * 0.32).clamp(260.0, 520.0);
    final sex = (total * 0.10).clamp(80.0, 140.0);
    final vitals = (total * 0.28).clamp(210.0, 420.0);
    final actions = (total - patient - sex - vitals).clamp(240.0, 420.0);
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (!mounted) return;
      _controller.setColumnWidth('patient', patient);
      _controller.setColumnWidth('sex', sex);
      _controller.setColumnWidth('vitals', vitals);
      _controller.setColumnWidth('actions', actions);
    });
  }

  static const _columnIds = <String>[
    'patient',
    'sex',
    'vitals',
    'actions',
  ];

  @override
  void initState() {
    super.initState();
    _rebuild();
  }

  @override
  void didUpdateWidget(covariant _PatientUltimateGrid oldWidget) {
    super.didUpdateWidget(oldWidget);
    final nextSignature = _dataSignature(widget.patients);
    if (nextSignature != _signature) {
      _controller.dispose();
      _source.dispose();
      _rebuild();
      return;
    }
    if (oldWidget.searchQuery != widget.searchQuery) {
      _controller.setSearchQuery(widget.searchQuery);
    }
    if (oldWidget.sortBy != widget.sortBy) {
      _applySort();
    }
  }

  String _dataSignature(List<_PatientData> patients) {
    return patients
        .map((p) => '${p.fhirId}:${p.name}:${p.hr}:${p.bp}')
        .join('|');
  }

  void _rebuild() {
    _byId
      ..clear()
      ..addEntries(widget.patients.map((p) => MapEntry(p.fhirId, p)));
    _signature = _dataSignature(widget.patients);

    final schema = GridSchema(
      columns: const [
        ColumnSpec(
          id: 'patient',
          header: 'PATIENT',
          defaultWidth: 280,
          minWidth: 220,
          defaultFrozen: FrozenSide.start,
        ),
        ColumnSpec(id: 'sex', header: 'SEX', defaultWidth: 80),
        ColumnSpec(id: 'vitals', header: 'LATEST VITALS', defaultWidth: 220),
        ColumnSpec(
          id: 'actions',
          header: 'ACTIONS',
          defaultWidth: 280,
          sortable: false,
          filterable: false,
        ),
      ],
      rows: [
        for (final p in widget.patients)
          RowSpec(id: p.fhirId, defaultHeight: 56),
      ],
    );

    _source = MapGridDataSource(
      rowIds: [for (final p in widget.patients) p.fhirId],
      colIds: _columnIds,
    );

    for (final p in widget.patients) {
      _source.setValue(p.fhirId, 'patient', TextCell(p.name));
      _source.setValue(
        p.fhirId,
        'sex',
        TextCell(
          p.gender.isEmpty
              ? ''
              : '${p.gender[0].toUpperCase()}${p.gender.substring(1)}',
        ),
      );
      _source.setValue(
        p.fhirId,
        'vitals',
        TextCell(
          '${p.hr == '--' ? '' : 'HR ${p.hr}'}'
          '${p.bp == '--/--' ? '' : ' BP ${p.bp}'}',
        ),
      );
    }

    _controller = GridController(schema: schema, source: _source);
    _controller.setSearchMode(SearchMode.filter);
    _controller.setSearchQuery(widget.searchQuery);
    _applySort();
  }

  void _applySort() {
    switch (widget.sortBy) {
      case 'name_asc':
        _controller.setSortKeys(const [
          SortKey('patient', SortDirection.ascending),
        ]);
      case 'name_desc':
        _controller.setSortKeys(const [
          SortKey('patient', SortDirection.descending),
        ]);
      default:
        _controller.setSortKeys(const []);
    }
  }

  GridTheme _theme(ColorScheme colors) {
    return GridTheme(
      background: colors.card,
      headerBackground: colors.muted.withValues(alpha: 0.55),
      frozenStripBackground: colors.card,
      footerBackground: colors.card,
      rowBanding: Colors.transparent,
      hoverHighlight: colors.primary.withValues(alpha: 0.04),
      selectionFill: colors.primary.withValues(alpha: 0.08),
      selectionStroke: colors.primary,
      focusStroke: colors.primary,
      gridLine: colors.border,
      thickLine: colors.border,
      headerTextStyle: TextStyle(
        fontSize: 10,
        fontWeight: FontWeight.w700,
        letterSpacing: 0.7,
        color: colors.mutedForeground,
      ),
      bodyTextStyle: TextStyle(fontSize: 12.5, color: colors.foreground),
      bodyNumericStyle: TextStyle(
        fontSize: 12.5,
        color: colors.foreground,
        fontFeatures: const [FontFeature.tabularFigures()],
      ),
      mutedTextStyle: TextStyle(fontSize: 11.5, color: colors.mutedForeground),
      cellPadding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
      gridLineWidth: 1,
      thickLineWidth: 1,
      showVerticalGridLines: false,
    );
  }

  Widget _header(BuildContext context, ColId colId) {
    final colors = Theme.of(context).colorScheme;
    final spec = _controller.schema.column(colId);
    final sort = _controller.sortKeys
        .where((key) => key.col == colId)
        .firstOrNull;
    return Row(
      mainAxisAlignment: colId == 'actions'
          ? MainAxisAlignment.end
          : MainAxisAlignment.start,
      children: [
        Flexible(
          child: Text(
            spec?.header ?? colId,
            maxLines: 1,
            overflow: TextOverflow.ellipsis,
            style: TextStyle(
              fontSize: 10,
              fontWeight: FontWeight.w700,
              letterSpacing: 0.7,
              color: colors.mutedForeground,
            ),
          ),
        ),
        if (sort != null) ...[
          const SizedBox(width: 4),
          Icon(
            sort.direction == SortDirection.ascending
                ? LucideIcons.arrowUp
                : LucideIcons.arrowDown,
            size: 11,
            color: colors.mutedForeground,
          ),
        ],
      ],
    );
  }

  Widget _cellWidget(
    BuildContext context,
    RowId rowId,
    ColId colId,
    CellValue value,
  ) {
    final patient = _byId[rowId];
    if (patient == null) return const SizedBox.shrink();
    final colors = Theme.of(context).colorScheme;

    switch (colId) {
      case 'patient':
        return Padding(
          padding: const EdgeInsets.symmetric(horizontal: 12),
          child: Row(
            children: [
              Avatar(
                initials: patient.initials,
                size: 34,
                backgroundColor: colors.primary.withValues(alpha: 0.1),
              ),
              const SizedBox(width: 10),
              Expanded(
                child: Column(
                  mainAxisAlignment: MainAxisAlignment.center,
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      patient.name,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: TextStyle(
                        fontSize: 14,
                        fontWeight: FontWeight.w700,
                        color: colors.foreground,
                      ),
                    ),
                    const SizedBox(height: 2),
                    Text(
                      patient.pid,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: TextStyle(
                        fontSize: 11.5,
                        color: colors.mutedForeground,
                      ),
                    ),
                  ],
                ),
              ),
            ],
          ),
        );
      case 'vitals':
        final hr = int.tryParse(patient.hr);
        final abnormal = hr != null && (hr > 100 || hr < 50);
        return Padding(
          padding: const EdgeInsets.symmetric(horizontal: 10),
          child: Align(
            alignment: Alignment.centerLeft,
            child: Wrap(
              spacing: 6,
              runSpacing: 4,
              children: [
                if (patient.hr != '--')
                  abnormal
                      ? DestructiveBadge(child: Text('HR ${patient.hr}'))
                      : OutlineBadge(child: Text('HR ${patient.hr}')),
                if (patient.bp != '--/--')
                  OutlineBadge(child: Text('BP ${patient.bp}')),
                if (patient.hr == '--' && patient.bp == '--/--')
                  Text(
                    'No vitals',
                    style: TextStyle(
                      fontSize: 11,
                      color: colors.mutedForeground,
                    ),
                  ),
              ],
            ),
          ),
        );
      case 'actions':
        return Padding(
          padding: const EdgeInsets.symmetric(horizontal: 8),
          child: Row(
            mainAxisAlignment: MainAxisAlignment.end,
            children: [
              SizedBox(
                height: 36,
                width: 110,
                child: SecondaryButton(
                  density: ButtonDensity.normal,
                  onPressed: () => widget.onOpen(patient),
                  child: _rowButton(LucideIcons.fileText, 'Summary'),
                ),
              ),
              const SizedBox(width: 6),
              SizedBox(
                height: 36,
                width: 110,
                child: PrimaryButton(
                  density: ButtonDensity.normal,
                  onPressed: () => widget.onOpen(patient),
                  child: _rowButton(LucideIcons.briefcaseMedical, 'Checkup'),
                ),
              ),
            ],
          ),
        );
      default:
        return const SizedBox.shrink();
    }
  }

  Widget _rowButton(IconData icon, String label) {
    return Row(
      mainAxisSize: MainAxisSize.min,
      mainAxisAlignment: MainAxisAlignment.center,
      children: [
        Icon(icon, size: 14),
        const SizedBox(width: 6),
        Text(
          label,
          style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w600),
        ),
      ],
    );
  }

  Future<void> _showFilter({
    required BuildContext context,
    required GridController controller,
    required ColId colId,
    required CellKind kind,
    required String header,
  }) async {
    final query = TextEditingController();
    await showDialog<void>(
      context: context,
      builder: (dialogContext) {
        return Card(
          padding: const EdgeInsets.all(20),
          child: SizedBox(
            width: 320,
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  'Filter $header',
                  style: const TextStyle(
                    fontSize: 15,
                    fontWeight: FontWeight.w700,
                  ),
                ),
                const SizedBox(height: 12),
                TextField(
                  controller: query,
                  autofocus: true,
                  placeholder: const Text('Contains…'),
                ),
                const SizedBox(height: 16),
                Row(
                  mainAxisAlignment: MainAxisAlignment.end,
                  children: [
                    GhostButton(
                      density: ButtonDensity.compact,
                      onPressed: () {
                        controller.setFilter(colId, null);
                        Navigator.of(dialogContext).pop();
                      },
                      child: const Text('Clear'),
                    ),
                    const SizedBox(width: 8),
                    PrimaryButton(
                      density: ButtonDensity.compact,
                      onPressed: () {
                        final value = query.text.trim();
                        controller.setFilter(
                          colId,
                          value.isEmpty ? null : Filters.textContains(value),
                        );
                        Navigator.of(dialogContext).pop();
                      },
                      child: const Text('Apply'),
                    ),
                  ],
                ),
              ],
            ),
          ),
        );
      },
    );
    query.dispose();
  }

  @override
  void dispose() {
    _controller.dispose();
    _source.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final colors = Theme.of(context).colorScheme;
    return SizedBox(
      height: 560,
      child: LayoutBuilder(
        builder: (context, constraints) {
          _scheduleWidths(constraints.maxWidth);
          return Card(
        padding: EdgeInsets.zero,
        filled: true,
        fillColor: colors.card,
        borderRadius: BorderRadius.circular(AppRadius.sm),
        borderColor: colors.border,
        borderWidth: 1,
        clipBehavior: Clip.antiAlias,
        child: UltimateTable(
          controller: _controller,
          theme: _theme(colors),
          widgetColumns: const {'patient', 'vitals', 'actions'},
          cellWidgetBuilder: _cellWidget,
          headerBuilder: _header,
          onHeaderTap: (cellContext, colId) => showUltimateColumnMenu(
            context: cellContext,
            controller: _controller,
            colId: colId,
            filterDialogBuilder: ({
              required context,
              required controller,
              required colId,
              required kind,
              required header,
            }) =>
                _showFilter(
              context: context,
              controller: controller,
              colId: colId,
              kind: kind,
              header: header,
            ),
          ),
          onRowTap: (_, rowId) {
            final patient = _byId[rowId];
            if (patient != null) widget.onOpen(patient);
          },
          footerBuilder: (footerContext) {
            final footerColors = Theme.of(footerContext).colorScheme;
            return Padding(
              padding: const EdgeInsets.symmetric(horizontal: 16),
              child: Row(
                children: [
                  Text(
                    '${widget.patients.length} patients',
                    style: TextStyle(
                      fontSize: 11.5,
                      fontWeight: FontWeight.w600,
                      color: footerColors.mutedForeground,
                    ),
                  ),
                  const Spacer(),
                  Text(
                    'Click a column header to sort, filter, pin or hide',
                    style: TextStyle(
                      fontSize: 11,
                      color: footerColors.mutedForeground,
                    ),
                  ),
                ],
              ),
            );
          },
          footerHeight: 42,
          editable: false,
          resizableHeader: true,
          headerHeight: 44,
          scrollbarGutter: 0,
        ),
          );
        },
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
