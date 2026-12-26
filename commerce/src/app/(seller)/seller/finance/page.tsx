import type { Metadata, Route } from 'next';
import { redirect } from 'next/navigation';

import { SellerFinanceView } from '@/components/seller/seller-finance-view';
import { Banner, PageHeader } from '@/components/ui/primitives';
import { SELLER_LOGIN_PATH } from '@/server/auth/seller-auth';
import { getSellerSession } from '@/server/auth/seller-request';
import { getRepository } from '@/server/db-context';
import type { SellerPayoutRequestRecord } from '@/server/repository';
import { listSellerOwnPayoutRequests } from '@/server/services/seller-payout-requests';
import { listSellerOwnSettlements } from '@/server/services/seller-settlements';

/**
 * D-205 Phase 5 Step 3 + Phase 6 Step 1 — `/seller/finance`: the seller's OWN
 * settlement history and payout requests.
 *
 * Guarded exactly like the other seller pages: `getSellerSession` verifies the
 * signed seller cookie against the live ACTIVE seller row and an absent session
 * redirects to the login screen. Both reads are scoped to the verified
 * session's seller id — the page takes no props and reads no query parameter,
 * so a tampered `?sellerId=…` changes nothing. The payout-request read is only
 * attempted when the seller has settlements, so an empty finance page never
 * touches the Phase 6 table (the main site can show its empty state before
 * migration 0027 is applied).
 *
 * Settlement status itself is still read-only here; the seller's only write is
 * the payout request on an APPROVED settlement (IBAN + optional note). Amounts
 * are integer Toman and the mobile layout stays a single-column card list.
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
  let payoutRequests: SellerPayoutRequestRecord[] = [];
  let payoutRequestsError: string | null = null;
  if (listed.ok && listed.settlements.length > 0) {
    const payouts = await listSellerOwnPayoutRequests(repository, session.sellerId);
    if (payouts.ok) {
      payoutRequests = payouts.requests;
    } else {
      payoutRequestsError = payouts.message;
    }
  }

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
        <SellerFinanceView
          settlements={listed.settlements}
          payoutRequests={payoutRequests}
          payoutRequestsError={payoutRequestsError}
        />
      )}
    </div>
  );
}
