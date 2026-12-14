import { normalizeErrorString } from '@medplum/core';
import type { Encounter } from '@medplum/fhirtypes';
import { useMedplum } from '@medplum/react-hooks';
import { useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';

import { useAuth } from '@/auth/auth-context';
import { hasRecordingConsent, setEncounterStatus } from '@/fhir/encounters';
import { formatName } from '@/fhir/format';
import { Tk, TkText } from '@/theme/tokens';
import { PageHeader, Row } from '@/ui/form';
import { Card, ErrorState, LoadingState, PillButton, Screen, SectionHeader, StatusPill } from '@/ui/kit';

/**
 * C5 live encounter. Ready → Recording (consent-gated) → Review → Signed
 * (signing lands in C6). Audio capture and transcription need a native build +
 * provider; both are shown honestly as unavailable rather than faked.
 */
export default function EncounterDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const medplum = useMedplum();
  const { user } = useAuth();
  const [encounter, setEncounter] = useState<Encounter>();
  const [patientName, setPatientName] = useState('Patient');
  const [error, setError] = useState<string>();
  const [stage, setStage] = useState<'active' | 'review'>('active');
  const [recording, setRecording] = useState(false);
  const [consentMsg, setConsentMsg] = useState<string>();
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!id) return;
    let cancelled = false;
    (async () => {
      try {
        const enc = await medplum.readResource('Encounter', id);
        const patientRef = enc.subject?.reference;
        if (patientRef?.startsWith('Patient/')) {
          const patient = await medplum.readResource('Patient', patientRef.slice('Patient/'.length));
          if (!cancelled) setPatientName(formatName(patient.name));
        }
        if (!cancelled) {
          setEncounter(enc);
          setStage(enc.status === 'finished' ? 'review' : 'active');
        }
      } catch (e) {
        if (!cancelled) setError(normalizeErrorString(e));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [medplum, id]);

  if (error) return <Screen><PageHeader title="Encounter" back /><ErrorState message={error} /></Screen>;
  if (!encounter) return <Screen><LoadingState /></Screen>;

  const patientRef = encounter.subject?.reference ?? '';
  const practitionerRef = user?.fhirRef ?? '';

  const requestRecording = async () => {
    setBusy(true);
    setConsentMsg(undefined);
    try {
      const ok = await hasRecordingConsent(medplum, patientRef, practitionerRef);
      if (ok) {
        setRecording(true);
        setConsentMsg('Recording consent verified.');
      } else {
        setConsentMsg('Recording consent not found. The patient must grant a recording consent first.');
      }
    } catch (e) {
      setConsentMsg(normalizeErrorString(e));
    } finally {
      setBusy(false);
    }
  };

  const finish = async () => {
    setBusy(true);
    try {
      const updated = await setEncounterStatus(medplum, encounter, 'finished');
      setEncounter(updated);
      setStage('review');
    } catch (e) {
      setError(normalizeErrorString(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen>
      <PageHeader title={`Encounter · ${patientName}`} resource="Encounter" back />
      <Card style={{ gap: Tk.s12 }}>
        <Row label="Status" value={<StatusPill label={encounter.status} tone={encounter.status === 'finished' ? 'success' : 'accent'} />} />
        <Row label="Stage" value={stage === 'review' ? 'Review' : recording ? 'Recording' : 'Ready'} />
        {encounter.period?.start && <Row label="Started" value={encounter.period.start.slice(0, 16).replace('T', ' ')} />}
      </Card>

      {stage === 'active' && (
        <Card style={{ gap: Tk.s12 }}>
          <SectionHeader title="Encounter controls" />
          {!recording ? (
            <PillButton label="Start recording" tone="light" icon="mic-outline" loading={busy} onPress={requestRecording} />
          ) : (
            <View style={{ gap: Tk.s8 }}>
              <StatusPill label="Recording enabled" tone="success" />
              <PillButton label="Record audio" tone="light" icon="radio-button-on-outline" onPress={() => undefined} />
              <Text style={TkText.meta}>Audio capture needs a native build with expo-audio; on web it is not available.</Text>
            </View>
          )}
          {consentMsg && <Text style={[TkText.meta, { color: Tk.warning }]}>{consentMsg}</Text>}
          <PillButton label="Finish encounter" tone="accent" icon="checkmark" loading={busy} onPress={finish} block />
        </Card>
      )}

      {stage === 'review' && (
        <Card style={{ gap: Tk.s8 }}>
          <SectionHeader title="Review" />
          <Text style={TkText.body}>Encounter finished. Add the SOAP note and sign in the next step.</Text>
        </Card>
      )}

      <Card style={{ gap: Tk.s8 }}>
        <SectionHeader title="Transcript" />
        <Text style={TkText.meta}>
          Auto-transcription is not wired (no speech-to-text provider configured). Manual notes are captured in the SOAP note.
        </Text>
      </Card>
    </Screen>
  );
}
