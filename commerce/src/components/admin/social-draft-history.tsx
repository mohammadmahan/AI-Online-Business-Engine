/**
 * D-197 Phase 2 — one draft's publication history, as a line under its row.
 *
 * Presentational only: no server import, no state, no fetch. It renders a
 * `JobHistorySummary` that was derived from stored job rows, so a component test
 * can pin exactly what the merchant sees for a completed, a failed and an empty
 * history without a database or a browser.
 *
 * The wording never implies a send that no row recorded: the counts are the
 * lifecycle's own statuses, an empty history says so, and a failed row shows the
 * diagnostic the worker wrote.
 */

import type { JobHistorySummary } from '@/lib/social-job-log';
import { formatCountFa } from '@/lib/format';
import { socialJobStatusLabel } from '@/lib/social-schedule';
import {
  JOB_STATUS_TONES,
  formatTehranInstant,
} from '@/components/admin/social-publish-schedule';

/** The newest row's own status, or `null` when nothing has been scheduled. */
export function historyLatestStatus(summary: JobHistorySummary): string | null {
  return summary.latest === null ? null : summary.latest.status;
}

export function SocialDraftHistoryLine({ summary }: { summary: JobHistorySummary }) {
  if (summary.latest === null) {
    return (
      <span className="text-cp-caption text-ink-muted" data-draft-history="empty">
        هنوز انتشاری برای این کانال ثبت نشده است.
      </span>
    );
  }

  const latest = summary.latest;
  const counts: string[] = [];
  // A completion is counted by what it did: a local receipt is «ثبت آزمایشی»,
  // a real send is «منتشرشده», and an unrecorded one is neither.
  if (summary.completedLive > 0) {
    counts.push(`${formatCountFa(summary.completedLive)} منتشرشده`);
  }
  if (summary.completedMock > 0) {
    counts.push(`${formatCountFa(summary.completedMock)} ثبت آزمایشی`);
  }
  if (summary.completedUnknown > 0) {
    counts.push(`${formatCountFa(summary.completedUnknown)} ثبت‌شده (نامشخص)`);
  }
  if (summary.failed > 0) {
    counts.push(`${formatCountFa(summary.failed)} ناموفق`);
  }
  if (summary.pending > 0) {
    counts.push(`${formatCountFa(summary.pending)} در انتظار`);
  }
  if (summary.stopped > 0) {
    counts.push(`${formatCountFa(summary.stopped)} متوقف`);
  }

  return (
    <span className="grid gap-0.5" data-draft-history="present" data-history-latest={latest.status}>
      <span className="text-cp-caption text-ink-muted" data-history-counts>
        تاریخچه ({formatCountFa(summary.total)}): {counts.join(' · ')}
      </span>
      <span className="text-cp-caption text-ink-muted">
        آخرین:{' '}
        <span className={JOB_STATUS_TONES[latest.status]} data-history-status>
          {socialJobStatusLabel(latest.status, latest.deliveryMode ?? null)}
        </span>{' '}
        · {formatTehranInstant(latest.scheduledAt)}
      </span>
      {latest.lastError !== null ? (
        <span className="text-cp-caption text-danger" data-history-error>
          {latest.lastError}
        </span>
      ) : null}
    </span>
  );
}
