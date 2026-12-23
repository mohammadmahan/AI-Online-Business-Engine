import type { Metadata, Route } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';

import { Banner, Badge, Card, PageHeader, buttonClass } from '@/components/ui/primitives';
import type { OrderStatus } from '@/db/schema';
import { formatCountFa, formatDateTimeFa } from '@/lib/format';
import { orderReference } from '@/lib/notification-rules';
import { ORDER_STATUS_LABELS } from '@/lib/order-rules';
import { SELLER_LOGIN_PATH } from '@/server/auth/seller-auth';
import { getSellerSession } from '@/server/auth/seller-request';
import { getRepository } from '@/server/db-context';
import { listSellerOrders } from '@/server/services/seller-orders';

/**
 * D-205 Phase 3 — `/seller/orders`: the orders containing the seller's OWN
 * items.
 *
 * Every row comes from `listSellerOrders`, which carries `seller_id = the
 * verified session's seller` in SQL: an order holding none of their lines is
 * absent, and the item count is THEIR quantities only (never the whole
 * order's). This page is read-only — the seller changes a line's status on the
 * order page, and the shared order status is never changed from here.
 *
 * The mobile layout is a single-column card list (no horizontally scrolling
 * table), with every link at least 48px tall (`min-h-12 seller-target`).
 */

export const metadata: Metadata = { title: 'سفارش‌ها' };
export const dynamic = 'force-dynamic';

const STATUS_TONES: Record<OrderStatus, 'success' | 'warning' | 'danger' | 'neutral'> = {
  PENDING: 'neutral',
  PAID: 'success',
  PROCESSING: 'warning',
  SHIPPED: 'warning',
  DELIVERED: 'success',
  RETURNED: 'danger',
  REFUNDED: 'danger',
  CANCELLED: 'neutral',
};

export default async function SellerOrdersPage() {
  const session = await getSellerSession();
  if (session === null) {
    redirect(SELLER_LOGIN_PATH as Route);
  }

  const repository = getRepository();
  if (repository === null) {
    return (
      <Banner tone="danger" title="اتصال به پایگاه داده تنظیم نشده است">
        تا زمانی که متغیر محیطی <span className="cp-code">DATABASE_URL</span> تنظیم نشود،
        فهرست سفارش‌ها خوانده نمی‌شود.
      </Banner>
    );
  }

  const listed = await listSellerOrders(repository, session.sellerId);

  return (
    <div className="flex w-full flex-col gap-4">
      <PageHeader
        title="سفارش‌ها"
        description="سفارش‌های دارای قلم شما. در هر سفارش فقط اقلام خود شما نمایش داده می‌شود و وضعیت کلی سفارش را مالک تغییر می‌دهد."
      />

      {!listed.ok ? (
        <Banner tone="danger" title="خواندن سفارش‌ها ممکن نشد">
          {listed.message}
        </Banner>
      ) : listed.rows.length === 0 ? (
        <Card>
          <p className="text-cp-label font-semibold text-ink">هنوز سفارشی ندارید</p>
          <p className="mt-1 text-cp-caption leading-5 text-ink-muted">
            سفارش‌هایی که قلمی از محصولات شما داشته باشند اینجا نمایش داده می‌شوند.
          </p>
        </Card>
      ) : (
        <ul className="flex flex-col gap-3" data-seller-orders>
          {listed.rows.map((row) => (
            <li key={row.id} data-seller-order-id={row.id}>
              <Card className="p-3 sm:p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="min-w-0 break-words text-cp-label font-semibold text-ink">
                    سفارش{' '}
                    <span className="cp-code" dir="ltr">
                      {orderReference(row.id)}
                    </span>
                  </h2>
                  <Badge tone={STATUS_TONES[row.status]}>
                    {ORDER_STATUS_LABELS[row.status]}{' '}
                    <span className="cp-code">{row.status}</span>
                  </Badge>
                </div>
                <p className="mt-1 text-cp-caption leading-5 text-ink-muted">
                  {formatDateTimeFa(row.createdAt)} · {formatCountFa(row.itemCount)} قلم از شما
                </p>
                <p className="mt-1 break-words text-cp-caption text-ink-muted">
                  {row.customerName}
                </p>
                <Link
                  href={`/seller/orders/${row.id}` as Route}
                  className={`${buttonClass.secondary} mt-3 min-h-12 seller-target w-full`}
                >
                  مشاهدهٔ سفارش
                </Link>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
