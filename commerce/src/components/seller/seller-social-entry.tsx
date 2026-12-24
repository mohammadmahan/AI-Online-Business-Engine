import Link from 'next/link';
import type { Route } from 'next';
import { Send } from 'lucide-react';

import { Card, buttonClass } from '@/components/ui/primitives';
import type { ProductStatus, SellerStatus } from '@/db/schema';
import {
  SELLER_SOCIAL_PAGE_TITLE,
  sellerProductSocialEntryVisible,
} from '@/lib/seller-social-ui';

/**
 * D-205 Phase 4 (Step 3) — the two entry points to `/seller/social` (OD-P4-5).
 *
 *  - the seller dashboard always shows the card (the dashboard itself is
 *    behind the ACTIVE seller session guard);
 *  - the seller product detail shows its card ONLY for the seller's own
 *    PUBLISHED product with at least one image, via the Step 2 pure rule —
 *    store-owned, draft, archived, rejected, image-less and suspended-seller
 *    cases expose no link.
 *
 * Both links are full-width 48px targets (`min-h-12 seller-target`) and are
 * simply links: nothing is submitted or published from here.
 */

function SocialEntryLink() {
  return (
    <Link
      href={'/seller/social' as Route}
      className={`${buttonClass.secondary} mt-3 min-h-12 seller-target w-full`}
      data-seller-social-entry
    >
      {SELLER_SOCIAL_PAGE_TITLE}
    </Link>
  );
}

export function SellerDashboardSocialEntry() {
  return (
    <Card>
      <div className="flex items-center gap-2 text-cp-label font-medium text-ink-muted">
        <Send aria-hidden="true" size={18} strokeWidth={1.6} />
        <h2 className="text-cp-label font-semibold text-ink">{SELLER_SOCIAL_PAGE_TITLE}</h2>
      </div>
      <p className="mt-1 text-cp-caption leading-5 text-ink-muted">
        درخواست انتشار محصولات منتشرشدهٔ خود را برای کانال تلگرام ثبت کنید و وضعیت آن را
        پیگیری کنید.
      </p>
      <SocialEntryLink />
    </Card>
  );
}

export function SellerProductSocialEntry({
  sellerStatus = 'ACTIVE',
  sellerId,
  productSellerId,
  productStatus,
  imageCount,
}: {
  /** `getSellerSession` already verified ACTIVE; tests may pass another value. */
  sellerStatus?: SellerStatus | null;
  sellerId: string;
  productSellerId: string | null;
  productStatus: ProductStatus;
  imageCount: number;
}) {
  const visible = sellerProductSocialEntryVisible({
    sellerStatus,
    sellerId,
    productSellerId,
    productStatus,
    imageCount,
  });
  if (!visible) {
    return null;
  }
  return (
    <Card className="p-3 sm:p-4">
      <p className="text-cp-label font-semibold text-ink">{SELLER_SOCIAL_PAGE_TITLE}</p>
      <p className="mt-1 text-cp-caption leading-5 text-ink-muted">
        برای این محصول می‌توانید درخواست انتشار در کانال تلگرام فروشگاه را ثبت کنید.
      </p>
      <SocialEntryLink />
    </Card>
  );
}
