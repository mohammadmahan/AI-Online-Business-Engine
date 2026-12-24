import { ListChecks } from 'lucide-react';

import { Code, Badge, EmptyState, Table, Td, Th } from '@/components/ui/primitives';
import {
  SCHEDULE_CHANNEL_LABELS,
  formatTehranInstant,
  jobStatusLabel,
} from '@/components/admin/social-publish-schedule';
import type { SocialPublishJobStatus } from '@/db/schema';
import { formatCountFa } from '@/lib/format';
import { formatErrorStack, hasDiagnostic, type StackView } from '@/lib/social-job-log';
import { describeJobFailure } from '@/lib/social-job-error';
import type { SocialJobLogRow } from '@/server/repository';

/**
 * D-198 Milestone 3 — the shop-wide job log.
 *
 * Read-only and server-rendered: a log is a record, so nothing here retries,
 * dismisses or cancels. Those controls live on the product page that knows which
 * product the job belongs to (`social-publish-queue.tsx`), and duplicating them
 * here would give an operator two places to press the same irreversible button.
 *
 * A failed row expands its stored stack in a native `<details>`: a stack is long,
 * an operator opens it on purpose, and `<details>` gives that keyboard behaviour
 * for free without a client component.
 */

const JOB_STATUS_BADGE_TONES: Record<
  SocialPublishJobStatus,
  'success' | 'warning' | 'danger' | 'neutral'
> = {
  PENDING: 'neutral',
  RUNNING: 'warning',
  COMPLETED: 'success',
  FAILED: 'danger',
  CANCELLED: 'neutral',
  SKIPPED_OUT_OF_STOCK: 'warning',
  DEAD_LETTER: 'danger',
};

function DiagnosticDetails({ stack, error }: { stack: StackView; error: string | null }) {
  const failure = describeJobFailure(error);
  return (
    <details className="mt-1" data-job-stack>
      <summary className="cp-target w-fit cursor-pointer rounded-md border border-edge-strong bg-surface px-2.5 py-1 text-cp-caption font-medium text-ink-muted shadow-xs transition-colors duration-150 hover:border-ink/50 hover:bg-surface-muted hover:text-ink focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/20">
        جزئیات خطا
      </summary>
      {failure !== null ? (
        <>
          <p className="mt-1 break-words text-cp-caption font-medium text-danger">
            {failure.message}
          </p>
          {/* The stored diagnostic stays available, subordinate to the Persian
              sentence: an operator needs the code, a merchant needs the reason. */}
          <p className="cp-code mt-1 break-all text-cp-caption text-ink-muted" data-job-error-raw>
            {error}
          </p>
        </>
      ) : null}
      {stack.lines.length === 0 ? (
        <p className="mt-1 text-cp-caption text-ink-muted">فریم‌های خطا ثبت نشده است.</p>
      ) : (
        <>
          <pre
            dir="ltr"
            className="cp-code mt-1 max-h-64 overflow-auto rounded-cp border border-edge bg-surface-muted p-2 text-start text-cp-caption text-ink-muted"
          >
            {stack.lines.join('\n')}
          </pre>
          {stack.hiddenLines > 0 ? (
            <p className="mt-1 text-cp-caption text-ink-muted" data-job-stack-hidden>
              {formatCountFa(stack.hiddenLines)} سطر دیگر در گزارش ذخیره نشده است.
            </p>
          ) : null}
        </>
      )}
    </details>
  );
}

export function JobLogTable({ rows }: { rows: readonly SocialJobLogRow[] }) {
  if (rows.length === 0) {
    return (
      <div data-job-log-empty>
        <EmptyState
          bordered
          icon={<ListChecks size={20} strokeWidth={1.7} />}
          title="با این فیلتر کاری ثبت نشده است"
          description="وضعیت یا کانال را تغییر دهید یا فیلتر را پاک کنید."
        />
      </div>
    );
  }

  return (
    <Table
      caption="گزارش کارهای انتشار"
      head={
        <tr>
          <Th>محصول</Th>
          <Th>کانال</Th>
          <Th>وضعیت</Th>
          <Th>زمان</Th>
          <Th>تکرار</Th>
          <Th>تلاش</Th>
          <Th>آخرین تغییر</Th>
        </tr>
      }
    >
      {rows.map((row) => {
        const stack = formatErrorStack(row.lastErrorStack);
        return (
          <tr key={row.id} data-job-row={row.id} data-job-status={row.status}>
            <Td>
              <span className="flex flex-col gap-0.5">
                <span className="font-medium text-ink">{row.productTitle}</span>
                <Code>{row.id.slice(0, 8)}</Code>
              </span>
            </Td>
            <Td className="whitespace-nowrap">
              <Badge tone="neutral">{SCHEDULE_CHANNEL_LABELS[row.channel]}</Badge>
            </Td>
            <Td>
              <span className="flex flex-col items-start gap-1">
                <span data-job-status-label>
                  <Badge tone={JOB_STATUS_BADGE_TONES[row.status]}>
                    {jobStatusLabel(row.status, row.deliveryMode ?? null)}
                  </Badge>
                </span>
                <Code>{row.status}</Code>
                {hasDiagnostic(row) ? (
                  <DiagnosticDetails stack={stack} error={row.lastError} />
                ) : null}
              </span>
            </Td>
            <Td className="whitespace-nowrap text-cp-caption">
              <span className="flex flex-col gap-0.5">
                <span className="text-ink">{formatTehranInstant(row.scheduledAt)}</span>
                <span className="text-ink-muted">
                  ایجاد: {formatTehranInstant(row.createdAt)}
                </span>
              </span>
            </Td>
            <Td className="whitespace-nowrap text-cp-caption">
              <span className="tabular-nums text-ink">
                {formatCountFa(row.currentIteration)} از {formatCountFa(row.repeatCount)}
              </span>
              {row.intervalHours === null ? null : (
                <span className="block text-ink-muted">
                  هر {formatCountFa(row.intervalHours)} ساعت
                </span>
              )}
            </Td>
            <Td className="whitespace-nowrap text-cp-caption tabular-nums">
              {formatCountFa(row.attempts)} از {formatCountFa(3)}
            </Td>
            <Td className="whitespace-nowrap text-cp-caption text-ink-muted">
              {formatTehranInstant(row.updatedAt)}
            </Td>
          </tr>
        );
      })}
    </Table>
  );
}
