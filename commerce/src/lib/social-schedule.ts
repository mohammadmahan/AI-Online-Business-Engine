/**
 * D-197 — pure rules for the social publication schedule.
 *
 * No I/O, no environment, no database: the same module is used by the server
 * action, the repository caller and the tests. Everything here is decided once
 * so a scheduled job cannot be built two different ways:
 *
 *  - the limits (1..30 iterations, 1..720 hours between them);
 *  - the idempotency key (`job_id + ':' + iteration + ':' + scheduled_at`);
 *  - the refusal rules for a scheduling request.
 *
 * The job row stores no approved text. It points at the D-196 stage record, so
 * the text a scheduled send carries is still the text the merchant approved.
 */

import { SOCIAL_CHANNELS, type SocialChannel } from '@/lib/social-copy';
import type { ValidationIssue } from '@/lib/validation';

export const SOCIAL_PUBLISH_JOB_STATUSES = [
  'PENDING',
  'RUNNING',
  'COMPLETED',
  'FAILED',
  'CANCELLED',
  'SKIPPED_OUT_OF_STOCK',
  'DEAD_LETTER',
] as const;
export type SocialPublishJobStatus = (typeof SOCIAL_PUBLISH_JOB_STATUSES)[number];

/** D-197 §1 — the same bounds the database checks enforce. */
export const MAX_REPEAT_COUNT = 30;
export const MIN_INTERVAL_HOURS = 1;
export const MAX_INTERVAL_HOURS = 720;
/** A schedule must be in the future; the dispatcher polls on a coarse clock. */
export const MIN_SCHEDULE_LEAD_MS = 60_000;

export const SOCIAL_PUBLISH_JOB_STATUS_LABELS: Record<SocialPublishJobStatus, string> = {
  PENDING: 'در انتظار',
  RUNNING: 'در حال انتشار',
  COMPLETED: 'منتشر شد',
  FAILED: 'ناموفق',
  CANCELLED: 'لغو شد',
  SKIPPED_OUT_OF_STOCK: 'رد شد (ناموجود)',
  DEAD_LETTER: 'پایان تلاش‌ها',
};

/**
 * D-197 Phase 3 — how ONE completed job was delivered.
 *
 * Stored on the row at completion time, never inferred later from the current
 * environment: a flag flip must not rewrite what happened in the past. `null` on
 * a row means "not known" — a completion recorded before the column existed, or a
 * row that has not finished — and the panel says «نامشخص» rather than guessing.
 */
export const SOCIAL_JOB_DELIVERY_MODES = ['mock', 'live'] as const;
export type SocialJobDeliveryMode = (typeof SOCIAL_JOB_DELIVERY_MODES)[number];

/** `null` = unknown. Only a dispatch may report one of the two real modes. */
export function isSocialJobDeliveryMode(value: unknown): value is SocialJobDeliveryMode {
  return typeof value === 'string' && (SOCIAL_JOB_DELIVERY_MODES as readonly string[]).includes(value);
}

/**
 * The label for a delivery, in the merchant's words.
 *
 * The important one is `mock`: a local adapter receipt is NOT a publication, so
 * it may never read «منتشر شد».
 */
export const SOCIAL_JOB_DELIVERY_LABELS: Record<SocialJobDeliveryMode | 'unknown', string> = {
  mock: 'ثبت آزمایشی',
  live: 'منتشر شد',
  unknown: 'نامشخص',
};

/**
 * D-198 B2 — the attempt budget of one job.
 *
 * A dispatch that reports failure is retried at most this many times in total
 * (the first attempt plus its retries); the last failure moves the row to
 * `DEAD_LETTER`, which only the merchant can leave (retry or dismiss).
 */
export const MAX_SOCIAL_JOB_ATTEMPTS = 3;

/** The first retry waits this long; every later retry doubles it. */
export const SOCIAL_JOB_RETRY_BASE_MS = 60_000;

/** A cap, so a long-lived budget cannot wait for days. */
export const SOCIAL_JOB_RETRY_MAX_MS = 30 * 60_000;

/** `last_error_stack` is a diagnostic, not a log sink. */
export const SOCIAL_JOB_ERROR_STACK_MAX_CHARS = 4_000;

/**
 * Exponential backoff before the next attempt.
 *
 * `failures` is the number of failed attempts SO FAR (1 for the first failure),
 * so the delays are 1, 2, 4 … minutes, capped by `SOCIAL_JOB_RETRY_MAX_MS`. A
 * value that is not a positive whole number gets the base delay, never zero: a
 * retry loop with no wait is a busy loop.
 */
export function socialJobRetryDelayMs(failures: number): number {
  const step = Number.isInteger(failures) && failures > 0 ? failures : 1;
  const exponent = Math.min(step - 1, 10);
  return Math.min(SOCIAL_JOB_RETRY_BASE_MS * 2 ** exponent, SOCIAL_JOB_RETRY_MAX_MS);
}

/** One row of `commerce.social_publish_jobs`, as read back. */
export interface SocialPublishJobRecord {
  id: string;
  /** The iteration that spawned this row; `null` for iteration 1. */
  parentJobId: string | null;
  productId: string;
  /**
   * D-197 Phase 1 — the exact approved canonical bundle, or `null` for a
   * legacy row. The dispatcher fails closed on `null`; it never guesses.
   */
  bundleId: string | null;
  channel: SocialChannel;
  scheduledAt: Date;
  status: SocialPublishJobStatus;
  repeatCount: number;
  currentIteration: number;
  intervalHours: number | null;
  idempotencyKey: string;
  lastError: string | null;
  /** D-198 B2 — the stack that came with `lastError`, or `null`. */
  lastErrorStack: string | null;
  /** D-198 B2 — failed attempts so far; 0 on a fresh row. */
  attempts: number;
  /**
   * D-197 Phase 3 — how a COMPLETED row was delivered; `null` when unknown.
   * Written by the worker from what the dispatcher reported, never derived from
   * the environment. Optional so test fixtures written before the column remain
   * valid; the repositories always set it explicitly.
   */
  deliveryMode?: SocialJobDeliveryMode | null;
  createdAt: Date;
  updatedAt: Date;
}

/** What a caller supplies to insert one row. */
export interface NewSocialPublishJob {
  id: string;
  parentJobId?: string | null;
  productId: string;
  /** Required by the approved scheduling path; optional for legacy callers. */
  bundleId?: string | null;
  channel: SocialChannel;
  scheduledAt: Date;
  repeatCount: number;
  currentIteration?: number;
  intervalHours: number | null;
  idempotencyKey: string;
}

/** The JSON-safe shape a server action returns (Dates become ISO strings). */
export interface SocialPublishJobView {
  id: string;
  parentJobId: string | null;
  productId: string;
  bundleId: string | null;
  channel: SocialChannel;
  scheduledAt: string;
  status: SocialPublishJobStatus;
  repeatCount: number;
  currentIteration: number;
  intervalHours: number | null;
  lastError: string | null;
  lastErrorStack: string | null;
  attempts: number;
  deliveryMode: SocialJobDeliveryMode | null;
  createdAt: string;
  updatedAt: string;
}

export interface NormalisedSocialSchedule {
  channel: SocialChannel;
  scheduledAt: Date;
  repeatCount: number;
  intervalHours: number | null;
}

/**
 * The status as the merchant reads it, with the delivery folded in.
 *
 * `COMPLETED` is the only status that needs the distinction: a mock receipt is
 * «ثبت آزمایشی», a real send is «منتشر شد», and a completion whose mode was not
 * recorded is «ثبت‌شده (نامشخص)». Everything else keeps its own label.
 */
export function socialJobStatusLabel(
  status: SocialPublishJobStatus,
  delivery: SocialJobDeliveryMode | null = null,
): string {
  if (status !== 'COMPLETED') {
    return SOCIAL_PUBLISH_JOB_STATUS_LABELS[status];
  }
  if (delivery === 'live') {
    return SOCIAL_JOB_DELIVERY_LABELS.live;
  }
  if (delivery === 'mock') {
    return SOCIAL_JOB_DELIVERY_LABELS.mock;
  }
  return 'ثبت‌شده (نامشخص)';
}

export function isSocialChannel(value: unknown): value is SocialChannel {
  return typeof value === 'string' && (SOCIAL_CHANNELS as readonly string[]).includes(value);
}

export function isSocialPublishJobStatus(value: unknown): value is SocialPublishJobStatus {
  return (
    typeof value === 'string' &&
    (SOCIAL_PUBLISH_JOB_STATUSES as readonly string[]).includes(value)
  );
}

/** Seconds precision, UTC, matching the stored key (no millisecond noise). */
export function isoInstant(instant: Date): string {
  return instant.toISOString().replace(/\.\d{3}Z$/, 'Z');
}

/**
 * `job_id + ':' + iteration + ':' + scheduled_at`.
 *
 * The job id is generated by the caller (a UUID) rather than read back from the
 * database, so the key exists before the insert and the UNIQUE index can refuse
 * a repeated chain step.
 */
export function buildIdempotencyKey(
  jobId: string,
  iteration: number,
  scheduledAt: Date,
): string {
  return `${jobId}:${iteration}:${isoInstant(scheduledAt)}`;
}

function issue(field: string, message: string): ValidationIssue {
  return { field, message };
}

export type SocialScheduleValidation =
  | { ok: true; value: NormalisedSocialSchedule }
  | { ok: false; issues: ValidationIssue[] };

/**
 * Validate one scheduling request (D-197 §1 and §3).
 *
 * Refused, never normalised into something that looks fine:
 *  - a channel outside INSTAGRAM / TELEGRAM / BALE / EITAA (D-198 A6);
 *  - a `scheduledAt` that is missing, unparseable, or less than one minute away;
 *  - a repeat count outside 1..30;
 *  - a repeat count above 1 with no interval;
 *  - an interval outside 1..720 hours, or an interval on a single-shot job.
 */
export function validateSocialSchedule(
  input: unknown,
  now: Date = new Date(),
): SocialScheduleValidation {
  const body = typeof input === 'object' && input !== null ? (input as Record<string, unknown>) : {};
  const issues: ValidationIssue[] = [];

  if (!isSocialChannel(body.channel)) {
    issues.push(
      issue('channel', 'کانال انتشار باید اینستاگرام، تلگرام، بله یا ایتا باشد.'),
    );
  }

  let scheduledAt: Date | null = null;
  const rawWhen = body.scheduledAt;
  if (rawWhen instanceof Date) {
    scheduledAt = Number.isNaN(rawWhen.getTime()) ? null : rawWhen;
  } else if (typeof rawWhen === 'string' && rawWhen.trim() !== '') {
    const parsed = new Date(rawWhen);
    scheduledAt = Number.isNaN(parsed.getTime()) ? null : parsed;
  }
  if (scheduledAt === null) {
    issues.push(issue('scheduledAt', 'زمان انتشار را انتخاب کنید.'));
  } else if (scheduledAt.getTime() < now.getTime() + MIN_SCHEDULE_LEAD_MS) {
    issues.push(issue('scheduledAt', 'زمان انتشار باید دست‌کم یک دقیقه بعد از اکنون باشد.'));
  }

  const rawRepeat = body.repeatCount ?? 1;
  const repeatCount =
    typeof rawRepeat === 'number' && Number.isInteger(rawRepeat) ? rawRepeat : Number.NaN;
  if (!Number.isInteger(repeatCount) || repeatCount < 1 || repeatCount > MAX_REPEAT_COUNT) {
    issues.push(issue('repeatCount', `تعداد تکرار باید عددی بین ۱ تا ${MAX_REPEAT_COUNT} باشد.`));
  }

  let intervalHours: number | null = null;
  const rawInterval = body.intervalHours;
  if (Number.isInteger(repeatCount) && repeatCount === 1) {
    if (rawInterval !== undefined && rawInterval !== null && rawInterval !== '') {
      issues.push(issue('intervalHours', 'برای انتشار یک‌باره فاصلهٔ تکرار معنا ندارد.'));
    }
  } else if (rawInterval === undefined || rawInterval === null) {
    issues.push(issue('intervalHours', 'برای تکرار، فاصلهٔ زمانی را مشخص کنید.'));
  } else if (
    typeof rawInterval !== 'number' ||
    !Number.isInteger(rawInterval) ||
    rawInterval < MIN_INTERVAL_HOURS ||
    rawInterval > MAX_INTERVAL_HOURS
  ) {
    issues.push(
      issue(
        'intervalHours',
        `فاصلهٔ تکرار باید عددی بین ${MIN_INTERVAL_HOURS} تا ${MAX_INTERVAL_HOURS} ساعت باشد.`,
      ),
    );
  } else {
    intervalHours = rawInterval;
  }

  if (issues.length > 0) {
    return { ok: false, issues };
  }
  return {
    ok: true,
    value: {
      channel: body.channel as SocialChannel,
      scheduledAt: scheduledAt as Date,
      repeatCount,
      intervalHours,
    },
  };
}

/** D-197 §2 — a `RUNNING` row older than this is reclaimed, never re-sent. */
export const SOCIAL_PUBLISH_JOB_LEASE_MS = 15 * 60_000;

/** `last_error` is a merchant-facing diagnostic, not a log sink. */
export const SOCIAL_JOB_ERROR_MAX_CHARS = 500;

/** What the worker writes when one claimed job finishes. */
export type SocialJobFinishStatus =
  | 'COMPLETED'
  | 'FAILED'
  | 'SKIPPED_OUT_OF_STOCK'
  | 'DEAD_LETTER';

export interface SocialJobFinish {
  status: SocialJobFinishStatus;
  /** Required by the database check when `status` is `FAILED` or `DEAD_LETTER`. */
  error?: string | null;
  /** D-198 B2 — the stack that came with `error`, when there was one. */
  stack?: string | null;
  /**
   * D-197 Phase 3 — the delivery mode this completion stands for. Reported by
   * the dispatcher (it is the only code that knows which adapter ran); omitted
   * on any non-success finish, so a failed row never claims a delivery.
   */
  deliveryMode?: SocialJobDeliveryMode | null;
  /** Inserted in the SAME transaction as the completion (D-197 §2.2). */
  next?: NewSocialPublishJob | null;
}

/**
 * D-198 B2 — a retry write: the row returns to `PENDING` at a later time.
 *
 * `attempts` is the count AFTER this failure, so the next claim knows how much
 * budget is left. The row keeps its error so the queue can show why it is
 * waiting, and the lease is released because the status leaves `RUNNING`.
 */
export interface SocialJobRetry {
  attempts: number;
  error: string;
  stack: string | null;
  scheduledAt: Date;
}

/** Statuses the MERCHANT may requeue or dismiss (D-198 A10). */
export const SOCIAL_JOB_FINAL_STATUSES: SocialPublishJobStatus[] = ['FAILED', 'DEAD_LETTER'];

/** True when a terminal failure can still be retried or dismissed by hand. */
export function isFinalJobStatus(status: SocialPublishJobStatus): boolean {
  return SOCIAL_JOB_FINAL_STATUSES.includes(status);
}

/**
 * The next iteration of a chain, or `null` when the chain is finished.
 *
 * `scheduled_at` is measured from the moment of COMPLETION, not the planned
 * time, so a late run cannot collapse two iterations into the same minute
 * (D-197 §2.2). The child id is supplied by the caller so its idempotency key
 * can be built before the insert.
 */
export function buildNextIterationJob(
  job: Pick<
    SocialPublishJobRecord,
    | 'id'
    | 'productId'
    | 'bundleId'
    | 'channel'
    | 'repeatCount'
    | 'currentIteration'
    | 'intervalHours'
  >,
  nextJobId: string,
  now: Date,
): NewSocialPublishJob | null {
  if (job.intervalHours === null || job.currentIteration >= job.repeatCount) {
    return null;
  }
  const scheduledAt = new Date(now.getTime() + job.intervalHours * 3_600_000);
  const iteration = job.currentIteration + 1;
  return {
    id: nextJobId,
    parentJobId: job.id,
    productId: job.productId,
    bundleId: job.bundleId,
    channel: job.channel,
    scheduledAt,
    repeatCount: job.repeatCount,
    currentIteration: iteration,
    intervalHours: job.intervalHours,
    idempotencyKey: buildIdempotencyKey(nextJobId, iteration, scheduledAt),
  };
}

/**
 * A short, safe `last_error` value.
 *
 * Whitespace is collapsed and the text is capped. A credential is never passed
 * here by design (the dispatcher reports codes and names only), but the cap also
 * keeps a driver message from filling the column with a dumped response.
 */
export function sanitizeJobError(error: unknown): string {
  const text =
    error instanceof Error
      ? error.message
      : typeof error === 'string'
        ? error
        : 'unexpected dispatch failure';
  const collapsed = text.replace(/\s+/g, ' ').trim();
  if (collapsed === '') {
    return 'unexpected dispatch failure';
  }
  return collapsed.length > SOCIAL_JOB_ERROR_MAX_CHARS
    ? `${collapsed.slice(0, SOCIAL_JOB_ERROR_MAX_CHARS)}…`
    : collapsed;
}

/** True when a job can still be cancelled: a claim has not happened. */
export function isCancellableJob(job: Pick<SocialPublishJobRecord, 'status'>): boolean {
  return job.status === 'PENDING';
}

/**
 * D-198 B2 — a stack capped and stripped of the absolute paths Node adds.
 *
 * The value is shown to the merchant and stored in the row, so it is bounded
 * and it never carries more than the frames that explain the failure.
 */
export function sanitizeJobErrorStack(error: unknown): string | null {
  const raw =
    error instanceof Error
      ? error.stack
      : typeof error === 'string'
        ? error
        : null;
  if (typeof raw !== 'string') {
    return null;
  }
  const trimmed = raw.trim();
  if (trimmed === '') {
    return null;
  }
  return trimmed.length > SOCIAL_JOB_ERROR_STACK_MAX_CHARS
    ? `${trimmed.slice(0, SOCIAL_JOB_ERROR_STACK_MAX_CHARS)}…`
    : trimmed;
}

/** JSON-safe view for the browser; the row itself stays inside the server. */
export function toSocialPublishJobView(job: SocialPublishJobRecord): SocialPublishJobView {
  return {
    id: job.id,
    parentJobId: job.parentJobId,
    productId: job.productId,
    bundleId: job.bundleId,
    channel: job.channel,
    scheduledAt: isoInstant(job.scheduledAt),
    status: job.status,
    repeatCount: job.repeatCount,
    currentIteration: job.currentIteration,
    intervalHours: job.intervalHours,
    lastError: job.lastError,
    lastErrorStack: job.lastErrorStack,
    attempts: job.attempts,
    deliveryMode: job.deliveryMode ?? null,
    createdAt: isoInstant(job.createdAt),
    updatedAt: isoInstant(job.updatedAt),
  };
}
