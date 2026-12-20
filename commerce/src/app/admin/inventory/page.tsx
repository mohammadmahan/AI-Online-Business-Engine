import type { Metadata } from 'next';
import Link from 'next/link';

import { ConnectionMissing } from '@/components/admin/connection-notice';
import { InventoryWorkspace } from '@/components/admin/inventory-workspace';
import { PaginationBar } from '@/components/ui/pagination';
import { PageHeader, Placeholder, buttonClass } from '@/components/ui/primitives';
import { formatCountFa } from '@/lib/format';
import { parsePageRequest } from '@/lib/pagination';
import { getRepository } from '@/server/db-context';
import { listInventoryPage } from '@/server/services/inventory';

/**
 * D-172 §2.2 — inventory & inline management.
 *
 * The rows are read on the server and the editable grid is a client component;
 * every edit round-trips through a server action that re-validates the value, so
 * the browser can never write a quantity the service would refuse.
 *
 * D-198 C6 — the grid renders one page (`?page=`, `?pageSize=`); the read is a
 * `LIMIT`/`OFFSET` query, not a full table.
 */

export const metadata: Metadata = { title: 'موجودی و قیمت' };
export const dynamic = 'force-dynamic';

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default async function InventoryPage({ searchParams }: { searchParams: SearchParams }) {
  const repository = getRepository();
  if (repository === null) {
    return (
      <>
        <PageHeader title="موجودی و قیمت" description="ویرایش درجای موجودی و قیمت گونه‌ها." />
        <ConnectionMissing what="فهرست موجودی" />
      </>
    );
  }

  const params = await searchParams;
  const page = await listInventoryPage(repository, parsePageRequest(params));

  return (
    <>
      <PageHeader
        title="موجودی و قیمت"
        description="ویرایش درجای موجودی و قیمت گونه‌ها، با نشان هشدار موجودی کم."
        action={
          <Link className={buttonClass.primary} href="/admin/products/new">
            افزودن محصول
          </Link>
        }
      />
      {page.total === 0 ? (
        <Placeholder>
          هنوز گونه‌ای ثبت نشده است. با «افزودن محصول» و ساخت ماتریس رنگ و سایز، سطرهای موجودی
          همین‌جا ساخته می‌شوند.
        </Placeholder>
      ) : (
        <>
          <p className="mb-2 text-cp-caption text-ink-muted" data-inventory-total>
            {formatCountFa(page.total)} گونه در کل
          </p>
          <InventoryWorkspace rows={page.rows} />
          <PaginationBar
            page={page}
            basePath="/admin/inventory"
            searchParams={params}
            label="صفحه‌بندی موجودی"
          />
        </>
      )}
    </>
  );
}
