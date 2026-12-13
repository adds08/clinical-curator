import { MedplumClient } from '@medplum/core';
import type { BotEvent } from '@medplum/core';
import type { Communication, Patient } from '@medplum/fhirtypes';

/**
 * notify — triggered by the Communication subscription (create events).
 * event.input is the Communication. If the recipient Patient has an Expo push
 * token (extension urn:clinical-curator:expo-push-token), send a push through
 * Expo's push API; otherwise do nothing — the Communication itself is already
 * the in-app notification.
 *
 * Only fresh, unread notifications are pushed (a Communication marked read, or
 * sent more than 10 minutes ago, is skipped), so edits never re-notify.
 */

const TOKEN_URL = 'urn:clinical-curator:expo-push-token';
const EXPO_PUSH_URL = 'https://exp.host/--/api/v2/push/send';
const FRESH_MS = 10 * 60_000;

export async function handler(medplum: MedplumClient, event: BotEvent<Communication>): Promise<unknown> {
  const comm = event.input;
  if (!comm || comm.resourceType !== 'Communication') return { skipped: 'not-a-communication' };
  if (comm.received) return { skipped: 'already-read' };
  if (comm.sent && Date.now() - Date.parse(comm.sent) > FRESH_MS) return { skipped: 'stale' };

  const recipient = comm.recipient?.find((r) => r.reference?.startsWith('Patient/'));
  if (!recipient) return { skipped: 'no-patient-recipient' };
  const patient = await medplum.readReference<Patient>(recipient as never);
  const token = patient.extension?.find((e) => e.url === TOKEN_URL)?.valueString;
  if (!token) return { skipped: 'no-push-token' };

  try {
    const response = await fetch(EXPO_PUSH_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ to: token, title: 'Clinical Curator', body: comm.payload?.[0]?.contentString ?? 'You have a new notification' }),
    });
    return { pushed: response.ok };
  } catch (error) {
    // Push is best effort; the Communication is already recorded.
    return { pushed: false, error: String(error) };
  }
}
