import { Image as ImageIcon, Layers, Pencil, Images, Boxes, Plus } from 'lucide-react';
import Link from 'next/link';

import { Badge, Table, Td, Th, buttonClass } from '@/components/ui/primitives';
import { formatCountFa, formatToman } from '@/lib/format';
import { LOW_STOCK_THRESHOLD } from '@/lib/inventory-rules';
import { stockBucket } from '@/lib/product-catalog';
import { PRODUCT_STATUS_LABELS } from '@/lib/product-status';
import { cn } from '@/lib/utils';
import type { ProductCatalogRow } from '@/server/services/products';

/**
 * D-198 Milestone 3 (products view) — the catalog table.
 *
 * One row per product: identity (title, slug), state (status + stock), money, and
 * the three places the product is actually edited. The stock badge is the reason
 * this table exists separately from the inventory grid: inventory answers "which
 * variant is short", this answers "which product can I sell right now".
 *
 * Colour is never the only carrier: every badge pairs its hue with a Persian word
 * and, where the value matters, the number itself.
 */

const STATUS_TONES = {
  DRAFT: 'neutral',
  PUBLISHED: 'success',
  ARCHIVED: 'warning',
} as const;

export function ProductCatalogTable({
  rows,
  stockTotals,
  filtered,
}: {
  rows: readonly ProductCatalogRow[];
  stockTotals: Record<string, number>;
  filtered: boolean;
}) {
  if (rows.length === 0) {
    return (
      <div
        className="flex flex-col items-start gap-3 rounded-cp border border-dashed border-edge-strong bg-surface-muted p-6"
        data-products-empty
      >
        <p className="text-cp-label text-ink">
          {filtered
            ? 'با این فیلتر محصولی پیدا نشد.'
            : 'هنوز محصولی ثبت نشده است؛ با «افزودن محصول» شروع کنید.'}
        </p>
        <Link className={buttonClass.primary} href="/admin/products/new">
          <Plus aria-hidden="true" size={16} strokeWidth={1.6} /> افزودن محصول
        </Link>
      </div>
    );
  }

  return (
    <Table
      caption="فهرست محصولات"
      head={
        <tr>
          <Th>محصول</Th>
          <Th>وضعیت</Th>
          <Th>قیمت</Th>
          <Th>گونه‌ها</Th>
          <Th>موجودی</Th>
          <Th>عملیات</Th>
        </tr>
      }
    >
      {rows.map((row) => {
        const stock = stockTotals[row.id] ?? row.stockTotal;
        const bucket = stockBucket(stock, LOW_STOCK_THRESHOLD);
        return (
          <tr key={row.id} data-product-row={row.id} data-product-status={row.status}>
            <Td>
              <span className="flex min-w-0 flex-col gap-0.5">
                <Link
                  className="font-medium text-ink underline-offset-4 hover:underline"
                  href={`/admin/products/${row.id}/edit`}
                >
                  {row.title}
                </Link>
                <span className="flex flex-wrap items-center gap-2 text-cp-caption text-ink-muted">
                  <span className="cp-code">{row.slug}</span>
                  <span className="inline-flex items-center gap-1">
                    <ImageIcon aria-hidden="true" size={12} strokeWidth={1.6} />
                    {formatCountFa(row.imageCount)}
                  </span>
                </span>
              </span>
            </Td>
            <Td>
              <Badge tone={STATUS_TONES[row.status] ?? 'neutral'}>
                {PRODUCT_STATUS_LABELS[row.status]}
              </Badge>
            </Td>
            <Td className="whitespace-nowrap">
              <span className="flex flex-col gap-0.5">
                <span className={cn('tabular-nums', row.discountPrice === null ? 'text-ink' : 'text-ink-muted line-through')}>
                  {formatToman(row.basePrice)}
                </span>
                {row.discountPrice === null ? null : (
                  <span className="font-medium tabular-nums text-success" data-product-discount>
                    {formatToman(row.discountPrice)}
                  </span>
                )}
              </span>
            </Td>
            <Td className="whitespace-nowrap text-cp-caption">
              <span className="inline-flex items-center gap-1.5">
                <Layers aria-hidden="true" size={13} strokeWidth={1.6} className="text-ink-muted" />
                {formatCountFa(row.variantCount)}
              </span>
            </Td>
            <Td className="whitespace-nowrap">
              {/* The bucket is on a wrapper because `Badge` takes no data
                  attributes; it is what the browser check asserts against. */}
              <span data-stock-bucket={bucket}>
                {bucket === 'out' ? (
                  <Badge tone="danger">ناموجود</Badge>
                ) : bucket === 'low' ? (
                  <Badge tone="warning">کم · {formatCountFa(stock)}</Badge>
                ) : (
                  <Badge tone="neutral">{formatCountFa(stock)}</Badge>
                )}
              </span>
            </Td>
            <Td>
              <span className="flex flex-wrap items-center gap-1.5">
                <Link
                  className={buttonClass.neutral}
                  href={`/admin/products/${row.id}/edit`}
                  aria-label={`ویرایش ${row.title}`}
                >
                  <Pencil aria-hidden="true" size={14} strokeWidth={1.6} />
                  <span className="hidden sm:inline">ویرایش</span>
                </Link>
                <Link
                  className={buttonClass.neutral}
                  href={`/admin/products/${row.id}/images`}
                  aria-label={`تصویرهای ${row.title}`}
                >
                  <Images aria-hidden="true" size={14} strokeWidth={1.6} />
                  <span className="hidden sm:inline">تصویرها</span>
                </Link>
                <Link
                  className={buttonClass.neutral}
                  href="/admin/inventory"
                  aria-label={`موجودی ${row.title} در صفحهٔ موجودی`}
                >
                  <Boxes aria-hidden="true" size={14} strokeWidth={1.6} />
                  <span className="hidden sm:inline">موجودی</span>
                </Link>
              </span>
            </Td>
          </tr>
        );
      })}
    </Table>
  );
}
