import { Check } from 'lucide-react';
import Link from 'next/link';

import { SectionEyebrow } from '@/components/storefront/storefront-primitives';

/**
 * Step 5 audit / eShop One — the checkout page header, shared by the page and
 * its route loading shell so the display heading, progress trail and intro do
 * not move when data arrives.
 *
 * The progress trail is the minimal breadcrumb for the one-step checkout:
 * cart (done, links back) → delivery details (current) → final payment.
 */
export function CheckoutPageHeader() {
  return (
    <header className="border-b border-sf-edge pb-7">
      <SectionEyebrow>فروشگاه پوشاک · تسویه</SectionEyebrow>
      <h1 className="mt-2 break-words font-display text-sf-title font-bold leading-[1.25] text-sf-ink">
        تسویهٔ خرید
      </h1>
      <p className="mt-3 max-w-2xl text-sf-body leading-relaxed text-sf-ink-muted">
        اطلاعات گیرنده، روش ارسال و کد تخفیف. مبلغ نهایی و موجودی روی سرور بررسی و محاسبه می‌شود.
      </p>

      <nav aria-label="مراحل تسویهٔ خرید" className="mt-6">
        <ol className="flex flex-wrap items-center gap-x-2 gap-y-2 text-sf-caption">
          <li>
            <Link
              href="/cart"
              className="sf-link inline-flex min-h-11 items-center gap-2 rounded-sf text-sf-ink-muted hover:text-sf-ink"
            >
              <span
                aria-hidden="true"
                className="flex size-6 shrink-0 items-center justify-center rounded-sf-pill border border-sf-ink bg-sf-ink text-sf-ink-inverse"
              >
                <Check size={13} strokeWidth={2.5} />
              </span>
              <span>سبد خرید</span>
            </Link>
          </li>
          <li aria-hidden="true" className="h-px w-6 bg-sf-edge-strong sm:w-10" />
          <li aria-current="step" className="inline-flex min-h-11 items-center gap-2">
            <span
              aria-hidden="true"
              className="flex size-6 shrink-0 items-center justify-center rounded-sf-pill border border-sf-ink bg-sf-ink font-display text-[0.6875rem] font-semibold text-sf-ink-inverse"
            >
              ۲
            </span>
            <span className="font-display font-semibold text-sf-ink">اطلاعات ارسال</span>
          </li>
          <li aria-hidden="true" className="h-px w-6 bg-sf-edge sm:w-10" />
          <li className="inline-flex min-h-11 items-center gap-2 text-sf-ink-muted">
            <span
              aria-hidden="true"
              className="flex size-6 shrink-0 items-center justify-center rounded-sf-pill border border-sf-edge-strong bg-sf-surface font-display text-[0.6875rem] font-medium"
            >
              ۳
            </span>
            <span>پرداخت نهایی</span>
          </li>
        </ol>
      </nav>
    </header>
  );
}
