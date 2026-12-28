import { ArrowRight, Compass } from 'lucide-react';
import Link from 'next/link';

import { EmptyState, PageHeader, buttonClass } from '@/components/ui/primitives';

/**
 * F-14 — seller-specific 404 inside the seller shell. Same wording and shape as
 * the admin 404, with only seller destinations.
 */
export default function SellerNotFound() {
  return (
    <>
      <PageHeader
        title="این صفحه پیدا نشد"
        description="نشانی وارد‌شده در پنل وجود ندارد یا مورد مورد نظر حذف شده است."
      />
      <EmptyState
        bordered
        icon={<Compass size={20} strokeWidth={1.7} />}
        title="صفحه‌ای با این نشانی نیست"
        description="از فهرست محصولات یا داشبورد ادامه دهید."
        action={
          <div className="flex flex-wrap items-center justify-center gap-2">
            <Link className={buttonClass.primary} href="/seller">
              داشبورد
            </Link>
            <Link className={buttonClass.neutral} href="/seller/products">
              فهرست محصولات
              <ArrowRight aria-hidden="true" size={16} strokeWidth={1.7} />
            </Link>
          </div>
        }
      />
    </>
  );
}
