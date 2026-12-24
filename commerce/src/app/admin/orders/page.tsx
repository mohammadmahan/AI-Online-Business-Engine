import { ClipboardList } from 'lucide-react';
import type { Metadata } from 'next';
import type { Route } from 'next';
import Link from 'next/link';

import { ConnectionMissing } from '@/components/admin/connection-notice';
import { OrderWorkspace } from '@/components/admin/order-workspace';
import { PaginationBar } from '@/components/ui/pagination';
import { PageHeader, buttonClass } from '@/components/ui/primitives';
import { ORDER_STATUS_ROWS } from '@/lib/analytics-rules';
import { formatCountFa } from '@/lib/format';
import { ORDER_STATUS_LABELS } from '@/lib/order-rules';
import { parsePageRequest, type RawPageParams } from '@/lib/pagination';
import { getRepository } from '@/server/db-context';
import { listOrdersPage } from '@/server/services/orders';

/**
 * D-172 §2.3 — order fulfillment & shipping.
 *
 * The list is read on the server; the transitions, the tracking-code modal and
 * the print link are the client workspace. The allowed transitions come from
 * `@/lib/order-rules`, which the server re-checks on every write.
 *
 * D-198 C6 — the table renders ONE page (`?page=`, `?pageSize=`), so a shop
 * with thousands of orders no longer ships every row to the browser.
 *
 * The status filter is a GET link, so a filtered list can be refreshed,
 * bookmarked and paginated without losing its filter.
 */

export const metadata: Metadata = { title: 'سفارش‌ها' };
export const dynamic = 'force-dynamic';

type SearchParams = Promise<RawPageParams>;

type OrderStatusValue = (typeof ORDER_STATUS_ROWS)[number]['status'];

const VALID_STATUSES = new Set<string>(ORDER_STATUS_ROWS.map((row) => row.status));

function firstValue(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

function parseStatus(params: RawPageParams): OrderStatusValue | undefined {
  const raw = firstValue(params.status)?.trim().toUpperCase();
  return raw !== undefined && VALID_STATUSES.has(raw) ? (raw as OrderStatusValue) : undefined;
}

function statusHref(status: string | undefined, pageSize: string | undefined): Route {
  const query = new URLSearchParams();
  if (status !== undefined) {
    query.set('status', status);
  }
  if (pageSize !== undefined && pageSize !== '') {
    query.set('pageSize', pageSize);
  }
  const suffix = query.toString();
  return (suffix === '' ? '/admin/orders' : `/admin/orders?${suffix}`) as Route;
}

export default async function OrdersPage({ searchParams }: { searchParams: SearchParams }) {
  const repository = getRepository();
  if (repository === null) {
    return (
      <>
        <PageHeader title="سفارش‌ها" description="وضعیت سفارش، کد رهگیری و فاکتور بسته‌بندی." />
        <ConnectionMissing what="فهرست سفارش‌ها" />
      </>
    );
  }

  const params = await searchParams;
  const request = parsePageRequest(params);
  const status = parseStatus(params);
  const page = await listOrdersPage(repository, request, status);
  const pageSizeParam = firstValue(params.pageSize);

  return (
    <>
      <PageHeader
        eyebrow="فروش و انتشار"
        title="سفارش‌ها"
        description="تغییر وضعیت فقط در مسیرهای مجاز، ثبت کد رهگیری و چاپ فاکتور بسته‌بندی."
        icon={<ClipboardList aria-hidden="true" size={20} strokeWidth={1.7} />}
      />

      <section
        className="mb-4 rounded-cp border border-edge bg-surface p-cp-md shadow-cp sm:p-cp-lg"
        aria-label="پالایش سفارش‌ها"
      >
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-edge pb-3">
          <div className="min-w-0">
            <p className="text-cp-title font-bold text-ink">وضعیت سفارش</p>
            <p className="mt-0.5 text-cp-caption text-ink-muted">
              {formatCountFa(page.total)} سفارش
              {status === undefined ? ' در همهٔ وضعیت‌ها' : ` با وضعیت «${ORDER_STATUS_LABELS[status]}»`}
            </p>
          </div>
          {status === undefined ? null : (
            <Link className={buttonClass.neutral} href={statusHref(undefined, pageSizeParam)}>
              پاک کردن فیلتر
            </Link>
          )}
        </div>
        <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
          <Link
            href={statusHref(undefined, pageSizeParam)}
            aria-current={status === undefined ? 'page' : undefined}
            className={status === undefined ? buttonClass.primary : buttonClass.neutral}
          >
            همه
          </Link>
          {ORDER_STATUS_ROWS.map((row) => (
            <Link
              key={row.status}
              href={statusHref(row.status, pageSizeParam)}
              aria-current={status === row.status ? 'page' : undefined}
              className={
                status === row.status
                  ? `${buttonClass.primary} max-sm:px-2`
                  : `${buttonClass.neutral} max-sm:px-2`
              }
            >
              {row.label}
              <span className="cp-code hidden text-cp-caption opacity-80 sm:inline">
                {row.status}
              </span>
            </Link>
          ))}
        </div>
      </section>

      <OrderWorkspace
        orders={page.rows}
        emptyMessage={
          status === undefined
            ? 'سفارشی ثبت نشده است.'
            : `در وضعیت «${ORDER_STATUS_LABELS[status]}» سفارشی نیست.`
        }
      />
      <PaginationBar
        page={page}
        basePath="/admin/orders"
        searchParams={params}
        label="صفحه‌بندی سفارش‌ها"
      />
    </>
  );
}
