import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import type { DestinationId, ProductRole } from '@/navigation/destinations';
import { labels } from '@/i18n/labels.generated';
import { lightColors, px, radius } from '@/ui/v2/theme';
import {
  AppText,
  Button,
  NoticeBanner,
  PageHeader,
  StatusBadge,
  Surface,
  useFocusRing,
  useIsNarrow,
} from '@/ui/v2/primitives';
import { StaffRail } from '@/ui/v2/navigation';
import { chartSummary, patient, queuePatients, resultDetails, scheduleSlots, unreviewedResults, type QueuePatient } from './fixtures';
import { readUrlParams, updateUrlParams, usePopState, type RefLocale } from './url-state';

type EmrStep = 'queue' | 'chart' | 'result';
type ChartTab = 'summary' | 'results';

const ROLE: ProductRole = 'practitioner';

export function EmrFlow({ locale = 'en' }: { locale?: RefLocale }) {
  const initial = readUrlParams();
  const initialScreen = initial.get('screen');
  const initialPatient = queuePatients.find((p) => p.id === initial.get('patient'));
  const initialStep: EmrStep =
    (initialScreen === 'chart' || initialScreen === 'result') && initialPatient ? initialScreen : 'queue';
  const initialTab: ChartTab = initialStep === 'chart' && initial.get('tab') === 'results' ? 'results' : 'summary';
  const [step, setStep] = useState<EmrStep>(initialStep);
  const [selectedPatient, setSelectedPatient] = useState<QueuePatient | undefined>(
    initialStep === 'queue' ? undefined : initialPatient,
  );
  const [chartTab, setChartTab] = useState<ChartTab>(initialTab);
  const [queueError, setQueueError] = useState(false);
  const [acknowledged, setAcknowledged] = useState(false);
  const [releaseError, setReleaseError] = useState<string | undefined>();
  const [released, setReleased] = useState(false);
  const [simulateReleaseFailure, setSimulateReleaseFailure] = useState(false);
  const [notice, setNotice] = useState<string | undefined>();
  const narrow = useIsNarrow();
  const t = labels[locale];

  usePopState((params) => {
    const screen = params.get('screen');
    const patientId = params.get('patient');
    const found = queuePatients.find((p) => p.id === patientId);
    const target: EmrStep = (screen === 'chart' || screen === 'result') && found ? screen : 'queue';
    setSelectedPatient(found);
    setStep(target);
    setChartTab(target === 'chart' && params.get('tab') === 'results' ? 'results' : 'summary');
    setQueueError(false);
    setAcknowledged(false);
    setReleaseError(undefined);
    setReleased(false);
    setSimulateReleaseFailure(false);
    setNotice(undefined);
  });

  const activeId: DestinationId =
    step === 'queue' ? 'emr.today' : step === 'result' ? 'emr.results' : 'emr.patients';

  const navigateRail = (id: DestinationId) => {
    setNotice(undefined);
    if (id === 'emr.today') {
      setStep('queue');
      setChartTab('summary');
      updateUrlParams({ screen: 'queue', patient: undefined, tab: undefined });
      return;
    }
    if (id === 'emr.results') {
      const target = selectedPatient ?? queuePatients[0];
      setSelectedPatient(target);
      setStep('chart');
      setChartTab('results');
      updateUrlParams({ screen: 'chart', patient: target.id, tab: 'results' });
      return;
    }
    if (id === 'emr.patients') {
      const target = selectedPatient ?? queuePatients[0];
      setSelectedPatient(target);
      setStep('chart');
      setChartTab('summary');
      updateUrlParams({ screen: 'chart', patient: target.id, tab: 'summary' });
      return;
    }
    if (id === 'emr.schedule' || id === 'emr.inbox') {
      setNotice('This destination is mapped in the registry; only the reference flow is implemented here.');
    }
  };

  const openPatient = (p: QueuePatient) => {
    setSelectedPatient(p);
    setStep('chart');
    setChartTab('summary');
    setAcknowledged(false);
    setReleaseError(undefined);
    setReleased(false);
    setSimulateReleaseFailure(false);
    updateUrlParams({ screen: 'chart', patient: p.id, tab: 'summary' });
  };

  const patientContext = selectedPatient ?? queuePatients[0];
  const displayName = selectedPatient?.name ?? patient.name;
  const displayMrn = selectedPatient?.mrn ?? patient.mrn;

  const releaseResult = () => {
    if (!acknowledged) {
      setReleaseError('Acknowledge the corrected value before releasing.');
      return;
    }
    if (simulateReleaseFailure) {
      setSimulateReleaseFailure(false);
      setReleaseError('Release failed — network unavailable. Your review is preserved; retry when online.');
      return;
    }
    setReleaseError(undefined);
    setReleased(true);
  };

  const content =
    step === 'queue' ? (
      <QueueScreen
        locale={locale}
        error={queueError}
        onSimulateError={() => setQueueError(true)}
        onRetry={() => setQueueError(false)}
        onOpenPatient={openPatient}
        onCheckIn={() => setNotice(locale === 'ne' ? 'नयाँ बिरामी चेक इन भयो (सिंथेटिक)।' : 'Walk-in checked in (synthetic).')}
        onNotice={setNotice}
        notice={notice}
      />
    ) : step === 'chart' ? (
      <ChartScreen
        locale={locale}
        patientName={displayName}
        patientMrn={displayMrn}
        tab={chartTab}
        onTab={(nextTab) => {
          setChartTab(nextTab);
          updateUrlParams({ tab: nextTab }, { replace: true });
        }}
        onBack={() => {
          setStep('queue');
          setChartTab('summary');
          updateUrlParams({ screen: 'queue', patient: undefined, tab: undefined });
        }}
        onOpenResult={() => {
          setStep('result');
          setAcknowledged(false);
          setReleaseError(undefined);
          setReleased(false);
          updateUrlParams({ screen: 'result', patient: patientContext.id, tab: undefined });
        }}
        onNotice={setNotice}
        notice={notice}
      />
    ) : (
      <ResultReviewScreen
        locale={locale}
        patientName={displayName}
        patientMrn={displayMrn}
        acknowledged={acknowledged}
        onAcknowledge={() => {
          setAcknowledged((v) => !v);
          setReleaseError(undefined);
        }}
        releaseError={releaseError}
        released={released}
        simulateFailure={simulateReleaseFailure}
        onSimulateFailure={() => setSimulateReleaseFailure(true)}
        onRelease={releaseResult}
        onBack={() => {
          setStep('chart');
          setChartTab('results');
          updateUrlParams({ screen: 'chart', patient: patientContext.id, tab: 'results' });
        }}
        onBackToQueue={() => {
          setStep('queue');
          setChartTab('summary');
          updateUrlParams({ screen: 'queue', patient: undefined, tab: undefined });
        }}
      />
    );

  return (
    <View style={{ flex: 1, backgroundColor: lightColors.bgCanvas }}>
      <View style={[styles.topBar, { borderBottomColor: lightColors.borderDefault, backgroundColor: lightColors.bgSurface }]}>
        <View style={{ flex: 1, gap: 2 }}>
          <AppText variant="label" color={lightColors.textSecondary}>
            Central Clinic (Synthetic) ▾ · Outpatient ▾
          </AppText>
          <AppText variant="small" color={lightColors.textTertiary}>
            {t['action.search']} · Workspace: Practitioner ▾
          </AppText>
        </View>
        <StatusBadge label="Dr. Sunita Rai · Practitioner" tone="neutral" />
      </View>
      <View style={{ flex: 1, flexDirection: narrow ? 'column' : 'row' }}>
        <StaffRail role={ROLE} activeId={activeId} onNavigate={navigateRail} surface="emr" narrow={narrow} locale={locale} />
        <ScrollView style={{ flex: 1 }} contentContainerStyle={{ alignItems: 'center', paddingVertical: 16 }}>
          <View style={{ width: '100%', maxWidth: 1100, paddingHorizontal: narrow ? 16 : 24, gap: 16 }}>{content}</View>
        </ScrollView>
      </View>
      <View style={{ borderTopWidth: 1, borderTopColor: lightColors.borderDefault, backgroundColor: lightColors.bgSurface, paddingHorizontal: 16, paddingVertical: 6 }}>
        <AppText variant="caption" color={lightColors.textTertiary}>
          Context: {patientContext.name} · {patientContext.mrn} · {"Today's queue preserved when returning"}
        </AppText>
      </View>
    </View>
  );
}

function QueueScreen({
  locale,
  error,
  onSimulateError,
  onRetry,
  onOpenPatient,
  onCheckIn,
  onNotice,
  notice,
}: {
  locale: RefLocale;
  error: boolean;
  onSimulateError: () => void;
  onRetry: () => void;
  onOpenPatient: (patient: QueuePatient) => void;
  onCheckIn: () => void;
  onNotice: (message: string) => void;
  notice?: string;
}) {
  const narrow = useIsNarrow();
  return (
    <View testID="emr-queue-screen" style={{ gap: 14 }}>
      <PageHeader
        title={locale === 'ne' ? 'आजका बिरामीहरू' : "Today's patients"}
        subtitle={
          locale === 'ne'
            ? 'बुध १२ मे · प्रतीक्षामा १ · भ्रमणमा ० · सम्पन्न १ · Central Clinic (Synthetic)'
            : 'Wed 12 May · Waiting 1 · In visit 0 · Done 1 · Central Clinic (Synthetic)'
        }
        actions={
          <>
            <Button label={locale === 'ne' ? 'चेक इन' : 'Check in'} testID="emr-check-in" compact onPress={onCheckIn} />
            <Button label="Simulate load failure" variant="ghost" compact testID="emr-simulate-load-failure" onPress={onSimulateError} />
          </>
        }
      />
      {notice ? <NoticeBanner tone="info" message={notice} testID="emr-notice" /> : null}
      {error ? (
        <Surface testID="emr-queue-error" style={{ gap: 10, borderColor: lightColors.criticalText }}>
          <AppText variant="h3" color={lightColors.criticalText}>
            {"Could not load today's queue"}
          </AppText>
          <AppText variant="small" color={lightColors.textSecondary}>
            Check your connection and retry. Your place in the queue list is preserved.
          </AppText>
          <Button label="Retry" testID="emr-retry-queue" onPress={onRetry} />
        </Surface>
      ) : (
        <Surface style={{ padding: 0, overflow: 'hidden' }}>
          {!narrow ? (
            <View style={[styles.tableHead, { backgroundColor: lightColors.bgSubtle, borderBottomColor: lightColors.borderDefault }]}>
              <AppText variant="caption" color={lightColors.textSecondary} style={[styles.colTime, styles.headText]}>TIME</AppText>
              <AppText variant="caption" color={lightColors.textSecondary} style={[styles.colPatient, styles.headText]}>PATIENT / MRN</AppText>
              <AppText variant="caption" color={lightColors.textSecondary} style={[styles.colVisit, styles.headText]}>VISIT</AppText>
              <AppText variant="caption" color={lightColors.textSecondary} style={[styles.colStatus, styles.headText]}>STATUS</AppText>
              <AppText variant="caption" color={lightColors.textSecondary} style={[styles.colAction, styles.headText]}>NEXT ACTION</AppText>
            </View>
          ) : null}
          {queuePatients.map((row, index) => (
            <QueueRow
              key={row.id}
              row={row}
              first={index === 0}
              narrow={narrow}
              locale={locale}
              onOpen={() => onOpenPatient(row)}
              onNotice={onNotice}
            />
          ))}
        </Surface>
      )}
      <AppText variant="caption" color={lightColors.textTertiary}>
        1 choice from landing to chart. Narrow layouts stack the same fields as cards without hiding status or next action.
      </AppText>
    </View>
  );
}

function QueueRow({
  row,
  first,
  narrow,
  locale,
  onOpen,
  onNotice,
}: {
  row: QueuePatient;
  first: boolean;
  narrow: boolean;
  locale: RefLocale;
  onOpen: () => void;
  onNotice: (message: string) => void;
}) {
  const { focusProps, focusStyle } = useFocusRing();
  if (narrow) {
    return (
      <View
        style={[
          styles.cardRow,
          !first && { borderTopWidth: 1, borderTopColor: lightColors.borderDefault },
          { borderColor: lightColors.borderDefault, backgroundColor: lightColors.bgSurface },
        ]}>
        <Pressable
          testID={`emr-queue-row-${row.id}`}
          accessibilityRole="button"
          accessibilityLabel={`Open chart for ${row.name}, ${row.status}`}
          onPress={onOpen}
          {...focusProps}
          style={[styles.narrowRowPressable, focusStyle]}>
          <View style={styles.rowBetween}>
            <View>
              <AppText variant="bodyMedium">{row.name}</AppText>
              <AppText variant="caption" color={lightColors.textSecondary}>
                {row.mrn} · {row.visit}
              </AppText>
            </View>
            <StatusBadge label={row.status} tone={row.statusTone} />
          </View>
          <View style={styles.rowBetween}>
            <AppText variant="caption" color={lightColors.textSecondary}>Time {row.time}</AppText>
            <AppText variant="small" color={lightColors.link} style={{ fontWeight: '600' }}>
              {locale === 'ne' ? 'चार्ट खोल्नुहोस् →' : 'Open chart →'}
            </AppText>
          </View>
        </Pressable>
        {row.status === 'Arrived' ? (
          <View style={{ paddingHorizontal: 14, paddingBottom: 10 }}>
            <Button
              label={locale === 'ne' ? 'चेक इन' : 'Check in'}
              variant="secondary"
              compact
              onPress={() => onNotice(`${row.name} checked in (synthetic).`)}
            />
          </View>
        ) : null}
      </View>
    );
  }
  return (
    <Pressable
      testID={`emr-queue-row-${row.id}`}
      accessibilityRole="button"
      accessibilityLabel={`Open chart for ${row.name}, ${row.status}`}
      onPress={onOpen}
      {...focusProps}
      style={({ pressed }) => [
        styles.tableRow,
        !first && { borderTopWidth: 1, borderTopColor: lightColors.borderDefault },
        { borderColor: lightColors.borderDefault, backgroundColor: pressed ? lightColors.bgSubtle : lightColors.bgSurface },
        focusStyle,
      ]}>
      <AppText variant="body" style={styles.colTime}>{row.time}</AppText>
      <View style={styles.colPatient}>
        <AppText variant="bodyMedium">{row.name}</AppText>
        <AppText variant="caption" color={lightColors.textSecondary}>{row.mrn}</AppText>
      </View>
      <AppText variant="body" color={lightColors.textSecondary} style={styles.colVisit}>{row.visit}</AppText>
      <View style={styles.colStatus}><StatusBadge label={row.status} tone={row.statusTone} /></View>
      <View style={styles.colAction}>
        <AppText variant="small" color={lightColors.link} style={{ fontWeight: '600' }}>
          {locale === 'ne' ? 'चार्ट खोल्नुहोस् →' : 'Open chart →'}
        </AppText>
      </View>
    </Pressable>
  );
}

function PatientContextBar({ name, mrn }: { name: string; mrn: string }) {
  const narrow = useIsNarrow();
  return (
    <Surface
      tone="subtle"
      testID="emr-patient-context"
      style={{
        gap: 4,
        flexDirection: narrow ? 'column' : 'row',
        alignItems: narrow ? 'flex-start' : 'center',
        justifyContent: 'space-between',
      }}>
      <View style={{ gap: 2, flex: 1, minWidth: 0, width: narrow ? '100%' : undefined }}>
        <View style={styles.inlineRow}>
          <AppText variant="h3">{name}</AppText>
          <StatusBadge label="Verified" tone="success" />
          <StatusBadge label="In visit" tone="info" />
        </View>
        <AppText variant="caption" color={lightColors.textSecondary} style={{ flexShrink: 1 }}>
          MRN {mrn} · DOB {patient.dob} · {patient.sex} · Central Clinic (Synthetic) · Allergies: {patient.allergies}
        </AppText>
      </View>
      {!narrow ? (
        <AppText variant="caption" color={lightColors.textTertiary}>
          Patient context stays pinned while scrolling
        </AppText>
      ) : null}
    </Surface>
  );
}

function ChartScreen({
  locale,
  patientName,
  patientMrn,
  tab,
  onTab,
  onBack,
  onOpenResult,
  onNotice,
  notice,
}: {
  locale: RefLocale;
  patientName: string;
  patientMrn: string;
  tab: ChartTab;
  onTab: (tab: ChartTab) => void;
  onBack: () => void;
  onOpenResult: () => void;
  onNotice: (message: string) => void;
  notice?: string;
}) {
  const narrow = useIsNarrow();
  const t = labels[locale];
  return (
    <View testID="emr-chart-screen" style={{ gap: 14 }}>
      <Button
        label={locale === 'ne' ? '← आजमा फर्कनुहोस्' : '← Back to Today'}
        variant="ghost"
        compact
        testID="emr-back-queue"
        onPress={onBack}
      />
      <PatientContextBar name={patientName} mrn={patientMrn} />
      {notice ? <NoticeBanner tone="info" message={notice} testID="emr-chart-notice" /> : null}
      <View accessibilityRole="tablist" accessibilityLabel="Patient chart sections" style={styles.tabRow}>
        {(['summary', 'results'] as ChartTab[]).map((key) => (
          <Pressable
            key={key}
            testID={`emr-chart-tab-${key}`}
            accessibilityRole="tab"
            accessibilityState={{ selected: tab === key }}
            onPress={() => onTab(key)}
            style={[styles.chartTab, tab === key && { borderBottomColor: lightColors.primaryBg }]}>
            <AppText variant="label" color={tab === key ? lightColors.primaryBg : lightColors.textSecondary}>
              {key === 'summary'
                ? locale === 'ne'
                  ? 'सारांश'
                  : 'Summary'
                : `${t['nav.results']} · ${locale === 'ne' ? '२ असमीक्षित' : '2 unreviewed'}`}
            </AppText>
          </Pressable>
        ))}
      </View>
      {tab === 'summary' ? (
        <>
          <Surface style={{ gap: 10 }}>
            <View style={styles.rowBetween}>
              <AppText variant="h3">Vital signs · latest</AppText>
              <Button label="Add reading" variant="secondary" compact onPress={() => onNotice('Reading entry is outside this reference flow.')} />
            </View>
            <View style={styles.vitalsGrid}>
              {chartSummary.vitals.map((vital) => (
                <View key={vital.label} style={[styles.vitalCard, { borderColor: lightColors.borderDefault, width: narrow ? '47%' : '23%' }]}>
                  <AppText variant="caption" color={lightColors.textSecondary}>{vital.label}</AppText>
                  <AppText variant="numeric" style={{ fontSize: 24, lineHeight: 28 }}>{vital.value} <AppText variant="caption" color={lightColors.textSecondary}>{vital.unit}</AppText></AppText>
                  <AppText variant="caption" color={lightColors.textTertiary}>{vital.note}</AppText>
                </View>
              ))}
            </View>
          </Surface>
          <View style={{ flexDirection: narrow ? 'column' : 'row', gap: 14 }}>
            <Surface style={{ flex: 1, gap: 8 }}>
              <AppText variant="h3">Active problems</AppText>
              {chartSummary.problems.map((problem) => (
                <AppText key={problem} variant="body">{problem}</AppText>
              ))}
              <Button label="Start visit" testID="emr-start-visit" compact onPress={() => onNotice('Start visit is outside this reference flow.')} />
            </Surface>
            <Surface style={{ flex: 1, gap: 8 }}>
              <AppText variant="h3">Medications</AppText>
              {chartSummary.medications.map((med) => (
                <View key={med.name} style={{ gap: 2 }}>
                  <AppText variant="bodyMedium">{med.name}</AppText>
                  <AppText variant="caption" color={lightColors.textSecondary}>{med.dose}</AppText>
                </View>
              ))}
            </Surface>
          </View>
          <Surface tone="subtle" style={{ gap: 8 }}>
            <AppText variant="h3">Schedule · next slots</AppText>
            {scheduleSlots.map((slot) => (
              <View key={slot.time} style={styles.rowBetween}>
                <AppText variant="body">{slot.time}</AppText>
                <StatusBadge label={slot.status} tone={slot.statusTone} />
              </View>
            ))}
          </Surface>
        </>
      ) : (
        <View testID="emr-results-tab" style={{ gap: 12 }}>
          {unreviewedResults.map((result) => (
            <Surface key={result.id} style={{ gap: 8 }}>
              <View style={styles.rowBetween}>
                <View style={{ flex: 1, gap: 2 }}>
                  <AppText variant="bodyMedium">{result.title}</AppText>
                  <AppText variant="caption" color={lightColors.textSecondary}>{result.when} · {result.summary}</AppText>
                </View>
                <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                  <StatusBadge label={result.badge} tone={result.badgeTone} />
                  <StatusBadge label={result.status} tone="warning" />
                </View>
              </View>
              {result.id === 'hba1c' ? (
                <Button label="Review corrected result" testID="emr-result-open" compact onPress={onOpenResult} />
              ) : (
                <Button label="Open result" variant="secondary" compact onPress={() => onNotice('Only the corrected HbA1c result is interactive in this reference flow.')} />
              )}
            </Surface>
          ))}
        </View>
      )}
    </View>
  );
}

function ResultReviewScreen({
  locale,
  patientName,
  patientMrn,
  acknowledged,
  onAcknowledge,
  releaseError,
  released,
  simulateFailure,
  onSimulateFailure,
  onRelease,
  onBack,
  onBackToQueue,
}: {
  locale: RefLocale;
  patientName: string;
  patientMrn: string;
  acknowledged: boolean;
  onAcknowledge: () => void;
  releaseError?: string;
  released: boolean;
  simulateFailure: boolean;
  onSimulateFailure: () => void;
  onRelease: () => void;
  onBack: () => void;
  onBackToQueue: () => void;
}) {
  const narrow = useIsNarrow();
  return (
    <View testID="emr-result-review" style={{ gap: 14 }}>
      <Button
        label={locale === 'ne' ? '← चार्टमा फर्कनुहोस्' : '← Back to chart'}
        variant="ghost"
        compact
        testID="emr-result-back"
        onPress={onBack}
      />
      <PatientContextBar name={patientName} mrn={patientMrn} />
      <PageHeader
        title={locale === 'ne' ? 'HbA1c — सच्याइएको रिपोर्ट' : resultDetails.title}
        subtitle={`${resultDetails.source} · Collected ${resultDetails.collected}`}
      />
      <NoticeBanner tone="warning" testID="emr-result-corrected" message={resultDetails.note} />
      {released ? (
        <NoticeBanner
          tone="success"
          testID="emr-result-released"
          message={`Result released to patient record. Reviewer: ${resultDetails.reviewer} · synthetic timestamp just now.`}
          action={
            <Button
              label={locale === 'ne' ? 'आजमा फर्कनुहोस्' : 'Back to Today'}
              variant="secondary"
              compact
              testID="emr-result-done-queue"
              onPress={onBackToQueue}
            />
          }
        />
      ) : null}
      {releaseError ? <NoticeBanner tone="critical" testID="emr-result-error" message={releaseError} /> : null}
      <Surface style={{ padding: 0, overflow: 'hidden' }}>
        {!narrow ? (
          <View style={[styles.tableHead, { backgroundColor: lightColors.bgSubtle, borderBottomColor: lightColors.borderDefault }]}>
            <AppText variant="caption" color={lightColors.textSecondary} style={[styles.resultColLabel, styles.headText]}>TEST</AppText>
            <AppText variant="caption" color={lightColors.textSecondary} style={[styles.resultColValue, styles.headText]}>VALUE</AppText>
            <AppText variant="caption" color={lightColors.textSecondary} style={[styles.resultColRef, styles.headText]}>REFERENCE</AppText>
            <AppText variant="caption" color={lightColors.textSecondary} style={[styles.resultColFlag, styles.headText]}>FLAG</AppText>
          </View>
        ) : null}
        {resultDetails.rows.map((row, index) => (
          <View
            key={row.label}
            style={[
              narrow ? styles.cardRow : styles.tableRow,
              narrow && { flexDirection: 'column' },
              index > 0 && { borderTopWidth: 1, borderTopColor: lightColors.borderDefault },
              { borderColor: lightColors.borderDefault },
            ]}>
            <View style={!narrow && styles.resultColLabel}>
              <AppText variant="bodyMedium">{row.label}</AppText>
              {row.correctedFrom ? (
                <AppText variant="caption" color={lightColors.warningText}>
                  Corrected from {row.correctedFrom}
                </AppText>
              ) : null}
            </View>
            <AppText variant="body" style={!narrow && styles.resultColValue}>{row.value}</AppText>
            <AppText variant="small" color={lightColors.textSecondary} style={!narrow && styles.resultColRef}>{row.reference}</AppText>
            <View style={!narrow && styles.resultColFlag}>
              <StatusBadge label={row.flag} tone={row.flag === 'High' ? 'warning' : 'neutral'} />
            </View>
          </View>
        ))}
      </Surface>
      <Surface style={{ gap: 12 }}>
        <Pressable
          testID="emr-result-ack"
          accessibilityRole="checkbox"
          accessibilityState={{ checked: acknowledged }}
          accessibilityLabel="Acknowledge the corrected value"
          {...({ 'aria-checked': acknowledged } as object)}
          onPress={onAcknowledge}
          style={[styles.checkRow, { borderColor: acknowledged ? lightColors.primaryBg : lightColors.borderStrong, backgroundColor: acknowledged ? lightColors.primarySubtleBg : lightColors.bgSurface }]}>
          <View style={[styles.checkbox, { borderColor: lightColors.primaryBg, backgroundColor: acknowledged ? lightColors.primaryBg : lightColors.bgSurface }]}>
            {acknowledged ? <AppText variant="caption" color={lightColors.primaryText}>✓</AppText> : null}
          </View>
          <AppText variant="body" style={{ flex: 1 }}>
            {`I've reviewed the corrected value (${acknowledged ? 'checked' : 'not checked'})`}
          </AppText>
        </Pressable>
        <View style={styles.actionsRow}>
          <Button
            label={locale === 'ne' ? 'बिरामीलाई नतिजा जारी गर्नुहोस्' : 'Release result to patient'}
            testID="emr-result-release"
            onPress={onRelease}
            disabled={released}
          />
          <Button
            label={simulateFailure ? 'Failure armed' : 'Simulate release failure'}
            variant="ghost"
            compact
            testID="emr-simulate-release-failure"
            onPress={onSimulateFailure}
          />
        </View>
        {simulateFailure ? (
          <AppText variant="caption" color={lightColors.warningText}>
            Next release will simulate a network failure (fixture control).
          </AppText>
        ) : null}
        <AppText variant="caption" color={lightColors.textTertiary}>
          Release is a governed clinical action; this reference flow records a synthetic release confirmation only.
        </AppText>
      </Surface>
    </View>
  );
}

const styles = StyleSheet.create({
  topBar: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 10, borderBottomWidth: 1, flexWrap: 'wrap' },
  tableHead: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, paddingVertical: 8, borderBottomWidth: 1 },
  headText: { fontWeight: '700', letterSpacing: 0.5 },
  tableRow: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, minHeight: 52, gap: 8 },
  cardRow: { paddingHorizontal: 0, paddingVertical: 0, gap: 0 },
  narrowRowPressable: { paddingHorizontal: 14, paddingVertical: 12, gap: 8 },
  colTime: { width: 56 },
  colPatient: { flex: 2, minWidth: 0 },
  colVisit: { flex: 1.2 },
  colStatus: { width: 96 },
  colAction: { width: 120 },
  resultColLabel: { flex: 2 },
  resultColValue: { width: 120 },
  resultColRef: { width: 110 },
  resultColFlag: { width: 90 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' },
  inlineRow: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  actionsRow: { flexDirection: 'row', gap: 8, flexWrap: 'wrap', alignItems: 'center' },
  tabRow: { flexDirection: 'row', gap: 4, borderBottomWidth: 1, borderBottomColor: lightColors.borderDefault },
  chartTab: { paddingHorizontal: 12, paddingVertical: 10, borderBottomWidth: 2, borderBottomColor: 'transparent' },
  vitalsGrid: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  vitalCard: { borderWidth: 1, borderRadius: px(radius.lg), padding: 10, gap: 2 },
  checkRow: { flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 1, borderRadius: px(radius.md), padding: 10 },
  checkbox: { width: 20, height: 20, borderRadius: 4, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
});
