import { MedplumClient } from '@medplum/core';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import type { Bot } from '@medplum/fhirtypes';

import { log } from './log';

/** medplum.config.json sits next to dist/ in the image (see setup/Dockerfile). */
const CONFIG_PATH = path.join(__dirname, '..', 'medplum.config.json');

interface BotMapping {
  id: string;
  source: string;
  dist: string;
}

interface MedplumConfig {
  bots?: BotMapping[];
}

interface BotInitResponse {
  resourceType?: string;
  parameter?: Array<{ name?: string; resource?: Bot }>;
}

async function findBot(project: MedplumClient, name: string): Promise<Bot | undefined> {
  return (await project.searchResources('Bot', { name })).find((b) => b.name === name);
}

/** $init returns the Bot resource directly (some paths wrap it in Parameters). */
function botFromInitResponse(response: BotInitResponse | Bot): Bot | undefined {
  if ((response as Bot).resourceType === 'Bot') return response as Bot;
  return (response as BotInitResponse).parameter?.find((p) => p.name === 'return')?.resource;
}

/**
 * Create (once) and deploy every bot listed in medplum.config.json (compiled to
 * CJS at image build time; vmcontext executes CommonJS with `require`
 * available).
 *
 * New bots go through `Bot $init`, which also creates the bot's
 * ProjectMembership (bots cannot execute without one) and deploys the code.
 * Existing bots are re-deployed with the current code. Idempotent.
 */
export async function ensureBots(project: MedplumClient): Promise<void> {
  const config = JSON.parse(readFileSync(CONFIG_PATH, 'utf8')) as MedplumConfig;
  const bots = config.bots ?? [];
  if (bots.length === 0) {
    log('no bots listed in medplum.config.json');
    return;
  }

  for (const bot of bots) {
    const code = readFileSync(path.join(__dirname, '..', bot.dist), 'utf8');
    const existing = await findBot(project, bot.id);
    if (existing?.id) {
      await project.post(project.fhirUrl('Bot', existing.id, '$deploy').toString(), {
        filename: 'index.js',
        code,
      });
      log(`redeployed bot "${bot.id}" (${existing.id})`);
      continue;
    }

    const response = (await project.post(project.fhirUrl('Bot', '$init').toString(), {
      resourceType: 'Parameters',
      parameter: [
        { name: 'name', valueString: bot.id },
        { name: 'description', valueString: `Clinical Curator bot: ${bot.id}` },
        { name: 'runtimeVersion', valueString: 'vmcontext' },
        {
          name: 'executableCode',
          valueAttachment: {
            contentType: 'application/javascript',
            title: 'index.js',
            data: Buffer.from(code, 'utf8').toString('base64'),
          },
        },
      ],
    })) as BotInitResponse | Bot;

    const created = botFromInitResponse(response) ?? (await findBot(project, bot.id));
    if (!created?.id) throw new Error(`bot $init for "${bot.id}" did not return a bot`);
    log(`created + deployed bot "${bot.id}" (${created.id})`);
  }
}