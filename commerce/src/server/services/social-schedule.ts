import { randomUUID } from 'node:crypto';

import type { SocialPublishJobRecord } from '@/lib/social-schedule';
import { buildIdempotencyKey, validateSocialSchedule } from '@/lib/social-schedule';
import { isUuid, type ValidationIssue } from '@/lib/validation';

import type { CommerceRepository } from '../repository';

/**
 * D-197 Phase 1 — the schedule boundary.
 *
 * Three operations, no dispatch:
 *  - `scheduleSocialPublication`  — validate, generate the job id, build the
 *    idempotency key, insert one `PENDING` row;
 *  - `listPendingSocialPublications` — the queue the merchant can still cancel;
 *  - `cancelSocialPublication`    — a conditional update, so a cancel that
 *    races the worker loses cleanly.
 *
 * The approved text is NOT part of this call. A job points at the D-196 stage
 * record; the worker (Phase 2) resolves it and refuses a missing or changed
 * approval. That keeps the "never send unapproved text" rule from D-194/D-196.
 */

export type SocialScheduleFailureCode =
  | 'VALIDATION_ERROR'
  | 'NOT_FOUND'
  | 'NOT_CANCELLABLE'
  | 'NOT_RETRYABLE';

export interface SocialScheduleFailure {
  ok: false;
  code: SocialScheduleFailureCode;
  message: string;
  issues?: ValidationIssue[];
}

export type ScheduleSocialPublicationResult =
  | { ok: true; job: SocialPublishJobRecord }
  | SocialScheduleFailure;

export type ListSocialPublicationsResult =
  | { ok: true; jobs: SocialPublishJobRecord[] }
  | SocialScheduleFailure;

export type CancelSocialPublicationResult = { ok: true; jobId: string } | SocialScheduleFailure;

export type JobRecoveryResult = { ok: true; jobId: string } | SocialScheduleFailure;

function refuse(
  code: SocialScheduleFailureCode,
  message: string,
  issues?: ValidationIssue[],
): SocialScheduleFailure {
  return issues === undefined
    ? { ok: false, code, message }
    : { ok: false, code, message, issues };
}

/**
 * Schedule one publication, or a series when `repeatCount > 1`.
 *
 * The product must exist before a job may point at it: a schedule for a deleted
 * product would fail every iteration for no useful reason.
 */
export async function scheduleSocialPublication(
  repository: CommerceRepository,
  productId: unknown,
  input: unknown,
  now: Date = new Date(),
): Promise<ScheduleSocialPublicationResult> {
  if (!isUuid(productId)) {
    return refuse('NOT_FOUND', 'محصول مورد نظر پیدا نشد.');
  }
  const product = await repository.getProductForEdit(productId);
  if (product === null) {
    return refuse('NOT_FOUND', 'محصول مورد نظر پیدا نشد.');
  }

  const validated = validateSocialSchedule(input, now);
  if (!validated.ok) {
    return refuse(
      'VALIDATION_ERROR',
      'زمان‌بندی انتشار معتبر نیست؛ مقادیر مشخص‌شده را اصلاح کنید.',
      validated.issues,
    );
  }
  const schedule = validated.value;

  // The id is generated here, not by the database, so the idempotency key exists
  // before the insert (D-197 §1).
  const id = randomUUID();
  const job = await repository.createSocialPublishJob({
    id,
    productId,
    channel: schedule.channel,
    scheduledAt: schedule.scheduledAt,
    repeatCount: schedule.repeatCount,
    currentIteration: 1,
    intervalHours: schedule.intervalHours,
    idempotencyKey: buildIdempotencyKey(id, 1, schedule.scheduledAt),
  });
  return { ok: true, job };
}

/** The product's recent jobs (queue + history), newest first. */
export async function listSocialPublications(
  repository: CommerceRepository,
  productId: unknown,
): Promise<ListSocialPublicationsResult> {
  if (!isUuid(productId)) {
    return refuse('NOT_FOUND', 'محصول مورد نظر پیدا نشد.');
  }
  const product = await repository.getProductForEdit(productId);
  if (product === null) {
    return refuse('NOT_FOUND', 'محصول مورد نظر پیدا نشد.');
  }
  return { ok: true, jobs: await repository.listSocialPublishJobs(productId, 50) };
}

/** The product's cancellable queue: `PENDING` rows only, earliest first. */
export async function listPendingSocialPublications(
  repository: CommerceRepository,
  productId: unknown,
): Promise<ListSocialPublicationsResult> {
  if (!isUuid(productId)) {
    return refuse('NOT_FOUND', 'محصول مورد نظر پیدا نشد.');
  }
  const product = await repository.getProductForEdit(productId);
  if (product === null) {
    return refuse('NOT_FOUND', 'محصول مورد نظر پیدا نشد.');
  }
  return { ok: true, jobs: await repository.listPendingSocialPublishJobs(productId) };
}

/**
 * Cancel one pending job.
 *
 * `false` from the repository means the row is unknown, already cancelled, or
 * already claimed by the worker — all three are `NOT_CANCELLABLE`, and none of
 * them overwrites a send.
 */
export async function cancelSocialPublication(
  repository: CommerceRepository,
  jobId: unknown,
): Promise<CancelSocialPublicationResult> {
  if (!isUuid(jobId)) {
    return refuse('NOT_FOUND', 'زمان‌بندی مورد نظر پیدا نشد.');
  }
  const cancelled = await repository.cancelSocialPublishJob(jobId);
  if (!cancelled) {
    return refuse(
      'NOT_CANCELLABLE',
      'این زمان‌بندی دیگر قابل لغو نیست؛ یا لغو شده یا انتشار آن آغاز شده است.',
    );
  }
  return { ok: true, jobId };
}

/**
 * D-198 A10 — the merchant retries a failed job.
 *
 * Only `FAILED` and `DEAD_LETTER` rows are retryable: a completed row already
 * reached the channel, and a pending or running row is still owned by the
 * worker. The requeue is conditional in the repository, so a retry that races
 * the worker loses cleanly instead of writing twice.
 */
export async function retrySocialPublication(
  repository: CommerceRepository,
  jobId: unknown,
  now: Date = new Date(),
): Promise<JobRecoveryResult> {
  if (!isUuid(jobId)) {
    return refuse('NOT_FOUND', 'زمان‌بندی مورد نظر پیدا نشد.');
  }
  const requeued = await repository.requeueSocialPublishJob(jobId, now);
  if (!requeued) {
    return refuse(
      'NOT_RETRYABLE',
      'فقط زمان‌بندی ناموفق یا پایان‌تلاش‌ها دوباره اجرا می‌شود؛ وضعیت این زمان‌بندی تغییر نکرد.',
    );
  }
  return { ok: true, jobId };
}

/**
 * D-198 A10 — the merchant dismisses a failed job.
 *
 * The row becomes `CANCELLED` and stays as history. A live send is refused, so
 * a dismiss can never cut a dispatch in half.
 */
export async function dismissSocialPublication(
  repository: CommerceRepository,
  jobId: unknown,
): Promise<JobRecoveryResult> {
  if (!isUuid(jobId)) {
    return refuse('NOT_FOUND', 'زمان‌بندی مورد نظر پیدا نشد.');
  }
  const dismissed = await repository.dismissSocialPublishJob(jobId);
  if (!dismissed) {
    return refuse(
      'NOT_RETRYABLE',
      'فقط زمان‌بندی ناموفق یا پایان‌تلاش‌ها کنار گذاشته می‌شود؛ وضعیت این زمان‌بندی تغییر نکرد.',
    );
  }
  return { ok: true, jobId };
}
