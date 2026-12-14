import { isUuid } from '@/lib/validation';
import {
  buildSocialPosts,
  type SocialCopyInput,
  type SocialPostDraft,
  type SocialPostRecord,
} from '@/lib/social-copy';

import type { CommerceRepository } from '../repository';

/**
 * B7 social publishing — queue approved product copy as social posts.
 *
 * This service is the ONLY path from the copy engine into the social outbox:
 *  - the product must exist (a queue entry is about a real catalog row);
 *  - the text is produced by the pure formatter in `@/lib/social-copy`, so a
 *    caller cannot queue arbitrary text under a channel;
 *  - a channel with no usable text is skipped, and no usable channel is a
 *    refusal, never an empty queue entry;
 *  - rows land as `QUEUED`. Nothing here sends anything: there is no provider
 *    client, no credential and no network import.
 *
 * `markSocialPostSentMock` is the local end of the lifecycle. It exists so the
 * queue can be completed in a demo, and its name says what it did: a mock, not
 * a delivery.
 */

export type SocialOutboxErrorCode = 'NOT_FOUND' | 'VALIDATION_ERROR' | 'NO_CONTENT';

export type QueueSocialPostsResult =
  | { ok: true; productId: string; queued: number; posts: SocialPostRecord[] }
  | { ok: false; code: SocialOutboxErrorCode; message: string };

export async function queueSocialPosts(
  repo: CommerceRepository,
  productId: unknown,
  input: unknown,
): Promise<QueueSocialPostsResult> {
  if (!isUuid(productId)) {
    return { ok: false, code: 'NOT_FOUND', message: 'محصول مورد نظر پیدا نشد.' };
  }
  if (typeof input !== 'object' || input === null) {
    return {
      ok: false,
      code: 'VALIDATION_ERROR',
      message: 'متن شبکهٔ اجتماعی معتبر نیست.',
    };
  }

  const existing = await repo.getProductForEdit(productId);
  if (existing === null) {
    return { ok: false, code: 'NOT_FOUND', message: 'محصول مورد نظر پیدا نشد.' };
  }

  const drafts: SocialPostDraft[] = buildSocialPosts(input as SocialCopyInput);
  if (drafts.length === 0) {
    return {
      ok: false,
      code: 'NO_CONTENT',
      message: 'برای این کپی متن قابل انتشار در شبکهٔ اجتماعی وجود ندارد.',
    };
  }

  const posts = await repo.queueSocialPosts(productId, drafts);
  return { ok: true, productId, queued: posts.length, posts };
}

/** Marks one queued post `SENT_MOCK`. Unknown or malformed id → `false`. */
export async function markSocialPostSentMock(
  repo: CommerceRepository,
  postId: unknown,
  now: Date = new Date(),
): Promise<boolean> {
  if (!isUuid(postId)) {
    return false;
  }
  return repo.markSocialPostSentMock(postId, now);
}
