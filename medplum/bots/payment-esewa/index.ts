import { MedplumClient } from '@medplum/core';
import type { BotEvent } from '@medplum/core';
import type { PaymentNotice, PaymentReconciliation } from '@medplum/fhirtypes';

/**
 * payment-esewa — verifies an eSewa (v1 signature) payment server-side (A7).
 *
 * Input: { data: base64(JSON attributes), signature: base64, amountNpr, serviceReference? }
 * Secret: ESEWA_SECRET_KEY. The signed payload is `total_amount,item_name,
 * merchant_code,merchant_tax_amount` (merchant_tax_amount omitted when 0); the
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

  let createHmac: (alg: string, key: string) => { update(s: string): { digest(enc: string): string } };
  try {
    // vmcontext executes CommonJS; crypto is available in the server's sandbox.
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    createHmac = require('crypto').createHmac;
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
  const signed = [total, attributes.item_name, attributes.merchant_code, tax ? tax : ''].join(',');
  const expected = createHmac('sha256', secret).update(signed).digest('base64');
  if (expected !== input.signature) {
    return { configured: true, verified: false, message: 'signature does not match (replayed or tampered)' };
  }

  const reconciliation = await medplum.createResource<PaymentReconciliation>({
    resourceType: 'PaymentReconciliation',
    status: 'active',
    outcome: 'complete',
    created: new Date().toISOString(),
    paymentDate: new Date().toISOString(),
    paymentAmount: { value: input.amountNpr, currency: 'NPR' },
    processNote: [{ text: `eSewa ${attributes.reference_id ?? ''}` }],
  });
  const notice = await medplum.createResource<PaymentNotice>({
    resourceType: 'PaymentNotice',
    status: 'active',
    created: new Date().toISOString(),
    amount: { value: input.amountNpr, currency: 'NPR' },
    payment: { reference: `PaymentReconciliation/${reconciliation.id}` },
    recipient: { reference: await resolveOrgRef(medplum) },
    request: input.serviceReference ? { reference: input.serviceReference } : undefined,
    identifier: [{ value: String(attributes.reference_id ?? 'esewa') }],
  });

  return { configured: true, verified: true, message: 'payment verified', paymentNoticeId: notice.id };
}
