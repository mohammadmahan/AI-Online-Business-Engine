import { sql } from 'drizzle-orm';
import {
  type AnyPgColumn,
  check,
  index,
  integer,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';

import { products } from './catalog';
import { socialChannel, socialPublishJobStatus } from './enums';
import { commerce } from './schema';

/**
 * D-197 — the scheduled social publication queue.
 *
 * One row is ONE attempt for ONE product on ONE channel. A recurring series is
 * a chain of these rows: the worker inserts the child row (same product and
 * channel, `current_iteration + 1`, `scheduled_at = now() + interval_hours`)
 * after a successful send. `parent_job_id` is the link; iteration 1 has none.
 *
 * What the row deliberately does NOT store:
 *  - no approved text, because the D-194/D-196 stage record is the only place
 *    that holds what the merchant approved, and a job must not carry text that
 *    was never approved;
 *  - no credential and no chat id, because those stay in the gitignored
 *    environment (D-045) and never enter the application schema;
 *  - no provider response body, because `last_error` is a short diagnostic for
 *    the merchant, not a log sink.
 *
 * The constraints are in the database on purpose: a caller that forgets one
 * rule still cannot write a job that would send forever, send from the past,
 * or repeat without an interval.
 */
export const socialPublishJobs = commerce.table(
  'social_publish_jobs',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    /** The iteration that spawned this row; NULL for the first iteration. */
    parentJobId: uuid('parent_job_id').references((): AnyPgColumn => socialPublishJobs.id, {
      onDelete: 'cascade',
    }),
    productId: uuid('product_id')
      .notNull()
      .references(() => products.id, { onDelete: 'cascade' }),
    /**
     * D-197 Phase 1 — the exact approved canonical bundle this job may send.
     *
     * Nullable only for rows created before bundle binding existed; the worker
     * refuses a null value instead of guessing an approved publication.
     */
    bundleId: text('bundle_id'),
    channel: socialChannel('channel').notNull(),
    /** Exact trigger time. `timestamptz` stores UTC; the UI shows Tehran time. */
    scheduledAt: timestamp('scheduled_at', { withTimezone: true }).notNull(),
    status: socialPublishJobStatus('status').notNull().default('PENDING'),
    /** Total planned iterations of the chain (1..30). */
    repeatCount: integer('repeat_count').notNull().default(1),
    /** This row's index in the chain (1..repeat_count). */
    currentIteration: integer('current_iteration').notNull().default(1),
    /** Hours between reposts; NULL exactly when `repeat_count = 1`. */
    intervalHours: integer('interval_hours'),
    /**
     * `job_id + ':' + iteration + ':' + scheduled_at` (ISO-8601 UTC, seconds).
     * UNIQUE, so one chain step can never be inserted twice.
     */
    idempotencyKey: text('idempotency_key').notNull(),
    /** A short diagnostic for `FAILED`; never a token or a raw response body. */
    lastError: text('last_error'),
    /**
     * D-198 B2 — the stack of the last failure, capped by the writer.
     *
     * Kept apart from `last_error` so the merchant-facing queue can show one
     * line while an operator still has the frames that produced it.
     */
    lastErrorStack: text('last_error_stack'),
    /**
     * D-197 Phase 3 — how a COMPLETED row was actually delivered.
     *
     * `mock` is a local adapter receipt (nothing left the machine), `live` is a
     * real channel send. NULL on a row that has not completed, and on every row
     * written before this column existed: history is NOT re-derived from the
     * current environment flag, because a flag flip would otherwise rewrite what
     * the past means. A NULL completion reads as «نامشخص» in the panel.
     */
    deliveryMode: text('delivery_mode'),
    /**
     * D-198 B2 — failed attempts so far (0..3).
     *
     * The retry budget lives on the row, not in the worker, so a restarted
     * worker resumes the same budget instead of retrying forever.
     */
    attempts: integer('attempts').notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('social_publish_jobs_idempotency_key_unique').on(table.idempotencyKey),
    index('social_publish_jobs_status_scheduled_idx').on(table.status, table.scheduledAt),
    index('social_publish_jobs_product_channel_scheduled_idx').on(
      table.productId,
      table.channel,
      table.scheduledAt,
    ),
    index('social_publish_jobs_parent_idx').on(table.parentJobId),
    check(
      'social_publish_jobs_iteration_range',
      sql`${table.currentIteration} between 1 and ${table.repeatCount}`,
    ),
    check(
      'social_publish_jobs_repeat_range',
      sql`${table.repeatCount} between 1 and 30`,
    ),
    check(
      'social_publish_jobs_interval_consistent',
      sql`(${table.repeatCount} = 1) = (${table.intervalHours} is null)`,
    ),
    check(
      'social_publish_jobs_interval_range',
      sql`${table.intervalHours} is null or ${table.intervalHours} between 1 and 720`,
    ),
    check(
      'social_publish_jobs_failure_has_reason',
      sql`${table.status} <> 'FAILED' or ${table.lastError} is not null`,
    ),
    check('social_publish_jobs_attempts_non_negative', sql`${table.attempts} >= 0`),
    check(
      'social_publish_jobs_delivery_mode_known',
      sql`${table.deliveryMode} is null or ${table.deliveryMode} in ('mock', 'live')`,
    ),
  ],
);
