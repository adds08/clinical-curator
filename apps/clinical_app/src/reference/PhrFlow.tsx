import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { findDestination, type DestinationId } from '@/navigation/destinations';
import { labels } from '@/i18n/labels.generated';
import { lightColors, spacing, px, radius } from '@/ui/v2/theme';
import {
  AppText,
  Button,
  NoticeBanner,
  PageHeader,
  Screen,
  StatusBadge,
  Surface,
  TextField,
  useIsNarrow,
} from '@/ui/v2/primitives';
import { PhrTabBar } from '@/ui/v2/navigation';
import { phrAppointments, phrMessages, phrResults, phrSlots, patient } from './fixtures';
import { readUrlParams, updateUrlParams, usePopState, type RefLocale } from './url-state';

type PhrStep = 'home' | 'book' | 'receipt' | 'appointments' | 'records' | 'messages' | 'emergency';
const PHR_STEPS: PhrStep[] = ['home', 'book', 'receipt', 'appointments', 'records', 'messages', 'emergency'];

export function PhrFlow({ locale = 'en' }: { locale?: RefLocale }) {
  const initial = readUrlParams();
  const initialScreen = initial.get('screen');
  const initialSlot = initial.get('slot') ?? undefined;
  const initialService = initial.get('service') ?? 'General medicine';
  const initialReason = initial.get('reason') ?? '';
  const initialReceipt =
    initialScreen === 'receipt' && initialSlot
      ? { slotId: initialSlot, service: initialService, reason: initialReason }
      : undefined;
  const [step, setStep] = useState<PhrStep>(() =>
    initialReceipt
      ? 'receipt'
      : initialScreen && PHR_STEPS.includes(initialScreen as PhrStep)
        ? (initialScreen as PhrStep)
        : 'home',
  );
  const [selectedSlot, setSelectedSlot] = useState<string | undefined>(initialSlot);
  const [selectedService, setSelectedService] = useState(initialService);
  const [reason, setReason] = useState(initialReason);
  const [simulateFailure, setSimulateFailure] = useState(false);
  const [bookingError, setBookingError] = useState<string | undefined>();
  const [notice, setNotice] = useState<string | undefined>();
  const [receipt, setReceipt] = useState<{ slotId: string; service: string; reason: string } | undefined>(
    initialReceipt,
  );
  const narrow = useIsNarrow();
  const t = labels[locale];

  usePopState((params) => {
    const screen = params.get('screen');
    const valid = screen && PHR_STEPS.includes(screen as PhrStep) ? (screen as PhrStep) : 'home';
    const slot = params.get('slot') ?? undefined;
    const service = params.get('service') ?? 'General medicine';
    const why = params.get('reason') ?? '';
    setSelectedSlot(slot);
    setSelectedService(service);
    setReason(why);
    setBookingError(undefined);
    setSimulateFailure(false);
    setNotice(undefined);
    if (valid === 'receipt') {
      if (!slot) {
        setReceipt(undefined);
        setStep('home');
        return;
      }
      setReceipt({ slotId: slot, service, reason: why });
      setStep('receipt');
    } else {
      setReceipt(undefined);
      setStep(valid);
    }
  });

  const pushScreen = (next: PhrStep, extra: Record<string, string | undefined> = {}) => {
    updateUrlParams({ screen: next, ...extra });
    setStep(next);
  };

  const activeTab: DestinationId =
    step === 'appointments' || step === 'book' || step === 'receipt'
      ? 'phr.appointments'
      : step === 'records'
        ? 'phr.records'
        : step === 'messages'
          ? 'phr.messages'
          : 'phr.home';

  const goTab = (id: DestinationId) => {
    setNotice(undefined);
    setBookingError(undefined);
    const mapping: Partial<Record<DestinationId, PhrStep>> = {
      'phr.home': 'home',
      'phr.appointments': 'appointments',
      'phr.records': 'records',
      'phr.messages': 'messages',
    };
    const next = mapping[id];
    if (!next) return;
    setReceipt(undefined);
    setSelectedSlot(undefined);
    setReason('');
    pushScreen(next, { slot: undefined, service: undefined, reason: undefined });
  };

  const selectSlot = (slotId: string) => {
    setSelectedSlot(slotId);
    setBookingError(undefined);
    updateUrlParams({ slot: slotId }, { replace: true });
  };

  const confirmBooking = () => {
    if (!selectedSlot) return;
    if (simulateFailure) {
      setSimulateFailure(false);
      setBookingError('That time was just taken. Choose another slot or retry.');
      return;
    }
    const slot = phrSlots.find((s) => s.id === selectedSlot);
    if (!slot || !slot.available) {
      setBookingError('That slot is no longer available. Choose another time.');
      return;
    }
    const nextReceipt = { slotId: selectedSlot, service: selectedService, reason: reason.trim() };
    setReceipt(nextReceipt);
    pushScreen('receipt', {
      slot: selectedSlot,
      service: selectedService,
      reason: nextReceipt.reason || undefined,
    });
  };

  const content =
    step === 'book' ? (
      <BookScreen
        locale={locale}
        selectedSlot={selectedSlot}
        onSelectSlot={selectSlot}
        selectedService={selectedService}
        onSelectService={(service) => {
          setSelectedService(service);
          updateUrlParams({ service }, { replace: true });
        }}
        reason={reason}
        onReason={setReason}
        error={bookingError}
        simulateFailure={simulateFailure}
        onSimulateFailure={() => setSimulateFailure(true)}
        onConfirm={confirmBooking}
        onRetry={() => setBookingError(undefined)}
        onBack={() => {
          setBookingError(undefined);
          pushScreen('home', { slot: undefined, service: undefined, reason: undefined });
        }}
      />
    ) : step === 'receipt' && receipt ? (
      <ReceiptScreen
        locale={locale}
        receipt={receipt}
        onHome={() => {
          setReceipt(undefined);
          setSelectedSlot(undefined);
          setReason('');
          pushScreen('home', { slot: undefined, service: undefined, reason: undefined });
        }}
        onNotice={setNotice}
      />
    ) : step === 'appointments' ? (
      <AppointmentsScreen
        locale={locale}
        onBook={() => {
          updateUrlParams({ screen: 'book', slot: undefined, service: selectedService, reason: undefined });
          setStep('book');
        }}
      />
    ) : step === 'records' ? (
      <RecordsScreen onNotice={setNotice} />
    ) : step === 'messages' ? (
      <MessagesScreen />
    ) : step === 'emergency' ? (
      <EmergencyScreen
        locale={locale}
        onBack={() => pushScreen('home', { slot: undefined, service: undefined, reason: undefined })}
      />
    ) : (
      <PhrHome
        locale={locale}
        onBook={() => pushScreen('book', { slot: selectedSlot, service: selectedService })}
        onOpenAppointments={() => pushScreen('appointments', { slot: undefined, reason: undefined })}
        onOpenRecords={() => pushScreen('records', { slot: undefined, reason: undefined })}
        onOpenMessages={() => pushScreen('messages', { slot: undefined, reason: undefined })}
        onEmergency={() => pushScreen('emergency')}
        onNotice={setNotice}
      />
    );

  return (
    <View style={{ flex: 1, backgroundColor: lightColors.bgCanvas }}>
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ alignItems: 'center', paddingVertical: 16 }}>
        <View style={{ width: '100%', maxWidth: 760, paddingHorizontal: narrow ? 16 : 24, gap: 16 }}>
          <View style={styles.topRow}>
            <View style={[styles.personChip, { backgroundColor: lightColors.bgSurface, borderColor: lightColors.borderDefault }]}>
              <AppText variant="caption" color={lightColors.textSecondary}>
                Viewing: {patient.name} ▾
              </AppText>
            </View>
            <Button
              testID="phr-emergency"
              label={t['action.emergency']}
              icon="alert-circle-outline"
              variant="danger"
              compact
              onPress={() => pushScreen('emergency')}
            />
          </View>
          {notice ? (
            <NoticeBanner
              tone="info"
              message={notice}
              testID="phr-notice"
              action={<Button label="Dismiss" variant="ghost" compact onPress={() => setNotice(undefined)} />}
            />
          ) : null}
          {content}
        </View>
      </ScrollView>
      <View style={{ borderTopWidth: 1, borderTopColor: lightColors.borderDefault, backgroundColor: lightColors.bgSurface, alignItems: 'center' }}>
        <View style={{ width: '100%', maxWidth: 760 }}>
          <PhrTabBar activeId={activeTab} onNavigate={goTab} locale={locale} />
        </View>
      </View>
    </View>
  );
}

function PhrHome({
  locale,
  onBook,
  onOpenAppointments,
  onOpenRecords,
  onOpenMessages,
  onNotice,
}: {
  locale: RefLocale;
  onBook: () => void;
  onOpenAppointments: () => void;
  onOpenRecords: () => void;
  onOpenMessages: () => void;
  onEmergency?: () => void;
  onNotice: (message: string) => void;
}) {
  const t = labels[locale];
  return (
    <>
      <PageHeader
        title={locale === 'ne' ? `शुभ प्रभात, ${patient.firstName}` : `Good morning, ${patient.firstName}`}
        subtitle={locale === 'ne' ? `बुध १२ मे · ${patient.facility}` : `Wed 12 May · ${patient.facility}`}
      />
      <Surface testID="phr-home" style={{ gap: 8 }}>
        <AppText variant="label" color={lightColors.textSecondary}>
          NEXT APPOINTMENT · TOMORROW
        </AppText>
        <AppText variant="h2">10:30 AM · General medicine</AppText>
        <AppText variant="body" color={lightColors.textSecondary}>
          {patient.facility} · Outpatient building
        </AppText>
        <View style={styles.actionsRow}>
          <Button label="View appointment" testID="phr-view-appointment" onPress={onOpenAppointments} />
          <Button label="Directions" variant="secondary" onPress={() => onNotice('Directions opened for Central Clinic (Synthetic).')} />
        </View>
      </Surface>
      <View style={styles.actionsRow}>
        <Button label={t['action.bookAppointment']} testID="phr-book" icon="calendar-outline" onPress={onBook} />
        <Button label={locale === 'ne' ? 'रीडिङ थप्नुहोस्' : 'Add reading'} variant="secondary" onPress={() => onNotice('Device reading flow is not part of this reference flow.')} />
      </View>
      <Surface style={{ gap: 8 }}>
        <View style={styles.sectionRow}>
          <AppText variant="h3">Recent updates</AppText>
          <Button label="Records →" variant="ghost" compact onPress={onOpenRecords} />
        </View>
        {phrResults.slice(0, 2).map((result, index) => (
          <View key={result.id} style={[styles.listRow, index > 0 && styles.listDivider]}>
            <View style={{ flex: 1, gap: 2 }}>
              <AppText variant="bodyMedium">{result.title}</AppText>
              <AppText variant="caption" color={lightColors.textSecondary}>
                {result.value} · {result.when} · {result.where}
              </AppText>
            </View>
            <StatusBadge label={result.flag} tone={result.tone} />
          </View>
        ))}
        <View style={[styles.listRow, styles.listDivider]}>
          <View style={{ flex: 1, gap: 2 }}>
            <AppText variant="bodyMedium">Message from {phrMessages[0].from}</AppText>
            <AppText variant="caption" color={lightColors.textSecondary}>
              {phrMessages[0].subject} · {phrMessages[0].when}
            </AppText>
          </View>
          <Button label="Messages" variant="ghost" compact testID="phr-home-messages" onPress={onOpenMessages} />
        </View>
      </Surface>
      <View style={[styles.actionsRow, { marginBottom: 8 }]}>
        <Button label="Records" variant="secondary" testID="phr-home-records" onPress={onOpenRecords} />
        <Button label="Appointments" variant="secondary" testID="phr-home-appointments" onPress={onOpenAppointments} />
      </View>
      <AppText variant="caption" color={lightColors.textTertiary}>
        Account menu: Family members · Identity card · Payments & insurance · Connected devices · Language · Notifications · Privacy
      </AppText>
    </>
  );
}

function BookScreen({
  locale,
  selectedSlot,
  onSelectSlot,
  selectedService,
  onSelectService,
  reason,
  onReason,
  error,
  simulateFailure,
  onSimulateFailure,
  onConfirm,
  onRetry,
  onBack,
}: {
  locale: RefLocale;
  selectedSlot?: string;
  onSelectSlot: (id: string) => void;
  selectedService: string;
  onSelectService: (service: string) => void;
  reason: string;
  onReason: (value: string) => void;
  error?: string;
  simulateFailure: boolean;
  onSimulateFailure: () => void;
  onConfirm: () => void;
  onRetry: () => void;
  onBack: () => void;
}) {
  const narrow = useIsNarrow();
  return (
    <View testID="phr-book-screen" style={{ gap: 14 }}>
      <Button label={locale === 'ne' ? '← गृहमा फर्कनुहोस्' : '← Back to home'} variant="ghost" compact testID="phr-book-back" onPress={onBack} />
      <PageHeader
        title={labels[locale]['action.bookAppointment']}
        subtitle={locale === 'ne' ? 'सिंथेटिक उपलब्धता · Central Clinic (Synthetic)' : 'Synthetic availability · Central Clinic (Synthetic)'}
      />
      {error ? (
        <NoticeBanner
          tone="critical"
          testID="phr-book-error"
          message={error}
          action={<Button label="Try another time" variant="secondary" compact testID="phr-retry-booking" onPress={onRetry} />}
        />
      ) : null}
      <Surface style={{ gap: 10 }}>
        <AppText variant="h3">1. Service</AppText>
        <View style={styles.chips}>
          {['General medicine', 'Follow-up'].map((service, index) => {
            const on = selectedService === service;
            return (
              <Button
                key={service}
                testID={`phr-service-${index}`}
                label={service}
                variant={on ? 'primary' : 'secondary'}
                compact
                onPress={() => onSelectService(service)}
              />
            );
          })}
        </View>
        <AppText variant="h3" style={{ marginTop: 8 }}>
          2. Choose a time
        </AppText>
        {phrSlots.map((slot, index) => {
          const on = selectedSlot === slot.id;
          return (
            <View
              key={slot.id}
              style={[
                styles.slotRow,
                narrow && { flexDirection: 'column', alignItems: 'stretch' },
                { borderColor: on ? lightColors.primaryBg : lightColors.borderDefault, backgroundColor: on ? lightColors.primarySubtleBg : lightColors.bgSurface, opacity: slot.available ? 1 : 0.6 },
              ]}>
              <View style={{ flex: 1, gap: 2 }}>
                <AppText variant="bodyMedium">
                  {slot.date} · {slot.time}
                </AppText>
                <AppText variant="caption" color={lightColors.textSecondary}>
                  {slot.doctor} · {slot.specialty} · {slot.location}
                </AppText>
              </View>
              <Button
                testID={`phr-slot-${index}`}
                label={on ? 'Selected' : slot.available ? 'Select' : 'Unavailable'}
                variant={on ? 'primary' : 'secondary'}
                compact
                disabled={!slot.available}
                onPress={() => onSelectSlot(slot.id)}
              />
            </View>
          );
        })}
      </Surface>
      <Surface style={{ gap: 12 }}>
        <TextField label="Reason for visit (optional)" value={reason} onChangeText={onReason} placeholder="e.g. blood sugar review" testID="phr-book-reason" />
        <View style={styles.actionsRow}>
          <Button
            label={locale === 'ne' ? 'बुकिङ पुष्टि गर्नुहोस्' : 'Confirm booking'}
            testID="phr-book-confirm"
            disabled={!selectedSlot}
            onPress={onConfirm}
          />
          <Button
            label={simulateFailure ? 'Failure armed' : 'Simulate slot-taken error'}
            variant="ghost"
            compact
            testID="phr-simulate-failure"
            onPress={onSimulateFailure}
          />
        </View>
        {simulateFailure ? (
          <AppText variant="caption" color={lightColors.warningText}>
            Next confirm will simulate a slot conflict (fixture control).
          </AppText>
        ) : null}
        <AppText variant="caption" color={lightColors.textTertiary}>
          Synthetic availability; confirming does not create a real booking.
        </AppText>
      </Surface>
    </View>
  );
}

function ReceiptScreen({
  locale,
  receipt,
  onHome,
  onNotice,
}: {
  locale: RefLocale;
  receipt: { slotId: string; service: string; reason: string };
  onHome: () => void;
  onNotice: (message: string) => void;
}) {
  const slot = phrSlots.find((s) => s.id === receipt.slotId) ?? phrSlots[0];
  return (
    <View testID="phr-receipt" style={{ gap: 14 }}>
      <PageHeader
        title={locale === 'ne' ? 'अपोइन्टमेन्ट पुष्टि भयो' : 'Appointment confirmed'}
        subtitle={locale === 'ne' ? 'सिंथेटिक सन्दर्भ रसिद — वास्तविक बुकिङ सिर्जना गरिएको छैन' : 'Synthetic reference receipt — no real booking created'}
      />
      <Surface style={{ gap: 10, borderColor: lightColors.successText }}>
        <StatusBadge label="Confirmed" tone="success" />
        <AppText variant="h2">{slot.date} · {slot.time}</AppText>
        <AppText variant="body">{receipt.service} · {slot.doctor}</AppText>
        <AppText variant="body" color={lightColors.textSecondary}>
          {slot.location}
        </AppText>
        {receipt.reason ? (
          <AppText variant="small" color={lightColors.textSecondary}>
            Reason noted: {receipt.reason}
          </AppText>
        ) : null}
        <View style={styles.receiptMeta}>
          <AppText variant="caption" color={lightColors.textTertiary}>
            REFERENCE CODE
          </AppText>
          <AppText variant="h3">SYN-REF-1042</AppText>
        </View>
        <View style={styles.actionsRow}>
          <Button label="Back to home" testID="phr-receipt-home" onPress={onHome} />
          <Button label="Add to calendar (simulated)" variant="secondary" onPress={() => onNotice('Calendar entry simulated.')} />
        </View>
      </Surface>
      <NoticeBanner tone="info" message="The clinic will confirm any real appointment separately. For emergency help use the Emergency action in the header." />
    </View>
  );
}

function AppointmentsScreen({ locale, onBook }: { locale: RefLocale; onBook: () => void }) {
  const t = labels[locale];
  return (
    <View testID="phr-appointments-screen" style={{ gap: 14 }}>
      <PageHeader
        title={t['nav.appointments']}
        subtitle={locale === 'ne' ? 'आगामी र पुराना भेटहरू' : 'Upcoming and past visits'}
        actions={<Button label={t['action.bookAppointment']} testID="phr-book-again" onPress={onBook} />}
      />
      <Surface style={{ gap: 8 }}>
        {phrAppointments.map((appt) => (
          <View key={appt.id} style={[styles.cardRow, { borderColor: lightColors.borderDefault }]}>
            <View style={{ flex: 1, gap: 2 }}>
              <AppText variant="label" color={lightColors.textSecondary}>
                {appt.when}
              </AppText>
              <AppText variant="bodyMedium">{appt.title}</AppText>
              <AppText variant="caption" color={lightColors.textSecondary}>
                {appt.with} · {appt.where}
              </AppText>
            </View>
            <View style={{ alignItems: 'flex-end', gap: 6 }}>
              <StatusBadge label={appt.status} tone={appt.tone} />
              {appt.status === 'Confirmed' ? <Button label="Reschedule" variant="secondary" compact onPress={() => undefined} /> : null}
            </View>
          </View>
        ))}
      </Surface>
      <Surface tone="subtle" style={{ gap: 8 }}>
        <AppText variant="h3">Find care</AppText>
        <AppText variant="small" color={lightColors.textSecondary}>
          Book a doctor or clinic visit · Lab booking · Join a video visit · Directions.
        </AppText>
      </Surface>
    </View>
  );
}

function RecordsScreen({ onNotice }: { onNotice: (message: string) => void }) {
  return (
    <View testID="phr-records-screen" style={{ gap: 14 }}>
      <PageHeader title="Records" subtitle="Synthetic results, medicines and visits" />
      <View style={styles.chips}>
        <StatusBadge label="Results" tone="info" />
        <StatusBadge label="Medicines" tone="neutral" />
        <StatusBadge label="Visits" tone="neutral" />
        <StatusBadge label="Vitals" tone="neutral" />
        <StatusBadge label="Documents" tone="neutral" />
      </View>
      <Surface style={{ gap: 8 }}>
        <View style={styles.sectionRow}>
          <AppText variant="h3">Lab results</AppText>
          <Button label="Manage access" variant="ghost" compact testID="phr-manage-access" onPress={() => onNotice('Manage access: sharing permissions are reviewed here (synthetic).')} />
        </View>
        {phrResults.map((result, index) => (
          <View key={result.id} testID={`phr-result-${index}`} style={[styles.listRow, index > 0 && styles.listDivider]}>
            <View style={{ flex: 1, gap: 2 }}>
              <AppText variant="bodyMedium">{result.title}</AppText>
              <AppText variant="caption" color={lightColors.textSecondary}>
                {result.value} · {result.when} · {result.where}
              </AppText>
            </View>
            <StatusBadge label={result.flag} tone={result.tone} />
          </View>
        ))}
      </Surface>
      <Surface tone="subtle" style={{ gap: 8 }}>
        <AppText variant="h3">Connected records</AppText>
        <View style={styles.actionsRow}>
          <Button label="Connect a hospital" variant="secondary" compact onPress={() => onNotice('Connect a hospital requires consent and verification (not part of this reference flow).')} />
          <Button label="Upload document" variant="secondary" compact onPress={() => onNotice('Upload requires an authenticated session.')} />
          <Button label="Share records" variant="secondary" compact onPress={() => onNotice('Sharing requires explicit consent.')} />
        </View>
      </Surface>
    </View>
  );
}

function MessagesScreen() {
  return (
    <View testID="phr-messages-screen" style={{ gap: 14 }}>
      <PageHeader title="Messages" subtitle="Clinic threads and request updates" />
      <Surface style={{ gap: 8 }}>
        {phrMessages.map((message, index) => (
          <View key={message.id} style={[styles.cardRow, index > 0 && styles.listDivider, { borderColor: lightColors.borderDefault }]}>
            <View style={{ flex: 1, gap: 2 }}>
              <View style={styles.inlineRow}>
                <AppText variant="bodyMedium">{message.subject}</AppText>
                {message.unread ? <StatusBadge label="Unread" tone="info" /> : null}
              </View>
              <AppText variant="small" color={lightColors.textSecondary}>
                {message.from} · {message.preview}
              </AppText>
            </View>
            <AppText variant="caption" color={lightColors.textTertiary}>
              {message.when}
            </AppText>
          </View>
        ))}
      </Surface>
      <Surface tone="subtle">
        <AppText variant="small" color={lightColors.textSecondary}>
          Refill request status, referral progress and care-team replies appear as labeled threads with delivery state.
        </AppText>
      </Surface>
    </View>
  );
}

function EmergencyScreen({ locale, onBack }: { locale: RefLocale; onBack: () => void }) {
  const [draft, setDraft] = useState<string | undefined>();
  const t = labels[locale];
  return (
    <View testID="phr-emergency-screen" style={{ gap: 14 }}>
      <Button
        label={locale === 'ne' ? '← गृहमा फर्कनुहोस्' : '← Back to home'}
        variant="ghost"
        compact
        testID="phr-emergency-back"
        onPress={onBack}
      />
      <PageHeader
        title={locale === 'ne' ? 'आपतकालीन विकल्पहरू' : 'Emergency options'}
        subtitle={locale === 'ne' ? t['action.emergency'] : 'Choose the fastest safe option'}
      />
      <NoticeBanner
        tone="critical"
        message="If someone is in immediate danger, call 102 for an ambulance or go to the nearest emergency department. Nothing is dispatched automatically from this app."
      />
      <Surface style={{ gap: 10 }}>
        <Button label="Call 102 (simulated)" variant="danger" onPress={() => setDraft('Call 102 is simulated in this reference flow.')} />
        <Button label="Request ambulance (requires dispatcher review)" variant="secondary" onPress={() => setDraft('Request saved as draft. A dispatcher must review before any dispatch.')} />
        <Button label="Find nearest emergency department" variant="secondary" onPress={() => setDraft('Nearest ED list is synthetic: Central Clinic Emergency (2.1 km).')} />
      </Surface>
      {draft ? <NoticeBanner tone="info" testID="phr-emergency-notice" message={draft} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' },
  personChip: { borderWidth: 1, borderRadius: px(radius.pill), paddingHorizontal: 10, paddingVertical: 6 },
  actionsRow: { flexDirection: 'row', gap: 8, flexWrap: 'wrap', alignItems: 'center' },
  chips: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  sectionRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  listRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8 },
  cardRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10, paddingVertical: 8 },
  listDivider: { borderTopWidth: 1, borderTopColor: lightColors.borderDefault },
  inlineRow: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  slotRow: { flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 1, borderRadius: px(radius.lg), padding: px(spacing[4]) },
  receiptMeta: { borderTopWidth: 1, borderTopColor: lightColors.borderDefault, paddingTop: 8, gap: 2 },
});

void findDestination;
void Screen;
