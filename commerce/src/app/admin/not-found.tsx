import { ArrowRight, Compass } from 'lucide-react';
import Link from 'next/link';

import { EmptyState, PageHeader, buttonClass } from '@/components/ui/primitives';

/**
 * Admin-specific 404 (UI only). The storefront's not-found screen linked a
 * merchant back to the shop; this one offers the panel's own destinations.
 */
export default function AdminNotFound() {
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
        description="از فهرست محصولات یا نمای کلی ادامه دهید."
        action={
          <div className="flex flex-wrap items-center justify-center gap-2">
            <Link className={buttonClass.primary} href="/admin">
              نمای کلی
            </Link>
            <Link className={buttonClass.neutral} href="/admin/products">
              فهرست محصولات
              <ArrowRight aria-hidden="true" size={16} strokeWidth={1.7} />
            </Link>
          </div>
        }
      />
    </>
  );
}
