import 'package:flutter/material.dart';

/// Deterministic design-review data for the clinician Overview (page 1 of
/// the design v3 plan). Every value is fixed so screenshots are reproducible;
/// the screen renders this instead of live providers until the page is
/// approved and wired (mock-first workflow).
class MockClock {
  const MockClock._();

  /// Fixed "now" for the design pass (morning clinic).
  static final DateTime now = DateTime(2026, 12, 11, 10, 18);
}

enum MockApptStatus { completed, inProgress, upNext, upcoming }

class MockAppointment {
  final String start;
  final String end;
  final String name;
  final String meta;
  final MockApptStatus status;
  final bool isBreak;

  const MockAppointment({
    required this.start,
    required this.end,
    required this.name,
    required this.meta,
    required this.status,
    this.isBreak = false,
  });
}

const List<MockAppointment> mockSchedule = [
  MockAppointment(
    start: '08:30',
    end: '09:15',
    name: 'Arjun Sharma',
    meta: 'Initial assessment · Neck pain',
    status: MockApptStatus.completed,
  ),
  MockAppointment(
    start: '09:50',
    end: '10:20',
    name: 'Sunita Thapa',
    meta: 'Follow-up · Paused at 09:58',
    status: MockApptStatus.inProgress,
  ),
  MockAppointment(
    start: '10:30',
    end: '11:00',
    name: 'Ram Bahadur',
    meta: 'Follow-up · Right knee pain',
    status: MockApptStatus.upNext,
  ),
  MockAppointment(
    start: '11:15',
    end: '12:00',
    name: 'Sita Gurung',
    meta: 'Initial assessment · Lower back pain',
    status: MockApptStatus.upcoming,
  ),
  MockAppointment(
    start: '12:00',
    end: '12:30',
    name: 'Deepak Rai',
    meta: 'Follow-up · Post-op knee',
    status: MockApptStatus.upcoming,
  ),
  MockAppointment(
    start: '12:30',
    end: '13:30',
    name: 'Lunch break',
    meta: 'No bookings',
    status: MockApptStatus.upcoming,
    isBreak: true,
  ),
  MockAppointment(
    start: '14:00',
    end: '14:45',
    name: 'Priya Karki',
    meta: 'Post-op review',
    status: MockApptStatus.upcoming,
  ),
  MockAppointment(
    start: '15:00',
    end: '15:30',
    name: 'Krishna Adhikari',
    meta: 'Follow-up · Hypertension',
    status: MockApptStatus.upcoming,
  ),
];

class MockStat {
  final String label;
  final String value;
  final String delta;
  final bool deltaUp;

  const MockStat(this.label, this.value, this.delta, this.deltaUp);
}

const List<MockStat> mockStats = [
  MockStat('Appointments today', '8', '2 vs. yesterday', true),
  MockStat('Notes awaiting', '6', '2 urgent', true),
  MockStat('Follow-ups due', '5', '1 overdue', false),
  MockStat('Slots open', '13', '3 booked today', true),
];

/// Weekly encounter volume (Mon–Sun) for the simple bar chart.
const List<double> mockEncounterWeek = [3, 5, 4, 6, 5, 2, 1];

class MockAttentionItem {
  final IconData icon;
  final String label;
  final String sub;
  final int count;
  final Color tint;
  final Color ink;

  const MockAttentionItem(
    this.icon,
    this.label,
    this.sub,
    this.count,
    this.tint,
    this.ink,
  );
}

class MockAttentionTone {
  const MockAttentionTone._();
  static const Color bronze = Color(0xFFBC783D);
  static const Color pine = Color(0xFF2F6B5C);
  static const Color ink = Color(0xFF4F5A5C);
  static const Color critical = Color(0xFFB42318);
}

class MockAiInsight {
  final String title;
  final String source;

  const MockAiInsight(this.title, this.source);
}

class MockDashboard {
  const MockDashboard._();

  static const String patientName = 'Sita';
  static const String openNotePatient = 'Sunita Thapa';
  static const String openNoteMeta = 'Ended 09:58 · 1 h 05 min ago';
  static const int aiAttentionCount = 3;
  static const String timeToSign = '1.2 h';
  static const String timeToSignDelta = '0.6 h vs. last week';
  static const List<double> timeToSignDots = [2.1, 1.8, 1.4, 1.1, 0.9];
  static const String savedThisWeek = '2.6 h';
  static const String savedFootnote =
      '21 clinical notes · 7.3 min faster per note';
  static const List<double> savedBars = [2, 3, 4, 3, 5, 4, 6];

  static const List<MockAttentionItem> attention = [
    MockAttentionItem(Icons.description_outlined, 'Notes to review',
        'Drafts awaiting your review', 4, Color(0xFFF4EBDD), MockAttentionTone.bronze),
    MockAttentionItem(Icons.edit_note_outlined, 'Notes to sign',
        'Reviewed and ready for signature', 2, Color(0xFFE9F1EA), MockAttentionTone.pine),
    MockAttentionItem(Icons.event_repeat_outlined, 'Follow-ups due',
        '2 overdue this week', 5, Color(0xFFEEF1F0), MockAttentionTone.ink),
    MockAttentionItem(Icons.warning_amber_outlined, 'Incomplete encounters',
        'Sunita Thapa · paused at 09:58', 1, Color(0xFFFDECEA), MockAttentionTone.critical),
  ];

  static const List<MockAiInsight> insights = [
    MockAiInsight(
      'Sunita Thapa · note ready for review',
      'Follow-up · drafted 10:12',
    ),
    MockAiInsight(
      'Krishna Adhikari · BP trending up',
      '+14 mmHg since last visit · Cardiology',
    ),
  ];
}
