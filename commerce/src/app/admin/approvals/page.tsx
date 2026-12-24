import { ClipboardCheck } from 'lucide-react';
import type { Metadata } from 'next';

import { ConnectionMissing } from '@/components/admin/connection-notice';
import { SellerApprovalQueue } from '@/components/admin/seller-approval-queue';
import { Banner, PageHeader } from '@/components/ui/primitives';
import { getRepository } from '@/server/db-context';
import { listPendingApprovals } from '@/server/services/seller-products';

/**
 * D-205 Phase 2 — `/admin/approvals`: the owner's queue for seller products.
 *
 * ADMIN ONLY. The proxy and the admin layout guard `/admin/**` with the admin
 * session (`commerce_admin_session`); a seller session never reaches here
 * (different cookie and secret, 3-part admin token vs 4-part seller token).
 *
 * The page lists every PENDING `product_approvals` request with its context —
 * seller/shop, product title, photo/description preview, before/after price
 * and stock for changes, and the submission time. Approving applies the change
 * exactly once; rejecting leaves live data unchanged and records the owner's
 * reason; both actions re-check that the request is still pending and that its
 * product belongs to a seller.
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

  let items: Awaited<ReturnType<typeof listPendingApprovals>> = [];
  let failed = false;
  try {
    items = await listPendingApprovals(repository);
  } catch {
    failed = true;
  }

  return (
    <>
      <PageHeader
        eyebrow="فروشندگان"
        title="صف تأیید فروشندگان"
        description="درخواست‌های محصول فروشندگان: ثبت محصول تازه، تغییر قیمت، تغییر موجودی و حذف. تأیید، تغییر را یک بار اعمال می‌کند؛ رد کردن، دادهٔ زنده را دست‌نخورده می‌گذارد."
        icon={<ClipboardCheck aria-hidden="true" size={20} strokeWidth={1.7} />}
      />
      {failed ? (
        <Banner tone="danger" title="خواندن صف ممکن نشد">
          درخواست‌ها خوانده نشدند؛ دوباره تلاش کنید.
        </Banner>
      ) : (
        <SellerApprovalQueue items={items} />
      )}
    </>
  );
}
