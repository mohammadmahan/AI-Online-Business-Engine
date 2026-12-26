import type { Metadata, Route } from 'next';
import { redirect } from 'next/navigation';

import { SellerFinanceView } from '@/components/seller/seller-finance-view';
import { Banner, PageHeader } from '@/components/ui/primitives';
import { SELLER_LOGIN_PATH } from '@/server/auth/seller-auth';
import { getSellerSession } from '@/server/auth/seller-request';
import { getRepository } from '@/server/db-context';
import { listSellerOwnSettlements } from '@/server/services/seller-settlements';

/**
 * D-205 Phase 5 Step 3 — `/seller/finance`: the seller's OWN settlement history
 * (READ-ONLY).
 *
 * Guarded exactly like the other seller pages: `getSellerSession` verifies the
 * signed seller cookie against the live ACTIVE seller row and an absent session
 * redirects to the login screen. The seller id comes ONLY from the verified
 * session — the page takes no props, reads no query parameter and never accepts
 * a seller id from the browser, so a tampered `?sellerId=…` changes nothing.
 * `listSellerOwnSettlements` carries `seller_id = sellerId` in SQL, so another
 * seller's settlements never reach this page.
 *
 * The page is read-only: no form, no action and no money movement. The owner
 * creates, approves, rejects and marks settlements paid in `/admin/finance`;
 * the seller sees the resulting snapshots, Persian status labels, timestamps
 * and any rejection reason. Amounts are integer Toman. The mobile layout is a
 * single-column card list (no horizontally scrolling table).
 */

export const metadata: Metadata = { title: 'مالی' };
export const dynamic = 'force-dynamic';

export default async function SellerFinancePage() {
  const session = await getSellerSession();
  if (session === null) {
    redirect(SELLER_LOGIN_PATH as Route);
  }

  const repository = getRepository();
  if (repository === null) {
    return (
      <div className="flex w-full flex-col gap-4" data-seller-finance>
        <PageHeader
          title="مالی"
          description="تسویه‌های فروش شما و مبلغ قابل پرداخت. همهٔ مبالغ به تومان است."
        />
        <Banner tone="danger" title="اتصال به پایگاه داده تنظیم نشده است">
          تا زمانی که متغیر محیطی <span className="cp-code">DATABASE_URL</span> تنظیم نشود،
          تسویه‌ها خوانده نمی‌شوند.
        </Banner>
      </div>
    );
  }

  const listed = await listSellerOwnSettlements(repository, session.sellerId);

  return (
    <div className="flex w-full flex-col gap-4" data-seller-finance>
      <PageHeader
        title="مالی"
        description="تسویه‌های فروش شما: فروش کل، کمیسیون فروشگاه و مبلغ قابل پرداخت. همهٔ مبالغ به تومان است."
      />
      {!listed.ok ? (
        <Banner tone="danger" title="خواندن تسویه‌ها ممکن نشد">
          {listed.message}
        </Banner>
      ) : (
        <SellerFinanceView settlements={listed.settlements} />
      )}
    </div>
  );
}
