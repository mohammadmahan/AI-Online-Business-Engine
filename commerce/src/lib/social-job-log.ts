import type { SocialChannel, SocialPublishJobStatus } from '@/db/schema';

import type { SocialJobDeliveryMode } from '@/lib/social-schedule';

/**
 * D-198 Milestone 3 — the operator's job log.
 *
 * The publication queue already shows a PRODUCT's recent jobs, inside the
 * product page that owns them. This view is the other direction: every job in
 * the shop, newest first, with the diagnostic that a failed one left behind. It
 * is read-only on purpose — retry, dismiss and cancel stay where they are, on
 * the row that knows which product the job belongs to.
 *
 * The rules here are the ones a page can get wrong quietly:
 *  - a filter value that is not an enum member is IGNORED rather than passed to
 *    SQL (an unknown status would otherwise be a 500 on a read-only page);
 *  - a stack is rendered as a readable block, capped, with the remainder
 *    counted — an unbounded stack would push the rest of the page away.
 */

/** The statuses the log can filter on: the schema's own, in lifecycle order. */
export const JOB_LOG_STATUS_FILTERS: readonly SocialPublishJobStatus[] = [
  'PENDING',
  'RUNNING',
  'COMPLETED',
  'FAILED',
  'CANCELLED',
  'SKIPPED_OUT_OF_STOCK',
  'DEAD_LETTER',
];

/** The channels the log can filter on. */
export const JOB_LOG_CHANNEL_FILTERS: readonly SocialChannel[] = [
  'INSTAGRAM',
  'TELEGRAM',
  'BALE',
  'EITAA',
];

export interface JobLogFilter {
  status?: SocialPublishJobStatus;
  channel?: SocialChannel;
}

/** How many stack lines the expanded row shows before it counts the rest. */
export const MAX_STACK_LINES = 12;

export type RawJobLogParams = Record<string, string | string[] | undefined>;

function firstValue(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

/**
 * `?status=FAILED&channel=TELEGRAM` → a filter object.
 *
 * Case is normalised because the query string is typed by hand, but an unknown
 * value falls back to "no filter" instead of being trusted: a typo must show
 * the whole log, never an error.
 */
export function parseJobLogFilter(params: RawJobLogParams = {}): JobLogFilter {
  const statusText = (firstValue(params.status) ?? '').trim().toUpperCase();
  const channelText = (firstValue(params.channel) ?? '').trim().toUpperCase();
  const status = JOB_LOG_STATUS_FILTERS.find((value) => value === statusText);
  const channel = JOB_LOG_CHANNEL_FILTERS.find((value) => value === channelText);
  return {
    ...(status === undefined ? {} : { status }),
    ...(channel === undefined ? {} : { channel }),
  };
}

/** Whether the filter narrows anything, so the UI can offer a reset. */
export function isFiltered(filter: JobLogFilter): boolean {
  return filter.status !== undefined || filter.channel !== undefined;
}

export interface StackView {
  lines: string[];
  /** Non-zero when the stack was longer than `MAX_STACK_LINES`. */
  hiddenLines: number;
}

/**
 * A stored stack as readable lines.
 *
 * Node's stack already uses `\n`; the writer stores it capped, but a future
 * caller may hand over anything, so blank lines are dropped and the first line
 * (the message, which is also `last_error`) is kept — an operator reading a
 * failure wants the frames under it.
 */
export function formatErrorStack(stack: string | null | undefined): StackView {
  const text = typeof stack === 'string' ? stack.trim() : '';
  if (text === '') {
    return { lines: [], hiddenLines: 0 };
  }
  const all = text
    .split('\n')
    .map((line) => line.trimEnd())
    .filter((line) => line.trim() !== '');
  return {
    lines: all.slice(0, MAX_STACK_LINES),
    hiddenLines: Math.max(0, all.length - MAX_STACK_LINES),
  };
}

/** A failed job is the only kind whose diagnostic is worth expanding. */
export function hasDiagnostic(row: {
  status: SocialPublishJobStatus;
  lastError: string | null;
  lastErrorStack: string | null;
}): boolean {
  return row.status === 'FAILED' || row.status === 'DEAD_LETTER'
    ? true
    : row.lastError !== null || row.lastErrorStack !== null;
}

/**
 * D-197 Phase 2 — one draft's publication history, derived from the SAME job
 * rows the queue and the operator log already read.
 *
 * Nothing here is a new record: the summary is a projection of stored
 * `social_publish_jobs` statuses, so "۳ منتشرشده · ۱ ناموفق" can never claim a
 * send that no row recorded. The three groups are the lifecycle's own, not a
 * second vocabulary:
 *
 *  - `pending`  — `PENDING` + `RUNNING` (queued or claimed, not finished);
 *  - `completed`— `COMPLETED` (a durable receipt exists);
 *  - `failed`   — `FAILED` + `DEAD_LETTER` (both are terminal failures the
 *                 merchant can still retry);
 *  - `stopped`  — `CANCELLED` + `SKIPPED_OUT_OF_STOCK` (never sent by design).
 */
export interface JobHistoryJob {
  productId: string;
  channel: string;
  status: SocialPublishJobStatus;
  /** When the send is/was due. */
  scheduledAt: Date | string;
  /** When the row was created — the tie-break for "newest". */
  createdAt: Date | string;
  lastError: string | null;
  /** D-197 Phase 3 — how a completion was delivered; absent = unknown. */
  deliveryMode?: SocialJobDeliveryMode | null;
}

export interface JobHistorySummary {
  /** The newest row for this product/channel, or `null` when none exists. */
  latest: JobHistoryJob | null;
  total: number;
  pending: number;
  /** Every completion, whatever its delivery. */
  completed: number;
  /**
   * Completions split by what they actually did. `unknown` is a completion whose
   * mode was never recorded — it may not be counted as a publication.
   */
  completedLive: number;
  completedMock: number;
  completedUnknown: number;
  failed: number;
  stopped: number;
}

export const EMPTY_JOB_HISTORY: JobHistorySummary = {
  latest: null,
  total: 0,
  pending: 0,
  completed: 0,
  completedLive: 0,
  completedMock: 0,
  completedUnknown: 0,
  failed: 0,
  stopped: 0,
};

function instant(value: Date | string): number {
  const at = value instanceof Date ? value : new Date(value);
  return Number.isNaN(at.getTime()) ? 0 : at.getTime();
}

/**
 * Summarise the rows that belong to ONE product on ONE channel.
 *
 * Order-independent on purpose: the caller may pass one product's rows or a
 * whole page of the shop's, and "newest" is decided here by `createdAt` (then
 * `scheduledAt`) rather than trusting the order it arrived in.
 */
export function summariseJobHistory(
  jobs: readonly JobHistoryJob[],
  target: { productId: string; channel: string },
): JobHistorySummary {
  let summary: JobHistorySummary = { ...EMPTY_JOB_HISTORY };
  for (const job of jobs) {
    if (job.productId !== target.productId || job.channel !== target.channel) {
      continue;
    }
    const isCompleted = job.status === 'COMPLETED';
    const delivery = job.deliveryMode ?? null;
    summary = {
      ...summary,
      total: summary.total + 1,
      pending:
        summary.pending + (job.status === 'PENDING' || job.status === 'RUNNING' ? 1 : 0),
      completed: summary.completed + (isCompleted ? 1 : 0),
      completedLive: summary.completedLive + (isCompleted && delivery === 'live' ? 1 : 0),
      completedMock: summary.completedMock + (isCompleted && delivery === 'mock' ? 1 : 0),
      completedUnknown:
        summary.completedUnknown + (isCompleted && delivery === null ? 1 : 0),
      failed:
        summary.failed + (job.status === 'FAILED' || job.status === 'DEAD_LETTER' ? 1 : 0),
      stopped:
        summary.stopped +
        (job.status === 'CANCELLED' || job.status === 'SKIPPED_OUT_OF_STOCK' ? 1 : 0),
    };
    const latestAt = summary.latest === null ? -1 : instant(summary.latest.createdAt);
    const jobAt = instant(job.createdAt);
    if (
      summary.latest === null ||
      jobAt > latestAt ||
      (jobAt === latestAt && instant(job.scheduledAt) > instant(summary.latest.scheduledAt))
    ) {
      summary.latest = job;
    }
  }
  return summary;
}

