import type { SocialJobDeliveryMode, SocialPublishJobRecord } from '@/lib/social-schedule';
import { captionForIteration } from '@/lib/caption-variants';
import {
  buildChannelRequest,
  type BotApiChannel,
  type SocialActionLink,
} from '@/lib/social-channel-api';

import type { CommerceRepository } from './repository';
import {
  liveInstagramEnv,
  liveTelegramEnv,
  runSocialPublish,
  type SocialChannelName,
  type SocialDispatch,
  type SocialPublication,
  type SocialPublishResult,
  type SocialStatusReport,
} from './social-publish';
import { loadCurrentInputsForPublication } from './social-publish-inputs';
import { liveFlagFor, sendSandboxChannel, type SandboxSendResult } from './social-channel-sandbox';
import type { SocialJobDispatcher, SocialJobDispatchResult } from './services/social-job-worker';

/**
 * D-197 Phase 1 — the worker's dispatcher, wired to the EXISTING D-196 path.
 *
 * It does not invent a second publisher and it does not send anything itself:
 *
 *  1. read the canonical ledger for the job's exact `bundle_id`;
 *  2. require that exact approved publication and that the job channel is not
 *     already `PUBLISHED`;
 *  3. rebuild the current product/media inputs and pass them to dispatch so
 *     snapshot drift and live Telegram media are not silently skipped;
 *  4. dispatch only the job's own channel through the existing D-196 handoff;
 *  5. map only that channel's receipt: `PUBLISHED` → completed, `FAILED` →
 *     failed, anything else (including `NOT_STARTED` / `UNKNOWN`) → UNKNOWN.
 *
 * A missing bundle, an unapproved publication or missing current inputs is a
 * REFUSAL, not a guess: the job is marked `FAILED` with a short reason and
 * nothing leaves the machine.
 *
 * D-197 Phase 3 — every successful result also names the delivery it stands for
 * (`mock` / `live`). The dispatcher is the only code that knows which adapter the
 * bridge will select, so it reports that and the worker stores it: the panel must
 * never have to infer a past delivery from today's environment.
 *
 * **D-198 A6/C7 — Bale and Eitaa do not go through that ledger.** The canonical
 * tool knows Instagram and Telegram only, so routing BALE/EITAA into it would
 * either refuse the job or (worse) send the Instagram text. These two channels
 * instead build their OWN request from the product (`@/lib/social-channel-api`)
 * and send through the sandbox executor, which answers a deterministic mock
 * receipt and never opens a socket. The caption comes from the creative
 * variation engine for the job's `currentIteration`, so a recurring chain posts
 * a different angle each time.
 *
 * `runPublish`, the current-inputs reader and the sandbox are injected, so every
 * mapping is unit-tested with a fake ledger and no child process, credential or
 * network call.
 */

export type SocialPublishRunner = (
  request: unknown,
  options: { authorized: boolean },
) => Promise<SocialPublishResult>;

export const NO_APPROVED_PUBLICATION = 'approved publication is not available';
export const MISSING_BUNDLE = 'job has no approved bundle';
export const CURRENT_INPUTS_UNAVAILABLE = 'current product inputs are not available';
export const BUNDLE_MISMATCH = 'dispatch returned a different bundle';
export const SANDBOX_CHANNEL_NEEDS_REPOSITORY = 'sandbox channel needs a product reader';
export const SANDBOX_PRODUCT_NOT_FOUND = 'product not found for sandbox channel';
export const SANDBOX_PRODUCT_NOT_PUBLISHED = 'product is not published';

/** The two channels the canonical ledger can dispatch today. */
const LEDGER_CHANNELS: Record<string, SocialChannelName | undefined> = {
  TELEGRAM: 'telegram',
  INSTAGRAM: 'instagram',
};

/**
 * Which adapter the bridge will select for one ledger channel.
 *
 * It reads the SAME gates the bridge and the Python CLI read (`liveTelegramEnv` /
 * `liveInstagramEnv`: the flag AND the credential), so "mock" here means the
 * child will run the deterministic mock adapter with its sockets sealed. This is
 * a statement about the send that is happening now, not about past rows.
 */
export function ledgerDeliveryMode(
  key: SocialChannelName,
  env: Record<string, string | undefined>,
): SocialJobDeliveryMode {
  return key === 'telegram'
    ? (Object.keys(liveTelegramEnv(env)).length > 0 ? 'live' : 'mock')
    : (Object.keys(liveInstagramEnv(env)).length > 0 ? 'live' : 'mock');
}

export function isSandboxChannel(channel: string): channel is 'BALE' | 'EITAA' {
  return channel === 'BALE' || channel === 'EITAA';
}

/** What the dispatcher needs from the product catalog; a test passes a fake. */
export type SandboxProductReader = Pick<
  CommerceRepository,
  'getProductForEdit' | 'getProductImageEditor'
>;

export type SocialCurrentInputsLoader = (
  job: SocialPublishJobRecord,
  publication: SocialPublication,
) => Promise<
  | { ok: true; currentInputs: Record<string, unknown> }
  | { ok: false; error: string }
>;

export interface SocialJobDispatcherDeps {
  runPublish?: SocialPublishRunner;
  repository?: SandboxProductReader | null;
  /** Injected for tests; the default reads the current product and gallery. */
  loadCurrentInputs?: SocialCurrentInputsLoader;
  /** Injected sandbox, so a test can observe the request without a receipt hash. */
  sandbox?: (
    request: ReturnType<typeof buildChannelRequest>,
    options: { liveEnabled: boolean },
  ) => SandboxSendResult;
  env?: Record<string, string | undefined>;
}

function storeUrl(env: Record<string, string | undefined>, slug: string): string {
  const base = (env.SOCIAL_STORE_BASE_URL ?? '').trim().replace(/\/+$/, '');
  return base === '' ? '' : `${base}/products/${slug}`;
}

export function createLedgerSocialJobDispatcher(
  deps: SocialJobDispatcherDeps = {},
): SocialJobDispatcher {
  const publish: SocialPublishRunner =
    deps.runPublish ??
    ((request, options) => runSocialPublish(request as never, options));
  const sandbox = deps.sandbox ?? sendSandboxChannel;

  /**
   * D-198 A6/C7 — one Bale/Eitaa send, built from the product and the job's
   * iteration. The request is deterministic (same job → same caption → same
   * mock receipt), so a retry cannot duplicate or reword a post.
   */
  async function dispatchSandboxChannel(
    job: SocialPublishJobRecord,
    channel: BotApiChannel,
  ): Promise<SocialJobDispatchResult> {
    const repository = deps.repository ?? null;
    if (repository === null) {
      return { status: 'FAILED', error: SANDBOX_CHANNEL_NEEDS_REPOSITORY };
    }

    const product = await repository.getProductForEdit(job.productId);
    if (product === null) {
      return { status: 'FAILED', error: SANDBOX_PRODUCT_NOT_FOUND };
    }
    if (product.status !== 'PUBLISHED') {
      return { status: 'FAILED', error: SANDBOX_PRODUCT_NOT_PUBLISHED };
    }

    const env = deps.env ?? process.env;
    const editor = await repository.getProductImageEditor(job.productId);
    const images = editor?.images ?? [];
    const primary = images.find((image) => image.isPrimary) ?? images[0];
    const purchaseUrl = storeUrl(env, product.slug);
    const caption = captionForIteration(
      {
        title: product.title,
        fabricType: product.fabricType,
        season: product.season,
        careInstructions: product.careInstructions,
        priceToman: product.discountPrice ?? product.basePrice,
        inStock: true,
        purchaseUrl,
        hashtags: ['#فروشگاه_پوشاک', '#خرید_آنلاین'],
      },
      job.currentIteration,
    );
    const links: SocialActionLink[] =
      purchaseUrl === '' ? [] : [{ text: 'مشاهده و خرید', url: purchaseUrl }];
    const chatIdKey = channel === 'BALE' ? 'SOCIAL_BALE_CHAT_ID' : 'SOCIAL_EITAA_CHAT_ID';

    const request = buildChannelRequest({
      channel,
      text: caption.text,
      photo:
        primary === undefined || primary.publicUrl.trim() === ''
          ? null
          : { kind: 'url', value: primary.publicUrl },
      links,
      chatId: (env[chatIdKey] ?? '').trim(),
    });

    const live = liveFlagFor(channel, env);
    const result = sandbox(request, { liveEnabled: live });
    return result.status === 'PUBLISHED'
      ? { status: 'PUBLISHED', delivery: live ? 'live' : 'mock' }
      : { status: 'FAILED', error: result.error ?? 'sandbox channel reported FAILED' };
  }

  return async (job): Promise<SocialJobDispatchResult> => {
    if (isSandboxChannel(job.channel)) {
      return dispatchSandboxChannel(job, job.channel);
    }

    const key = LEDGER_CHANNELS[job.channel];
    if (key === undefined) {
      return { status: 'FAILED', error: `channel ${job.channel} has no dispatcher` };
    }

    const bundleId = (job.bundleId ?? '').trim();
    if (bundleId === '') {
      return { status: 'FAILED', error: MISSING_BUNDLE };
    }

    const status = await publish(
      { action: 'status', product_id: job.productId, bundle_id: bundleId },
      { authorized: true },
    );
    if (!status.ok) {
      return { status: 'FAILED', error: `ledger status refused: ${status.code}` };
    }
    const report = status.document as unknown as SocialStatusReport;
    const publication = (report.publications ?? []).find(
      (entry) => entry.bundle_id === bundleId,
    );
    if (
      publication === undefined ||
      publication.approved !== true ||
      publication.channels?.[key]?.status === 'PUBLISHED'
    ) {
      return { status: 'FAILED', error: NO_APPROVED_PUBLICATION };
    }

    const loadCurrent = deps.loadCurrentInputs ?? defaultLoadCurrentInputs;
    const current = await loadCurrent(job, publication);
    if (!current.ok) {
      return { status: 'FAILED', error: current.error };
    }

    const dispatched = await publish(
      {
        action: 'dispatch',
        actor: 'social-scheduler',
        bundle_id: bundleId,
        channel: key,
        current_inputs: current.currentInputs,
      },
      { authorized: true },
    );
    if (!dispatched.ok) {
      return { status: 'FAILED', error: `dispatch refused: ${dispatched.code}` };
    }
    const document = dispatched.document as unknown as SocialDispatch;
    if (document.bundle_id !== bundleId) {
      return { status: 'FAILED', error: BUNDLE_MISMATCH };
    }
    const channel = document.channels?.[key];
    const delivery = ledgerDeliveryMode(key, deps.env ?? process.env);
    switch (channel?.status) {
      case 'PUBLISHED':
        return { status: 'PUBLISHED', delivery };
      case 'FAILED':
        return {
          status: 'FAILED',
          error: channel.last_outcome === '' ? 'channel reported FAILED' : channel.last_outcome,
        };
      default:
        return { status: 'UNKNOWN' };
    }
  };

  async function defaultLoadCurrentInputs(
    job: SocialPublishJobRecord,
    publication: SocialPublication,
  ): Promise<
    | { ok: true; currentInputs: Record<string, unknown> }
    | { ok: false; error: string }
  > {
    const repository = deps.repository ?? null;
    if (repository === null) {
      return { ok: false, error: CURRENT_INPUTS_UNAVAILABLE };
    }
    const loaded = await loadCurrentInputsForPublication(
      repository,
      job.productId,
      publication,
      deps.env,
    );
    if (!loaded.ok) {
      return { ok: false, error: `${loaded.code}: ${loaded.message}` };
    }
    return { ok: true, currentInputs: loaded.data.currentInputs };
  }
}
