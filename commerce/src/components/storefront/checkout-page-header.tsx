import { SectionEyebrow } from '@/components/storefront/storefront-primitives';

/**
 * Step 5 audit — the checkout page header, shared by the page and its route
 * loading shell so the display heading and intro do not move when data arrives.
 */
export function CheckoutPageHeader() {
  return (
    <header className="border-b border-sf-edge pb-8">
      <SectionEyebrow>فروشگاه پوشاک · تسویه</SectionEyebrow>
      <h1 className="mt-3 break-words font-display text-sf-title font-semibold leading-[1.25] text-sf-ink">
        تسویهٔ خرید
      </h1>
      <p className="mt-3 max-w-2xl text-sf-body leading-relaxed text-sf-ink-muted">
        اطلاعات گیرنده، روش ارسال و کد تخفیف. مبلغ نهایی و موجودی روی سرور بررسی و محاسبه می‌شود.
      </p>
    </header>
  );
}
