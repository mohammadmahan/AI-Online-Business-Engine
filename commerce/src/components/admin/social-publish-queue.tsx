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

import type { SocialPublishJobStatus } from '@/lib/social-schedule';

import {
  JOB_STATUS_TONES,
  SCHEDULE_CHANNEL_LABELS,
  formatTehranInstant,
  jobStatusLabel,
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
}

export const QUEUE_CANCEL_CONFIRM = 'این زمان‌بندی لغو شود؟';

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

export function SocialPublishQueue({
  jobs,
  busyJobId = null,
  onCancel,
}: {
  jobs: SocialQueueJob[];
  busyJobId?: string | null;
  onCancel: (jobId: string) => void;
}) {
  const ordered = sortQueueJobs(jobs);
  return (
    <section
      className="grid gap-2 rounded-[--radius-cp] border border-edge bg-surface p-4"
      data-testid="social-publish-queue"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="text-cp-label font-semibold text-ink">صف انتشار</h3>
        <span className="text-cp-caption text-ink-muted">
          {ordered.length === 0 ? 'زمان‌بندی‌ای ثبت نشده است.' : `${ordered.length} زمان‌بندی`}
        </span>
      </div>

      {ordered.length === 0 ? (
        <p className="text-cp-caption text-ink-muted" data-queue-empty>
          این محصول هیچ انتشار زمان‌بندی‌شده‌ای ندارد.
        </p>
      ) : (
        <ul className="grid gap-2">
          {ordered.map((job) => (
            <li
              key={job.id}
              className="grid gap-1 rounded-[--radius-cp] border border-edge bg-surface-muted p-2"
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
                >
                  {jobStatusLabel(job.status)}
                </span>
              </div>
              <span className="text-cp-caption text-ink-muted" data-job-iteration>
                تکرار {job.currentIteration} از {job.repeatCount}
                {job.intervalHours === null ? '' : ` · هر ${job.intervalHours} ساعت`}
              </span>
              {job.lastError !== null ? (
                <span className="text-cp-caption text-danger" data-job-error>
                  {job.lastError}
                </span>
              ) : null}
              {isCancellableQueueJob(job) ? (
                <button
                  type="button"
                  className="w-fit rounded-[--radius-cp] border border-edge px-2 py-1 text-cp-caption text-danger disabled:opacity-50"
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
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
