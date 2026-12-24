import type { Metadata, Route } from 'next';
import { redirect } from 'next/navigation';

import { SellerSocialView } from '@/components/seller/seller-social-sections';
import { Banner } from '@/components/ui/primitives';
import { selectEligibleSellerSocialProducts } from '@/lib/seller-social-ui';
import { SELLER_LOGIN_PATH } from '@/server/auth/seller-auth';
import { getSellerSession } from '@/server/auth/seller-request';
import { getRepository } from '@/server/db-context';
import { listSellerProducts } from '@/server/services/seller-products';
import { listSellerSocialRequests } from '@/server/services/social-requests';

/**
 * D-205 Phase 4 (Step 3) — `/seller/social`: request a Telegram post for ONE
 * of the seller's own PUBLISHED products, and read back the request list.
 *
 * Guarded exactly like the other seller pages: `getSellerSession` verifies the
 * signed seller cookie (never the admin cookie) against the live ACTIVE
 * seller row, and an absent session redirects to the login screen. Every read
 * is scoped to the session's seller id — `listSellerProducts` and
 * `listSellerSocialRequests` both carry `seller_id` in SQL, so another
 * seller's products and requests never appear.
 *
 * The seller's only write is the Step 2 server action behind one submit
 * button per eligible product. There is no channel picker (Telegram only), no
 * publish/schedule/dispatch control and no withdrawal/cancel control (OD-P4-4).
 */

export const metadata: Metadata = { title: 'انتشار در تلگرام' };
export const dynamic = 'force-dynamic';

export default async function SellerSocialPage() {
  const session = await getSellerSession();
  if (session === null) {
    redirect(SELLER_LOGIN_PATH as Route);
  }

  const repository = getRepository();
  if (repository === null) {
    return (
      <Banner tone="danger" title="اتصال به پایگاه داده تنظیم نشده است">
        تا زمانی که متغیر محیطی <span className="cp-code">DATABASE_URL</span> تنظیم نشود،
        درخواست‌های انتشار خوانده نمی‌شوند.
      </Banner>
    );
  }

  const [products, requests] = await Promise.all([
    listSellerProducts(repository, session.sellerId),
    listSellerSocialRequests(repository, session.sellerId),
  ]);
  const requestRows = requests.ok ? requests.rows : [];
  const eligibleProducts = products.ok
    ? selectEligibleSellerSocialProducts(products.rows, requestRows)
    : [];

  return (
    <SellerSocialView
      products={eligibleProducts}
      productLoadError={products.ok ? null : products.message}
      requests={requestRows}
      requestLoadError={requests.ok ? null : requests.message}
    />
  );
}
