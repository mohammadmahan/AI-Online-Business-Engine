import type { Metadata, Route } from 'next';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';

import { SellerOrderItemStatusControl } from '@/components/seller/seller-order-item-status-control';
import { Banner, Badge, Card, PageHeader, buttonClass } from '@/components/ui/primitives';
import type { OrderStatus } from '@/db/schema';
import {
  formatCountFa,
  formatDateTimeFa,
  formatMachineCode,
  formatToman,
} from '@/lib/format';
import { orderReference } from '@/lib/notification-rules';
import { ORDER_STATUS_LABELS } from '@/lib/order-rules';
import type { SellerOrderItemStatus } from '@/lib/seller-orders';
import { SELLER_LOGIN_PATH } from '@/server/auth/seller-auth';
import { getSellerSession } from '@/server/auth/seller-request';
import { getRepository } from '@/server/db-context';
import { readSellerOrderDetail } from '@/server/services/seller-orders';

/**
 * D-205 Phase 3 — `/seller/orders/[id]`: ONE of the seller's orders, with ONLY
 * their own items.
 *
 * The detail read carries `seller_id = the verified session's seller` in SQL,
 * so another seller's order, a store-owned order and an unknown (or non-uuid)
 * id all 404 — a guessed URL reveals nothing. The shared order facts (status,
 * customer, shipping address, postal code, tracking code) are READ-ONLY: the
 * seller's only write here is one own line's seller-facing status (the
 * control reads its allowed moves from `@/lib/seller-orders`, the server
 * re-checks them and scopes the UPDATE by `seller_id`).
 *
 * What is deliberately NOT here (D-205 Phase 3 amendment): no tracking-code
 * edit (the tracking code is shared at order level and editing is deferred —
 * OD-P3-2), no order-level status change, no payment or stock write, and no
 * SMS. The Persian labels for the three item states are OD-P3-1 (still
 * open), so the badge shows the approved canonical code — no label is
 * invented.
 */

export const metadata: Metadata = { title: 'سفارش' };
export const dynamic = 'force-dynamic';

const ORDER_STATUS_TONES: Record<OrderStatus, 'success' | 'warning' | 'danger' | 'neutral'> = {
  PENDING: 'neutral',
  PAID: 'success',
  PROCESSING: 'warning',
  SHIPPED: 'warning',
  DELIVERED: 'success',
  RETURNED: 'danger',
  REFUNDED: 'danger',
  CANCELLED: 'neutral',
};

const ITEM_STATUS_TONES: Record<SellerOrderItemStatus, 'neutral' | 'warning' | 'success'> = {
  NEW: 'neutral',
  PREPARING: 'warning',
  SHIPPED: 'success',
};

export default async function SellerOrderDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await getSellerSession();
  if (session === null) {
    redirect(SELLER_LOGIN_PATH as Route);
  }

  const repository = getRepository();
  if (repository === null) {
    return (
      <Banner tone="danger" title="اتصال به پایگاه داده تنظیم نشده است">
        تا زمانی که متغیر محیطی <span className="cp-code">DATABASE_URL</span> تنظیم نشود،
        سفارش خوانده نمی‌شود.
      </Banner>
    );
  }

  const { id } = await params;
  const read = await readSellerOrderDetail(repository, session.sellerId, id);
  if (!read.ok) {
    return (
      <div className="flex w-full flex-col gap-4">
        <PageHeader title="سفارش" />
        <Banner tone="danger" title="خواندن سفارش ممکن نشد">
          {read.message}
        </Banner>
      </div>
    );
  }
  const order = read.order;
  if (order === null) {
    notFound();
  }

  const ownTotal = order.items.reduce(
    (total, item) => total + item.unitPrice * item.quantity,
    0,
  );

  return (
    <div className="flex w-full flex-col gap-4">
      <PageHeader
        title={`سفارش ${orderReference(order.id)}`}
        description="فقط اقلام خود شما نمایش داده شده است. تغییر وضعیت هر قلم فقط همان قلم را تغییر می‌دهد و وضعیت کلی سفارش را عوض نمی‌کند."
        action={
          <Link
            href={'/seller/orders' as Route}
            className={`${buttonClass.neutral} min-h-12 seller-target`}
          >
            بازگشت به سفارش‌ها
          </Link>
        }
      />

      <Card>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-cp-label font-semibold text-ink">وضعیت سفارش</h2>
          <Badge tone={ORDER_STATUS_TONES[order.status]}>
            {ORDER_STATUS_LABELS[order.status]}{' '}
            <span className="cp-code">{order.status}</span>
          </Badge>
        </div>
        <dl className="mt-3 flex flex-col gap-2 text-cp-label">
          <div className="flex justify-between gap-3">
            <dt className="text-ink-muted">تاریخ ثبت</dt>
            <dd className="text-ink">{formatDateTimeFa(order.createdAt)}</dd>
          </div>
          <div className="flex justify-between gap-3">
            <dt className="text-ink-muted">خریدار</dt>
            <dd className="break-words text-ink">{order.customerName}</dd>
          </div>
          <div className="flex justify-between gap-3">
            <dt className="text-ink-muted">موبایل خریدار</dt>
            <dd className="cp-code text-ink" dir="ltr">
              {order.customerPhone}
            </dd>
          </div>
          <div className="flex justify-between gap-3">
            <dt className="text-ink-muted">نشانی ارسال</dt>
            <dd className="break-words text-ink">{order.shippingAddress}</dd>
          </div>
          <div className="flex justify-between gap-3">
            <dt className="text-ink-muted">کد پستی</dt>
            <dd className="cp-code text-ink" dir="ltr">
              {order.postalCode}
            </dd>
          </div>
          <div className="flex justify-between gap-3">
            <dt className="text-ink-muted">کد رهگیری</dt>
            <dd className="cp-code text-ink" dir="ltr">
              {formatMachineCode(order.trackingCode)}
            </dd>
          </div>
        </dl>
        <p className="mt-3 text-cp-caption leading-5 text-ink-muted">
          کد رهگیری این سفارش میان فروشندگان مشترک است و در این فاز فقط خواندنی نمایش
          داده می‌شود.
        </p>
      </Card>

      <section className="flex flex-col gap-3" aria-label="اقلام شما">
        {order.items.map((item) => (
          <Card key={item.id} className="p-3 sm:p-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <h2 className="min-w-0 break-words text-cp-label font-semibold text-ink">
                {item.productTitle}
              </h2>
              <Badge tone={ITEM_STATUS_TONES[item.sellerStatus]}>
                <span className="cp-code" dir="ltr">
                  {item.sellerStatus}
                </span>
              </Badge>
            </div>
            <dl className="mt-2 flex flex-col gap-1.5 text-cp-label">
              <div className="flex justify-between gap-3">
                <dt className="text-ink-muted">کد کالا</dt>
                <dd className="cp-code text-ink" dir="ltr">
                  {item.sku}
                </dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-ink-muted">سایز / رنگ</dt>
                <dd className="text-ink">
                  <span className="cp-code">{item.size}</span> / {item.colorName}
                </dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-ink-muted">تعداد</dt>
                <dd className="tabular-nums text-ink">{formatCountFa(item.quantity)}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-ink-muted">قیمت واحد</dt>
                <dd className="tabular-nums text-ink">{formatToman(item.unitPrice)}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-ink-muted">جمع</dt>
                <dd className="font-medium tabular-nums text-ink">
                  {formatToman(item.unitPrice * item.quantity)}
                </dd>
              </div>
            </dl>
            <SellerOrderItemStatusControl
              orderId={order.id}
              itemId={item.id}
              status={item.sellerStatus}
            />
          </Card>
        ))}
      </section>

      <Card className="p-3 sm:p-4">
        <div className="flex items-center justify-between gap-3 text-cp-label">
          <span className="font-semibold text-ink">جمع اقلام</span>
          <span className="font-bold tabular-nums text-ink">{formatToman(ownTotal)}</span>
        </div>
      </Card>
    </div>
  );
}
