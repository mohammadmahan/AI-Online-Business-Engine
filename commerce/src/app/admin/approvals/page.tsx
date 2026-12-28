import { ClipboardCheck } from 'lucide-react';
import type { Metadata } from 'next';

import { ConnectionMissing } from '@/components/admin/connection-notice';
import { PayoutApprovalQueue } from '@/components/admin/payout-approval-queue';
import { SellerApprovalQueue } from '@/components/admin/seller-approval-queue';
import { Badge, Banner, Card, EmptyState, PageHeader } from '@/components/ui/primitives';
import { formatCountFa } from '@/lib/format';
import { getRepository } from '@/server/db-context';
import { loadAdminApprovalQueue } from '@/server/services/admin-approval-queue';

/**
 * D-205 Phase 2 + B-02 — `/admin/approvals`: the owner's pending-request queue.
 *
 * ADMIN ONLY. The proxy and the admin layout guard `/admin/**` with the admin
 * session (`commerce_admin_session`); a seller session never reaches here
 * (different cookie and secret, 3-part admin token vs 4-part seller token).
 *
 * The queue lists every PENDING `product_approvals` request with its context —
 * seller/shop, product title, photo/description preview, before/after price
 * and stock for changes, and the submission time — AND every REQUESTED payout
 * request (masked IBAN only; the action view lives on `/admin/finance`).
 * Counts show each request type honestly; an empty queue or a zero payout
 * count keeps its own empty state.
 *
 * Product approvals: approving applies the change exactly once; rejecting
 * leaves live data unchanged and records the owner's reason; both actions
 * re-check that the request is still pending and that its product belongs to a
 * seller.
 */

export const metadata: Metadata = { title: 'صف تأیید فروشندگان' };
export const dynamic = 'force-dynamic';

export default async function AdminApprovalsPage() {
  const repository = getRepository();
  if (repository === null) {
    return (
      <>
        <PageHeader
          eyebrow="فروشندگان"
          title="صف تأیید فروشندگان"
          description="درخواست‌های محصول فروشندگان: ثبت محصول تازه، تغییر قیمت، تغییر موجودی و حذف."
          icon={<ClipboardCheck aria-hidden="true" size={20} strokeWidth={1.7} />}
        />
        <ConnectionMissing what="صف تأیید فروشندگان" />
      </>
    );
  }

  const queue = await loadAdminApprovalQueue(repository);
  const isEmpty =
    queue.productApprovals.length === 0 &&
    queue.payoutRequests.length === 0 &&
    !queue.productsFailed &&
    !queue.payoutsFailed;

  return (
    <>
      <PageHeader
        eyebrow="فروشندگان"
        title="صف تأیید فروشندگان"
        description="درخواست‌های محصول فروشندگان (ثبت محصول تازه، تغییر قیمت، تغییر موجودی و حذف) و درخواست‌های پرداخت در انتظار بررسی. تأیید محصول، تغییر را یک بار اعمال می‌کند؛ رد کردن، دادهٔ زنده را دست‌نخورده می‌گذارد؛ درخواست پرداخت در بخش «مالی فروشندگان» تکمیل یا رد می‌شود."
        icon={<ClipboardCheck aria-hidden="true" size={20} strokeWidth={1.7} />}
      />

      {queue.productsFailed ? (
        <div className="mb-4">
          <Banner tone="danger" title="خواندن صف ممکن نشد">
            درخواست‌های محصول خوانده نشدند؛ دوباره تلاش کنید.
          </Banner>
        </div>
      ) : null}
      {queue.payoutsFailed ? (
        <div className="mb-4">
          <Banner tone="danger" title="خواندن درخواست‌های پرداخت ممکن نشد">
            درخواست‌های پرداخت خوانده نشدند؛ دوباره تلاش کنید.
          </Banner>
        </div>
      ) : null}

      <div className="mb-cp-lg flex flex-wrap items-center gap-2" data-approval-counts>
        <span data-approval-count="total">
          <Badge tone="neutral">مجموع در صف: {formatCountFa(queue.counts.total)}</Badge>
        </span>
        <span data-approval-count="products">
          <Badge tone="primary">درخواست محصول: {formatCountFa(queue.counts.products)}</Badge>
        </span>
        <span data-approval-count="payouts">
          <Badge tone="warning">درخواست پرداخت: {formatCountFa(queue.counts.payouts)}</Badge>
        </span>
      </div>

      {isEmpty ? (
        <Card>
          <EmptyState
            icon={<ClipboardCheck aria-hidden="true" size={20} strokeWidth={1.7} />}
            title="درخواستی در صف نیست"
            description="درخواست‌های تازهٔ محصول فروشندگان (ثبت محصول، تغییر قیمت، تغییر موجودی یا حذف) و درخواست‌های پرداخت در انتظار بررسی اینجا نمایش داده می‌شوند."
          />
        </Card>
      ) : (
        <div className="flex flex-col gap-6">
          <section
            aria-labelledby="product-approvals-heading"
            className="flex flex-col gap-3"
            data-approvals-products
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 id="product-approvals-heading" className="text-panel-section font-bold text-ink">
                درخواست‌های محصول فروشندگان
              </h2>
              <Badge tone="neutral">
                {queue.productsFailed
                  ? '—'
                  : `${formatCountFa(queue.counts.products)} درخواست`}
              </Badge>
            </div>
            {queue.productsFailed ? null : queue.productApprovals.length > 0 ? (
              <SellerApprovalQueue items={queue.productApprovals} />
            ) : (
              <Card>
                <EmptyState
                  icon={<ClipboardCheck aria-hidden="true" size={20} strokeWidth={1.7} />}
                  title="درخواست محصولی در صف نیست"
                  description="درخواست‌های تازهٔ محصول فروشندگان (ثبت محصول، تغییر قیمت، تغییر موجودی یا حذف) اینجا نمایش داده می‌شوند."
                />
              </Card>
            )}
          </section>

          <section
            aria-labelledby="payout-approvals-heading"
            className="flex flex-col gap-3"
            data-approvals-payouts
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 id="payout-approvals-heading" className="text-panel-section font-bold text-ink">
                درخواست‌های پرداخت فروشندگان
              </h2>
              <Badge tone="neutral">
                {queue.payoutsFailed ? '—' : `${formatCountFa(queue.counts.payouts)} درخواست`}
              </Badge>
            </div>
            {queue.payoutsFailed ? null : <PayoutApprovalQueue rows={queue.payoutRequests} />}
          </section>
        </div>
      )}
    </>
  );
}
