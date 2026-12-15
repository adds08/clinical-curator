import { MedplumClient } from '@medplum/core';
import type { BotEvent } from '@medplum/core';
import type { PaymentNotice, PaymentReconciliation } from '@medplum/fhirtypes';

/**
 * payment-khalti — verifies a Khalti payment server-side (T4.7 payments).
 *
 * Input: { paymentCode: string, amountNpr: number, serviceReference?: string }
 * Secret: KHALTI_SECRET_KEY (the Khalti secret/access key). With no key the bot
 * says "payments not configured" instead of pretending. Verification never
 * trusts the client: the amount is matched against the gateway response and the
 * PaymentNotice/PaymentReconciliation are written by this bot only. A replayed
 * payment code is rejected.
 */
const KHALTI_VERIFY_URL = 'https://khalti.com/api/v2/payment/verify/';

async function resolveOrgRef(medplum: MedplumClient): Promise<string> {
  const orgs = await medplum.searchResources('Organization', { active: 'true' });
  const found = orgs.find((o) => o.id);
  if (found?.id) return `Organization/${found.id}`;
  const created = await medplum.createResource({
    resourceType: 'Organization' as const,
    active: true,
    name: 'Clinical Curator',
    type: [{ text: 'Billing' }],
  });
  return `Organization/${created.id}`;
}

export async function handler(medplum: MedplumClient, event: BotEvent): Promise<unknown> {
  const secret = event.secrets?.KHALTI_SECRET_KEY?.valueString?.trim();
  const input = (event.input ?? {}) as { paymentCode?: string; amountNpr?: number; serviceReference?: string };

  if (!secret) return { configured: false, message: 'payments not configured (KHALTI_SECRET_KEY missing)' };
  if (!input.paymentCode || input.amountNpr === undefined) {
    return { configured: true, verified: false, message: 'paymentCode and amountNpr are required' };
  }

  const response = await fetch(KHALTI_VERIFY_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ access_key: secret, payment_code: input.paymentCode }),
  });
  const body = (await response.json().catch(() => ({}))) as { status?: string; detail?: string; amount?: number };

  if (!response.ok || (body.status && !/success/i.test(body.status))) {
    return { configured: true, verified: false, message: body.detail ?? `Khalti verification failed (${response.status})` };
  }
  if (body.amount === undefined) {
    return { configured: true, verified: false, message: 'gateway response did not include an amount' };
  }
  if (Math.abs(body.amount / 100 - input.amountNpr) > 0.01) {
    return { configured: true, verified: false, message: 'amount mismatch between the app and the gateway' };
  }

  // Replay guard: one PaymentNotice per gateway code.
  const existing = await medplum.searchResources('PaymentNotice', { identifier: input.paymentCode });
  if (existing.length > 0) {
    return { configured: true, verified: false, message: 'this payment code has already been recorded' };
  }
  const serviceReference =
    input.serviceReference && /^(ServiceRequest|MedicationRequest)\//.test(input.serviceReference) ? input.serviceReference : undefined;

  const reconciliation = await medplum.createResource<PaymentReconciliation>({
    resourceType: 'PaymentReconciliation',
    status: 'active',
    outcome: 'complete',
    created: new Date().toISOString(),
    paymentDate: new Date().toISOString(),
    paymentAmount: { value: input.amountNpr, currency: 'NPR' },
    processNote: [{ text: `Khalti ${input.paymentCode}` }],
  });
  const notice = await medplum.createResource<PaymentNotice>({
    resourceType: 'PaymentNotice',
    status: 'active',
    created: new Date().toISOString(),
    amount: { value: input.amountNpr, currency: 'NPR' },
    payment: { reference: `PaymentReconciliation/${reconciliation.id}` },
    recipient: { reference: await resolveOrgRef(medplum) },
    request: serviceReference ? { reference: serviceReference } : undefined,
    identifier: [{ value: input.paymentCode }],
  });

  return { configured: true, verified: true, message: 'payment verified', paymentNoticeId: notice.id };
}
