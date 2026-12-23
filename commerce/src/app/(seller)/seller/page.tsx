import type { Metadata, Route } from 'next';
import { redirect } from 'next/navigation';

import { Badge, Card, PageHeader, buttonClass } from '@/components/ui/primitives';
import { sellerLogoutAction } from '@/server/actions/seller-auth';
import { SELLER_LOGIN_PATH } from '@/server/auth/seller-auth';
import { getSellerSession } from '@/server/auth/seller-request';

/**
 * D-205 Phase 0 — the seller panel's minimal signed-in landing page.
 *
 * Phase 0 is identity and isolation only: this is NOT the dashboard. It proves
 * the seller reached an ACTIVE `SELLER` screen with only their own shop name
 * and a working sign-out; the dashboard numbers, products, orders, social,
 * finance and bottom navigation arrive in Phases 1–6.
 */

export const metadata: Metadata = { title: 'خانه' };
export const dynamic = 'force-dynamic';

export default async function SellerHomePage() {
  const session = await getSellerSession();
  if (session === null) {
    redirect(SELLER_LOGIN_PATH as Route);
  }

  return (
    <div className="flex w-full flex-col gap-4">
      <PageHeader title={session.shopName} description="حساب فروشندهٔ شما فعال است." />
      <Card>
        <div className="flex flex-col gap-4">
          <div className="flex min-h-12 items-center justify-between gap-2">
            <span className="text-cp-label text-ink-muted">وضعیت حساب</span>
            <Badge tone="success">فعال</Badge>
          </div>
          <p className="text-cp-caption leading-6 text-ink-muted">
            داشبورد، محصولات، سفارش‌ها، درخواست انتشار و مالی در فازهای بعدی اضافه
            می‌شوند.
          </p>
          <form action={sellerLogoutAction}>
            <button
              type="submit"
              className={`${buttonClass.secondary} min-h-12 w-full`}
            >
              خروج از حساب
            </button>
          </form>
        </div>
      </Card>
    </div>
  );
}
