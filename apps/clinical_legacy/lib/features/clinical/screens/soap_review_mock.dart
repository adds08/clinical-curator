/// Deterministic design-review data for the SOAP "Review & sign" page
/// (design v3 plan §6 row B, mock-first). Every value is fixed so screenshots
/// are reproducible; the screen renders this instead of live draft/sign data
/// until the page is approved and wired.
class MockClock {
  const MockClock._();

  /// Fixed "now" for the design pass (mid-morning clinic).
  static final DateTime now = DateTime(2026, 12, 11, 10, 42);

  /// Label shown next to "Draft saved".
  static const String savedAt = '10:42';
}

enum MockSoapSection { subjective, objective, assessment, plan }

extension MockSoapSectionLabel on MockSoapSection {
  String get tabLabel => switch (this) {
        MockSoapSection.subjective => '01 Subjective',
        MockSoapSection.objective => '02 Objective',
        MockSoapSection.assessment => '03 Assessment',
        MockSoapSection.plan => '04 Plan',
      };

  String get shortLabel => switch (this) {
        MockSoapSection.subjective => 'Subjective',
        MockSoapSection.objective => 'Objective',
        MockSoapSection.assessment => 'Assessment',
        MockSoapSection.plan => 'Plan',
      };
}

/// A single AI-drafted note line inside a SOAP section.
class MockNoteLine {
  String timestamp;
  String statement;

  /// Verbatim transcript quote this line was drafted from (null = no source).
  String? sourceQuote;

  /// AI draft disagrees with what the transcript shows.
  bool differsFromSource;

  /// Clinician has marked this line reviewed.
  bool reviewed;

  MockNoteLine({
    required this.timestamp,
    required this.statement,
    this.sourceQuote,
    this.differsFromSource = false,
    this.reviewed = false,
  });
}

class MockSourceExcerpt {
  final String timestamp;
  final String speaker;
  final String text;

  const MockSourceExcerpt({
    required this.timestamp,
    required this.speaker,
    required this.text,
  });
}

/// Full mock of one encounter's review state: draft lines, transcript,
/// consent marker and per-section review progress.
class MockSoapReviewDraft {
  final String patientName;
  final String patientMeta;
  final String tagLabel;
  final String draftSavedAt;
  final String consentCapturedAt;
  final String recordingStartedAt;

  /// Editable AI-draft text per section (pre-fills the section editor).
  final Map<MockSoapSection, String> sectionDrafts;

  /// Note lines per section (mutable copies are made by the screen).
  final Map<MockSoapSection, List<MockNoteLine>> lines;

  final List<MockSourceExcerpt> transcript;

  /// Sections already marked reviewed by the clinician.
  final Set<MockSoapSection> reviewedSections;

  /// Sections flagged by the draft pipeline as needing review.
  final Set<MockSoapSection> needsReviewSections;

  /// Open questions the draft could not resolve from the recording.
  final List<String> missingInformation;

  const MockSoapReviewDraft({
    required this.patientName,
    required this.patientMeta,
    required this.tagLabel,
    required this.draftSavedAt,
    required this.consentCapturedAt,
    required this.recordingStartedAt,
    required this.sectionDrafts,
    required this.lines,
    required this.transcript,
    required this.reviewedSections,
    required this.needsReviewSections,
    required this.missingInformation,
  });

  int get verifyAgainstSourceCount => lines.values
      .expand((l) => l)
      .where((l) => l.differsFromSource)
      .length;
}

/// Active draft under review — Arjun Sharma follow-up (hypertension).
final MockSoapReviewDraft mockSoapDraftPrimary = MockSoapReviewDraft(
  patientName: 'Arjun Sharma',
  patientMeta: '34 · Male · Follow-up · Hypertension',
  tagLabel: 'Follow-up',
  draftSavedAt: MockClock.savedAt,
  consentCapturedAt: '10:12',
  recordingStartedAt: '10:14',
  sectionDrafts: const {
    MockSoapSection.subjective:
        'Patient reports intermittent morning headaches (~2/week × 3 weeks). '
        'Denies chest pain, dyspnoea, visual disturbance. No red flags.',
    MockSoapSection.objective:
        'Triage BP 148/92, office BP 146/90. CVS S1S2 normal, no oedema. '
        'Home log average 142/88 over 2 weeks.',
    MockSoapSection.assessment:
        'Essential hypertension (I10), suboptimally controlled on '
        'amlodipine 5 mg. Adherence gap noted from transcript.',
    MockSoapSection.plan:
        'Continue amlodipine 5 mg daily; adherence counselling; home BP log '
        'for 4 weeks; review in 6 weeks.',
  },
  lines: {
    MockSoapSection.subjective: [
      MockNoteLine(
        timestamp: '10:31',
        statement:
            'Reports morning headaches, about twice a week, for the past three weeks.',
        sourceQuote: 'I keep waking up with a dull headache around six.',
        reviewed: true,
      ),
      MockNoteLine(
        timestamp: '10:32',
        statement: 'Denies chest pain, breathlessness, or visual changes.',
        sourceQuote: 'No, nothing in the chest, no blurring either.',
        reviewed: true,
      ),
    ],
    MockSoapSection.objective: [
      MockNoteLine(
        timestamp: '10:34',
        statement: 'Triage BP 148/92 mmHg; repeat office BP 146/90 mmHg.',
      ),
      MockNoteLine(
        timestamp: '10:36',
        statement: 'Patient states he takes amlodipine daily without missed doses.',
        sourceQuote: 'Some days I forget the tablet, especially on weekends.',
        differsFromSource: true,
      ),
    ],
    MockSoapSection.assessment: [
      MockNoteLine(
        timestamp: '10:38',
        statement: 'Essential hypertension, suboptimally controlled (I10).',
      ),
      MockNoteLine(
        timestamp: '10:39',
        statement: 'No red-flag secondary features reported.',
      ),
    ],
    MockSoapSection.plan: [
      MockNoteLine(
        timestamp: '10:41',
        statement: 'Continue amlodipine 5 mg; reinforce daily adherence.',
        sourceQuote: 'I would rather not add a second tablet if one works.',
        differsFromSource: true,
      ),
      MockNoteLine(
        timestamp: '10:41',
        statement: 'Home BP log for 4 weeks; review in 6 weeks.',
      ),
    ],
  },
  transcript: const [
    MockSourceExcerpt(
      timestamp: '10:29',
      speaker: 'Arjun Sharma',
      text: 'I keep waking up with a dull headache around six, mostly on weekends.',
    ),
    MockSourceExcerpt(
      timestamp: '10:30',
      speaker: 'Dr. Arpan',
      text: 'Any chest pain or breathlessness with them?',
    ),
    MockSourceExcerpt(
      timestamp: '10:30',
      speaker: 'Arjun Sharma',
      text: 'No, nothing in the chest, no blurring either.',
    ),
    MockSourceExcerpt(
      timestamp: '10:35',
      speaker: 'Arjun Sharma',
      text: 'Some days I forget the tablet, especially on weekends.',
    ),
    MockSourceExcerpt(
      timestamp: '10:40',
      speaker: 'Dr. Arpan',
      text: 'We could add a second tablet to bring it down faster.',
    ),
    MockSourceExcerpt(
      timestamp: '10:40',
      speaker: 'Arjun Sharma',
      text: 'I would rather not add a second tablet if one works.',
    ),
  ],
  reviewedSections: const {MockSoapSection.subjective},
  needsReviewSections: const {MockSoapSection.objective, MockSoapSection.assessment},
  missingInformation: const ['Allergy status not documented in chart'],
);

/// Second encounter kept in the mock set for reviewer context; the screen
/// renders [mockSoapDraftPrimary] until an encounter switcher is wired.
final MockSoapReviewDraft mockSoapDraftSecondary = MockSoapReviewDraft(
  patientName: 'Sunita Thapa',
  patientMeta: '41 · Female · Follow-up · Lower back pain',
  tagLabel: 'Follow-up',
  draftSavedAt: '09:58',
  consentCapturedAt: '09:40',
  recordingStartedAt: '09:42',
  sectionDrafts: const {
    MockSoapSection.subjective:
        'Intermittent lower back pain, worse in the mornings. Denies fever, '
        'weight loss, neurological symptoms.',
    MockSoapSection.objective:
        'Lumbar range restricted on flexion; no radicular signs on exam.',
    MockSoapSection.assessment: 'Mechanical low back pain (M54.5).',
    MockSoapSection.plan: 'Physiotherapy referral; core-strengthening advice.',
  },
  lines: {
    MockSoapSection.subjective: [
      MockNoteLine(
        timestamp: '10:05',
        statement: 'Reports intermittent lower back pain, worse in the mornings.',
      ),
      MockNoteLine(
        timestamp: '10:06',
        statement: 'Denies fever, weight loss, or neurological symptoms.',
      ),
    ],
    MockSoapSection.objective: [
      MockNoteLine(
        timestamp: '10:09',
        statement: 'Straight-leg raise negative bilaterally.',
        sourceQuote: 'It shoots down the leg sometimes, only when I cough.',
        differsFromSource: true,
      ),
    ],
    MockSoapSection.assessment: [
      MockNoteLine(
        timestamp: '10:12',
        statement: 'Mechanical low back pain (M54.5).',
      ),
    ],
    MockSoapSection.plan: [
      MockNoteLine(
        timestamp: '10:14',
        statement: 'Physiotherapy referral; advise core-strengthening exercises.',
      ),
    ],
  },
  transcript: const [
    MockSourceExcerpt(
      timestamp: '10:08',
      speaker: 'Sunita Thapa',
      text: 'It shoots down the leg sometimes, only when I cough.',
    ),
    MockSourceExcerpt(
      timestamp: '10:11',
      speaker: 'Dr. Elena',
      text: 'Any numbness or tingling in the legs?',
    ),
  ],
  reviewedSections: const {},
  needsReviewSections: const {MockSoapSection.objective},
  missingInformation: const [],
);
