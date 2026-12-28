import { Megaphone, Send } from 'lucide-react';

import { Badge, Banner, Card, EmptyState, PageHeader, buttonClass } from '@/components/ui/primitives';
import { formatDateTimeFa } from '@/lib/format';
import {
  SELLER_SOCIAL_BLOCKED_LABEL,
  SELLER_SOCIAL_PAGE_TITLE,
  SELLER_SOCIAL_REJECTION_REASON_HEADING,
  sellerSocialStateLabel,
  sellerSocialStateTone,
  type SellerSocialEligibleProduct,
} from '@/lib/seller-social-ui';
import {
  SELLER_SOCIAL_CHANNEL,
  type SellerSocialDerivedState,
  type SellerSocialRequestStatus,
} from '@/lib/seller-social';
import { SOCIAL_CHANNEL_LABELS } from '@/lib/social-copy';
import { SellerSocialRequestButton } from '@/components/seller/seller-social-request-button';

/**
 * D-205 Phase 4 (Step 3) — the read-only `/seller/social` body.
 *
 * Two card lists, one column, no horizontal scroll at 360px:
 *  1. «محصولات قابل درخواست» — the seller's own PUBLISHED products with an
 *     image. Each has ONE submit control; while a PENDING or in-progress
 *     (PREPARING / READY / SCHEDULED) Telegram request exists the control is
 *     disabled and reads «درخواست در حال بررسی است». The server re-checks
 *     every guard on submit.
 *  2. «درخواست‌های من» — the seller's own requests, newest first, with the
 *     product, Telegram channel, submission time and derived state. A REJECTED
 *     request shows the stored reason under «دلیل رد شدن». A mock-completed
 *     job reads «ثبت آزمایشی», never «منتشر شد». Nothing here is a control:
 *     no edit, approve, schedule, publish, dispatch or cancellation.
 */

export interface SellerSocialRequestRow {
  id: string;
  productId: string;
  productTitle: string;
  channel: typeof SELLER_SOCIAL_CHANNEL;
  status: SellerSocialRequestStatus;
  createdAt: Date;
  reviewedAt: Date | null;
  reason: string | null;
  derived: SellerSocialDerivedState;
}

export interface SellerSocialViewProps {
  products: SellerSocialEligibleProduct[];
  productLoadError: string | null;
  requests: SellerSocialRequestRow[];
  requestLoadError: string | null;
}

function SectionHeading({ children }: { children: string }) {
  return <h2 className="text-cp-label font-semibold text-ink">{children}</h2>;
}

export function SellerSocialEligibleProducts({
  products,
  loadError,
}: {
  products: SellerSocialEligibleProduct[];
  loadError: string | null;
}) {
  if (loadError !== null) {
    return (
      <Banner tone="danger" title="خواندن محصولات ممکن نشد">
        {loadError}
      </Banner>
    );
  }
  if (products.length === 0) {
    return (
      <Card>
        <EmptyState
          icon={<Megaphone aria-hidden="true" size={20} strokeWidth={1.7} />}
          title="محصول منتشرشدهٔ دارای تصویر برای درخواست وجود ندارد"
          description="محصول شما باید منتشرشده و دارای تصویر باشد تا بتوان برای آن درخواست انتشار در تلگرام ثبت کرد."
        />
      </Card>
    );
  }
  return (
    <ul className="flex flex-col gap-3" data-seller-social-products>
      {products.map((product) => {
        const blocked = product.blockingState !== null;
        return (
          <li
            key={product.id}
            data-seller-social-product-id={product.id}
            data-seller-social-blocked={blocked ? 'true' : 'false'}
          >
            <Card className="p-3 sm:p-4">
              <div className="flex items-start gap-3">
                {/* A stored media URL on this origin; plain <img> keeps the
                    optimizer from needing a remote loader for /media files. */}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={product.imageUrl}
                  alt={`تصویر ${product.title}`}
                  className="h-20 w-16 shrink-0 rounded-cp border border-edge object-cover"
                />
                <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                  <h3 className="min-w-0 break-words text-cp-label font-semibold text-ink">
                    {product.title}
                  </h3>
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone="neutral">{product.productStateLabel}</Badge>
                  </div>
                </div>
              </div>
              {blocked ? (
                <button
                  type="button"
                  disabled
                  className={`${buttonClass.primary} mt-3 min-h-12 seller-target w-full`}
                  data-seller-social-submit-blocked={product.id}
                >
                  {SELLER_SOCIAL_BLOCKED_LABEL}
                </button>
              ) : (
                <SellerSocialRequestButton productId={product.id} productTitle={product.title} />
              )}
            </Card>
          </li>
        );
      })}
    </ul>
  );
}

export function SellerSocialRequestsList({
  requests,
  loadError,
}: {
  requests: SellerSocialRequestRow[];
  loadError: string | null;
}) {
  if (loadError !== null) {
    return (
      <Banner tone="danger" title="خواندن درخواست‌ها ممکن نشد">
        {loadError}
      </Banner>
    );
  }
  if (requests.length === 0) {
    return (
      <Card>
        <EmptyState
          icon={<Send aria-hidden="true" size={20} strokeWidth={1.7} />}
          title="هنوز درخواستی ثبت نکرده‌اید"
          description="درخواست‌های انتشار تلگرام شما پس از ثبت اینجا نمایش داده می‌شوند."
        />
      </Card>
    );
  }
  return (
    <ul className="flex flex-col gap-3" data-seller-social-requests>
      {requests.map((request) => {
        const label = sellerSocialStateLabel(request.derived);
        const showReason = request.derived.state === 'REJECTED' && request.reason !== null;
        return (
          <li
            key={request.id}
            data-seller-social-request-id={request.id}
            data-seller-social-state={request.derived.state}
            data-seller-social-channel={request.channel}
          >
            <Card className="p-3 sm:p-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <h3 className="min-w-0 break-words text-cp-label font-semibold text-ink">
                  {request.productTitle}
                </h3>
                <Badge tone={sellerSocialStateTone(request.derived.state)}>{label}</Badge>
              </div>
              <p className="mt-2 text-cp-caption leading-6 text-ink-muted">
                کانال {SOCIAL_CHANNEL_LABELS[request.channel]} ·{' '}
                <time dateTime={request.createdAt.toISOString()}>
                  {formatDateTimeFa(request.createdAt)}
                </time>
              </p>
              {showReason ? (
                <div className="mt-2 rounded-cp border border-danger/25 bg-danger/5 p-3">
                  <p className="text-cp-caption font-semibold text-danger">
                    {SELLER_SOCIAL_REJECTION_REASON_HEADING}
                  </p>
                  <p className="mt-1 whitespace-pre-line break-words text-cp-label leading-6 text-ink">
                    {request.reason}
                  </p>
                </div>
              ) : null}
            </Card>
          </li>
        );
      })}
    </ul>
  );
}

export function SellerSocialView({
  products,
  productLoadError,
  requests,
  requestLoadError,
}: SellerSocialViewProps) {
  return (
    <div className="flex w-full flex-col gap-4" data-seller-social-view>
      <PageHeader
        title={SELLER_SOCIAL_PAGE_TITLE}
        description="درخواست انتشار محصولات منتشرشدهٔ خود را برای کانال تلگرام ثبت کنید. بررسی و انتشار با مالک فروشگاه است."
      />

      <section className="flex flex-col gap-3" aria-label="محصولات قابل درخواست">
        <SectionHeading>محصولات قابل درخواست</SectionHeading>
        <SellerSocialEligibleProducts products={products} loadError={productLoadError} />
      </section>

      <section className="flex flex-col gap-3" aria-label="درخواست‌های من">
        <SectionHeading>درخواست‌های من</SectionHeading>
        <SellerSocialRequestsList requests={requests} loadError={requestLoadError} />
      </section>
    </div>
  );
}
