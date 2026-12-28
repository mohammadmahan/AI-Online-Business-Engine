import { ClipboardList, PackageX, TrendingUp } from 'lucide-react';
import type { Metadata, Route } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';

import { Banner, Card, PageHeader, buttonClass } from '@/components/ui/primitives';
import { SellerDashboardSocialEntry } from '@/components/seller/seller-social-entry';
import { formatCountFa, formatToman } from '@/lib/format';
import { isSellerProfileComplete } from '@/lib/seller-profile';
import { SELLER_LOGIN_PATH } from '@/server/auth/seller-auth';
import { getSellerSession } from '@/server/auth/seller-request';
import { getRepository } from '@/server/db-context';
import { readSellerDashboard, readSellerProfile } from '@/server/services/sellers';

/**
 * D-205 Phase 1 — the seller dashboard (READ-ONLY).
 *
 * Three cards, three stated meanings (`@/lib/seller-dashboard`):
 *  - «فروش امروز» — the seller's own lines' gross value in revenue-bearing
 *    orders created today in Tehran (commission NOT subtracted; that is
 *    Phase 5 finance);
 *  - «سفارش‌های تازه» — distinct orders holding an own line that are still
 *    PENDING or PAID (awaiting fulfilment);
 *  - «محصولات ناموجود» — published own products with no active in-stock
 *    variant.
 *
 * Every number is read for the seller id from the VERIFIED session — never
 * from a query parameter — and the page is read-only: no form, no write, no
 * fabricated data. If the read fails the page says so instead of showing
 * zeros that would read as real measurements.
 */

export const metadata: Metadata = { title: 'داشبورد' };
export const dynamic = 'force-dynamic';

export default async function SellerHomePage() {
  const session = await getSellerSession();
  if (session === null) {
    redirect(SELLER_LOGIN_PATH as Route);
  }

  const repository = getRepository();
  const dashboard =
    repository === null
      ? {
          ok: false as const,
          message: 'اتصال به پایگاهِ دادهٔ مرجع تنظیم نشده است.',
        }
      : await readSellerDashboard(repository, session.sellerId);

  let profileIncomplete = false;
  if (repository !== null) {
    try {
      const profile = await readSellerProfile(repository, session.sellerId);
      profileIncomplete = profile === null || !isSellerProfileComplete(profile);
    } catch {
      // A failed profile read never hides the dashboard; the prompt simply
      // does not show rather than claiming the profile is incomplete.
      profileIncomplete = false;
    }
  }

  return (
    <div className="flex w-full flex-col gap-4">
      <PageHeader
        title="داشبورد"
        eyebrow={session.shopName}
        description="خلاصهٔ امروز فروشگاه شما"
      />

      {!dashboard.ok ? (
        <Banner tone="danger" title="خواندن آمار ممکن نشد">
          {dashboard.message}
        </Banner>
      ) : (
        <section className="flex flex-col gap-3" aria-label="آمار امروز فروشگاه">
          <Card>
            <div className="flex items-center gap-2 text-cp-label font-medium text-ink-muted">
              <TrendingUp aria-hidden="true" size={18} strokeWidth={1.6} />
              <span>فروش امروز</span>
            </div>
            <p
              className="mt-2 break-words text-2xl font-bold leading-tight tabular-nums text-ink"
              data-seller-metric="today-sales"
            >
              {formatToman(dashboard.stats.todaySales)}
            </p>
            <p className="mt-1 text-cp-caption leading-6 text-ink-muted">
              جمع فروش اقلام شما در سفارش‌های پرداخت‌شده، در حال پردازش، ارسال‌شده یا
              تحویل‌شده از ابتدای امروز (به وقت تهران). کمیسیون فروشگاه هنوز کسر نشده
              است.
            </p>
          </Card>

          <Card>
            <div className="flex items-center gap-2 text-cp-label font-medium text-ink-muted">
              <ClipboardList aria-hidden="true" size={18} strokeWidth={1.6} />
              <span>سفارش‌های تازه</span>
            </div>
            <p
              className="mt-2 text-2xl font-bold leading-tight tabular-nums text-ink"
              data-seller-metric="new-orders"
            >
              {formatCountFa(dashboard.stats.newOrders)}
            </p>
            <p className="mt-1 text-cp-caption leading-6 text-ink-muted">
              سفارش‌های دارای قلم شما که هنوز آماده‌سازی نشده‌اند (در انتظار پرداخت یا
              پرداخت‌شده).
            </p>
          </Card>

          <Card>
            <div className="flex items-center gap-2 text-cp-label font-medium text-ink-muted">
              <PackageX aria-hidden="true" size={18} strokeWidth={1.6} />
              <span>محصولات ناموجود</span>
            </div>
            <p
              className="mt-2 text-2xl font-bold leading-tight tabular-nums text-ink"
              data-seller-metric="out-of-stock"
            >
              {formatCountFa(dashboard.stats.outOfStockProducts)}
            </p>
            <p className="mt-1 text-cp-caption leading-6 text-ink-muted">
              محصولات منتشرشدهٔ شما که هیچ گونهٔ فعالِ دارای موجودی ندارند.
            </p>
          </Card>
        </section>
      )}

      {profileIncomplete ? (
        <Card>
          <p className="text-cp-label font-semibold text-ink">پروفایل فروشگاه کامل نشده است</p>
          <p className="mt-1 text-cp-caption leading-6 text-ink-muted">
            نشانی، توضیحات و تصویر فروشگاه خود را در پروفایل تکمیل کنید.
          </p>
          <Link
            href={'/seller/onboarding' as Route}
            className={`${buttonClass.primary} mt-3 min-h-12 seller-target w-full`}
          >
            تکمیل پروفایل فروشگاه
          </Link>
        </Card>
      ) : null}

      <SellerDashboardSocialEntry />
    </div>
  );
}
