import { MedplumClient } from '@medplum/core';
import type { BotEvent } from '@medplum/core';
import type { PaymentNotice, PaymentReconciliation } from '@medplum/fhirtypes';

/**
 * payment-esewa — verifies an eSewa (v1 signature) payment server-side (T4.7).
 *
 * Input: { data: base64(JSON attributes), signature: base64, amountNpr, serviceReference? }
 * Secret: ESEWA_SECRET_KEY. The signed payload is `total_amount,item_name,
 * merchant_code[,merchant_tax_amount]` (the tax part is omitted when zero); the
 * HMAC-SHA256 base64 signature must match, and total_amount must equal amountNpr.
 * With no key the bot says "payments not configured" instead of pretending.
 */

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
  const secret = event.secrets?.ESEWA_SECRET_KEY?.valueString?.trim();
  const input = (event.input ?? {}) as { data?: string; signature?: string; amountNpr?: number; serviceReference?: string };

  if (!secret) return { configured: false, message: 'payments not configured (ESEWA_SECRET_KEY missing)' };
  if (!input.data || !input.signature || input.amountNpr === undefined) {
    return { configured: true, verified: false, message: 'data, signature and amountNpr are required' };
  }

  let crypto: {
    createHmac: (alg: string, key: string) => { update(s: string): { digest(enc: string): string } };
    timingSafeEqual: (a: Buffer, b: Buffer) => boolean;
  };
  try {
    // vmcontext executes CommonJS; crypto is available in the server's sandbox.
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    crypto = require('crypto');
  } catch {
    return { configured: true, verified: false, message: 'the bot runtime does not expose crypto' };
  }

  let attributes: Record<string, string | number>;
  try {
    attributes = JSON.parse(Buffer.from(input.data, 'base64').toString('utf8')) as Record<string, string | number>;
  } catch {
    return { configured: true, verified: false, message: 'data is not valid base64 JSON' };
  }

  const total = Number(attributes.total_amount);
  if (!Number.isFinite(total) || Math.abs(total - input.amountNpr) > 0.01) {
    return { configured: true, verified: false, message: 'amount mismatch between the app and eSewa' };
  }
  const tax = Number(attributes.merchant_tax_amount ?? 0);
  const parts = [String(total), String(attributes.item_name), String(attributes.merchant_code)];
  if (tax) parts.push(String(tax));
  const signed = parts.join(',');
  const expected = crypto.createHmac('sha256', secret).update(signed).digest('base64');
  const expectedBuf = Buffer.from(expected);
  const actualBuf = Buffer.from(input.signature);
  const matches = expectedBuf.length === actualBuf.length && crypto.timingSafeEqual(expectedBuf, actualBuf);
  if (!matches) {
    return { configured: true, verified: false, message: 'signature does not match (replayed or tampered)' };
  }

  // Replay guard: one PaymentNotice per eSewa reference id.
  const referenceId = String(attributes.reference_id ?? '');
  if (!referenceId) {
    return { configured: true, verified: false, message: 'attributes missing reference_id' };
  }
  const existing = await medplum.searchResources('PaymentNotice', { identifier: referenceId });
  if (existing.length > 0) {
    return { configured: true, verified: false, message: 'this payment has already been recorded' };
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
    processNote: [{ text: `eSewa ${referenceId}` }],
  });
  const notice = await medplum.createResource<PaymentNotice>({
    resourceType: 'PaymentNotice',
    status: 'active',
    created: new Date().toISOString(),
    amount: { value: input.amountNpr, currency: 'NPR' },
    payment: { reference: `PaymentReconciliation/${reconciliation.id}` },
    recipient: { reference: await resolveOrgRef(medplum) },
    request: serviceReference ? { reference: serviceReference } : undefined,
    identifier: [{ value: referenceId }],
  });

  return { configured: true, verified: true, message: 'payment verified', paymentNoticeId: notice.id };
}
