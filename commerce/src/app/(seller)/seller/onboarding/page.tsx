import type { Metadata, Route } from 'next';
import { redirect } from 'next/navigation';

import { SellerProfileForm } from '@/components/seller/seller-profile-form';
import { Banner, Card, PageHeader } from '@/components/ui/primitives';
import { SELLER_LOGIN_PATH } from '@/server/auth/seller-auth';
import { getSellerSession } from '@/server/auth/seller-request';
import { getRepository } from '@/server/db-context';
import { mediaUploadAllowed } from '@/server/media';
import { readSellerProfile } from '@/server/services/sellers';

/**
 * D-205 Phase 1 — `/seller/onboarding`: the seller completes/updates ONLY
 * their own shop profile (shop name, address, description, image).
 *
 * The seller id is taken from the VERIFIED session; the page never accepts a
 * seller id from the URL. `slug`, `phone`, `status` and `commission` are shown
 * as read-only context and are not editable here.
 *
 * The image uses the existing local media pipeline through the seller-guarded
 * `/api/seller/media` route; when that pipeline is not enabled on this install
 * the form says so and the profile still saves without an image (the image is
 * optional).
 */

export const metadata: Metadata = { title: 'پروفایل فروشگاه' };
export const dynamic = 'force-dynamic';

export default async function SellerOnboardingPage() {
  const session = await getSellerSession();
  if (session === null) {
    redirect(SELLER_LOGIN_PATH as Route);
  }

  const repository = getRepository();
  if (repository === null) {
    return (
      <Banner tone="danger" title="اتصال به پایگاه داده تنظیم نشده است">
        تا زمانی که متغیر محیطی <span className="cp-code">DATABASE_URL</span> تنظیم نشود،
        پروفایل فروشگاه خوانده یا ذخیره نمی‌شود.
      </Banner>
    );
  }

  const profile = await readSellerProfile(repository, session.sellerId).catch(() => null);
  if (profile === null) {
    return (
      <Banner tone="danger" title="فروشگاه شما پیدا نشد">
        رکورد فروشگاه برای حساب شما پیدا نشد؛ دوباره وارد شوید.
      </Banner>
    );
  }

  const uploadAllowed = mediaUploadAllowed();

  return (
    <div className="flex w-full flex-col gap-4">
      <PageHeader
        title="پروفایل فروشگاه"
        description="نام فروشگاه، نشانی، توضیحات و تصویر فروشگاه خود را کامل کنید."
      />
      <Card>
        <SellerProfileForm
          initial={{
            shopName: profile.shopName,
            address: profile.address ?? '',
            description: profile.description ?? '',
            imagePath: profile.imagePath,
            imageUrl: profile.imageUrl,
          }}
          uploadAllowed={uploadAllowed}
        />
      </Card>
    </div>
  );
}
