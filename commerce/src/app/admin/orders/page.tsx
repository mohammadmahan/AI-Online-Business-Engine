import type { Metadata } from 'next';

import { ConnectionMissing } from '@/components/admin/connection-notice';
import { OrderWorkspace } from '@/components/admin/order-workspace';
import { PaginationBar } from '@/components/ui/pagination';
import { PageHeader } from '@/components/ui/primitives';
import { parsePageRequest } from '@/lib/pagination';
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
 */

export const metadata: Metadata = { title: 'سفارش‌ها' };
export const dynamic = 'force-dynamic';

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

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
  const page = await listOrdersPage(repository, request);

  return (
    <>
      <PageHeader
        title="سفارش‌ها"
        description="تغییر وضعیت فقط در مسیرهای مجاز، ثبت کد رهگیری و چاپ فاکتور بسته‌بندی."
      />
      <OrderWorkspace orders={page.rows} />
      <PaginationBar
        page={page}
        basePath="/admin/orders"
        searchParams={params}
        label="صفحه‌بندی سفارش‌ها"
      />
    </>
  );
}
