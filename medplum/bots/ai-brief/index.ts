import { MedplumClient } from '@medplum/core';
import type { BotEvent } from '@medplum/core';

/**
 * ai-brief — returns an AI-drafted narrative for a patient brief.
 *
 * Input (JSON): { prompt?: string, patientId?: string, encounterId?: string }
 * Secrets (project): AI_API_KEY (required), AI_API_URL (optional, default
 * OpenAI), AI_MODEL (optional, default gpt-4o-mini).
 *
 * Honesty rule (README): with no AI_API_KEY the bot returns a clear
 * "AI not connected" result rather than a fabricated summary. The app always
 * labels the result as an AI draft the clinician must confirm before saving.
 */

interface AiBriefInput {
  prompt?: string;
  patientId?: string;
  encounterId?: string;
}

const DEFAULT_URL = 'https://api.openai.com/v1/chat/completions';
const DEFAULT_MODEL = 'gpt-4o-mini';

function buildPrompt(input: AiBriefInput): string {
  if (input.prompt && input.prompt.trim()) return input.prompt.trim();
  return 'Summarise the key clinical points for the pre-visit brief as a short, factual draft for a clinician to review.';
}

export async function handler(medplum: MedplumClient, event: BotEvent): Promise<unknown> {
  const secret = (name: string): string | undefined => event.secrets?.[name]?.valueString?.trim();
  const input = (event.input ?? {}) as AiBriefInput;
  const apiKey = secret('AI_API_KEY');

  if (!apiKey) {
    return { connected: false, text: 'AI not connected. Configure AI_API_KEY on the Clinical Curator project to enable drafts.' };
  }

  const url = secret('AI_API_URL') || DEFAULT_URL;
  const model = secret('AI_MODEL') || DEFAULT_MODEL;

  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
    body: JSON.stringify({
      model,
      messages: [
        { role: 'system', content: 'You are a clinical scribe. Produce a concise factual draft; never invent findings. Mark anything uncertain.' },
        { role: 'user', content: buildPrompt(input) },
      ],
      temperature: 0.2,
    }),
  });

  if (!response.ok) {
    const detail = await response.text().catch(() => '');
    return { connected: true, error: true, text: `AI provider returned ${response.status}. ${detail.slice(0, 200)}` };
  }

  const json = (await response.json()) as { choices?: { message?: { content?: string } }[] };
  const text = json.choices?.[0]?.message?.content?.trim();
  return { connected: true, text: text || 'The AI provider returned no text.' };
}
