import { normalizeErrorString } from '@medplum/core';
import { useMedplum } from '@medplum/react-hooks';
import { useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';

import { executeBot } from '@/fhir/bots';
import { Tk, TkText } from '@/theme/tokens';
import { Card, PillButton, ResourceTag } from '@/ui/kit';

type AiResult = { connected?: boolean; error?: boolean; text?: string };

/**
 * C4 "Ask-AI". Always labelled as an AI draft (dark card + tag); the clinician
 * confirms anything before it is saved. With no AI provider configured the bot
 * returns "AI not connected" and that is shown verbatim.
 */
export function AskAiPanel({ context }: { context?: string }) {
  const medplum = useMedplum();
  const [prompt, setPrompt] = useState('');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<AiResult>();

  const ask = async () => {
    setBusy(true);
    setResult(undefined);
    try {
      const composed = context ? `${prompt}\n\nContext:\n${context}` : prompt;
      const out = await executeBot<AiResult>(medplum, 'ai-brief', { prompt: composed });
      setResult(out);
    } catch (e) {
      setResult({ connected: false, error: true, text: normalizeErrorString(e) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card tone="dark" style={{ gap: Tk.s12 }}>
      <View style={styles.top}>
        <ResourceTag name="AI draft" onDark />
        <Text style={[TkText.label, { color: Tk.onDark, opacity: 0.7 }]}>verify before use</Text>
      </View>
      <Text style={[TkText.body, { color: Tk.onDark, opacity: 0.8 }]}>
        Ask for a summary or a suggested plan draft. Nothing is saved to the record.
      </Text>
      <TextInput
        style={styles.input}
        value={prompt}
        onChangeText={setPrompt}
        placeholder="e.g. Summarise the last 3 visits and flag anything needing follow-up"
        placeholderTextColor={Tk.muted}
        multiline
        editable={!busy}
      />
      <PillButton label={busy ? 'Thinking…' : 'Draft'} tone="light" icon="sparkles-outline" loading={busy} onPress={ask} />
      {result?.text && <Text style={[TkText.body, { color: Tk.onDark }]}>{result.text}</Text>}
    </Card>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  input: {
    ...TkText.body,
    color: Tk.onDark,
    borderRadius: Tk.r16,
    borderWidth: 1,
    borderColor: Tk.ink2,
    padding: Tk.s12,
    minHeight: 72,
    textAlignVertical: 'top',
  },
});
