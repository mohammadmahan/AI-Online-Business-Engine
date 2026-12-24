import type { Metadata } from 'next';
import Link from 'next/link';
import { ListChecks, RotateCcw, Search } from 'lucide-react';

import { Badge, Card, CardHeader, PageHeader, buttonClass, inputClass } from '@/components/ui/primitives';
import { ConnectionMissing } from '@/components/admin/connection-notice';
import { JobLogTable } from '@/components/admin/job-log-table';
import {
  JOB_STATUS_TONES,
  SCHEDULE_CHANNEL_LABELS,
  jobStatusLabel,
} from '@/components/admin/social-publish-schedule';
import { PaginationBar } from '@/components/ui/pagination';
import { formatCountFa } from '@/lib/format';
import { parsePageRequest, type RawPageParams } from '@/lib/pagination';
import {
  JOB_LOG_CHANNEL_FILTERS,
  JOB_LOG_STATUS_FILTERS,
  isFiltered,
  parseJobLogFilter,
} from '@/lib/social-job-log';
import { getRepository } from '@/server/db-context';
import { listSocialJobLogPage } from '@/server/services/social-job-log';

/**
 * D-198 Milestone 3 — the operator job log.
 *
 * The shop's publication jobs in one read-only table: what is waiting, what is
 * running under a lease, what finished and what failed, with the stored stack on
 * the rows that have one. It exists because the queue on a product page answers
 * "what happened to THIS product", which cannot answer "what is broken now".
 *
 * The filter is a GET form, so it survives a refresh, can be bookmarked and pages
 * cleanly: `pageHref` keeps every value except `page`.
 */

export const metadata: Metadata = { title: 'گزارش کارها' };
export const dynamic = 'force-dynamic';

type SearchParams = Promise<RawPageParams>;

export default async function JobsPage({ searchParams }: { searchParams: SearchParams }) {
  const repository = getRepository();
  if (repository === null) {
    return (
      <>
        <PageHeader
          eyebrow="فروش و انتشار"
          title="گزارش کارها"
          description="کارهای انتشار شبکه‌های اجتماعی."
          icon={<ListChecks aria-hidden="true" size={20} strokeWidth={1.7} />}
        />
        <ConnectionMissing what="گزارش کارها" />
      </>
    );
  }

  const params = await searchParams;
  const request = parsePageRequest(params);
  const filter = parseJobLogFilter(params);
  const page = await listSocialJobLogPage(repository, request, filter);
  const filtered = isFiltered(filter);

  return (
    <>
      <PageHeader
        eyebrow="فروش و انتشار"
        title="گزارش کارها"
        description="همهٔ کارهای انتشار، تازه‌ترین اول. این صفحه فقط می‌خواند؛ اجرای دوباره و کنار گذاشتن از صفحهٔ محصول انجام می‌شود."
        icon={<ListChecks aria-hidden="true" size={20} strokeWidth={1.7} />}
      />

      <Card className="mb-4">
        <CardHeader
          title="پالایش گزارش"
          description="وضعیت و کانال را انتخاب کنید؛ فیلتر در نشانی صفحه می‌ماند."
          action={
            <Badge tone="neutral">
              <ListChecks aria-hidden="true" size={13} strokeWidth={1.6} />
              {formatCountFa(page.total)} کار
            </Badge>
          }
        />
        <form
          method="get"
          className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,0.7fr)_auto] lg:items-end"
          aria-label="پالایش گزارش کارها"
        >
          <label className="grid gap-1.5 text-cp-label font-semibold text-ink">
            وضعیت
            <select name="status" defaultValue={filter.status ?? ''} className={inputClass}>
              <option value="">همهٔ وضعیت‌ها</option>
              {JOB_LOG_STATUS_FILTERS.map((status) => (
                <option key={status} value={status}>
                  {jobStatusLabel(status)}
                </option>
              ))}
            </select>
          </label>
          <label className="grid gap-1.5 text-cp-label font-semibold text-ink">
            کانال
            <select name="channel" defaultValue={filter.channel ?? ''} className={inputClass}>
              <option value="">همهٔ کانال‌ها</option>
              {JOB_LOG_CHANNEL_FILTERS.map((channel) => (
                <option key={channel} value={channel}>
                  {SCHEDULE_CHANNEL_LABELS[channel]}
                </option>
              ))}
            </select>
          </label>
          <label className="grid gap-1.5 text-cp-label font-semibold text-ink">
            اندازهٔ صفحه
            <select name="pageSize" defaultValue={String(request.pageSize)} className={inputClass}>
              <option value="10">۱۰</option>
              <option value="20">۲۰</option>
              <option value="50">۵۰</option>
            </select>
          </label>
          <div className="flex flex-wrap items-end gap-2">
            <button type="submit" className={buttonClass.primary}>
              <Search aria-hidden="true" size={15} strokeWidth={1.6} />
              اعمال فیلتر
            </button>
            {filtered ? (
              <Link className={buttonClass.neutral} href="/admin/jobs">
                <RotateCcw aria-hidden="true" size={14} strokeWidth={1.6} />
                پاک کردن فیلتر
              </Link>
            ) : null}
          </div>
        </form>
      </Card>

      <p className="mb-3 flex flex-wrap items-center gap-2 text-cp-caption text-ink-muted">
        <span data-job-log-total>{formatCountFa(page.total)} کار با این فیلتر</span>
        {filter.status !== undefined ? (
          <span className={`font-semibold ${JOB_STATUS_TONES[filter.status]}`}>
            وضعیت: {jobStatusLabel(filter.status)}
          </span>
        ) : null}
        {filter.channel !== undefined ? (
          <span className="font-semibold text-ink">
            کانال: {SCHEDULE_CHANNEL_LABELS[filter.channel]}
          </span>
        ) : null}
      </p>

      <JobLogTable rows={page.rows} />

      <PaginationBar
        page={page}
        basePath="/admin/jobs"
        searchParams={params}
        label="صفحه‌بندی گزارش کارها"
      />
    </>
  );
}
