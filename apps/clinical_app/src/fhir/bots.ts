import type { MedplumClient } from '@medplum/core';
import type { Bot } from '@medplum/fhirtypes';

const botIds = new Map<string, string>();

/**
 * Call a Bot by name: `Bot $execute` with the JSON input as the body. The id is
 * looked up once (the patient policy allows reading Bot, minus its code).
 * NOTE (Medplum 5.2.19): use the 2-argument post() — see README §7.
 */
export async function executeBot<T>(medplum: MedplumClient, name: string, input: unknown): Promise<T> {
  let id = botIds.get(name);
  if (!id) {
    const bots = await medplum.searchResources('Bot', { name });
    id = bots.find((b: Bot) => b.name === name)?.id;
    if (!id) throw new Error(`Bot "${name}" is not available`);
    botIds.set(name, id);
  }
  return (await medplum.post(medplum.fhirUrl('Bot', id, '$execute').toString(), input)) as T;
}
