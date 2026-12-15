'use client';

import { Minus, Plus, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { useRef } from 'react';

import { focusStorefrontLandmark, resolveFocusReturn } from '@/lib/focus-return';

import { canDecrementLine } from '@/lib/cart-rules';
import { MAX_LINE_QUANTITY } from '@/lib/checkout-rules';
import { formatCountFa, formatToman } from '@/lib/format';
import { cn } from '@/lib/utils';
import { Modal } from '@/components/ui/dialog';
import { sfButton } from '@/components/storefront/storefront-primitives';

import { useCart } from './cart-provider';

/**
 * D-172 §3.4 / D-177 Step 5 — the slide-over cart drawer.
 *
 * Radix's dialog primitive supplies the focus trap, escape handling and focus
 * return, so the drawer is usable with a keyboard and a screen reader rather
 * than merely looking modal. Quantities are stepped with real buttons (a number
 * input with spinner arrows is unusable on a phone), and each control's
 * accessible name says which line it affects.
 *
 * Luxury treatment: the drawer reads like a boutique receipt — dashed line
 * items, a perforated subtotal slip, tactile steppers that press in, and the
 * total set in the display face. Every accessible name, role, heading level,
 * live region, focus target and cart action is unchanged; only chrome and
 * layout moved. The subtotal is still explicitly display-only: totals are
 * computed on the server at checkout.
 */
export function CartDrawer() {
  const { isOpen, openCart, closeCart, lines, subtotal, hydrated, setQuantity, remove } = useCart();
  /**
   * The element that had focus when the drawer opened (the header button in the
   * normal case, the PDP add button when adding opens the basket).
   *
   * Radix restores focus to a `Dialog.Trigger`, and the storefront has none —
   * the opener lives in the header — so without this the close dropped focus on
   * `<body>` (measured). `onOpenAutoFocus` runs BEFORE Radix moves focus into the
   * dialog, so the opener is still `document.activeElement` at that moment.
   */
  const openerRef = useRef<HTMLElement | null>(null);

  const rememberOpener = () => {
    const active = document.activeElement;
    openerRef.current = active instanceof HTMLElement && active !== document.body ? active : null;
  };

  // 1) the element that opened the drawer, 2) the visible header cart
  // trigger, 3) the page's main heading — never <body>, never the unmounted
  // dialog, never an arbitrary hidden control.
  const restoreFocus = (opener: HTMLElement | null) => {
    const trigger = document.querySelector<HTMLElement>('[data-cart-trigger]');
    const target = resolveFocusReturn(opener, trigger);
    if (target) {
      target.focus();
      return;
    }
    focusStorefrontLandmark(document);
  };

  const returnFocus = (event: Event) => {
    // Stop Radix's default (no trigger ⇒ focus falls to <body>), then restore.
    event.preventDefault();
    const opener = openerRef.current;
    openerRef.current = null;
    restoreFocus(opener);
    // Radix/React can finish unmounting after this callback when a drawer is
    // closed on the same frame it opens. Re-assert only if focus fell to body;
    // never steal it from a control the customer has already reached.
    requestAnimationFrame(() => {
      if (document.activeElement === document.body) restoreFocus(opener);
    });
  };

  const handleOpenChange = (next: boolean) => {
    if (next) {
      openCart();
      return;
    }
    closeCart();
    // Safety net for an immediate close (Escape on the opening frame): if Radix
    // never reaches onCloseAutoFocus, restore once the unmount has settled.
    const opener = openerRef.current;
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        if (document.activeElement !== document.body) return;
        // Keep the opener for Radix's later onCloseAutoFocus; it can arrive after
        // this fallback when the dialog unmounts on a delayed frame.
        restoreFocus(opener);
      });
    });
  };

  return (
    <Modal
      open={isOpen}
      onOpenChange={handleOpenChange}
      title="سبد خرید"
      description="تعداد هر قلم را می‌توانید همین‌جا تغییر دهید. مبلغ نهایی در مرحلهٔ پرداخت روی سرور محاسبه می‌شود."
      surface="storefront"
      onOpenAutoFocus={rememberOpener}
      onCloseAutoFocus={returnFocus}
    >
      {!hydrated ? (
        <p className="text-sf-caption text-sf-ink-muted">در حال خواندن سبد خرید…</p>
      ) : lines.length === 0 ? (
        <div className="flex flex-col gap-4">
          <div className="flex flex-col items-center gap-2 border-y border-dashed border-sf-edge-strong/70 px-4 py-8 text-center">
            <p className="font-display text-xl font-semibold text-sf-ink">سبد خرید خالی است</p>
            <p className="max-w-xs text-sf-caption leading-relaxed text-sf-ink-muted">
              از فهرست محصولات یک رنگ و اندازه انتخاب کنید.
            </p>
          </div>
          <Link
            className={cn(sfButton.primary, 'w-full')}
            href="/catalog"
            onClick={closeCart}
          >
            رفتن به فهرست محصولات
          </Link>
        </div>
      ) : (
        <div className="flex flex-col gap-5">
          <div className="flex items-center justify-between gap-3 border-b border-sf-ink pb-2 text-[0.625rem] font-medium text-sf-ink-muted">
            <span>شرح</span>
            <span>مبلغ</span>
          </div>

          <ul className="sf-scroll flex max-h-[min(46vh,26rem)] flex-col gap-0 overflow-y-auto pe-1">
            {lines.map((line) => (
              <li
                key={line.variantId}
                className="border-b border-dashed border-sf-edge-strong/70 py-4 first:pt-0 last:border-b-0"
              >
                <div className="flex gap-3">
                  {line.imageUrl ? (
                    /* eslint-disable-next-line @next/next/no-img-element -- the media host is an open owner decision (D-172 G-5); next/image would need a remotePatterns entry for a host that does not exist yet. Same call as the admin uploader. */
                    <img
                      src={line.imageUrl}
                      alt={line.productTitle}
                      width={72}
                      height={96}
                      className="h-24 w-16 shrink-0 border border-sf-edge object-cover sm:w-[4.5rem]"
                    />
                  ) : (
                    <span className="flex h-24 w-16 shrink-0 items-center justify-center border border-sf-edge bg-sf-muted text-[0.625rem] text-sf-ink-muted sm:w-[4.5rem]">
                      بدون تصویر
                    </span>
                  )}

                  <div className="flex min-w-0 flex-1 flex-col gap-1">
                    <Link
                      href={`/products/${line.productSlug}`}
                      className="inline-flex min-h-12 items-center break-words font-display text-base font-semibold leading-snug text-sf-ink underline-offset-4 hover:underline"
                      onClick={closeCart}
                    >
                      {line.productTitle}
                    </Link>
                    <p className="text-sf-caption text-sf-ink-muted">
                      اندازه <span className="sf-code">{line.size}</span> · رنگ {line.colorName}
                    </p>
                    <p className="sf-code text-[0.75rem] text-sf-ink-muted">
                      {formatToman(line.unitPrice)}
                    </p>
                    <button
                      type="button"
                      className="-ms-2 mt-auto inline-flex min-h-12 min-w-12 w-fit items-center justify-center gap-1 px-2 text-[0.75rem] text-sf-ink-muted underline-offset-4 transition-colors hover:text-sf-ink hover:underline"
                      aria-label={`حذف ${line.productTitle} از سبد خرید`}
                      onClick={() => remove(line.variantId)}
                    >
                      <Trash2 aria-hidden="true" size={13} />
                      حذف
                    </button>
                  </div>

                  <p className="shrink-0 text-[0.8125rem] font-medium text-sf-ink">
                    {formatToman(line.unitPrice * line.quantity)}
                  </p>
                </div>

                <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                  {/* In RTL the first control sits on the RIGHT, so the plus
                      leads and the minus follows — «بیشتر» before «کمتر». */}
                  <div className="sf-stepper">
                    <button
                      type="button"
                      className="sf-stepper-button"
                      aria-label={`افزودن یک عدد به ${line.productTitle}`}
                      disabled={line.quantity >= MAX_LINE_QUANTITY}
                      onClick={() => setQuantity(line.variantId, line.quantity + 1)}
                    >
                      <Plus aria-hidden="true" size={16} />
                    </button>
                    <span
                      className="min-w-8 text-center text-sf-caption font-semibold tabular-nums text-sf-ink"
                      aria-live="polite"
                    >
                      {formatCountFa(line.quantity)}
                    </span>
                    <button
                      type="button"
                      className="sf-stepper-button"
                      aria-label={`کاهش تعداد ${line.productTitle}`}
                      /* At one piece the control is honest: lowering the
                         quantity is impossible, and deleting the line stays on
                         the labelled «حذف» button above rather than behind a
                         decrement that silently removes the product. */
                      disabled={!canDecrementLine(line.quantity)}
                      onClick={() => setQuantity(line.variantId, line.quantity - 1)}
                    >
                      <Minus aria-hidden="true" size={16} />
                    </button>
                  </div>

                  <p className="text-[0.75rem] text-sf-ink-muted">
                    {formatCountFa(line.quantity)} × {formatToman(line.unitPrice)}
                  </p>
                </div>
              </li>
            ))}
          </ul>

          <div className="sf-receipt mt-1 p-5 pt-6">
            <p className="sf-eyebrow-latin text-center text-[0.625rem] text-sf-ink-muted">
              Boutique Receipt
            </p>
            <dl className="mt-4 flex items-baseline justify-between gap-4 text-sf-caption">
              <dt className="text-sf-ink-muted">تعداد اقلام</dt>
              <dd className="sf-code text-[0.75rem] text-sf-ink">
                {formatCountFa(lines.length)}
              </dd>
            </dl>
            <div className="sf-receipt-rule mt-3" />
            {/* On a phone the label and the display-face total do not fit one
                row, and the amount split «تومان» onto its own line. Stack them
                and keep the amount unbroken. */}
            <dl className="mt-3 flex flex-col gap-1 sm:flex-row sm:items-baseline sm:justify-between sm:gap-4">
              <dt className="text-sf-caption text-sf-ink-muted">جمع کالاها (نمایشی)</dt>
              <dd className="whitespace-nowrap font-display text-sf-title font-semibold text-sf-ink">
                {formatToman(subtotal)}
              </dd>
            </dl>
            <div className="mt-3 border-b-4 border-double border-sf-ink/25" />
            <p className="mt-3 text-sf-caption leading-relaxed text-sf-ink-muted">
              هزینهٔ ارسال، تخفیف و مبلغ نهایی پس از بررسی سبد روی سرور محاسبه می‌شود.
            </p>
            <Link
              className={cn(sfButton.primary, 'mt-4 w-full')}
              href="/checkout"
              onClick={closeCart}
            >
              ادامهٔ خرید و پرداخت
            </Link>
          </div>
        </div>
      )}
    </Modal>
  );
}
