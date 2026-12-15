import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { executeBot } from '@/fhir/bots';
import { useMedplum } from '@medplum/react-hooks';
import { Tk, TkText } from '@/theme/tokens';
import { Chips, Field } from '@/ui/form';
import { Card, PillButton, SectionHeader, StatusPill } from '@/ui/kit';

const PROVIDERS = [
  { key: 'khalti', label: 'Khalti' },
  { key: 'esewa', label: 'eSewa' },
] as const;
type Provider = (typeof PROVIDERS)[number]['key'];

export interface PayTarget {
  key: string;
  label: string;
  serviceReference?: string;
}

/**
 * T4.7 pay panel for a paid service. With no gateway keys configured the bot
 * answers "payments not configured" and the panel says so — it never fakes a
 * success. Verification happens server-side; the client only sends the gateway
 * receipt (Khalti code / eSewa data+signature) and the expected amount.
 */
export function PayPanel({ target, defaultAmountNpr = 500 }: { target?: PayTarget; defaultAmountNpr?: number }) {
  const medplum = useMedplum();
  const [provider, setProvider] = useState<Provider>('khalti');
  const [amount, setAmount] = useState(String(defaultAmountNpr));
  const [code, setCode] = useState('');
  const [signature, setSignature] = useState('');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ text: string; ok: boolean }>();

  const pay = async () => {
    setBusy(true);
    setResult(undefined);
    const amountNpr = Number(amount);
    try {
      const response =
        provider === 'khalti'
          ? await executeBot<{ configured?: boolean; verified?: boolean; message?: string }>(medplum, 'payment-khalti', {
              paymentCode: code.trim(),
              amountNpr,
              serviceReference: target?.serviceReference,
            })
          : await executeBot<{ configured?: boolean; verified?: boolean; message?: string }>(medplum, 'payment-esewa', {
              data: code.trim(),
              signature: signature.trim(),
              amountNpr,
              serviceReference: target?.serviceReference,
            });
      if (!response.configured) setResult({ text: 'payments not configured on this server', ok: false });
      else setResult({ text: response.message ?? 'unknown result', ok: !!response.verified });
    } catch (e) {
      setResult({ text: e instanceof Error ? e.message : 'payment failed', ok: false });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card style={{ gap: Tk.s12 }}>
      <View style={styles.top}>
        <SectionHeader title="Pay" />
        <StatusPill label={target?.label ?? 'service'} tone="neutral" />
      </View>
      <Chips options={PROVIDERS.map((p) => ({ key: p.key, label: p.label }))} value={provider} onChange={setProvider} />
      <Field label="Amount (NPR)" value={amount} onChangeText={setAmount} keyboardType="numbers-and-punctuation" />
      <Field
        label={provider === 'khalti' ? 'Khalti payment code' : 'eSewa data (base64)'}
        value={code}
        onChangeText={setCode}
        placeholder={provider === 'khalti' ? 'from the Khalti checkout' : 'from the eSewa callback'}
      />
      {provider === 'esewa' && (
        <Field label="eSewa signature (base64)" value={signature} onChangeText={setSignature} placeholder="from the eSewa callback" />
      )}
      <Text style={TkText.meta}>
        The gateway receipt is verified server-side by the payment bot before a PaymentNotice is recorded.
      </Text>
      {result && (
        <Text style={[TkText.meta, { color: result.ok ? Tk.success : Tk.critical }]}>
          {result.ok ? 'Paid — ' : ''}{result.text}
        </Text>
      )}
      <PillButton label="Pay" tone="accent" icon="card-outline" loading={busy} onPress={pay} />
    </Card>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
});
