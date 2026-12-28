import { Package } from 'lucide-react';
import type { Metadata, Route } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';

import { Banner, Badge, Card, EmptyState, PageHeader, buttonClass } from '@/components/ui/primitives';
import { formatCountFa, formatToman } from '@/lib/format';
import {
  PRODUCT_APPROVAL_ACTION_LABELS,
  SELLER_PRODUCT_STATE_LABELS,
  type SellerProductState,
} from '@/lib/seller-products';
import { SELLER_LOGIN_PATH } from '@/server/auth/seller-auth';
import { getSellerSession } from '@/server/auth/seller-request';
import { getRepository } from '@/server/db-context';
import { listSellerProducts } from '@/server/services/seller-products';

/**
 * D-205 Phase 2 — `/seller/products`: the seller's OWN product list.
 *
 * Every row is scoped to the verified session's seller id in SQL. Each product
 * shows its seller-facing state — DRAFT / PENDING_APPROVAL / ACTIVE / REJECTED
 * — derived from the product row + its approval records; ARCHIVED products
 * (the seller deleted them) are excluded, and a rejected product shows the
 * owner's reason. The mobile layout is a single-column card list (no
 * horizontally scrolling table).
 */

export const metadata: Metadata = { title: 'محصول‌ها' };
export const dynamic = 'force-dynamic';

const STATE_TONES: Record<SellerProductState, 'neutral' | 'warning' | 'success' | 'danger'> = {
  DRAFT: 'neutral',
  PENDING_APPROVAL: 'warning',
  ACTIVE: 'success',
  REJECTED: 'danger',
};

export default async function SellerProductsPage() {
  const session = await getSellerSession();
  if (session === null) {
    redirect(SELLER_LOGIN_PATH as Route);
  }

  const repository = getRepository();
  if (repository === null) {
    return (
      <Banner tone="danger" title="اتصال به پایگاه داده تنظیم نشده است">
        تا زمانی که متغیر محیطی <span className="cp-code">DATABASE_URL</span> تنظیم نشود،
        فهرست محصولات خوانده نمی‌شود.
      </Banner>
    );
  }

  const listed = await listSellerProducts(repository, session.sellerId);

  return (
    <div className="flex w-full flex-col gap-4">
      <PageHeader
        title="محصول‌ها"
        description="محصولات فروشگاه شما و وضعیت تأیید آن‌ها. محصول تازه پس از تأیید مالک در فروشگاه عمومی نمایش داده می‌شود."
        action={
          <Link
            href={'/seller/products/new' as Route}
            className={`${buttonClass.primary} min-h-12 max-lg:hidden`}
          >
            افزودن محصول تازه
          </Link>
        }
      />

      {!listed.ok ? (
        <Banner tone="danger" title="خواندن محصولات ممکن نشد">
          {listed.message}
        </Banner>
      ) : listed.rows.length === 0 ? (
        <Card>
          <EmptyState
            icon={<Package aria-hidden="true" size={20} strokeWidth={1.7} />}
            title="هنوز محصولی ثبت نکرده‌اید"
            description="نخستین محصول را با تصویر، قیمت و رنگ و سایز اضافه کنید. محصول تا پیش از تأیید مالک در فروشگاه عمومی نمایش داده نمی‌شود."
            action={
              <Link
                href={'/seller/products/new' as Route}
                className={`${buttonClass.primary} min-h-12 seller-target w-full`}
              >
                افزودن محصول تازه
              </Link>
            }
          />
        </Card>
      ) : (
        <ul className="flex flex-col gap-3" data-seller-products>
          {listed.rows.map((row) => (
            <li key={row.id}>
              <Card className="p-3 sm:p-4">
                <div className="flex items-start gap-3">
                  {row.primaryImageUrl === null ? (
                    <span
                      aria-hidden="true"
                      className="flex h-20 w-16 shrink-0 items-center justify-center rounded-cp border border-dashed border-edge-strong bg-surface-muted text-cp-caption text-ink-muted"
                    >
                      بی‌تصویر
                    </span>
                  ) : (
                    // A stored media URL on this origin; plain <img> keeps the
                    // optimizer from needing a remote loader for /media files.
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={row.primaryImageUrl}
                      alt={`تصویر ${row.title}`}
                      className="h-20 w-16 shrink-0 rounded-cp border border-edge object-cover"
                    />
                  )}
                  <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h2 className="min-w-0 break-words text-cp-label font-semibold text-ink">
                        {row.title}
                      </h2>
                      <Badge tone={STATE_TONES[row.state]}>
                        {SELLER_PRODUCT_STATE_LABELS[row.state]}
                      </Badge>
                    </div>
                    <p className="text-cp-caption text-ink-muted">
                      {formatToman(row.basePrice)}
                    </p>
                    <p className="text-cp-caption text-ink-muted">
                      {formatCountFa(row.variantCount)} رنگ و سایز · موجودی کل:{' '}
                      {formatCountFa(row.stockTotal)}
                    </p>
                    {row.state === 'PENDING_APPROVAL' && row.pendingApproval !== null ? (
                      <p className="text-cp-caption font-medium text-warning">
                        در صف بررسی مالک: {PRODUCT_APPROVAL_ACTION_LABELS[row.pendingApproval.action]}
                      </p>
                    ) : null}
                    {row.state === 'REJECTED' && row.rejectionReason !== null ? (
                      <p className="text-cp-caption leading-6 text-danger">
                        دلیل رد مالک: {row.rejectionReason}
                      </p>
                    ) : null}
                  </div>
                </div>
                <Link
                  href={`/seller/products/${row.id}` as Route}
                  className={`${buttonClass.secondary} mt-3 min-h-12 seller-target w-full`}
                >
                  {row.state === 'ACTIVE' ? 'مدیریت محصول' : 'ویرایش محصول'}
                </Link>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
