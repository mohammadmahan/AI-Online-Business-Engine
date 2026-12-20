import type { SocialChannel, SocialPublishJobStatus } from '@/db/schema';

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
