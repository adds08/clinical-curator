import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import type { DestinationId, ProductRole } from '@/navigation/destinations';
import { lightColors, px, radius } from '@/ui/v2/theme';
import {
  AppText,
  Button,
  NoticeBanner,
  PageHeader,
  StatusBadge,
  Surface,
  TextField,
  useFocusRing,
  useIsNarrow,
} from '@/ui/v2/primitives';
import { StaffRail } from '@/ui/v2/navigation';
import { verificationEvidence, verificationRequests, type VerificationRequest } from './fixtures';
import { readUrlParams, updateUrlParams, usePopState, type RefLocale } from './url-state';

type OpsStep = 'list' | 'evidence' | 'decision' | 'done';
type DecisionIntent = 'approve' | 'changes' | 'reject';
const OPS_STEPS: OpsStep[] = ['list', 'evidence', 'decision', 'done'];

const ROLE: ProductRole = 'hospital_admin';

export function OpsFlow({ locale = 'en' }: { locale?: RefLocale }) {
  const initial = readUrlParams();
  const initialScreen = initial.get('screen');
  const initialRequest = verificationRequests.find((r) => r.id === initial.get('request'));
  const initialIntentRaw = initial.get('intent');
  const initialIntent: DecisionIntent =
    initialIntentRaw === 'changes' || initialIntentRaw === 'reject' ? initialIntentRaw : 'approve';
  const initialStep: OpsStep =
    initialScreen && OPS_STEPS.includes(initialScreen as OpsStep) && initialScreen !== 'list' && initialRequest
      ? (initialScreen as OpsStep)
      : 'list';
  const [step, setStep] = useState<OpsStep>(initialStep);
  const [selected, setSelected] = useState<VerificationRequest | undefined>(
    initialStep === 'list' ? undefined : initialRequest,
  );
  const [intent, setIntent] = useState<DecisionIntent>(initialIntent);
  const [note, setNote] = useState('');
  const [listError, setListError] = useState(false);
  const [decisionError, setDecisionError] = useState<string | undefined>();
  const [simulateDecisionFailure, setSimulateDecisionFailure] = useState(false);
  const [decisions, setDecisions] = useState<Record<string, DecisionIntent>>({});
  const [notice, setNotice] = useState<string | undefined>();
  const narrow = useIsNarrow();

  const activeId: DestinationId = 'ops.workQueue';

  usePopState((params) => {
    const screen = params.get('screen');
    const request = verificationRequests.find((r) => r.id === params.get('request'));
    const rawIntent = params.get('intent');
    const nextIntent: DecisionIntent = rawIntent === 'changes' || rawIntent === 'reject' ? rawIntent : 'approve';
    const valid: OpsStep =
      screen && OPS_STEPS.includes(screen as OpsStep) && screen !== 'list' && request ? (screen as OpsStep) : 'list';
    setSelected(valid === 'list' ? undefined : request);
    setIntent(nextIntent);
    setStep(valid);
    setListError(false);
    setDecisionError(undefined);
    setSimulateDecisionFailure(false);
    setNotice(undefined);
    if (valid === 'done' && request) {
      setDecisions((prev) => ({ ...prev, [request.id]: nextIntent }));
    }
  });

  const navigateRail = (id: DestinationId) => {
    setNotice(undefined);
    if (id === 'ops.people' || id === 'ops.workQueue') {
      setStep('list');
      updateUrlParams({ screen: 'list', request: undefined, intent: undefined });
      return;
    }
    setNotice('This destination is mapped in the registry; only the verification reference flow is implemented here.');
  };

  const openEvidence = (request: VerificationRequest) => {
    setSelected(request);
    setIntent('approve');
    setNote('');
    setDecisionError(undefined);
    setSimulateDecisionFailure(false);
    setStep('evidence');
    updateUrlParams({ screen: 'evidence', request: request.id, intent: undefined });
  };

  const goDecision = (choice: DecisionIntent) => {
    if (!selected) return;
    setIntent(choice);
    setDecisionError(undefined);
    setStep('decision');
    updateUrlParams({ screen: 'decision', request: selected.id, intent: choice });
  };

  const submitDecision = () => {
    if (intent !== 'approve' && note.trim().length < 10) {
      setDecisionError('Add a short reason (at least 10 characters) for the practitioner.');
      return;
    }
    if (simulateDecisionFailure) {
      setSimulateDecisionFailure(false);
      setDecisionError('Another reviewer recorded a decision. Refresh the request before deciding.');
      return;
    }
    if (!selected) return;
    setDecisions((prev) => ({ ...prev, [selected.id]: intent }));
    setDecisionError(undefined);
    setStep('done');
    updateUrlParams({ screen: 'done', request: selected.id, intent });
  };

  const content =
    step === 'list' ? (
      <VerificationList
        locale={locale}
        decisions={decisions}
        error={listError}
        notice={notice}
        onSimulateError={() => setListError(true)}
        onRetry={() => setListError(false)}
        onOpen={openEvidence}
      />
    ) : step === 'evidence' && selected ? (
      <EvidenceScreen
        locale={locale}
        request={selected}
        onBack={() => {
          setStep('list');
          updateUrlParams({ screen: 'list', request: undefined, intent: undefined });
        }}
        onDecision={goDecision}
      />
    ) : step === 'decision' && selected ? (
      <DecisionScreen
        locale={locale}
        request={selected}
        intent={intent}
        onIntent={(choice) => {
          setIntent(choice);
          setDecisionError(undefined);
          updateUrlParams({ intent: choice }, { replace: true });
        }}
        note={note}
        onNote={setNote}
        error={decisionError}
        simulateFailure={simulateDecisionFailure}
        onSimulateFailure={() => setSimulateDecisionFailure(true)}
        onSubmit={submitDecision}
        onBack={() => {
          setStep('evidence');
          updateUrlParams({ screen: 'evidence', request: selected.id, intent: undefined });
        }}
      />
    ) : selected ? (
      <DoneScreen
        locale={locale}
        request={selected}
        intent={intent}
        onBack={() => {
          setStep('list');
          setNotice('Decision recorded in the synthetic audit trail.');
          updateUrlParams({ screen: 'list', request: undefined, intent: undefined });
        }}
      />
    ) : null;

  return (
    <View style={{ flex: 1, backgroundColor: lightColors.bgCanvas }}>
      <View style={[styles.topBar, { borderBottomColor: lightColors.borderDefault, backgroundColor: lightColors.bgSurface }]}>
        <View style={{ flex: 1, gap: 2 }}>
          <AppText variant="label" color={lightColors.textSecondary}>
            Environment: Synthetic · Organization: Clinical Curator Demo Hospital ▾
          </AppText>
          <AppText variant="small" color={lightColors.textTertiary}>
            Ops console · hospital administration
          </AppText>
        </View>
        <StatusBadge label="Admin · Tenant workspace" tone="neutral" />
      </View>
      <View style={{ flex: 1, flexDirection: narrow ? 'column' : 'row' }}>
        <StaffRail role={ROLE} activeId={activeId} onNavigate={navigateRail} surface="ops" narrow={narrow} testIDPrefix="ops-nav" locale={locale} />
        <ScrollView style={{ flex: 1 }} contentContainerStyle={{ alignItems: 'center', paddingVertical: 16 }}>
          <View style={{ width: '100%', maxWidth: 1120, paddingHorizontal: narrow ? 16 : 24, gap: 16 }}>{content}</View>
        </ScrollView>
      </View>
    </View>
  );
}

function VerificationList({
  locale,
  decisions,
  error,
  notice,
  onSimulateError,
  onRetry,
  onOpen,
}: {
  locale: RefLocale;
  decisions: Record<string, DecisionIntent>;
  error: boolean;
  notice?: string;
  onSimulateError: () => void;
  onRetry: () => void;
  onOpen: (request: VerificationRequest) => void;
}) {
  const narrow = useIsNarrow();
  return (
    <View testID="ops-verification-list" style={{ gap: 14 }}>
      <PageHeader
        title={locale === 'ne' ? `कार्य सूची · प्रमाणीकरण` : 'Work queue · Verification'}
        subtitle={
          locale === 'ne'
            ? 'व्यक्तिहरू › प्रमाणीकरण · प्रमाण-पत्र जाँच · ३ अनुरोध'
            : 'People › Verification · credentialing · 3 requests'
        }
        actions={
          <>
            <Button label="Simulate load failure" variant="ghost" compact testID="ops-simulate-load-failure" onPress={onSimulateError} />
          </>
        }
      />
      {notice ? <NoticeBanner tone="success" message={notice} testID="ops-notice" /> : null}
      {error ? (
        <Surface testID="ops-list-error" style={{ gap: 10, borderColor: lightColors.criticalText }}>
          <AppText variant="h3" color={lightColors.criticalText}>
            Could not load the verification queue
          </AppText>
          <AppText variant="small" color={lightColors.textSecondary}>
            Retry to reload. No decisions were changed.
          </AppText>
          <Button label="Retry" testID="ops-retry-list" onPress={onRetry} />
        </Surface>
      ) : (
        <Surface style={{ padding: 0, overflow: 'hidden' }}>
          {!narrow ? (
            <View style={[styles.tableHead, { backgroundColor: lightColors.bgSubtle, borderBottomColor: lightColors.borderDefault }]}>
              <AppText variant="caption" color={lightColors.textSecondary} style={[styles.colPerson, styles.headText]}>PRACTITIONER</AppText>
              <AppText variant="caption" color={lightColors.textSecondary} style={[styles.colCouncil, styles.headText]}>COUNCIL / ID</AppText>
              <AppText variant="caption" color={lightColors.textSecondary} style={[styles.colSubmitted, styles.headText]}>SUBMITTED</AppText>
              <AppText variant="caption" color={lightColors.textSecondary} style={[styles.colStatus, styles.headText]}>STATUS</AppText>
              <AppText variant="caption" color={lightColors.textSecondary} style={[styles.colAction, styles.headText]}>NEXT ACTION</AppText>
            </View>
          ) : null}
          {verificationRequests.map((request, index) => (
            <VerificationRow
              key={request.id}
              locale={locale}
              request={request}
              index={index}
              decided={decisions[request.id]}
              narrow={narrow}
              onOpen={onOpen}
            />
          ))}
        </Surface>
      )}
      <AppText variant="caption" color={lightColors.textTertiary}>
        Verification lives under People with a direct queue link; connection failures and failed imports also surface here as severity-ordered work items.
      </AppText>
    </View>
  );
}

function VerificationRow({
  locale,
  request,
  index,
  decided,
  narrow,
  onOpen,
}: {
  locale: RefLocale;
  request: VerificationRequest;
  index: number;
  decided?: DecisionIntent;
  narrow: boolean;
  onOpen: (request: VerificationRequest) => void;
}) {
  const { focusProps, focusStyle } = useFocusRing();
  if (narrow) {
    return (
      <View
        style={[
          styles.cardRow,
          index > 0 && { borderTopWidth: 1, borderTopColor: lightColors.borderDefault },
          { borderColor: lightColors.borderDefault, backgroundColor: lightColors.bgSurface },
        ]}>
        <Pressable
          testID={`ops-verif-row-${index}`}
          accessibilityRole="button"
          accessibilityLabel={`Open verification evidence for ${request.name}`}
          onPress={() => onOpen(request)}
          {...focusProps}
          style={[styles.narrowRowPressable, focusStyle]}>
          <View style={styles.rowBetween}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <AppText variant="bodyMedium">{request.name}</AppText>
              <AppText variant="caption" color={lightColors.textSecondary}>
                {request.council} · {request.councilId}
              </AppText>
            </View>
            <StatusBadge label={request.status} tone={request.statusTone} />
          </View>
          <AppText variant="caption" color={lightColors.textSecondary}>
            Submitted {request.submitted} · {request.age} old
          </AppText>
        </Pressable>
        <View style={{ paddingHorizontal: 14, paddingBottom: 12 }}>
          <Button
            label={decided ? 'View' : locale === 'ne' ? 'प्रमाण हेर्नुहोस्' : 'Review evidence'}
            compact
            onPress={() => onOpen(request)}
          />
        </View>
      </View>
    );
  }
  return (
    <Pressable
      testID={`ops-verif-row-${index}`}
      accessibilityRole="button"
      accessibilityLabel={`Open verification evidence for ${request.name}`}
      onPress={() => onOpen(request)}
      {...focusProps}
      style={[
        styles.tableRow,
        index > 0 && { borderTopWidth: 1, borderTopColor: lightColors.borderDefault },
        { borderColor: lightColors.borderDefault, backgroundColor: lightColors.bgSurface },
        focusStyle,
      ]}>
      <View style={styles.colPerson}>
        <AppText variant="bodyMedium">{request.name}</AppText>
        <AppText variant="caption" color={lightColors.textSecondary}>{request.specialty}</AppText>
      </View>
      <View style={styles.colCouncil}>
        <AppText variant="small">{request.council}</AppText>
        <AppText variant="caption" color={lightColors.textSecondary}>{request.councilId}</AppText>
      </View>
      <View style={styles.colSubmitted}>
        <AppText variant="small">{request.submitted}</AppText>
        <AppText variant="caption" color={lightColors.textTertiary}>{request.age} old</AppText>
      </View>
      <View style={styles.colStatus}>
        <StatusBadge label={decided ? `Decided: ${decided}` : request.status} tone={decided ? 'success' : request.statusTone} />
      </View>
      <View style={styles.colAction}>
        <AppText variant="small" color={lightColors.link} style={{ fontWeight: '600' }}>
          {locale === 'ne' ? 'प्रमाण हेर्नुहोस् →' : 'Review evidence →'}
        </AppText>
      </View>
    </Pressable>
  );
}

function EvidenceScreen({
  locale,
  request,
  onBack,
  onDecision,
}: {
  locale: RefLocale;
  request: VerificationRequest;
  onBack: () => void;
  onDecision: (intent: DecisionIntent) => void;
}) {
  const narrow = useIsNarrow();
  return (
    <View testID="ops-evidence" style={{ gap: 14 }}>
      <Button
        label={locale === 'ne' ? '← प्रमाणीकरण सूचीमा फर्कनुहोस्' : '← Back to verification list'}
        variant="ghost"
        compact
        testID="ops-evidence-back"
        onPress={onBack}
      />
      <PageHeader
        title={locale === 'ne' ? `${request.name} — प्रमाणीकरण प्रमाण` : `${request.name} — verification evidence`}
        subtitle={`${request.council} · ${request.councilId} · ${request.facility}`}
        actions={<StatusBadge label={request.status} tone={request.statusTone} />}
      />
      <Surface style={{ gap: 6 }}>
        <AppText variant="label" color={lightColors.textSecondary}>PRACTITIONER</AppText>
        <AppText variant="h3">{request.name}</AppText>
        <AppText variant="body" color={lightColors.textSecondary}>
          {request.specialty} · submitted {request.submitted} · {request.age} old
        </AppText>
      </Surface>
      <Surface style={{ padding: 0, overflow: 'hidden' }}>
        <View style={{ padding: 14, borderBottomWidth: 1, borderBottomColor: lightColors.borderDefault }}>
          <AppText variant="h3">Evidence checklist</AppText>
        </View>
        {verificationEvidence.map((item, index) => (
          <View
            key={item.id}
            testID={`ops-evidence-item-${index}`}
            style={[
              narrow ? styles.cardRow : styles.evidenceRow,
              index > 0 && { borderTopWidth: 1, borderTopColor: lightColors.borderDefault },
            ]}>
            <View style={{ flex: 1, gap: 2 }}>
              <AppText variant="bodyMedium">{item.document}</AppText>
              <AppText variant="caption" color={lightColors.textSecondary}>{item.detail}</AppText>
            </View>
            <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
              <StatusBadge label={item.state} tone={item.tone} />
              <Button label="View document (synthetic)" variant="ghost" compact onPress={() => undefined} />
            </View>
          </View>
        ))}
      </Surface>
      <NoticeBanner tone="info" message="Verification decision compares submitted evidence with council records. Identity approval never grants clinical privileges by itself." />
      <Surface style={{ gap: 10 }}>
        <AppText variant="h3">Decision</AppText>
        <AppText variant="small" color={lightColors.textSecondary}>
          Choose an outcome, then record a reason where required. Sensitive credential decisions require an accountable reviewer.
        </AppText>
        <View style={styles.actionsRow}>
          <Button
            label={locale === 'ne' ? 'प्रमाणीकरण स्वीकृत गर्नुहोस्' : 'Approve verification'}
            testID="ops-decision-approve"
            onPress={() => onDecision('approve')}
          />
          <Button
            label={locale === 'ne' ? 'परिवर्तन अनुरोध गर्नुहोस्' : 'Request changes'}
            variant="secondary"
            testID="ops-decision-changes"
            onPress={() => onDecision('changes')}
          />
          <Button
            label={locale === 'ne' ? 'अस्वीकार गर्नुहोस्' : 'Reject'}
            variant="danger"
            testID="ops-decision-reject"
            onPress={() => onDecision('reject')}
          />
        </View>
      </Surface>
    </View>
  );
}

function DecisionScreen({
  locale,
  request,
  intent,
  onIntent,
  note,
  onNote,
  error,
  simulateFailure,
  onSimulateFailure,
  onSubmit,
  onBack,
}: {
  locale: RefLocale;
  request: VerificationRequest;
  intent: DecisionIntent;
  onIntent: (intent: DecisionIntent) => void;
  note: string;
  onNote: (value: string) => void;
  error?: string;
  simulateFailure: boolean;
  onSimulateFailure: () => void;
  onSubmit: () => void;
  onBack: () => void;
}) {
  const intentLabel: Record<DecisionIntent, string> = {
    approve: 'Approve verification',
    changes: 'Request changes',
    reject: 'Reject verification',
  };
  return (
    <View testID="ops-decision" style={{ gap: 14 }}>
      <Button label="← Back to evidence" variant="ghost" compact testID="ops-decision-back" onPress={onBack} />
      <PageHeader title="Record verification decision" subtitle={`${request.name} · ${request.councilId}`} />
      <Surface style={{ gap: 12 }}>
        <AppText variant="label" color={lightColors.textSecondary}>OUTCOME</AppText>
        <View style={styles.chips}>
          {(['approve', 'changes', 'reject'] as DecisionIntent[]).map((choice) => (
            <Button
              key={choice}
              testID={`ops-intent-${choice}`}
              label={intentLabel[choice]}
              variant={intent === choice ? 'primary' : 'secondary'}
              compact
              onPress={() => onIntent(choice)}
            />
          ))}
        </View>
        {error ? <NoticeBanner tone="critical" testID="ops-decision-error" message={error} /> : null}
        <TextField
          label={intent === 'approve' ? 'Reviewer note (optional)' : 'Reason for practitioner (required, min 10 characters)'}
          value={note}
          onChangeText={onNote}
          multiline
          testID="ops-decision-note"
          placeholder={intent === 'approve' ? 'Optional note for the record' : 'Explain what is needed or why the request is rejected'}
          error={intent !== 'approve' && note.length > 0 && note.trim().length < 10 ? 'At least 10 characters required.' : undefined}
        />
        <View style={styles.actionsRow}>
          <Button label="Record decision" testID="ops-decision-submit" onPress={onSubmit} />
          <Button
            label={simulateFailure ? 'Conflict armed' : 'Simulate decision conflict'}
            variant="ghost"
            compact
            testID="ops-simulate-decision-failure"
            onPress={onSimulateFailure}
          />
        </View>
        {simulateFailure ? (
          <AppText variant="caption" color={lightColors.warningText}>
            Next submit will simulate another reviewer recording a decision (fixture control).
          </AppText>
        ) : null}
        <AppText variant="caption" color={lightColors.textTertiary}>
          Decision is written with reviewer identity, timestamp and audit event. This reference flow stores the decision locally only.
        </AppText>
      </Surface>
    </View>
  );
}

function DoneScreen({
  locale,
  request,
  intent,
  onBack,
}: {
  locale: RefLocale;
  request: VerificationRequest;
  intent: DecisionIntent;
  onBack: () => void;
}) {
  const outcome: Record<DecisionIntent, { title: string; tone: 'success' | 'warning' | 'critical' | 'info'; message: string }> = {
    approve: { title: 'Verification approved', tone: 'success', message: 'Practitioner identity verified. Facility privileges remain controlled by the facility administrator.' },
    changes: { title: 'Changes requested', tone: 'warning', message: 'The practitioner has been asked for the missing evidence. The request stays open.' },
    reject: { title: 'Verification rejected', tone: 'critical', message: 'The decision and reason were recorded. The practitioner can contact the verification team to appeal.' },
  };
  const result = outcome[intent];
  return (
    <View testID="ops-decision-done" style={{ gap: 14 }}>
      <PageHeader title={result.title} subtitle={`${request.name} · ${request.councilId}`} />
      <NoticeBanner tone={result.tone} message={result.message} />
      <Surface style={{ gap: 8 }}>
        <AppText variant="label" color={lightColors.textSecondary}>SYNTHETIC AUDIT RECORD</AppText>
        <AppText variant="body">PractitionerVerification/{request.id} · actor Ops Admin · outcome {intent} · timestamp just now</AppText>
        <AppText variant="caption" color={lightColors.textTertiary}>
          Real decisions write AuditEvent and are visible in Ops → Audit.
        </AppText>
        <Button label="Back to verification list" testID="ops-done-list" onPress={onBack} />
      </Surface>
    </View>
  );
}

const styles = StyleSheet.create({
  topBar: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 10, borderBottomWidth: 1, flexWrap: 'wrap' },
  tableHead: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, paddingVertical: 8, borderBottomWidth: 1 },
  headText: { fontWeight: '700', letterSpacing: 0.5 },
  tableRow: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, minHeight: 58, gap: 8 },
  cardRow: { paddingHorizontal: 0, paddingVertical: 0, gap: 0 },
  narrowRowPressable: { paddingHorizontal: 14, paddingVertical: 12, gap: 8 },
  evidenceRow: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, paddingVertical: 12, gap: 10 },
  colPerson: { flex: 2, minWidth: 0 },
  colCouncil: { flex: 2, minWidth: 0 },
  colSubmitted: { width: 110 },
  colStatus: { width: 150 },
  colAction: { width: 130 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' },
  actionsRow: { flexDirection: 'row', gap: 8, flexWrap: 'wrap', alignItems: 'center' },
  chips: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
});

void px;
void radius;
