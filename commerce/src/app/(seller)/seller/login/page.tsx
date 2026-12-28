import type { Metadata, Route } from 'next';
import { redirect } from 'next/navigation';

import { SellerLoginForm } from '@/components/seller/seller-login-form';
import { Banner, Card, PageHeader } from '@/components/ui/primitives';
import {
  SELLER_HOME_PATH,
  readSellerAuthState,
  readSellerDevLoginState,
  sellerAuthProblemMessage,
} from '@/server/auth/seller-auth';
import { getSellerSession } from '@/server/auth/seller-request';
import { isDatabaseConfigured } from '@/server/db-context';

/**
 * D-205 Phase 0 — the seller panel's only public screen.
 *
 * It renders the form ONLY when the guard is configured AND the database
 * connection is configured; otherwise it states the problem and renders
 * nothing that could accept a credential (fail-closed, D-171 §2.2). An
 * already-signed-in ACTIVE seller is sent straight on, so the login screen is
 * never a second, confusing place to be. `reason=inactive` (set by the proxy
 * when a signed cookie no longer belongs to an ACTIVE seller) is explained.
 */

export const metadata: Metadata = { title: 'ورود فروشنده' };
export const dynamic = 'force-dynamic';

export default async function SellerLoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; reason?: string }>;
}) {
  const session = await getSellerSession();
  if (session !== null) {
    redirect(SELLER_HOME_PATH as Route);
  }

  const state = readSellerAuthState();
  const devLogin = readSellerDevLoginState();
  const { next, reason } = await searchParams;
  const connected = isDatabaseConfigured();

  return (
    <div className="mx-auto flex w-full max-w-md flex-col gap-4">
      <PageHeader
        title="ورود به پنل فروشنده"
        description="با شمارهٔ موبایل و گذرواژهٔ حساب فروشندگی خود وارد شوید."
      />

      {reason === 'inactive' ? (
        <Banner tone="warning" title="نشست معتبر نیست">
          حساب فروشنده فعال نیست یا از دسترسی خارج شده است؛ دوباره وارد شوید.
        </Banner>
      ) : null}

      {state.configured && connected ? (
        <Card>
          <SellerLoginForm next={next} devLogin={devLogin.available} />
        </Card>
      ) : null}

      {!state.configured ? (
        <Banner tone="danger" title="ورود تنظیم نشده است">
          {sellerAuthProblemMessage(state.problem)}
          <span className="mt-2 block text-cp-caption">
            در فایل <span className="cp-code">commerce/.env</span> متغیر{' '}
            <span className="cp-code">SELLER_SESSION_SECRET</span> را تنظیم کنید (دست‌کم ۳۲
            نویسه؛ نمونه در <span className="cp-code">.env.example</span>).
          </span>
        </Banner>
      ) : null}

      {state.configured && !connected ? (
        <Banner tone="danger" title="اتصال به پایگاه داده تنظیم نشده است">
          تا زمانی که متغیر محیطی <span className="cp-code">DATABASE_URL</span> تنظیم نشود،
          ورود فروشنده ممکن نیست.
        </Banner>
      ) : null}
    </div>
  );
}
