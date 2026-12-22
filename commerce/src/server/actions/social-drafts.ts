'use server';

import { isUuid } from '@/lib/validation';
import type { SocialDraftView } from '@/lib/social-draft';

import { getAdminSession } from '../auth/admin-request';
import { withAdminRepository } from '../auth/with-admin';
import type { CommerceActionFailure, CommerceActionResult } from '../db-context';
import {
  approveSocialDraft,
  createSocialDraft,
  deleteSocialDraft,
  getSocialDraft,
  scheduleSocialDraft,
  stageSocialDraft,
  updateSocialDraft,
  type SocialDraftFailure,
} from '../services/social-drafts';
import { runSocialPublish } from '../social-publish';

/**
 * D-197 Phase 2 — the social workspace's server actions.
 *
 * Each action is one step of the same lifecycle the panel already uses, with one
 * difference that matters: the approved object is a DRAFT REVISION, not a
 * session-scoped staged blob. That is what lets the workspace survive a page
 * reload and still refuse to schedule text the merchant changed afterwards.
 *
 * The browser supplies only a draft id, the editable content and a slot. The
 * product, the images, the channel and the text that gets staged are all read
 * from the stored draft, so a client cannot stage text it never saved.
 *
 * No action here dispatches a publication: `stage`, `approve` and the queue
 * insert are the whole surface. The worker owns the actual send.
 */

function refuse(
  code: CommerceActionFailure['code'],
  message: string,
  issues?: SocialDraftFailure['issues'],
): CommerceActionFailure {
  return issues === undefined ? { ok: false, code, message } : { ok: false, code, message, issues };
}

function fromFailure(failure: SocialDraftFailure): CommerceActionFailure {
  const code: CommerceActionFailure['code'] =
    failure.code === 'NOT_FOUND'
      ? 'NOT_FOUND'
      : failure.code === 'CONFLICT' || failure.code === 'ALREADY_SCHEDULED'
        ? 'CONFLICT'
        : failure.code === 'NOT_STAGED' || failure.code === 'NOT_APPROVED'
          ? 'ILLEGAL_STATE'
          : 'VALIDATION_ERROR';
  return refuse(code, failure.message, failure.issues);
}

const runner = (request: unknown, options: { authorized: boolean }) =>
  runSocialPublish(request as never, options);

/** Create the working draft for one product and one channel. */
export async function createSocialDraftAction(
  input: unknown,
): Promise<CommerceActionResult<SocialDraftView>> {
  const session = await getAdminSession();
  if (session === null) {
    return refuse('UNAUTHORIZED', 'برای ساخت پیش‌نویس ابتدا وارد شوید.');
  }
  return withAdminRepository(async (repository) => {
    const result = await createSocialDraft(repository, input, { actor: session.username });
    return result.ok ? { ok: true, data: result.view } : fromFailure(result);
  });
}

/** Save an edit. This advances the revision and drops the previous approval. */
export async function updateSocialDraftAction(
  input: unknown,
): Promise<CommerceActionResult<SocialDraftView>> {
  const session = await getAdminSession();
  if (session === null) {
    return refuse('UNAUTHORIZED', 'برای ویرایش پیش‌نویس ابتدا وارد شوید.');
  }
  const body = typeof input === 'object' && input !== null ? (input as Record<string, unknown>) : {};
  if (!isUuid(body.draftId)) {
    return refuse('NOT_FOUND', 'پیش‌نویس مورد نظر پیدا نشد.');
  }
  return withAdminRepository(async (repository) => {
    const result = await updateSocialDraft(repository, body.draftId, body);
    return result.ok ? { ok: true, data: result.view } : fromFailure(result);
  });
}

/** Step 1 — stage the current revision at the chosen slot. */
export async function stageSocialDraftAction(
  input: unknown,
): Promise<CommerceActionResult<SocialDraftView>> {
  const session = await getAdminSession();
  if (session === null) {
    return refuse('UNAUTHORIZED', 'برای آماده‌سازی نسخه ابتدا وارد شوید.');
  }
  const body = typeof input === 'object' && input !== null ? (input as Record<string, unknown>) : {};
  return withAdminRepository(async (repository) => {
    const result = await stageSocialDraft(repository, runner, {
      draftId: body.draftId,
      scheduledAt: body.scheduledAt,
      actor: session.username,
    });
    return result.ok ? { ok: true, data: result.view } : fromFailure(result);
  });
}

/** Step 2 — approve the staged revision. Never dispatches. */
export async function approveSocialDraftAction(
  input: unknown,
): Promise<CommerceActionResult<SocialDraftView>> {
  const session = await getAdminSession();
  if (session === null) {
    return refuse('UNAUTHORIZED', 'برای تأیید نسخه ابتدا وارد شوید.');
  }
  const body = typeof input === 'object' && input !== null ? (input as Record<string, unknown>) : {};
  return withAdminRepository(async (repository) => {
    const result = await approveSocialDraft(repository, runner, {
      draftId: body.draftId,
      actor: session.username,
    });
    return result.ok ? { ok: true, data: result.view } : fromFailure(result);
  });
}

export interface ScheduledDraftView {
  jobId: string;
  scheduledAt: string;
  channel: 'TELEGRAM' | 'INSTAGRAM';
}

/** Step 3 — enqueue ONE single-shot job bound to the approved bundle. */
export async function scheduleSocialDraftAction(
  input: unknown,
): Promise<CommerceActionResult<ScheduledDraftView>> {
  const session = await getAdminSession();
  if (session === null) {
    return refuse('UNAUTHORIZED', 'برای زمان‌بندی ابتدا وارد شوید.');
  }
  const body = typeof input === 'object' && input !== null ? (input as Record<string, unknown>) : {};
  return withAdminRepository(async (repository) => {
    const result = await scheduleSocialDraft(repository, runner, {
      draftId: body.draftId,
      scheduledAt: body.scheduledAt,
      actor: session.username,
    });
    if (!result.ok) {
      return fromFailure(result);
    }
    return {
      ok: true,
      data: {
        jobId: result.jobId,
        scheduledAt: result.scheduledAt,
        channel: result.channel,
      },
    };
  });
}

/** Read-only: the draft the editor is showing (used after a conflict). */
export async function readSocialDraftAction(
  input: unknown,
): Promise<CommerceActionResult<SocialDraftView>> {
  const session = await getAdminSession();
  if (session === null) {
    return refuse('UNAUTHORIZED', 'برای دیدن پیش‌نویس ابتدا وارد شوید.');
  }
  const body = typeof input === 'object' && input !== null ? (input as Record<string, unknown>) : {};
  return withAdminRepository(async (repository) => {
    const result = await getSocialDraft(repository, body.draftId);
    return result.ok ? { ok: true, data: result.view } : fromFailure(result);
  });
}

/** Remove one draft. A job already queued keeps its own bundle. */
export async function deleteSocialDraftAction(
  input: unknown,
): Promise<CommerceActionResult<{ draftId: string }>> {
  const session = await getAdminSession();
  if (session === null) {
    return refuse('UNAUTHORIZED', 'برای حذف پیش‌نویس ابتدا وارد شوید.');
  }
  const body = typeof input === 'object' && input !== null ? (input as Record<string, unknown>) : {};
  return withAdminRepository(async (repository) => {
    const result = await deleteSocialDraft(repository, body.draftId);
    return result.ok ? { ok: true, data: { draftId: result.draftId } } : fromFailure(result);
  });
}
