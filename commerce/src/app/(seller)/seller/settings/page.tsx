import type { Metadata, Route } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';

import { Banner, Badge, Card, PageHeader, buttonClass } from '@/components/ui/primitives';
import { sellerLogoutAction } from '@/server/actions/seller-auth';
import { SELLER_LOGIN_PATH } from '@/server/auth/seller-auth';
import { getSellerSession } from '@/server/auth/seller-request';
import { getRepository } from '@/server/db-context';
import { readSellerProfile } from '@/server/services/sellers';

/**
 * D-205 Phase 1 — `/seller/settings`: the seller's own account/profile
 * settings and sign-out.
 *
 * Read-only account facts (shop name, shop slug, login mobile, account
 * status) plus the link to the profile editor (`/seller/onboarding`) and the
 * sign-out form. All read from the VERIFIED seller session's own row; no
 * seller id comes from the URL. Sign-out clears only the seller cookie.
 */

export const metadata: Metadata = { title: 'تنظیمات' };
export const dynamic = 'force-dynamic';

const STATUS_LABELS: Record<string, string> = {
  ACTIVE: 'فعال',
  PENDING: 'در انتظار تأیید',
  SUSPENDED: 'معلق',
};

export default async function SellerSettingsPage() {
  const session = await getSellerSession();
  if (session === null) {
    redirect(SELLER_LOGIN_PATH as Route);
  }

  const repository = getRepository();
  const profile =
    repository === null
      ? null
      : await readSellerProfile(repository, session.sellerId).catch(() => null);

  return (
    <div className="flex w-full flex-col gap-4">
      <PageHeader
        title="تنظیمات"
        description="اطلاعات حساب فروشندگی و تنظیمات فروشگاه شما"
      />

      {profile === null ? (
        <Banner tone="danger" title="خواندن پروفایل ممکن نشد">
          اطلاعات فروشگاه شما خوانده نشد؛ دوباره تلاش کنید.
        </Banner>
      ) : (
        <Card>
          <dl className="flex flex-col gap-3">
            <div className="flex flex-col gap-1">
              <dt className="text-cp-caption text-ink-muted">نام فروشگاه</dt>
              <dd className="text-cp-label font-semibold text-ink">{profile.shopName}</dd>
            </div>
            <div className="flex flex-col gap-1">
              <dt className="text-cp-caption text-ink-muted">نشانی یکتای فروشگاه</dt>
              <dd className="text-cp-label text-ink">
                <span className="cp-code" dir="ltr">
                  {profile.slug}
                </span>
              </dd>
            </div>
            <div className="flex flex-col gap-1">
              <dt className="text-cp-caption text-ink-muted">شمارهٔ موبایل ورود</dt>
              <dd className="text-cp-label tabular-nums text-ink">
                <span dir="ltr">{profile.phone}</span>
              </dd>
            </div>
            <div className="flex min-h-12 seller-target items-center justify-between gap-2 border-t border-edge pt-3">
              <dt className="text-cp-label text-ink-muted">وضعیت حساب</dt>
              <dd>
                <Badge tone={profile.status === 'ACTIVE' ? 'success' : 'warning'}>
                  {STATUS_LABELS[profile.status] ?? profile.status}
                </Badge>
              </dd>
            </div>
          </dl>
          <Link
            href={'/seller/onboarding' as Route}
            className={`${buttonClass.secondary} mt-4 min-h-12 seller-target w-full`}
          >
            ویرایش پروفایل فروشگاه
          </Link>
        </Card>
      )}

      <Card>
        <p className="text-cp-label font-semibold text-ink">خروج از حساب</p>
        <p className="mt-1 text-cp-caption leading-6 text-ink-muted">
          با خروج، نشست فروشنده در این مرورگر پاک می‌شود.
        </p>
        <form action={sellerLogoutAction} className="mt-3">
          <button
            type="submit"
            className={`${buttonClass.secondary} min-h-12 seller-target w-full`}
          >
            خروج از حساب
          </button>
        </form>
      </Card>
    </div>
  );
}
