import { randomUUID } from 'node:crypto';

import {
  buildNextIterationJob,
  MAX_SOCIAL_JOB_ATTEMPTS,
  type SocialJobDeliveryMode,
  sanitizeJobError,
  sanitizeJobErrorStack,
  SOCIAL_PUBLISH_JOB_LEASE_MS,
  socialJobRetryDelayMs,
  type SocialPublishJobRecord,
} from '@/lib/social-schedule';
import { socialJobDeadLetterAlert } from '@/lib/operational-alert';

import type { CommerceRepository } from '../repository';
import { recordOperationalAlert } from './operational-alerts';

/**
 * D-197 Phase 2 — the scheduler worker.
 *
 * One call drains ONE bounded batch of due jobs. It does not loop forever, open
 * a socket or keep state: a supervisor (the runner script, cron, or a test)
 * decides when to call it, which keeps "a post was sent" a fact about a
 * completed call rather than about a process staying alive.
 *
 * The order inside one run is deliberate:
 *
 *  1. RECLAIM stale `RUNNING` rows FIRST, so a crashed run is classified before
 *     this run claims anything new;
 *  2. CLAIM due rows atomically (repository-level, `FOR UPDATE SKIP LOCKED` in
 *     Postgres), so two workers never share a job;
 *  3. STOCK GUARD, then DISPATCH, then finish the row and chain the next
 *     iteration in the same repository call.
 *
 * Nothing here imports a provider, a credential or a network client. The send
 * itself is a function the caller supplies (`SocialJobDispatcher`), so the
 * engine is fully testable offline and the live adapters stay where D-196 put
 * them: behind flags in the local bridge.
 */

/** Rows per run. Bounded so one call stays inside an HTTP timeout. */
export const SOCIAL_JOB_BATCH_LIMIT = 25;

export type SocialJobDispatchStatus = 'PUBLISHED' | 'FAILED' | 'UNKNOWN';

export interface SocialJobDispatchResult {
  status: SocialJobDispatchStatus;
  /**
   * D-197 Phase 3 — which delivery this success stands for. The dispatcher
   * reports it (it alone knows which adapter ran); the worker stores it on the
   * completed row so the panel never re-derives history from a flag.
   */
  delivery?: SocialJobDeliveryMode;
  /** A short reason for `FAILED`; never a token or a raw response body. */
  error?: string;
  /**
   * D-198 B2 — the caught error behind `FAILED`, when the adapter has one. It
   * is sanitised and capped before it reaches the row.
   */
  errorStack?: unknown;
}

/**
 * The one seam between the queue and the existing publishers.
 *
 * The job carries the product and channel and its own `idempotencyKey`; the
 * implementation resolves the approved D-196 stage and dispatches it.
 */
export type SocialJobDispatcher = (job: SocialPublishJobRecord) => Promise<SocialJobDispatchResult>;

export interface RunDueSocialJobsOptions {
  dispatch: SocialJobDispatcher;
  /** Injected clock, so a lease test needs no sleeping. */
  now?: Date;
  limit?: number;
  leaseMs?: number;
  /** Injected child id, so a chain test can assert the idempotency key. */
  newJobId?: () => string;
}

export interface SocialJobRunReport {
  /** Stale `RUNNING` rows this run classified as `FAILED`. */
  reclaimed: number;
  claimed: number;
  completed: number;
  /** Rows finished `FAILED` without a retry (the inventory read failed). */
  failed: number;
  skipped: number;
  /** D-198 B2 — failed attempts put back in the queue with a backoff. */
  retried: number;
  /** D-198 B2 — rows that spent their attempt budget. */
  deadLettered: number;
  /** Child rows inserted for the next iteration. */
  chained: number;
  /** Dispatches with no receipt; the row stays `RUNNING` for the lease rule. */
  unknown: number;
  /** Rows a concurrent finisher moved first; nothing was written twice. */
  lost: number;
}

const EMPTY_REPORT: SocialJobRunReport = {
  reclaimed: 0,
  claimed: 0,
  completed: 0,
  failed: 0,
  skipped: 0,
  retried: 0,
  deadLettered: 0,
  chained: 0,
  unknown: 0,
  lost: 0,
};

export async function runDueSocialJobs(
  repository: CommerceRepository,
  options: RunDueSocialJobsOptions,
): Promise<SocialJobRunReport> {
  const now = options.now ?? new Date();
  const limit = options.limit ?? SOCIAL_JOB_BATCH_LIMIT;
  const leaseMs = options.leaseMs ?? SOCIAL_PUBLISH_JOB_LEASE_MS;
  const newJobId = options.newJobId ?? (() => randomUUID());
  const report: SocialJobRunReport = { ...EMPTY_REPORT };

  const reclaimed = await repository.reclaimStaleSocialPublishJobs(leaseMs, now);
  report.reclaimed = reclaimed.length;

  const claimed = await repository.claimDueSocialPublishJobs(limit, now);
  report.claimed = claimed.length;

  /**
   * D-198 B2 — one failed send, classified by the attempt budget.
   *
   * Retry and dead-letter are the same write family but different facts, so the
   * report counts them apart: `retried` means the queue still owns the job,
   * `deadLettered` means only the merchant can move it again. A retry keeps the
   * error (the queue shows why it waits) and releases the lease by leaving
   * `RUNNING`; the ordinary due-job claim picks it up after the backoff.
   */
  async function recordDispatchFailure(
    job: SocialPublishJobRecord,
    message: string,
    stack: string | null,
  ): Promise<void> {
    const attempts = job.attempts + 1;
    if (attempts >= MAX_SOCIAL_JOB_ATTEMPTS) {
      const finished = await repository.finishSocialPublishJob(job.id, {
        status: 'DEAD_LETTER',
        error: `${message} (after ${attempts} attempts)`,
        stack,
      });
      report[finished ? 'deadLettered' : 'lost'] += 1;
      if (finished) {
        // D-198 Milestone 2 — the dead-letter transition is the failure hook.
        // The alert write is best-effort inside the service, so it cannot
        // change the report or the terminal job row.
        await recordOperationalAlert(
          repository,
          socialJobDeadLetterAlert({
            id: job.id,
            productId: job.productId,
            channel: job.channel,
            attempts,
          }),
          now,
        );
      }
      return;
    }
    const retried = await repository.retrySocialPublishJob(job.id, {
      attempts,
      error: message,
      stack,
      scheduledAt: new Date(now.getTime() + socialJobRetryDelayMs(attempts)),
    });
    report[retried ? 'retried' : 'lost'] += 1;
  }

  for (const job of claimed) {
    // §2.1 — the inventory guard runs BEFORE anything is dispatched. A read
    // failure is a failure, never a silent "in stock".
    let hasStock: boolean;
    try {
      hasStock = await repository.productHasStock(job.productId);
    } catch (error) {
      const finished = await repository.finishSocialPublishJob(job.id, {
        status: 'FAILED',
        error: sanitizeJobError(error),
      });
      report[finished ? 'failed' : 'lost'] += 1;
      continue;
    }
    if (!hasStock) {
      const finished = await repository.finishSocialPublishJob(job.id, {
        status: 'SKIPPED_OUT_OF_STOCK',
        error: 'out of stock',
      });
      report[finished ? 'skipped' : 'lost'] += 1;
      continue;
    }

    let outcome: SocialJobDispatchResult;
    try {
      outcome = await options.dispatch(job);
    } catch (error) {
      await recordDispatchFailure(job, sanitizeJobError(error), sanitizeJobErrorStack(error));
      continue;
    }

    if (outcome.status === 'UNKNOWN') {
      // No receipt. The row stays RUNNING and the lease rule resolves it; a
      // retry here could duplicate a post that may already exist (D-196).
      report.unknown += 1;
      continue;
    }

    if (outcome.status === 'FAILED') {
      // A provider that answered FAILED has no receipt either, but unlike
      // UNKNOWN it says nothing was sent, so a retry cannot duplicate a post.
      await recordDispatchFailure(
        job,
        sanitizeJobError(outcome.error ?? 'dispatch reported FAILED'),
        sanitizeJobErrorStack(outcome.errorStack),
      );
      continue;
    }

    // §2.2 — the child is inserted in the SAME call as the completion, so a
    // completed chain step can never exist without its next iteration.
    const next = buildNextIterationJob(job, newJobId(), now);
    const finished = await repository.finishSocialPublishJob(job.id, {
      status: 'COMPLETED',
      next,
      deliveryMode: outcome.delivery ?? null,
    });
    if (!finished) {
      report.lost += 1;
      continue;
    }
    report.completed += 1;
    if (next !== null) {
      report.chained += 1;
    }
  }

  return report;
}
