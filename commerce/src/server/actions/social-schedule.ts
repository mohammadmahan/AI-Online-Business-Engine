'use server';

import { getAdminSession } from '../auth/admin-request';
import { withAdminRepository } from '../auth/with-admin';
import type { CommerceActionFailure, CommerceActionResult } from '../db-context';
import {
  cancelSocialPublication,
  dismissSocialPublication,
  listPendingSocialPublications,
  listSocialPublications,
  retrySocialPublication,
  scheduleSocialPublication,
} from '../services/social-schedule';
import type { SocialPublishJobView } from '@/lib/social-schedule';
import { toSocialPublishJobView } from '@/lib/social-schedule';

/**
 * D-197 Phase 1 — the scheduling actions.
 *
 * Every one is an ADMIN action: it reads or writes the product's publication
 * queue, so the session gate comes first, before the body is parsed (the same
 * rule `copy-apply-action.test.ts` pins for D-191).
 *
 * Failure codes reuse the project's existing set:
 *  - `VALIDATION_ERROR` covers a refused schedule, with per-field `issues`;
 *  - `NOT_FOUND` covers an unknown or malformed product/job id;
 *  - `ILLEGAL_STATE` covers a job that is no longer cancellable.
 */

function refuse(
  code: CommerceActionFailure['code'],
  message: string,
  issues?: CommerceActionFailure['issues'],
): CommerceActionFailure {
  return issues === undefined ? { ok: false, code, message } : { ok: false, code, message, issues };
}

function fromServiceFailure(failure: {
  code: 'VALIDATION_ERROR' | 'NOT_FOUND' | 'NOT_CANCELLABLE' | 'NOT_RETRYABLE';
  message: string;
  issues?: Array<{ field: string; message: string }>;
}): CommerceActionFailure {
  const code: CommerceActionFailure['code'] =
    failure.code === 'NOT_CANCELLABLE' || failure.code === 'NOT_RETRYABLE'
      ? 'ILLEGAL_STATE'
      : failure.code;
  return refuse(code, failure.message, failure.issues);
}

/** Schedule one publication, or a series, for a product. */
export async function scheduleSocialPublicationAction(
  productId: unknown,
  input: unknown,
): Promise<CommerceActionResult<SocialPublishJobView>> {
  const session = await getAdminSession();
  if (session === null) {
    return refuse('UNAUTHORIZED', 'برای زمان‌بندی انتشار ابتدا وارد شوید.');
  }
  return withAdminRepository(async (repository) => {
    const result = await scheduleSocialPublication(repository, productId, input);
    if (!result.ok) {
      return fromServiceFailure(result);
    }
    return { ok: true, data: toSocialPublishJobView(result.job) };
  });
}

/** The product's pending queue, for the review table. */
export async function listPendingSocialPublicationsAction(
  productId: unknown,
): Promise<CommerceActionResult<SocialPublishJobView[]>> {
  const session = await getAdminSession();
  if (session === null) {
    return refuse('UNAUTHORIZED', 'برای دیدن زمان‌بندی‌ها ابتدا وارد شوید.');
  }
  return withAdminRepository(async (repository) => {
    const result = await listPendingSocialPublications(repository, productId);
    if (!result.ok) {
      return fromServiceFailure(result);
    }
    return { ok: true, data: result.jobs.map(toSocialPublishJobView) };
  });
}

/** The product's recent jobs (queue + history), newest first. */
export async function listSocialPublicationJobsAction(
  productId: unknown,
): Promise<CommerceActionResult<SocialPublishJobView[]>> {
  const session = await getAdminSession();
  if (session === null) {
    return refuse('UNAUTHORIZED', 'برای دیدن زمان‌بندی‌ها ابتدا وارد شوید.');
  }
  return withAdminRepository(async (repository) => {
    const result = await listSocialPublications(repository, productId);
    if (!result.ok) {
      return fromServiceFailure(result);
    }
    return { ok: true, data: result.jobs.map(toSocialPublishJobView) };
  });
}

/** Cancel one pending job; a claimed or finished job is refused. */
export async function cancelSocialPublicationAction(
  jobId: unknown,
): Promise<CommerceActionResult<{ jobId: string }>> {
  const session = await getAdminSession();
  if (session === null) {
    return refuse('UNAUTHORIZED', 'برای لغو زمان‌بندی ابتدا وارد شوید.');
  }
  return withAdminRepository(async (repository) => {
    const result = await cancelSocialPublication(repository, jobId);
    if (!result.ok) {
      return fromServiceFailure(result);
    }
    return { ok: true, data: { jobId: result.jobId } };
  });
}

/**
 * The name the queue component uses for the cancel action.
 *
 * Same server action, one spelling in the UI: a "job" is what the merchant
 * cancels, so the exported name says job. The older name stays for the actions
 * that already import it.
 */
export async function cancelSocialPublishJobAction(
  jobId: unknown,
): Promise<CommerceActionResult<{ jobId: string }>> {
  return cancelSocialPublicationAction(jobId);
}

/**
 * D-198 A10 — run a failed job again.
 *
 * The action only requeues the row; the worker still decides whether the send
 * happens, so pressing retry can never bypass the approval or stock rules.
 */
export async function retrySocialPublishJobAction(
  jobId: unknown,
): Promise<CommerceActionResult<{ jobId: string }>> {
  const session = await getAdminSession();
  if (session === null) {
    return refuse('UNAUTHORIZED', 'برای اجرای دوباره ابتدا وارد شوید.');
  }
  return withAdminRepository(async (repository) => {
    const result = await retrySocialPublication(repository, jobId);
    if (!result.ok) {
      return fromServiceFailure(result);
    }
    return { ok: true, data: { jobId: result.jobId } };
  });
}

/** D-198 A10 — dismiss a failed job; the row stays as cancelled history. */
export async function dismissSocialPublishJobAction(
  jobId: unknown,
): Promise<CommerceActionResult<{ jobId: string }>> {
  const session = await getAdminSession();
  if (session === null) {
    return refuse('UNAUTHORIZED', 'برای کنار گذاشتن ابتدا وارد شوید.');
  }
  return withAdminRepository(async (repository) => {
    const result = await dismissSocialPublication(repository, jobId);
    if (!result.ok) {
      return fromServiceFailure(result);
    }
    return { ok: true, data: { jobId: result.jobId } };
  });
}
