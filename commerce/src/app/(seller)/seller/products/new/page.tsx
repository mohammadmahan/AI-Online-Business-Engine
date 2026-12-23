import type { Metadata, Route } from 'next';
import { redirect } from 'next/navigation';

import { SellerProductForm } from '@/components/seller/seller-product-form';
import { Banner, PageHeader } from '@/components/ui/primitives';
import { GARMENT_COLOR_PRESETS } from '@/lib/color-palette';
import { APPROVED_SIZES } from '@/lib/fashion-registry';
import { SELLER_LOGIN_PATH } from '@/server/auth/seller-auth';
import { getSellerSession } from '@/server/auth/seller-request';
import { getRepository } from '@/server/db-context';
import { mediaUploadAllowed } from '@/server/media';

/**
 * D-205 Phase 2 — `/seller/products/new`: add a product (saved as DRAFT).
 *
 * The colour names and sizes offered are the SAME owner-approved vocabulary
 * the admin matrix uses (`fashion-registry`). The seller id comes from the
 * verified session; slug, SKUs, status and approval fields are server-side.
 * Images upload through the seller-guarded `/api/seller/media` route (the
 * existing local media pipeline).
 */

export const metadata: Metadata = { title: 'افزودن محصول' };
export const dynamic = 'force-dynamic';

export default async function SellerNewProductPage() {
  const session = await getSellerSession();
  if (session === null) {
    redirect(SELLER_LOGIN_PATH as Route);
  }

  const repository = getRepository();
  if (repository === null) {
    return (
      <Banner tone="danger" title="اتصال به پایگاه داده تنظیم نشده است">
        تا زمانی که متغیر محیطی <span className="cp-code">DATABASE_URL</span> تنظیم نشود،
        محصول تازه ثبت نمی‌شود.
      </Banner>
    );
  }

  const categories = await repository.listCategories();
  const uploadAllowed = mediaUploadAllowed();

  return (
    <div className="flex w-full flex-col gap-4">
      <PageHeader
        title="افزودن محصول"
        description="مشخصات، تصویرها و رنگ و سایز محصول. محصول به‌صورت پیش‌نویس ذخیره می‌شود و فقط پس از تأیید مالک در فروشگاه عمومی نمایش داده می‌شود."
      />
      <SellerProductForm
        mode="create"
        initial={{
          title: '',
          descriptionRaw: '',
          categoryId: '',
          fabricType: '',
          season: '',
          basePrice: '',
          variants: [{ key: 'row-first', colorName: '', size: '', stock: '0' }],
          images: [],
        }}
        categories={categories.map((category) => ({ id: category.id, name: category.name }))}
        colors={GARMENT_COLOR_PRESETS.map((color) => ({ name: color.name }))}
        sizes={APPROVED_SIZES}
        uploadAllowed={uploadAllowed}
      />
    </div>
  );
}
