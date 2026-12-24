import { Boxes, ClipboardList, LayoutDashboard, ListChecks, Plus, Wallet } from 'lucide-react';
import type { Route } from 'next';
import type { Metadata } from 'next';
import Link from 'next/link';

import { ActivityChart } from '@/components/admin/activity-chart';
import { ConnectionMissing } from '@/components/admin/connection-notice';
import { KpiStrip, type KpiTile } from '@/components/admin/kpi-strip';
import { OpenAlertsCard } from '@/components/admin/open-alerts-card';
import {
  Badge,
  Card,
  CardHeader,
  EmptyState,
  PageHeader,
  Table,
  Td,
  Th,
  buttonClass,
} from '@/components/ui/primitives';
import { ORDER_STATUS_ROWS, buildActivityWindow, computeTrend } from '@/lib/analytics-rules';
import { formatCountFa, formatDateTimeFa, formatToman } from '@/lib/format';
import { LOW_STOCK_THRESHOLD, inventorySummary } from '@/lib/inventory-rules';
import { ORDER_STATUS_LABELS } from '@/lib/order-rules';
import { PRODUCT_STATUS_LABELS } from '@/lib/product-status';
import { getRepository } from '@/server/db-context';
import { getAnalyticsOverview } from '@/server/services/analytics';
import { getOpenOperationalAlertSummary } from '@/server/services/operational-alerts';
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
 *
 * D-198 Milestone 3 (redesign) — the screen now leads with four KPI tiles and an
 * activity chart built from the SAME rows, so a tile cannot disagree with the
 * chart or the tables under it. The tiles' baselines come from
 * `buildActivityWindow`, which refuses to produce a percentage on a base under
 * `MIN_TREND_BASE`; a tile with too little history says «دیروز: N» instead. The
 * layout follows the skill's page order: header → KPI strip → the answer
 * (activity + attention) → breakdowns → detail tables.
 */

export const metadata: Metadata = { title: 'نمای کلی' };
export const dynamic = 'force-dynamic';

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

export default async function AdminOverviewPage() {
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

  const [recentProducts, overview, inventory, allOrders, pendingJobs, alertSummary] =
    await Promise.all([
      // Five rows, not the catalog: the list has its own page now (D-198 Milestone 3).
      listProductsPage(repository, { page: 1, pageSize: 5, offset: 0 }),
      getAnalyticsOverview(repository),
      repository.listInventory(),
      // The activity window is computed from the same rows the cards aggregate.
      repository.listOrders(),
      repository.countSocialJobLog({ status: 'PENDING' }),
      getOpenOperationalAlertSummary(repository),
    ]);
  const products = recentProducts.rows;
  const summary = inventorySummary(inventory, LOW_STOCK_THRESHOLD);
  const activity = buildActivityWindow(allOrders);
  const recentOrders = allOrders.slice(0, 6);
  const attention = summary.low + summary.out;

  // Built from the same figures the cards below use, so an attention row and its
  // tile can never disagree.
  const attentionRows: ReadonlyArray<{
    label: string;
    count: number;
    href: Route;
    action: string;
  }> = [
    { label: 'گونهٔ کم‌موجود', count: summary.low, href: '/admin/inventory', action: 'رسیدگی' },
    { label: 'گونهٔ ناموجود', count: summary.out, href: '/admin/inventory', action: 'رسیدگی' },
    { label: 'کار در انتظار انتشار', count: pendingJobs, href: '/admin/jobs', action: 'گزارش' },
    {
      label: 'در انتظار پرداخت',
      count: overview.ordersByStatus.PENDING ?? 0,
      href: '/admin/orders',
      action: 'سفارش‌ها',
    },
  ];

  const tiles: KpiTile[] = [
    {
      id: 'revenue',
      // The unit sits in the label so the figure stays one short line; the exact
      // value with its unit is the tile's tooltip.
      label: 'فروش با پول دریافت‌شده (تومان)',
      value: formatCountFa(overview.revenue.total),
      exact: `${formatToman(overview.revenue.total)} از ${formatCountFa(overview.revenue.orderCount)} سفارش`,
      icon: <Wallet aria-hidden="true" size={15} strokeWidth={1.6} />,
      tone: 'money',
      // The big number is the all-time total, so the delta belongs to the 7-day
      // figure on the line below it — never to the total above it.
      window: {
        label: '۷ روز:',
        value: formatCountFa(activity.current.revenue),
        trend: computeTrend(
          activity.current.revenue,
          activity.previous.revenue,
          activity.previous.orders,
        ),
      },
      note: `${formatCountFa(overview.revenue.orderCount)} سفارش در کل`,
      href: '/admin/orders',
    },
    {
      id: 'orders',
      label: 'سفارش‌ها',
      value: formatCountFa(overview.orderCount),
      icon: <ClipboardList aria-hidden="true" size={15} strokeWidth={1.6} />,
      window: {
        label: '۷ روز:',
        value: formatCountFa(activity.current.orders),
        trend: computeTrend(activity.current.orders, activity.previous.orders),
      },
      note: `${formatCountFa(overview.orderCount)} سفارش در کل`,
      href: '/admin/orders',
    },
    {
      id: 'jobs',
      label: 'کارهای در انتظار انتشار',
      value: formatCountFa(pendingJobs),
      icon: <ListChecks aria-hidden="true" size={15} strokeWidth={1.6} />,
      note: pendingJobs === 0 ? 'صف خالی است' : 'در گزارش کارها ببینید',
      href: '/admin/jobs',
    },
    {
      id: 'stock',
      label: 'موجودی کم و ناموجود',
      value: formatCountFa(attention),
      icon: <Boxes aria-hidden="true" size={15} strokeWidth={1.6} />,
      tone: attention === 0 ? 'neutral' : 'warning',
      note: `${formatCountFa(summary.low)} کم · ${formatCountFa(summary.out)} ناموجود`,
      href: '/admin/inventory',
    },
  ];

  return (
    <>
      <PageHeader
        eyebrow="پنل فروشگاه"
        title="نمای کلی"
        description="فروش، سفارش‌ها، موجودی و وضعیت محصولات فروشگاه."
        icon={<LayoutDashboard aria-hidden="true" size={20} strokeWidth={1.7} />}
        action={
          <Link className={buttonClass.primary} href="/admin/products/new">
            <Plus aria-hidden="true" size={16} strokeWidth={1.8} />
            افزودن محصول
          </Link>
        }
      />

      <KpiStrip tiles={tiles} />

      <OpenAlertsCard count={alertSummary.count} rows={alertSummary.rows} />

      <div className="mb-4 grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader
            title="روند سفارش‌های روزانه"
            description="هفت روز گذشته تا امروز؛ امروز با خط‌چین نشان داده می‌شود چون کامل نشده است."
            action={
              <Link className={buttonClass.neutral} href="/admin/orders">
                همهٔ سفارش‌ها
              </Link>
            }
          />
          <ActivityChart window={activity} />
        </Card>

        <Card>
          <CardHeader
            title="نیازمند رسیدگی"
            description="همین حالا، با شمار واقعی از همان دادهٔ صفحه."
          />
          <ul className="divide-y divide-edge overflow-hidden rounded-cp border border-edge">
            {attentionRows.map((row) => (
              <li
                key={row.label}
                className="flex min-h-12 items-center justify-between gap-2 ps-3 pe-1"
                data-attention-row={row.label}
              >
                <span className="min-w-0 truncate text-cp-label text-ink">{row.label}</span>
                <span className="flex shrink-0 items-center gap-1">
                  <span className="cp-code tabular-nums">{formatCountFa(row.count)}</span>
                  <Link
                    className="inline-flex min-h-12 items-center rounded-cp-sm px-2 text-cp-caption font-semibold text-primary-ink underline-offset-4 hover:underline"
                    href={row.href}
                  >
                    {row.action}
                  </Link>
                </span>
              </li>
            ))}
          </ul>
        </Card>
      </div>

      <Card className="mb-4">
        <CardHeader
          title="آخرین سفارش‌ها"
          description="شش سفارش تازه، از همهٔ وضعیت‌ها."
          action={
            <Link className={buttonClass.neutral} href="/admin/orders">
              فهرست کامل
            </Link>
          }
        />
        {recentOrders.length === 0 ? (
          <div data-recent-orders-empty>
            <EmptyState
              title="هنوز سفارشی ثبت نشده است"
              description="با نخستین سفارش، این فهرست پر می‌شود."
            />
          </div>
        ) : (
          <Table
            caption="آخرین سفارش‌ها"
            head={
              <tr>
                <Th>مشتری</Th>
                <Th>وضعیت</Th>
                <Th>مبلغ</Th>
                <Th>تاریخ</Th>
              </tr>
            }
          >
            {recentOrders.map((order) => (
              <tr key={order.id} data-recent-order={order.id}>
                <Td>
                  <span className="flex flex-col gap-0.5">
                    <span className="text-ink">{order.customerName}</span>
                    <span className="cp-code text-cp-caption text-ink-muted">
                      {order.id.slice(0, 8)}
                    </span>
                  </span>
                </Td>
                <Td>
                  <Badge tone={STATUS_TONES[order.status] ?? 'neutral'}>
                    {ORDER_STATUS_LABELS[order.status]}
                  </Badge>
                </Td>
                <Td className="whitespace-nowrap tabular-nums">{formatToman(order.totalAmount)}</Td>
                <Td className="whitespace-nowrap text-cp-caption text-ink-muted">
                  {formatDateTimeFa(order.createdAt)}
                </Td>
              </tr>
            ))}
          </Table>
        )}
      </Card>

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
            <div data-low-stock-empty>
              <EmptyState
                title="هیچ گونه‌ای زیر آستانهٔ موجودی کم نیست"
                description="موجودی همهٔ گونه‌ها بالاتر از حد هشدار است."
              />
            </div>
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

      <div className="mb-4 grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader
            title="پرفروش‌ترین محصول‌ها"
            description="تعداد فروش‌رفته از سفارش‌های پرداخت‌شده تا تحویل‌شده."
          />
          {overview.topSellers.length === 0 ? (
            <div data-top-sellers-empty>
              <EmptyState
                title="هنوز سفارش پرداخت‌شده‌ای ثبت نشده است"
                description="پس از نخستین پرداخت، پرفروش‌ترین محصول‌ها اینجا می‌آیند."
              />
            </div>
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
            title="تفکیک روش پرداخت"
            description="پرداخت آنلاین در برابر پرداخت در محل؛ مبلغ در محل پس از تحویل نقد می‌شود."
          />
          <dl className="divide-y divide-edge overflow-hidden rounded-cp border border-edge">
            <div className="flex min-h-12 items-center justify-between gap-2 px-3 py-2">
              <dt className="text-cp-label text-ink">آنلاین</dt>
              <dd className="cp-code tabular-nums" data-revenue-online>
                {formatToman(overview.revenue.online)}
              </dd>
            </div>
            <div className="flex min-h-12 items-center justify-between gap-2 px-3 py-2">
              <dt className="text-cp-label text-ink">در محل</dt>
              <dd className="cp-code tabular-nums" data-revenue-cod>
                {formatToman(overview.revenue.cashOnDelivery)}
              </dd>
            </div>
          </dl>
          <p className="mt-2 text-cp-caption text-ink-muted" data-revenue-total>
            جمع: {formatToman(overview.revenue.total)}
          </p>
        </Card>
      </div>

      <Card>
        <CardHeader
          title="تازه‌ترین محصول‌ها"
          description="پنج محصول آخر با موجودی و وضعیت؛ فهرست کامل، جست‌وجو و پالایش در صفحهٔ محصول‌هاست."
          action={
            <Link className={buttonClass.neutral} href="/admin/products">
              فهرست محصول‌ها
            </Link>
          }
        />
        {products.length === 0 ? (
          <EmptyState
            title="هنوز محصولی ثبت نشده است"
            description="از «افزودن محصول» شروع کنید تا کاتالوگ فروشگاه ساخته شود."
            action={
              <Link className={buttonClass.primary} href="/admin/products/new">
                افزودن محصول
              </Link>
            }
          />
        ) : (
          <Table
            caption="تازه‌ترین محصول‌ها"
            head={
              <tr>
                <Th>محصول</Th>
                <Th>وضعیت</Th>
                <Th>قیمت پایه</Th>
                <Th>گونه‌ها</Th>
              </tr>
            }
          >
            {products.map((product) => (
              <tr key={product.id} data-recent-product={product.id}>
                <Td>
                  <span className="flex min-w-0 flex-col gap-0.5">
                    <Link
                      className="inline-flex min-h-12 items-center font-semibold text-ink underline-offset-4 hover:underline"
                      href={`/admin/products/${product.id}/edit`}
                    >
                      {product.title}
                    </Link>
                    <span className="cp-code text-cp-caption text-ink-muted">{product.slug}</span>
                  </span>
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
                    {PRODUCT_STATUS_LABELS[product.status]}
                  </Badge>
                </Td>
                <Td className="whitespace-nowrap tabular-nums">{formatToman(product.basePrice)}</Td>
                <Td>{formatCountFa(product.variantCount)}</Td>
              </tr>
            ))}
          </Table>
        )}
      </Card>
    </>
  );
}
