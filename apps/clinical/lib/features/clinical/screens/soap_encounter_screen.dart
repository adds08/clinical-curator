import 'dart:convert';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:intl/intl.dart';
import 'package:shadcn_flutter/shadcn_flutter.dart';

import 'package:cc_core/constants/app_colors.dart';
import 'package:cc_core/constants/app_radius.dart';
import 'package:cc_core/constants/app_spacing.dart';
import 'package:cc_core/theme/clinical_colors.dart';
import 'package:cc_data/database/isar_service.dart';
import 'package:cc_fhir_models/collections/encounter_collection.dart';
import 'package:cc_fhir_models/collections/fhir_resource_collection.dart';

import '../widgets/review/consent_marker.dart';
import '../widgets/review/note_line_card.dart';
import '../widgets/review/review_header.dart';
import '../widgets/review/review_status_stepper.dart';
import '../widgets/review/review_summary_strip.dart';
import '../widgets/review/source_evidence_card.dart';
import 'soap_review_mock.dart';

/// SOAP Encounter Workspace — design v3 page B ("Review & sign").
///
/// Mock-first presentation of the Veyra/MediSense review experience:
/// status stepper, review header, summary strip, SOAP section tabs with
/// AI-drafted note lines, dark evidence column and consent marker. The
/// original persistence paths (_saveDraft / _saveVitals / _completeEncounter)
/// are preserved and remain wired to the Objective/Assessment/Plan editors.
class SoapEncounterScreen extends ConsumerStatefulWidget {
  final String encounterId;

  const SoapEncounterScreen({super.key, required this.encounterId});

  @override
  ConsumerState<SoapEncounterScreen> createState() => _SoapEncounterScreenState();
}

class _SoapEncounterScreenState extends ConsumerState<SoapEncounterScreen> {
  // ── S: Subjective ──
  late TextEditingController _ccController;
  late TextEditingController _hpiController;

  // ── O: Objective ──
  late TextEditingController _hrController;
  late TextEditingController _sysController;
  late TextEditingController _diaController;
  late TextEditingController _tempController;
  late TextEditingController _spo2Controller;
  late TextEditingController _rrController;
  late TextEditingController _weightController;
  late TextEditingController _heightController;
  String _selectedSystem = '';
  late TextEditingController _peNotesController;

  // ── A: Assessment ──
  late TextEditingController _diagnosisSearchController;
  List<Map<String, String>> _diagnosisResults = [];
  final List<Map<String, String>> _selectedDiagnoses = [];

  // ── P: Plan ──
  late TextEditingController _medicationController;
  late TextEditingController _labOrderController;
  late TextEditingController _imagingOrderController;
  late TextEditingController _referralController;
  late TextEditingController _followUpController;
  DateTime? _followUpDate;

  bool _saving = false;

  // ── Review & sign (mock-first, design v3 §6B) ──
  late MockSoapReviewDraft _draft;
  int _step = 2; // 0 Ready · 1 Recording · 2 In review · 3 Signed
  bool _signed = false;
  late MockSoapSection _selectedSection;
  late Map<MockSoapSection, List<MockNoteLine>> _lines;
  late Set<MockSoapSection> _reviewedSections;
  late MockSourceExcerpt _activeExcerpt;
  late Map<MockSoapSection, TextEditingController> _sectionEditors;

  static const _physicalSystems = ['CVS', 'Respiratory', 'GI', 'Neuro', 'MSK', 'Skin', 'ENT', 'Eye', 'GU', 'Psych'];

  // Common ICD-10 codes for quick-search (expanded in production)
  static const _icd10Codes = {
    'I10': 'Essential Hypertension',
    'E11.9': 'Type 2 Diabetes without complications',
    'I25.10': 'Atherosclerotic Heart Disease',
    'J45.909': 'Unspecified Asthma',
    'J44.9': 'COPD unspecified',
    'N18.9': 'Chronic Kidney Disease unspecified',
    'E78.5': 'Hyperlipidemia unspecified',
    'M54.5': 'Low Back Pain',
    'J02.9': 'Acute Pharyngitis unspecified',
    'N39.0': 'UTI site not specified',
    'R51': 'Headache',
    'R10.9': 'Abdominal pain unspecified',
    'J06.9': 'Acute URI unspecified',
    'K21.9': 'GERD without esophagitis',
    'E03.9': 'Hypothyroidism unspecified',
    'D64.9': 'Anemia unspecified',
    'F41.9': 'Anxiety disorder unspecified',
    'F32.9': 'MDD single episode unspecified',
    'M17.9': 'Osteoarthritis of knee unspecified',
    'G43.909': 'Migraine unspecified',
  };

  @override
  void initState() {
    super.initState();
    _ccController = TextEditingController();
    _hpiController = TextEditingController();
    _hrController = TextEditingController();
    _sysController = TextEditingController();
    _diaController = TextEditingController();
    _tempController = TextEditingController();
    _spo2Controller = TextEditingController();
    _rrController = TextEditingController();
    _weightController = TextEditingController();
    _heightController = TextEditingController();
    _peNotesController = TextEditingController();
    _diagnosisSearchController = TextEditingController();
    _medicationController = TextEditingController();
    _labOrderController = TextEditingController();
    _imagingOrderController = TextEditingController();
    _referralController = TextEditingController();
    _followUpController = TextEditingController();

    _draft = mockSoapDraftPrimary;
    _selectedSection = MockSoapSection.subjective;
    _lines = {
      for (final entry in _draft.lines.entries)
        entry.key: entry.value
            .map((l) => MockNoteLine(
                  timestamp: l.timestamp,
                  statement: l.statement,
                  sourceQuote: l.sourceQuote,
                  differsFromSource: l.differsFromSource,
                  reviewed: l.reviewed,
                ))
            .toList(),
    };
    _reviewedSections = {..._draft.reviewedSections};
    _activeExcerpt = _draft.transcript.first;
    _sectionEditors = {
      for (final entry in _draft.sectionDrafts.entries)
        entry.key: TextEditingController(text: entry.value),
    };
  }

  @override
  void dispose() {
    _ccController.dispose();
    _hpiController.dispose();
    _hrController.dispose();
    _sysController.dispose();
    _diaController.dispose();
    _tempController.dispose();
    _spo2Controller.dispose();
    _rrController.dispose();
    _weightController.dispose();
    _heightController.dispose();
    _peNotesController.dispose();
    _diagnosisSearchController.dispose();
    _medicationController.dispose();
    _labOrderController.dispose();
    _imagingOrderController.dispose();
    _referralController.dispose();
    _followUpController.dispose();
    for (final controller in _sectionEditors.values) {
      controller.dispose();
    }
    super.dispose();
  }

  EncounterLocal? _getEncounter() {
    final box = DatabaseService.encounters;
    try {
      return box.values.firstWhere((e) => e.fhirId == widget.encounterId);
    } catch (_) {
      return null;
    }
  }

  // ── Review interactions (local state only; wiring comes later) ──

  void _markLineReviewed(MockSoapSection section, MockNoteLine line) {
    setState(() {
      line.reviewed = true;
      if ((_lines[section] ?? const []).every((l) => l.reviewed)) {
        _reviewedSections.add(section);
      }
    });
  }

  void _keepAsWritten(MockNoteLine line) {
    setState(() => line.differsFromSource = false);
  }

  void _viewSource(MockNoteLine line) {
    final quote = line.sourceQuote;
    if (quote == null) return;
    setState(() {
      _activeExcerpt = _draft.transcript.firstWhere(
        (t) => t.text == quote,
        orElse: () => _activeExcerpt,
      );
    });
  }

  void _editStatement(MockSoapSection section) {
    setState(() => _selectedSection = section);
  }

  void _markSectionReviewed(MockSoapSection section) {
    setState(() => _reviewedSections.add(section));
  }

  void _signAndSave() {
    setState(() {
      _signed = true;
      _step = 3;
    });
    showToast(
      context: context,
      builder: (c, o) => SurfaceCard(
        child: Basic(
          leading: const Icon(LucideIcons.circleCheck, size: 18, color: AppColors.success),
          title: Text('Note signed · ${_draft.patientName}'),
          subtitle: const Text('Signed at ${MockClock.savedAt} — confirmation is mocked in this design pass.'),
        ),
      ),
    );
  }

  void _onSaveDraftTap() {
    final encounter = _getEncounter();
    if (encounter == null) {
      showToast(
        context: context,
        builder: (c, o) => SurfaceCard(
          child: Basic(
            leading: const Icon(LucideIcons.circleCheck, size: 18, color: AppColors.success),
            title: Text('Draft saved · ${MockClock.savedAt}'),
            subtitle: const Text('Mock — no encounter record to persist against.'),
          ),
        ),
      );
      return;
    }
    _saveDraft(encounter);
  }

  @override
  Widget build(BuildContext context) {
    final colors = Theme.of(context).colorScheme;
    final encounter = _getEncounter();
    final signEnabled = _reviewedSections.length >= MockSoapSection.values.length;

    return Scaffold(
      headers: [
        AppBar(
          padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
          backgroundColor: colors.background,
          leading: [
            IconButton.ghost(
              icon: const Icon(LucideIcons.arrowLeft, size: 22),
              onPressed: () {
                if (context.canPop()) context.pop();
              },
            ),
            const SizedBox(width: 4),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                mainAxisSize: MainAxisSize.min,
                children: [
                  Text(
                    'Review & sign',
                    style: TextStyle(fontSize: 16, fontWeight: FontWeight.w700, color: colors.foreground),
                  ),
                  Text(
                    encounter == null
                        ? '${_draft.patientMeta} · mock draft'
                        : '${encounter.classCode} · ${encounter.status}',
                    style: TextStyle(fontSize: 12, color: colors.mutedForeground, fontWeight: FontWeight.w500),
                  ),
                ],
              ),
            ),
          ],
        ),
      ],
      child: SingleChildScrollView(
        padding: const EdgeInsets.all(AppSpacing.lg),
        child: Center(
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: AppSpacing.contentMaxWidth),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                ReviewStatusStepper(currentStep: _step),
                const SizedBox(height: AppSpacing.lg),
                ReviewHeader(
                  patientName: encounter?.patientName ?? _draft.patientName,
                  patientMeta: _draft.patientMeta,
                  tagLabel: _draft.tagLabel,
                  draftSavedLabel: _draft.draftSavedAt,
                  signEnabled: signEnabled,
                  signed: _signed,
                  onSaveDraft: _saving ? null : _onSaveDraftTap,
                  onSign: _signAndSave,
                ),
                const SizedBox(height: AppSpacing.lg),
                ReviewSummaryStrip(
                  stats: [
                    ReviewSummaryStat(
                      icon: Icons.fact_check_outlined,
                      value: '${_reviewedSections.length} of 4',
                      label: 'sections reviewed',
                      tone: ReviewStatTone.sage,
                    ),
                    ReviewSummaryStat(
                      icon: Icons.pending_actions,
                      value: '${_draft.needsReviewSections.length}',
                      label: 'needs review',
                      tone: ReviewStatTone.warning,
                    ),
                    ReviewSummaryStat(
                      icon: Icons.help_outline,
                      value: '${_draft.missingInformation.length}',
                      label: 'missing information',
                      tone: ReviewStatTone.neutral,
                    ),
                    ReviewSummaryStat(
                      icon: Icons.compare_arrows,
                      value: '${_draft.verifyAgainstSourceCount}',
                      label: 'verify against source',
                      tone: ReviewStatTone.info,
                    ),
                  ],
                ),
                const SizedBox(height: AppSpacing.lg),
                LayoutBuilder(
                  builder: (context, constraints) {
                    final noteColumn = _buildNoteColumn();
                    final evidenceColumn = _buildEvidenceColumn();
                    if (constraints.maxWidth >= 980) {
                      return Row(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Expanded(child: noteColumn),
                          const SizedBox(width: AppSpacing.lg),
                          SizedBox(width: 380, child: evidenceColumn),
                        ],
                      );
                    }
                    return Column(
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      children: [
                        noteColumn,
                        const SizedBox(height: AppSpacing.lg),
                        evidenceColumn,
                      ],
                    );
                  },
                ),
                const SizedBox(height: AppSpacing.xxl),
                // ── Persistence actions (existing paths, unchanged) ──
                Row(
                  children: [
                    Expanded(
                      child: OutlineButton(
                        onPressed: _saving ? null : () => _saveDraft(_getEncounter()!),
                        child: Text(_saving ? 'Saving...' : 'Save Draft'),
                      ),
                    ),
                    const SizedBox(width: AppSpacing.md),
                    Expanded(
                      child: PrimaryButton(
                        onPressed: _saving || _getEncounter() == null
                            ? null
                            : () => _completeEncounter(_getEncounter()!),
                        child: Text(_saving ? 'Saving...' : 'Complete Encounter'),
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: AppSpacing.xl),
              ],
            ),
          ),
        ),
      ),
    );
  }

  // ── Note column ──

  Widget _buildNoteColumn() {
    return Container(
      decoration: BoxDecoration(
        color: AppColors.card,
        borderRadius: AppRadius.cardRadius,
        border: Border.all(color: AppColors.border),
      ),
      padding: const EdgeInsets.all(AppSpacing.lg),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          _buildSectionTabs(),
          const SizedBox(height: AppSpacing.lg),
          ...(_lines[_selectedSection] ?? const <MockNoteLine>[]).map(
            (line) => Padding(
              padding: const EdgeInsets.only(bottom: AppSpacing.sm),
              child: NoteLineCard(
                line: line,
                onViewSource: () => _viewSource(line),
                onEditStatement: () => _editStatement(_selectedSection),
                onKeepAsWritten: () => _keepAsWritten(line),
                onMarkReviewed: () => _markLineReviewed(_selectedSection, line),
              ),
            ),
          ),
          const SizedBox(height: AppSpacing.sm),
          _buildSectionReviewedRow(),
          const SizedBox(height: AppSpacing.lg),
          TextField(
            controller: _sectionEditors[_selectedSection],
            placeholder: const Text('AI draft — edit before signing...'),
            maxLines: 4,
          ),
          const SizedBox(height: AppSpacing.lg),
          ..._buildSectionExtras(_selectedSection),
        ],
      ),
    );
  }

  Widget _buildSectionTabs() {
    return SingleChildScrollView(
      scrollDirection: Axis.horizontal,
      child: Row(
        children: [
          for (final section in MockSoapSection.values) ...[
            GestureDetector(
              onTap: () => setState(() => _selectedSection = section),
              child: Container(
                padding: const EdgeInsets.symmetric(horizontal: AppSpacing.md, vertical: AppSpacing.sm),
                decoration: BoxDecoration(
                  color: _selectedSection == section ? AppColors.primary : AppColors.card,
                  borderRadius: AppRadius.chipRadius,
                  border: Border.all(
                    color: _selectedSection == section ? AppColors.primary : AppColors.border,
                  ),
                ),
                child: Row(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    if (_reviewedSections.contains(section)) ...[
                      Icon(
                        Icons.check,
                        size: 13,
                        color: _selectedSection == section ? AppColors.onPrimary : AppColors.success,
                      ),
                      const SizedBox(width: 4),
                    ],
                    Text(
                      section.tabLabel,
                      style: TextStyle(
                        fontSize: 12,
                        fontWeight: FontWeight.w600,
                        color: _selectedSection == section ? AppColors.onPrimary : AppColors.inkSecondary,
                      ),
                    ),
                  ],
                ),
              ),
            ),
            const SizedBox(width: AppSpacing.sm),
          ],
        ],
      ),
    );
  }

  Widget _buildSectionReviewedRow() {
    final reviewed = _reviewedSections.contains(_selectedSection);
    return Row(
      children: [
        GestureDetector(
          onTap: reviewed ? null : () => _markSectionReviewed(_selectedSection),
          child: Container(
            padding: const EdgeInsets.symmetric(horizontal: AppSpacing.md, vertical: AppSpacing.sm),
            decoration: BoxDecoration(
              color: reviewed ? AppColors.successContainer : AppColors.mutedSurface,
              borderRadius: AppRadius.chipRadius,
            ),
            child: Row(
              mainAxisSize: MainAxisSize.min,
              children: [
                Icon(
                  reviewed ? Icons.check_circle : Icons.check_circle_outline,
                  size: 14,
                  color: reviewed ? AppColors.success : AppColors.inkSecondary,
                ),
                const SizedBox(width: AppSpacing.xs),
                Text(
                  reviewed ? '${_selectedSection.shortLabel} reviewed' : 'Mark ${_selectedSection.shortLabel.toLowerCase()} reviewed',
                  style: TextStyle(
                    fontSize: 12,
                    fontWeight: FontWeight.w600,
                    color: reviewed ? AppColors.success : AppColors.inkSecondary,
                  ),
                ),
              ],
            ),
          ),
        ),
        const SizedBox(width: AppSpacing.sm),
        if (!_signed && _reviewedSections.length < MockSoapSection.values.length)
          Text(
            'Sign unlocks when all 4 sections are reviewed',
            style: TextStyle(fontSize: 11, color: AppColors.inkMuted),
          ),
      ],
    );
  }

  /// Existing editors kept per section so the persistence paths stay live.
  List<Widget> _buildSectionExtras(MockSoapSection section) {
    switch (section) {
      case MockSoapSection.subjective:
        return [
          TextField(controller: _ccController, placeholder: const Text('Chief Complaint — What brings the patient today?')),
          const SizedBox(height: AppSpacing.md),
          TextField(
            controller: _hpiController,
            placeholder: const Text('History of Present Illness — Onset, course, severity...'),
            maxLines: 4,
          ),
        ];
      case MockSoapSection.objective:
        return _buildObjectiveExtras();
      case MockSoapSection.assessment:
        return _buildAssessmentExtras();
      case MockSoapSection.plan:
        return _buildPlanExtras();
    }
  }

  // ── Objective section helper (vitals-writing code paths preserved) ──

  List<Widget> _buildObjectiveExtras() {
    final colors = Theme.of(context).colorScheme;
    return [
      Text(
        'Vitals',
        style: TextStyle(fontSize: 14, fontWeight: FontWeight.w600, color: colors.foreground),
      ),
      const SizedBox(height: AppSpacing.sm),
      Row(
        children: [
          Expanded(child: _buildVitalField('BP Systolic', 'mmHg', _sysController, LucideIcons.activity)),
          const SizedBox(width: AppSpacing.sm),
          Expanded(child: _buildVitalField('BP Diastolic', 'mmHg', _diaController, LucideIcons.activity)),
        ],
      ),
      const SizedBox(height: AppSpacing.sm),
      Row(
        children: [
          Expanded(child: _buildVitalField('Heart Rate', 'bpm', _hrController, LucideIcons.heart)),
          const SizedBox(width: AppSpacing.sm),
          Expanded(child: _buildVitalField('SpO₂', '%', _spo2Controller, LucideIcons.wind)),
          const SizedBox(width: AppSpacing.sm),
          Expanded(child: _buildVitalField('Temp', '°C', _tempController, LucideIcons.thermometer)),
        ],
      ),
      const SizedBox(height: AppSpacing.sm),
      Row(
        children: [
          Expanded(child: _buildVitalField('Resp Rate', '/min', _rrController, LucideIcons.waves)),
          const SizedBox(width: AppSpacing.sm),
          Expanded(child: _buildVitalField('Weight', 'kg', _weightController, LucideIcons.scale)),
          const SizedBox(width: AppSpacing.sm),
          Expanded(child: _buildVitalField('Height', 'cm', _heightController, LucideIcons.ruler)),
        ],
      ),
      const SizedBox(height: AppSpacing.lg),
      Text(
        'Physical Exam',
        style: TextStyle(fontSize: 14, fontWeight: FontWeight.w600, color: colors.foreground),
      ),
      const SizedBox(height: AppSpacing.sm),
      Wrap(
        spacing: AppSpacing.sm,
        runSpacing: AppSpacing.sm,
        children: _physicalSystems.map((system) {
          final selected = _selectedSystem == system;
          return GestureDetector(
            onTap: () {
              setState(() {
                _selectedSystem = _selectedSystem == system ? '' : system;
                if (_selectedSystem.isNotEmpty) {
                  _peNotesController.text = '$_selectedSystem: ';
                }
              });
            },
            child: Container(
              padding: const EdgeInsets.symmetric(horizontal: AppSpacing.md, vertical: AppSpacing.sm),
              decoration: BoxDecoration(color: selected ? colors.primary : colors.surfaceLow, borderRadius: AppRadius.chipRadius),
              child: Text(
                system,
                style: TextStyle(
                  fontSize: 12,
                  fontWeight: FontWeight.w600,
                  color: selected ? colors.primaryForeground : colors.foreground,
                ),
              ),
            ),
          );
        }).toList(),
      ),
      if (_selectedSystem.isNotEmpty) ...[
        const SizedBox(height: AppSpacing.sm),
        TextField(controller: _peNotesController, placeholder: const Text('Exam findings...'), maxLines: 3),
      ],
    ];
  }

  List<Widget> _buildAssessmentExtras() {
    final colors = Theme.of(context).colorScheme;
    return [
      TextField(
        controller: _diagnosisSearchController,
        placeholder: const Text('Search diagnosis (ICD-10 code or name)...'),
        onChanged: _searchDiagnoses,
      ),
      const SizedBox(height: AppSpacing.sm),
      if (_diagnosisResults.isNotEmpty) ...[
        Container(
          constraints: const BoxConstraints(maxHeight: 200),
          decoration: BoxDecoration(
            color: colors.card,
            borderRadius: BorderRadius.circular(8),
            border: Border.all(color: colors.border),
          ),
          child: ListView.separated(
            shrinkWrap: true,
            itemCount: _diagnosisResults.length,
            separatorBuilder: (_, _) => Divider(height: 1, color: colors.border.withValues(alpha: 0.3)),
            itemBuilder: (context, index) {
              final d = _diagnosisResults[index];
              return GestureDetector(
                onTap: () {
                  setState(() {
                    if (!_selectedDiagnoses.any((s) => s['code'] == d['code'])) {
                      _selectedDiagnoses.add(d);
                    }
                    _diagnosisResults = [];
                    _diagnosisSearchController.clear();
                  });
                },
                child: Padding(
                  padding: const EdgeInsets.all(AppSpacing.md),
                  child: Row(
                    children: [
                      Text(
                        d['code'] ?? '',
                        style: TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: colors.primary),
                      ),
                      const SizedBox(width: AppSpacing.sm),
                      Expanded(
                        child: Text(d['display'] ?? '', style: TextStyle(fontSize: 13, color: colors.foreground)),
                      ),
                    ],
                  ),
                ),
              );
            },
          ),
        ),
        const SizedBox(height: AppSpacing.sm),
      ],
      ..._selectedDiagnoses.asMap().entries.map((entry) {
        final i = entry.key;
        final d = entry.value;
        return Container(
          margin: const EdgeInsets.only(bottom: AppSpacing.sm),
          padding: const EdgeInsets.all(AppSpacing.md),
          decoration: BoxDecoration(color: colors.card, borderRadius: BorderRadius.circular(8)),
          child: Row(
            children: [
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2),
                decoration: BoxDecoration(color: colors.primary.withValues(alpha: 0.1), borderRadius: BorderRadius.circular(4)),
                child: Text(
                  d['code'] ?? '',
                  style: TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: colors.primary),
                ),
              ),
              const SizedBox(width: AppSpacing.sm),
              Expanded(
                child: Text(d['display'] ?? '', style: TextStyle(fontSize: 13, color: colors.foreground)),
              ),
              GestureDetector(
                onTap: () => setState(() => _selectedDiagnoses.removeAt(i)),
                child: Icon(LucideIcons.x, size: 16, color: colors.mutedForeground),
              ),
            ],
          ),
        );
      }),
    ];
  }

  List<Widget> _buildPlanExtras() {
    return [
      Text(
        'Orders',
        style: TextStyle(fontSize: 14, fontWeight: FontWeight.w600, color: Theme.of(context).colorScheme.foreground),
      ),
      const SizedBox(height: AppSpacing.sm),
      TextField(controller: _medicationController, placeholder: const Text('Medication Order + dosage')),
      const SizedBox(height: AppSpacing.sm),
      TextField(controller: _labOrderController, placeholder: const Text('Lab Order — e.g. CBC, LFT, Lipid Panel')),
      const SizedBox(height: AppSpacing.sm),
      TextField(controller: _imagingOrderController, placeholder: const Text('Imaging Order — e.g. CXR, USG Abdomen, MRI Brain')),
      const SizedBox(height: AppSpacing.sm),
      TextField(controller: _referralController, placeholder: const Text('Referral — e.g. Cardiology, Orthopedics')),
      const SizedBox(height: AppSpacing.lg),
      Text(
        'Follow-up',
        style: TextStyle(fontSize: 14, fontWeight: FontWeight.w600, color: Theme.of(context).colorScheme.foreground),
      ),
      const SizedBox(height: AppSpacing.sm),
      Row(
        children: [
          Expanded(
            child: TextField(controller: _followUpController, placeholder: const Text('Follow-up notes...')),
          ),
          const SizedBox(width: AppSpacing.sm),
          Expanded(
            child: DatePicker(
              value: _followUpDate,
              onChanged: (date) => setState(() => _followUpDate = date),
              placeholder: const Text('Pick follow-up date'),
              mode: PromptMode.popover,
              stateBuilder: (date) {
                final isPast = date.isBefore(DateTime.now().subtract(const Duration(days: 1)));
                return isPast ? DateState.disabled : DateState.enabled;
              },
            ),
          ),
        ],
      ),
    ];
  }

  // ── Evidence column ──

  Widget _buildEvidenceColumn() {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        SourceEvidenceCard(
          excerpt: _activeExcerpt,
          onViewFullTranscript: () => showToast(
            context: context,
            builder: (c, o) => SurfaceCard(
              child: Basic(
                leading: const Icon(LucideIcons.fileText, size: 18, color: AppColors.info),
                title: const Text('Full transcript'),
                subtitle: const Text('Mock — the transcript drawer arrives with the wiring pass.'),
              ),
            ),
          ),
        ),
        const SizedBox(height: AppSpacing.md),
        Align(
          alignment: Alignment.centerLeft,
          child: ConsentMarkerRow(capturedAt: _draft.consentCapturedAt),
        ),
        if (_draft.missingInformation.isNotEmpty) ...[
          const SizedBox(height: AppSpacing.md),
          Container(
            padding: const EdgeInsets.all(AppSpacing.md),
            decoration: BoxDecoration(
              color: AppColors.warningContainer,
              borderRadius: AppRadius.cardRadius,
              border: Border.all(color: AppColors.warning.withValues(alpha: 0.3)),
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const Row(
                  children: [
                    Icon(Icons.help_outline, size: 14, color: AppColors.warning),
                    SizedBox(width: AppSpacing.xs),
                    Text(
                      'Missing information',
                      style: TextStyle(fontSize: 12, fontWeight: FontWeight.w700, color: AppColors.warning),
                    ),
                  ],
                ),
                const SizedBox(height: AppSpacing.xs),
                for (final item in _draft.missingInformation)
                  Padding(
                    padding: const EdgeInsets.only(top: 2),
                    child: Text(
                      '· $item',
                      style: const TextStyle(fontSize: 12, color: AppColors.inkSecondary),
                    ),
                  ),
              ],
            ),
          ),
        ],
      ],
    );
  }

  Widget _buildVitalField(String label, String unit, TextEditingController controller, IconData icon) {
    final colors = Theme.of(context).colorScheme;
    return Container(
      padding: const EdgeInsets.all(AppSpacing.sm),
      decoration: BoxDecoration(color: colors.card, borderRadius: BorderRadius.circular(8)),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Icon(icon, size: 12, color: colors.mutedForeground),
              const SizedBox(width: 4),
              Text(label, style: TextStyle(fontSize: 10, color: colors.mutedForeground)),
            ],
          ),
          const SizedBox(height: 4),
          TextField(
            controller: controller,
            placeholder: Text(unit, style: TextStyle(fontSize: 12, color: colors.mutedForeground)),
          ),
        ],
      ),
    );
  }

  void _searchDiagnoses(String query) {
    if (query.trim().isEmpty) {
      setState(() => _diagnosisResults = []);
      return;
    }
    final q = query.trim().toLowerCase();
    final results = _icd10Codes.entries
        .where((e) => e.key.toLowerCase().contains(q) || e.value.toLowerCase().contains(q))
        .map((e) => {'code': e.key, 'display': e.value})
        .take(10)
        .toList();
    setState(() => _diagnosisResults = results);
  }

  Future<void> _saveDraft(EncounterLocal encounter) async {
    setState(() => _saving = true);
    try {
      final now = DateTime.now();
      final patientRef = encounter.patientRef;

      // Save vitals as Observations
      await _saveVitals(now, patientRef);

      // Save diagnoses as Condition resources
      for (final d in _selectedDiagnoses) {
        final condId = 'condition-${now.millisecondsSinceEpoch}-${d['code']}';
        final condJson = {
          'resourceType': 'Condition',
          'id': condId,
          'clinicalStatus': {
            'coding': [
              {'system': 'http://terminology.hl7.org/CodeSystem/condition-clinical', 'code': 'active'},
            ],
          },
          'code': {
            'coding': [
              {'system': 'http://hl7.org/fhir/sid/icd-10', 'code': d['code'], 'display': d['display']},
            ],
            'text': d['display'],
          },
          'subject': {'reference': patientRef},
          'encounter': {'reference': 'Encounter/${encounter.fhirId}'},
          'recordedDate': now.toIso8601String(),
        };
        await DatabaseService.fhirResources.add(
          FhirResource()
            ..fhirId = condId
            ..resourceType = 'Condition'
            ..jsonData = jsonEncode(condJson)
            ..patientReference = patientRef
            ..category = 'diagnosis'
            ..syncStatus = 1
            ..isDownloadedOffline = false
            ..lastUpdated = now
            ..createdAt = now,
        );
      }

      // Build SOAP note text
      final soapParts = <String>[];
      if (_ccController.text.trim().isNotEmpty) soapParts.add('S - CC: ${_ccController.text.trim()}');
      if (_hpiController.text.trim().isNotEmpty) soapParts.add('S - HPI: ${_hpiController.text.trim()}');
      if (_peNotesController.text.trim().isNotEmpty) soapParts.add('O - PE: ${_peNotesController.text.trim()}');
      if (_selectedDiagnoses.isNotEmpty) {
        soapParts.add('A - Dx: ${_selectedDiagnoses.map((d) => '${d['code']} ${d['display']}').join('; ')}');
      }
      if (_medicationController.text.trim().isNotEmpty) soapParts.add('P - Med: ${_medicationController.text.trim()}');
      if (_labOrderController.text.trim().isNotEmpty) soapParts.add('P - Lab: ${_labOrderController.text.trim()}');
      if (_imagingOrderController.text.trim().isNotEmpty) soapParts.add('P - Imaging: ${_imagingOrderController.text.trim()}');
      if (_referralController.text.trim().isNotEmpty) soapParts.add('P - Referral: ${_referralController.text.trim()}');
      if (_followUpDate != null || _followUpController.text.trim().isNotEmpty) {
        soapParts.add(
          'P - Follow-up: ${_followUpDate != null ? DateFormat('MMM d, yyyy').format(_followUpDate!) : ''} ${_followUpController.text.trim()}',
        );
      }

      if (soapParts.isNotEmpty) {
        final noteId = 'soap-${now.millisecondsSinceEpoch}';
        final noteJson = {
          'resourceType': 'Observation',
          'id': noteId,
          'status': 'preliminary',
          'code': {
            'coding': [
              {'system': 'http://loinc.org', 'code': '34109-9', 'display': 'SOAP Note'},
            ],
            'text': 'SOAP Note',
          },
          'subject': {'reference': patientRef},
          'encounter': {'reference': 'Encounter/${encounter.fhirId}'},
          'effectiveDateTime': now.toIso8601String(),
          'valueString': soapParts.join('\n'),
        };
        await DatabaseService.fhirResources.add(
          FhirResource()
            ..fhirId = noteId
            ..resourceType = 'Observation'
            ..jsonData = jsonEncode(noteJson)
            ..patientReference = patientRef
            ..category = 'clinical-note'
            ..syncStatus = 1
            ..isDownloadedOffline = false
            ..lastUpdated = now
            ..createdAt = now,
        );
      }

      // Update encounter notes
      encounter.notes = soapParts.join('\n\n');
      encounter.updatedAt = now;
      await encounter.save();

      if (!mounted) return;
      showToast(
        context: context,
        builder: (c, o) => SurfaceCard(
          child: Basic(
            leading: const Icon(LucideIcons.circleCheck, size: 18, color: AppColors.success),
            title: const Text('Draft saved'),
          ),
        ),
      );
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  Future<void> _completeEncounter(EncounterLocal encounter) async {
    // Save draft first
    await _saveDraft(encounter);

    // Mark encounter as finished
    encounter.status = 'finished';
    encounter.endDate = DateTime.now();
    encounter.updatedAt = DateTime.now();
    await encounter.save();

    if (!mounted) return;
    context.go('/clinical/summary/${widget.encounterId}');
  }

  Future<void> _saveVitals(DateTime now, String patientRef) async {
    Future<void> saveObs(String code, String display, String rawValue, String unit, String unitCode) async {
      if (rawValue.isEmpty) return;
      final numVal = double.tryParse(rawValue);
      if (numVal == null) return;

      final id = 'obs-${now.millisecondsSinceEpoch}-$code';
      final json = jsonEncode({
        'resourceType': 'Observation',
        'id': id,
        'status': 'final',
        'category': [
          {
            'coding': [
              {'system': 'http://terminology.hl7.org/CodeSystem/observation-category', 'code': 'vital-signs', 'display': 'Vital Signs'},
            ],
          },
        ],
        'code': {
          'coding': [
            {'system': 'http://loinc.org', 'code': code, 'display': display},
          ],
        },
        'subject': {'reference': patientRef},
        'encounter': {'reference': 'Encounter/${widget.encounterId}'},
        'effectiveDateTime': now.toIso8601String(),
        'valueQuantity': {'value': numVal, 'unit': unit, 'system': 'http://unitsofmeasure.org', 'code': unitCode},
      });

      await DatabaseService.fhirResources.add(
        FhirResource()
          ..fhirId = id
          ..resourceType = 'Observation'
          ..jsonData = json
          ..patientReference = patientRef
          ..category = 'vital-signs'
          ..syncStatus = 1
          ..isDownloadedOffline = false
          ..lastUpdated = now
          ..createdAt = now,
      );
    }

    Future<void> saveBpPanel() async {
      final sys = double.tryParse(_sysController.text);
      final dia = double.tryParse(_diaController.text);
      if (sys == null && dia == null) return;

      final id = 'obs-${now.millisecondsSinceEpoch}-85354-9';
      final components = <Map<String, dynamic>>[
        if (sys != null)
          {
            'code': {
              'coding': [
                {'system': 'http://loinc.org', 'code': '8480-6', 'display': 'Systolic'},
              ],
            },
            'valueQuantity': {
              'value': sys,
              'unit': 'mmHg',
              'system': 'http://unitsofmeasure.org',
              'code': 'mm[Hg]',
            },
          },
        if (dia != null)
          {
            'code': {
              'coding': [
                {'system': 'http://loinc.org', 'code': '8462-4', 'display': 'Diastolic'},
              ],
            },
            'valueQuantity': {
              'value': dia,
              'unit': 'mmHg',
              'system': 'http://unitsofmeasure.org',
              'code': 'mm[Hg]',
            },
          },
      ];
      final json = jsonEncode({
        'resourceType': 'Observation',
        'id': id,
        'status': 'final',
        'category': [
          {
            'coding': [
              {'system': 'http://terminology.hl7.org/CodeSystem/observation-category', 'code': 'vital-signs', 'display': 'Vital Signs'},
            ],
          },
        ],
        'code': {
          'coding': [
            {'system': 'http://loinc.org', 'code': '85354-9', 'display': 'Blood Pressure'},
          ],
          'text': 'Blood Pressure',
        },
        'subject': {'reference': patientRef},
        'encounter': {'reference': 'Encounter/${widget.encounterId}'},
        'effectiveDateTime': now.toIso8601String(),
        'component': components,
      });

      await DatabaseService.fhirResources.add(
        FhirResource()
          ..fhirId = id
          ..resourceType = 'Observation'
          ..jsonData = json
          ..patientReference = patientRef
          ..category = 'vital-signs'
          ..syncStatus = 1
          ..isDownloadedOffline = false
          ..lastUpdated = now
          ..createdAt = now,
      );
    }

    await Future.wait<void>([
      saveObs('8867-4', 'Heart Rate', _hrController.text, 'bpm', '/min'),
      saveBpPanel(),
      saveObs('8310-5', 'Temperature', _tempController.text, '°C', 'Cel'),
      saveObs('2708-6', 'SpO2', _spo2Controller.text, '%', '%'),
      saveObs('9279-1', 'Respiratory Rate', _rrController.text, '/min', '/min'),
      saveObs('29463-7', 'Body Weight', _weightController.text, 'kg', 'kg'),
      saveObs('8302-2', 'Body Height', _heightController.text, 'cm', 'cm'),
    ]);
  }
}
