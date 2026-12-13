import type { SocialPublishJobRecord } from '@/lib/social-schedule';

import {
  runSocialPublish,
  type SocialChannelName,
  type SocialDispatch,
  type SocialPublishResult,
  type SocialStatusReport,
} from './social-publish';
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
 * `runPublish` is injected so the mapping is unit-tested with a fake ledger and
 * no child process, credential or network call.
 */

export type SocialPublishRunner = (
  request: unknown,
  options: { authorized: boolean },
) => Promise<SocialPublishResult>;

export const NO_APPROVED_PUBLICATION = 'approved publication is not available';

function channelKeyOf(channel: SocialPublishJobRecord['channel']): SocialChannelName {
  return channel === 'TELEGRAM' ? 'telegram' : 'instagram';
}

export function createLedgerSocialJobDispatcher(
  deps: { runPublish?: SocialPublishRunner } = {},
): SocialJobDispatcher {
  const publish: SocialPublishRunner =
    deps.runPublish ??
    ((request, options) => runSocialPublish(request as never, options));

  return async (job): Promise<SocialJobDispatchResult> => {
    const key = channelKeyOf(job.channel);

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
