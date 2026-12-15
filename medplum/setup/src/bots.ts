import { MedplumClient } from '@medplum/core';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import type { Bot, ProjectMembership } from '@medplum/fhirtypes';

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

  // The analytics bot enforces an admin-only caller check, which needs to read
  // ProjectMembership — give its bot membership project-admin so that check works.
  const analytics = await findBot(project, 'analytics');
  if (analytics?.id) {
    const memberships = await project.searchResources('ProjectMembership', { profile: `Bot/${analytics.id}` });
    for (const m of memberships) {
      if (m.admin !== true && m.id) {
        await project.updateResource<ProjectMembership>({ ...m, admin: true });
        log('analytics bot membership set to project admin (for the caller check)');
      }
    }
  }
}

/** Subscriptions that trigger a bot: resource type -> bot name. */
const BOT_SUBSCRIPTIONS: Array<{ criteria: string; bot: string; reason: string; createOnly?: boolean }> = [
  { criteria: 'Appointment', bot: 'on-appointment-change', reason: 'Free Slots on cancel and notify the patient' },
  { criteria: 'Schedule', bot: 'generate-slots', reason: 'Create Slots when a Schedule changes' },
  {
    criteria: 'ServiceRequest?code=urn:clinical-curator:service|ambulance',
    bot: 'ambulance-dispatch',
    reason: 'Create a dispatch Task for ambulance requests',
  },
  { criteria: 'Communication', bot: 'notify', reason: 'Push new notifications to the patient', createOnly: true },
];

/** Create the bot-trigger Subscriptions if missing (matched on criteria + endpoint). Idempotent. */
export async function ensureBotSubscriptions(project: MedplumClient): Promise<void> {
  for (const wanted of BOT_SUBSCRIPTIONS) {
    const bot = await findBot(project, wanted.bot);
    if (!bot?.id) throw new Error(`bot "${wanted.bot}" not found; deploy it before its Subscription`);
    const endpoint = `Bot/${bot.id}`;
    const existing = (await project.searchResources('Subscription', { _count: 100 })).find(
      (s) => s.criteria === wanted.criteria && s.channel?.endpoint === endpoint,
    );
    if (existing) {
      log(`subscription ${wanted.criteria} -> ${wanted.bot} already present`);
      continue;
    }
    await project.createResource({
      resourceType: 'Subscription',
      status: 'active',
      reason: wanted.reason,
      criteria: wanted.criteria,
      channel: { type: 'rest-hook', endpoint, payload: 'application/fhir+json' },
      ...(wanted.createOnly
        ? {
            extension: [
              {
                url: 'https://medplum.com/fhir/StructureDefinition/subscription-supported-interaction',
                valueCode: 'create',
              },
            ],
          }
        : {}),
    });
    log(`created subscription ${wanted.criteria} -> ${wanted.bot}`);
  }
}

/**
 * Generate the first Slots for every active Schedule, one bot call per Schedule
 * (keeps each call well inside the bot time limit). Idempotent: the bot skips
 * Slots that already exist.
 */
export async function generateInitialSlots(project: MedplumClient): Promise<void> {
  const bot = await findBot(project, 'generate-slots');
  if (!bot?.id) throw new Error('bot "generate-slots" not found');
  let created = 0;
  for await (const page of project.searchResourcePages('Schedule', { active: 'true', _count: 100 })) {
    for (const schedule of page) {
      const result = await withRateLimitRetry(`generate-slots ${schedule.id}`, () =>
        project.post(project.fhirUrl('Bot', bot.id as string, '$execute').toString(), {
          scheduleId: schedule.id,
          days: 14,
        }),
      );
      created += (result as { created?: number }).created ?? 0;
    }
  }
  log(`generate-slots: ${created} new Slot(s)`);
}


/**
 * Medplum rate-limits each project (50,000 points/minute by default). Bulk work
 * like first-time Slot generation can exceed that, so wait out the window the
 * server reports (`_msBeforeNext`) and retry. Re-running is safe: generate-slots
 * skips Slots that already exist.
 */
async function withRateLimitRetry<T>(label: string, run: () => Promise<T>, attempts = 8): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await run();
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      if (!/too many requests/i.test(message) || attempt >= attempts) throw error;
      const waitMs = Number(/_msBeforeNext\W+(\d+)/.exec(message)?.[1] ?? 60_000) + 2_000;
      log(`rate limited during ${label}; waiting ${Math.round(waitMs / 1000)}s (attempt ${attempt}/${attempts})`);
      await new Promise((resolve) => setTimeout(resolve, waitMs));
    }
  }
}
