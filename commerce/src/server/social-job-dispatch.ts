import type { SocialPublishJobRecord } from '@/lib/social-schedule';
import { captionForIteration } from '@/lib/caption-variants';
import {
  buildChannelRequest,
  type BotApiChannel,
  type SocialActionLink,
} from '@/lib/social-channel-api';

import type { CommerceRepository } from './repository';
import {
  runSocialPublish,
  type SocialChannelName,
  type SocialDispatch,
  type SocialPublishResult,
  type SocialStatusReport,
} from './social-publish';
import { liveFlagFor, sendSandboxChannel, type SandboxSendResult } from './social-channel-sandbox';
import type { SocialJobDispatcher, SocialJobDispatchResult } from './services/social-job-worker';

/**
 * D-197 Phase 2 — the worker's dispatcher, wired to the EXISTING D-196 path.
 *
 * It does not invent a second publisher and it does not send anything itself:
 *
 *  1. read the canonical ledger for the product (`status`);
 *  2. pick the publication that is APPROVED and whose channel is not already
 *     `PUBLISHED` — that is the only thing a scheduled job may send;
 *  3. dispatch it with the existing `dispatch` action, which is the D-196
 *     handoff to the canonical Phase 5 publishers;
 *  4. map the channel receipt: `PUBLISHED` → completed, `FAILED` → failed,
 *     anything else (including `NOT_STARTED` / `UNKNOWN`) → no receipt.
 *
 * A missing or unapproved publication is a REFUSAL, not a mock send: the job is
 * marked `FAILED` with a short reason and nothing leaves the machine.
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
 * `runPublish`, the repository read and the sandbox are injected, so every
 * mapping is unit-tested with a fake ledger and no child process, credential or
 * network call.
 */

export type SocialPublishRunner = (
  request: unknown,
  options: { authorized: boolean },
) => Promise<SocialPublishResult>;

export const NO_APPROVED_PUBLICATION = 'approved publication is not available';
export const SANDBOX_CHANNEL_NEEDS_REPOSITORY = 'sandbox channel needs a product reader';
export const SANDBOX_PRODUCT_NOT_FOUND = 'product not found for sandbox channel';
export const SANDBOX_PRODUCT_NOT_PUBLISHED = 'product is not published';

/** The two channels the canonical ledger can dispatch today. */
const LEDGER_CHANNELS: Record<string, SocialChannelName | undefined> = {
  TELEGRAM: 'telegram',
  INSTAGRAM: 'instagram',
};

export function isSandboxChannel(channel: string): channel is 'BALE' | 'EITAA' {
  return channel === 'BALE' || channel === 'EITAA';
}

/** What the dispatcher needs from the product catalog; a test passes a fake. */
export type SandboxProductReader = Pick<
  CommerceRepository,
  'getProductForEdit' | 'getProductImageEditor'
>;

export interface SocialJobDispatcherDeps {
  runPublish?: SocialPublishRunner;
  repository?: SandboxProductReader | null;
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

    const result = sandbox(request, { liveEnabled: liveFlagFor(channel, env) });
    return result.status === 'PUBLISHED'
      ? { status: 'PUBLISHED' }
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

    const status = await publish(
      { action: 'status', product_id: job.productId },
      { authorized: true },
    );
    if (!status.ok) {
      return { status: 'FAILED', error: `ledger status refused: ${status.code}` };
    }
    const report = status.document as unknown as SocialStatusReport;
    const publication = (report.publications ?? []).find(
      (entry) => entry.approved === true && entry.channels?.[key]?.status !== 'PUBLISHED',
    );
    if (publication === undefined) {
      return { status: 'FAILED', error: NO_APPROVED_PUBLICATION };
    }

    const dispatched = await publish(
      { action: 'dispatch', actor: 'social-scheduler', bundle_id: publication.bundle_id },
      { authorized: true },
    );
    if (!dispatched.ok) {
      return { status: 'FAILED', error: `dispatch refused: ${dispatched.code}` };
    }
    const document = dispatched.document as unknown as SocialDispatch;
    const channel = document.channels?.[key];
    switch (channel?.status) {
      case 'PUBLISHED':
        return { status: 'PUBLISHED' };
      case 'FAILED':
        return {
          status: 'FAILED',
          error: channel.last_outcome === '' ? 'channel reported FAILED' : channel.last_outcome,
        };
      default:
        return { status: 'UNKNOWN' };
    }
  };
}
