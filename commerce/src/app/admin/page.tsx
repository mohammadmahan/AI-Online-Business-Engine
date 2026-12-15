import type { Metadata } from 'next';
import Link from 'next/link';

import { ConnectionMissing } from '@/components/admin/connection-notice';
import { PaginationBar } from '@/components/ui/pagination';
import { Badge, Card, CardHeader, PageHeader, Table, Td, Th, buttonClass } from '@/components/ui/primitives';
import { ORDER_STATUS_ROWS } from '@/lib/analytics-rules';
import { formatCountFa, formatToman } from '@/lib/format';
import { LOW_STOCK_THRESHOLD, inventorySummary } from '@/lib/inventory-rules';
import { parsePageRequest } from '@/lib/pagination';
import { PRODUCT_STATUS_LABELS } from '@/lib/product-status';
import { getRepository } from '@/server/db-context';
import { getAnalyticsOverview } from '@/server/services/analytics';
import { listProductsPage } from '@/server/services/products';

/**
 * D-172 §2 — panel overview.
 *
 * A server component: it reads the repository directly and renders what is
 * actually stored. When no canonical connection exists it says so and shows
 * nothing else — the panel never renders zeros that would read as measurements
 * (D-171 §2.2).
 *
 * D-198 A9 adds the aggregate cards: revenue split by payment route, orders by
 * lifecycle state, low-stock alerts and the top movers. Every figure is computed
 * by `@/lib/analytics-rules` from real rows, and each card says what it counts —
 * "revenue" here means paid-and-not-yet-returned orders, not cash on hand.
 *
 * D-198 C6 paginates the products table (`?page=`, `?pageSize=`).
 */

export const metadata: Metadata = { title: 'نمای کلی' };
export const dynamic = 'force-dynamic';

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

const STATUS_TONES: Record<string, 'success' | 'warning' | 'danger' | 'neutral'> = {
  PENDING: 'neutral',
  PAID: 'success',
  PROCESSING: 'warning',
  SHIPPED: 'warning',
  DELIVERED: 'success',
  RETURNED: 'danger',
  REFUNDED: 'danger',
  CANCELLED: 'neutral',
};

export default async function AdminOverviewPage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const repository = getRepository();
  if (repository === null) {
    return (
      <>
        <PageHeader
          title="نمای کلی"
          description="وضعیت محصولات، موجودی و سفارش‌های فروشگاه."
        />
        <ConnectionMissing what="فهرست محصولات" />
      </>
    );
  }

  const params = await searchParams;
  const [page, overview, inventory] = await Promise.all([
    listProductsPage(repository, parsePageRequest(params)),
    getAnalyticsOverview(repository),
    repository.listInventory(),
  ]);
  const products = page.rows;
  const summary = inventorySummary(inventory, LOW_STOCK_THRESHOLD);

  return (
    <>
      <PageHeader
        title="نمای کلی"
        description="فروش، سفارش‌ها، موجودی و وضعیت محصولات فروشگاه."
      />

      <div className="mb-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader
            title="فروش با پول دریافت‌شده"
            description="سفارش‌های پرداخت‌شده تا تحویل‌شده؛ پرداخت‌نشده، لغو، مرجوعی و بازپرداخت حساب نمی‌شود."
          />
          <p className="cp-stat" data-revenue-total>
            {formatToman(overview.revenue.total)}
          </p>
          <p className="text-cp-caption text-ink-muted">
            از {formatCountFa(overview.revenue.orderCount)} سفارش
          </p>
        </Card>
        <Card>
          <CardHeader
            title="تفکیک روش پرداخت"
            description="پرداخت آنلاین در برابر پرداخت در محل."
          />
          <p className="flex flex-wrap items-center gap-2">
            <Badge tone="success">
              آنلاین <span className="cp-code" data-revenue-online>{formatToman(overview.revenue.online)}</span>
            </Badge>
            <Badge tone="warning">
              در محل{' '}
              <span className="cp-code" data-revenue-cod>{formatToman(overview.revenue.cashOnDelivery)}</span>
            </Badge>
          </p>
          <p className="text-cp-caption text-ink-muted">
            مبلغ پرداخت در محل پس از تحویل و دریافت پول توسط پیک نقد می‌شود.
          </p>
        </Card>
        <Card>
          <CardHeader title="سفارش‌ها" description="همهٔ سفارش‌ها، در همهٔ وضعیت‌ها." />
          <p className="cp-stat" data-order-count>
            {formatCountFa(overview.orderCount)}
          </p>
          <Link className={buttonClass.neutral} href="/admin/orders">
            فهرست سفارش‌ها
          </Link>
        </Card>
        <Card>
          <CardHeader
            title="موجودی کم و ناموجود"
            description={`آستانهٔ هشدار: ${formatCountFa(LOW_STOCK_THRESHOLD)} عدد.`}
          />
          <p className="flex flex-wrap items-center gap-2">
            <Badge tone="warning">
              موجودی کم <span className="cp-code">{formatCountFa(summary.low)}</span>
            </Badge>
            <Badge tone="danger">
              ناموجود <span className="cp-code">{formatCountFa(summary.out)}</span>
            </Badge>
          </p>
          <Link className={buttonClass.neutral} href="/admin/inventory">
            ویرایش موجودی و قیمت
          </Link>
        </Card>
      </div>

      <div className="mb-4 grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader
            title="سفارش‌ها بر پایهٔ وضعیت"
            description="شمارش همهٔ سفارش‌ها؛ یک سفارش فقط در یک وضعیت است."
          />
          <Table
            compact
            caption="شمارش سفارش‌ها بر پایهٔ وضعیت"
            head={
              <tr>
                <Th>وضعیت</Th>
                <Th>تعداد</Th>
              </tr>
            }
          >
            {ORDER_STATUS_ROWS.map((row) => (
              <tr key={row.status} data-status-count={row.status}>
                <Td>
                  <Badge tone={STATUS_TONES[row.status] ?? 'neutral'}>{row.label}</Badge>
                </Td>
                <Td>
                  <span className="cp-code">{formatCountFa(overview.ordersByStatus[row.status] ?? 0)}</span>
                </Td>
              </tr>
            ))}
          </Table>
        </Card>

        <Card>
          <CardHeader
            title="هشدار موجودی کم"
            description="گونه‌هایی با موجودی ۱ تا ۳ عدد، کم‌ترین موجودی اول."
          />
          {overview.lowStock.items.length === 0 ? (
            <p
              className="rounded-cp border border-dashed border-edge-strong bg-surface-muted p-3 text-cp-label text-ink-muted"
              data-low-stock-empty
            >
              هیچ گونه‌ای زیر آستانهٔ موجودی کم نیست.
            </p>
          ) : (
            <Table
              compact
              caption="گونه‌های کم‌موجود"
              head={
                <tr>
                  <Th>محصول</Th>
                  <Th>گونه</Th>
                  <Th>موجودی</Th>
                </tr>
              }
            >
              {overview.lowStock.items.map((row) => (
                <tr key={row.variantId} data-low-stock-row={row.sku}>
                  <Td>{row.productTitle}</Td>
                  <Td>
                    <span className="cp-code">
                      {row.colorName} / {row.size}
                    </span>
                  </Td>
                  <Td>
                    <Badge tone="warning">{formatCountFa(row.stockQuantity)}</Badge>
                  </Td>
                </tr>
              ))}
            </Table>
          )}
          <p className="mt-2 text-cp-caption text-ink-muted">
            {formatCountFa(overview.lowStock.count)} گونهٔ کم‌موجود و{' '}
            {formatCountFa(overview.lowStock.out)} گونهٔ ناموجود در کل.
          </p>
        </Card>
      </div>

      <Card>
        <CardHeader
          title="پرفروش‌ترین محصول‌ها"
          description="تعداد فروش‌رفته از سفارش‌های پرداخت‌شده تا تحویل‌شده."
        />
        {overview.topSellers.length === 0 ? (
          <p
            className="rounded-cp border border-dashed border-edge-strong bg-surface-muted p-3 text-cp-label text-ink-muted"
            data-top-sellers-empty
          >
            هنوز سفارش پرداخت‌شده‌ای ثبت نشده است.
          </p>
        ) : (
          <Table
            compact
            caption="پرفروش‌ترین محصول‌ها"
            head={
              <tr>
                <Th>محصول</Th>
                <Th>تعداد فروش</Th>
              </tr>
            }
          >
            {overview.topSellers.map((row, index) => (
              <tr key={`${row.productId ?? row.productTitle}-${index}`} data-top-seller={index + 1}>
                <Td>{row.productTitle}</Td>
                <Td>
                  <span className="cp-code">{formatCountFa(row.quantity)}</span>
                </Td>
              </tr>
            ))}
          </Table>
        )}
      </Card>

      <Card>
        <CardHeader
          title="محصولات"
          description="تعداد گونه‌ها و تصویرهای هر محصول."
          action={
            <Link className={buttonClass.neutral} href="/admin/promotions">
              کدهای تخفیف
            </Link>
          }
        />
        {page.total === 0 ? (
          <p className="rounded-cp border border-dashed border-edge-strong bg-surface-muted p-3 text-cp-label text-ink-muted">
            هنوز محصولی ثبت نشده است؛ از «افزودن محصول» شروع کنید.
          </p>
        ) : (
          <>
            <Table
              caption="فهرست محصولات"
              head={
                <tr>
                  <Th>عنوان</Th>
                  <Th>نشانی</Th>
                  <Th>وضعیت</Th>
                  <Th>قیمت پایه</Th>
                  <Th>قیمت تخفیف‌دار</Th>
                  <Th>گونه‌ها</Th>
                  <Th>تصویرها</Th>
                  <Th>عملیات</Th>
                </tr>
              }
            >
              {products.map((product) => (
                <tr key={product.id}>
                  <Td>{product.title}</Td>
                  <Td>
                    <span className="cp-code">{product.slug}</span>
                  </Td>
                  <Td>
                    <Badge
                      tone={
                        product.status === 'PUBLISHED'
                          ? 'success'
                          : product.status === 'ARCHIVED'
                            ? 'warning'
                            : 'neutral'
                      }
                    >
                      {PRODUCT_STATUS_LABELS[product.status]}{' '}
                      <span className="cp-code">{product.status}</span>
                    </Badge>
                  </Td>
                  <Td className="whitespace-nowrap">{formatToman(product.basePrice)}</Td>
                  <Td className="whitespace-nowrap">
                    {product.discountPrice === null ? '—' : formatToman(product.discountPrice)}
                  </Td>
                  <Td>{formatCountFa(product.variantCount)}</Td>
                  <Td>{formatCountFa(product.imageCount)}</Td>
                  <Td>
                    <div className="flex flex-col items-stretch gap-2">
                      <Link className={buttonClass.primary} href={`/admin/products/${product.id}/edit`}>
                        ویرایش محصول
                      </Link>
                      <Link
                        className={buttonClass.neutral}
                        href={`/admin/products/${product.id}/images`}
                      >
                        ویرایش تصویرها
                      </Link>
                    </div>
                  </Td>
                </tr>
              ))}
            </Table>
            <PaginationBar
              page={page}
              basePath="/admin"
              searchParams={params}
              label="صفحه‌بندی محصولات"
            />
          </>
        )}
      </Card>
    </>
  );
}
