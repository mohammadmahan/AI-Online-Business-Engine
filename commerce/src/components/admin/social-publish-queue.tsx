'use client';

/**
 * D-197 Phase 3 — the publication queue table.
 *
 * Shows the product's recent jobs: waiting, running, finished and refused. The
 * cancel action exists ONLY for `PENDING` rows, because a claimed row may
 * already be sending and a finished row is history.
 *
 * Presentational on purpose: the panel owns the server calls, so this file can
 * be rendered in a test with no session, database or network.
 */

import type { SocialJobDeliveryMode, SocialPublishJobStatus } from '@/lib/social-schedule';

import { formatCountFa } from '@/lib/format';
import { isFinalJobStatus, socialJobStatusLabel } from '@/lib/social-schedule';
import { describeJobFailure } from '@/lib/social-job-error';
import { buttonClass } from '@/components/ui/primitives';

import {
  JOB_STATUS_TONES,
  SCHEDULE_CHANNEL_LABELS,
  formatTehranInstant,
  type ScheduleChannel,
} from '@/components/admin/social-publish-schedule';

export interface SocialQueueJob {
  id: string;
  channel: ScheduleChannel;
  scheduledAt: string;
  status: SocialPublishJobStatus;
  currentIteration: number;
  repeatCount: number;
  intervalHours: number | null;
  lastError: string | null;
  /** D-198 B2 — failed attempts so far. */
  attempts?: number;
  /**
   * D-197 Phase 3 — how a completed row was delivered. `null`/absent means the
   * mode was never recorded (a row finished before it existed), and the row says
   * «نامشخص» rather than assuming either answer.
   */
  deliveryMode?: SocialJobDeliveryMode | null;
}

export const QUEUE_CANCEL_CONFIRM = 'این زمان‌بندی لغو شود؟';
export const QUEUE_RETRY_CONFIRM = 'این زمان‌بندی دوباره اجرا شود؟';
export const QUEUE_DISMISS_CONFIRM = 'این زمان‌بندی ناموفق کنار گذاشته شود؟';

/** Active first (soonest), then history (newest first). */
export function sortQueueJobs(jobs: SocialQueueJob[]): SocialQueueJob[] {
  const weight = (job: SocialQueueJob): number =>
    job.status === 'PENDING' ? 0 : job.status === 'RUNNING' ? 1 : 2;
  return jobs.slice().sort((left, right) => {
    const byWeight = weight(left) - weight(right);
    if (byWeight !== 0) {
      return byWeight;
    }
    const leftAt = new Date(left.scheduledAt).getTime();
    const rightAt = new Date(right.scheduledAt).getTime();
    return weight(left) < 2 ? leftAt - rightAt : rightAt - leftAt;
  });
}

export function isCancellableQueueJob(job: SocialQueueJob): boolean {
  return job.status === 'PENDING';
}

/** D-198 A10 — a failed job is the only kind the merchant can retry or dismiss. */
export function isRecoverableQueueJob(job: SocialQueueJob): boolean {
  return isFinalJobStatus(job.status);
}

export function SocialPublishQueue({
  jobs,
  busyJobId = null,
  onCancel,
  onRetry,
  onDismiss,
}: {
  jobs: SocialQueueJob[];
  busyJobId?: string | null;
  /**
   * D-197 Phase 3 — a button is rendered only when its handler exists.
   *
   * The three defaults used to be no-ops, so a caller that forgot one got an
   * enabled-looking control that silently did nothing. Now "no handler" means
   * "no button": an unavailable action is absent, not dead.
   */
  onCancel?: (jobId: string) => void;
  onRetry?: (jobId: string) => void;
  onDismiss?: (jobId: string) => void;
}) {
  const ordered = sortQueueJobs(jobs);
  return (
    <section
      className="grid gap-2 rounded-cp border border-edge bg-surface p-cp-md shadow-elevation-2 sm:p-cp-lg"
      data-testid="social-publish-queue"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="text-cp-label font-semibold text-ink">صف انتشار</h3>
        <span className="text-cp-caption text-ink-muted">
          {ordered.length === 0
            ? 'زمان‌بندی‌ای ثبت نشده است.'
            : `${formatCountFa(ordered.length)} زمان‌بندی`}
        </span>
      </div>

      {ordered.length === 0 ? (
        <p className="text-cp-caption text-ink-muted" data-queue-empty>
          این محصول هیچ انتشار زمان‌بندی‌شده‌ای ندارد.
        </p>
      ) : (
        <ul className="grid gap-2">
          {ordered.map((job) => {
            const failure = describeJobFailure(job.lastError);
            return (
            <li
              key={job.id}
              className="grid gap-1 rounded-cp-sm bg-surface-muted/70 p-2"
              data-job={job.id}
              data-job-status={job.status}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-cp-body text-ink">
                  {SCHEDULE_CHANNEL_LABELS[job.channel]} · {formatTehranInstant(job.scheduledAt)}
                </span>
                <span
                  className={`text-cp-caption font-semibold ${JOB_STATUS_TONES[job.status]}`}
                  data-job-badge
                  data-job-delivery={job.deliveryMode ?? 'unknown'}
                >
                  {socialJobStatusLabel(job.status, job.deliveryMode ?? null)}
                </span>
              </div>
              <span className="text-cp-caption text-ink-muted" data-job-iteration>
                تکرار {formatCountFa(job.currentIteration)} از {formatCountFa(job.repeatCount)}
                {job.intervalHours === null ? '' : ` · هر ${formatCountFa(job.intervalHours)} ساعت`}
                {(job.attempts ?? 0) > 0 ? ` · تلاش ${formatCountFa(job.attempts ?? 0)} از ۳` : ''}
              </span>
              {failure !== null ? (
                <span className="grid gap-1" data-job-error>
                  <span className="text-cp-caption text-danger-ink">{failure.message}</span>
                  {failure.detail !== null ? (
                    <span className="cp-code break-all text-cp-caption text-ink-muted" data-job-error-detail>
                      {failure.detail}
                    </span>
                  ) : null}
                </span>
              ) : null}
              {isCancellableQueueJob(job) && onCancel !== undefined ? (
                <button
                  type="button"
                  className={buttonClass.ghostDanger}
                  disabled={busyJobId === job.id}
                  onClick={() => {
                    if (typeof window !== 'undefined' && !window.confirm(QUEUE_CANCEL_CONFIRM)) {
                      return;
                    }
                    onCancel(job.id);
                  }}
                  data-cancel-job={job.id}
                >
                  {busyJobId === job.id ? 'در حال لغو…' : 'لغو'}
                </button>
              ) : null}
              {isRecoverableQueueJob(job) && (onRetry !== undefined || onDismiss !== undefined) ? (
                <div className="flex flex-wrap gap-2">
                  {onRetry !== undefined ? (
                  <button
                    type="button"
                    className={buttonClass.secondary}
                    disabled={busyJobId === job.id}
                    onClick={() => {
                      if (typeof window !== 'undefined' && !window.confirm(QUEUE_RETRY_CONFIRM)) {
                        return;
                      }
                      onRetry(job.id);
                    }}
                    data-retry-job={job.id}
                  >
                    {busyJobId === job.id ? 'در حال اجرا…' : 'اجرای دوباره'}
                  </button>
                  ) : null}
                  {onDismiss !== undefined ? (
                  <button
                    type="button"
                    className={buttonClass.ghost}
                    disabled={busyJobId === job.id}
                    onClick={() => {
                      if (typeof window !== 'undefined' && !window.confirm(QUEUE_DISMISS_CONFIRM)) {
                        return;
                      }
                      onDismiss(job.id);
                    }}
                    data-dismiss-job={job.id}
                  >
                    کنار گذاشتن
                  </button>
                  ) : null}
                </div>
              ) : null}
            </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
