import { Package, Plus } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';

import { ConnectionMissing } from '@/components/admin/connection-notice';
import { ProductCatalogTable } from '@/components/admin/product-catalog-table';
import { PaginationBar } from '@/components/ui/pagination';
import { PageHeader, buttonClass, inputClass } from '@/components/ui/primitives';
import { formatCountFa } from '@/lib/format';
import { parsePageRequest, type RawPageParams } from '@/lib/pagination';
import { PRODUCT_STATUSES, PRODUCT_STATUS_LABELS } from '@/lib/product-status';
import { parseProductListFilter } from '@/lib/product-catalog';
import { getRepository } from '@/server/db-context';
import { listProductCatalogPage } from '@/server/services/products';

/**
 * D-198 Milestone 3 (products view) — the catalog list.
 *
 * The panel had no product LIST: the full paginated table lived at the bottom of
 * the dashboard, which is a monitoring screen, and the only product route was
 * «افزودن محصول». This page is the catalog's home: search by title or slug,
 * filter by status, one page at a time, with the stock of each product beside it
 * so "what can I actually sell?" is answerable without opening the inventory
 * grid.
 *
 * Filters are a GET form, so the URL is the state: a filtered page can be
 * refreshed, bookmarked and paginated without losing its filter.
 */

export const metadata: Metadata = { title: 'محصول‌ها' };
export const dynamic = 'force-dynamic';

type SearchParams = Promise<RawPageParams>;

export default async function ProductsPage({ searchParams }: { searchParams: SearchParams }) {
  const repository = getRepository();
  if (repository === null) {
    return (
      <>
        <PageHeader title="محصول‌ها" description="فهرست، جست‌وجو و وضعیت محصولات." />
        <ConnectionMissing what="فهرست محصولات" />
      </>
    );
  }

  const params = await searchParams;
  const request = parsePageRequest(params);
  const filter = parseProductListFilter(params);
  const page = await listProductCatalogPage(repository, request, filter);

  return (
    <>
      <PageHeader
        eyebrow="کاتالوگ"
        title="محصول‌ها"
        description="جست‌وجو بر پایهٔ عنوان یا نشانی، پالایش بر پایهٔ وضعیت، و موجودی هر محصول."
        icon={<Package aria-hidden="true" size={20} strokeWidth={1.7} />}
        action={
          <Link className={buttonClass.primary} href="/admin/products/new">
            <Plus aria-hidden="true" size={16} strokeWidth={1.8} />
            افزودن محصول
          </Link>
        }
      />

      <form
        method="get"
        className="mb-4 grid grid-cols-2 gap-3 rounded-cp border border-edge bg-surface p-cp-md shadow-elevation-2 sm:p-cp-lg sm:grid-cols-2 lg:grid-cols-[minmax(0,1fr)_minmax(0,0.7fr)_minmax(0,0.5fr)_auto] lg:items-end"
        aria-label="پالایش فهرست محصولات"
      >
        <label className="grid min-w-0 gap-2 text-cp-label font-semibold text-ink col-span-2 lg:col-span-1">
          جست‌وجو
          <input
            type="search"
            name="q"
            defaultValue={filter.search ?? ''}
            className={inputClass}
            placeholder="عنوان یا نشانی محصول"
            data-product-search
          />
        </label>
        <label className="grid min-w-0 gap-2 text-cp-label font-semibold text-ink">
          وضعیت
          <select name="status" defaultValue={filter.status ?? ''} className={inputClass}>
            <option value="">همهٔ وضعیت‌ها</option>
            {PRODUCT_STATUSES.map((status) => (
              <option key={status} value={status}>
                {PRODUCT_STATUS_LABELS[status]}
              </option>
            ))}
          </select>
        </label>
        <label className="grid min-w-0 gap-2 text-cp-label font-semibold text-ink">
          اندازهٔ صفحه
          <select name="pageSize" defaultValue={String(request.pageSize)} className={inputClass}>
            <option value="10">۱۰</option>
            <option value="20">۲۰</option>
            <option value="50">۵۰</option>
          </select>
        </label>
        <div className="flex flex-wrap items-center gap-2 max-lg:col-span-2 max-lg:[&>a]:flex-1 max-lg:[&>button]:flex-1">
          <button type="submit" className={buttonClass.primary}>
            اعمال
          </button>
          {filter.search !== undefined || filter.status !== undefined ? (
            <Link className={buttonClass.neutral} href="/admin/products">
              پاک کردن
            </Link>
          ) : null}
        </div>
      </form>

      <p className="mb-3 flex flex-wrap items-center gap-2 text-cp-caption text-ink-muted">
        <span data-product-total>{formatCountFa(page.total)} محصول</span>
        {filter.search !== undefined ? (
          <span className="font-semibold text-ink" data-product-filter-search>
            جست‌وجو: «{filter.search}»
          </span>
        ) : null}
        {filter.status !== undefined ? (
          <span className="font-semibold text-ink" data-product-filter-status>
            وضعیت: {PRODUCT_STATUS_LABELS[filter.status]}
          </span>
        ) : null}
      </p>

      <ProductCatalogTable
        rows={page.rows}
        stockTotals={await repository.listProductStockTotals(page.rows.map((row) => row.id))}
        filtered={filter.search !== undefined || filter.status !== undefined}
      />

      <PaginationBar
        page={page}
        basePath="/admin/products"
        searchParams={params}
        label="صفحه‌بندی محصولات"
      />
    </>
  );
}
