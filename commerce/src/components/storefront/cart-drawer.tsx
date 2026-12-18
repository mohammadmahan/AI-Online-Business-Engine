'use client';

import Link from 'next/link';
import { useRef } from 'react';

import { focusStorefrontLandmark, resolveFocusReturn } from '@/lib/focus-return';

import { formatCountFa, formatToman } from '@/lib/format';
import { cn } from '@/lib/utils';
import { Modal } from '@/components/ui/dialog';
import { sfButton } from '@/components/storefront/storefront-primitives';

import { CartLineItem } from './cart-line-item';
import { CartDrawerSkeleton } from './cart-skeleton';
import { useCart } from './cart-provider';

/**
 * D-172 §3.4 / D-177 Step 5 / Step 4 audit — the slide-over cart drawer.
 *
 * Radix's dialog primitive supplies the focus trap, escape handling, overlay
 * dismissal and focus return, so the drawer is usable with a keyboard and a
 * screen reader rather than merely looking modal. The storefront chrome slides
 * in from the inline-end edge (left in RTL) with a matching backdrop fade, and
 * both respect `prefers-reduced-motion`.
 *
 * The shared `CartLineItem` renders the same 4:5 editorial row and 48px
 * controls as `/cart`. Quantities are stepped with real buttons (a number input
 * with spinner arrows is unusable on a phone), and each control's accessible
 * name says which line it affects. Every accessible name, role, heading level,
 * live region, focus target and cart action is unchanged. The subtotal is still
 * explicitly display-only: totals are computed on the server at checkout.
 */
export function CartDrawer() {
  const { isOpen, openCart, closeCart, lines, subtotal, hydrated } = useCart();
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
      layout="drawer"
      onOpenAutoFocus={rememberOpener}
      onCloseAutoFocus={returnFocus}
    >
      {!hydrated ? (
        <CartDrawerSkeleton />
      ) : lines.length === 0 ? (
        <div className="flex flex-col gap-4">
          <div className="flex flex-col items-center gap-2 border-y border-sf-edge px-4 py-8 text-center">
            <p className="font-display text-xl font-semibold text-sf-ink">سبد خرید خالی است</p>
            <p className="max-w-xs text-sf-caption leading-relaxed text-sf-ink-muted">
              از فهرست محصولات یک رنگ و اندازه انتخاب کنید.
            </p>
          </div>
          <Link className={cn(sfButton.primary, 'w-full')} href="/catalog" onClick={closeCart}>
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
              <CartLineItem
                key={line.variantId}
                line={line}
                layout="drawer"
                onNavigate={closeCart}
              />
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
            <Link
              className="sf-link mt-2 inline-flex min-h-12 w-full items-center justify-center text-sf-caption font-medium"
              href="/cart"
              onClick={closeCart}
            >
              مشاهدهٔ صفحهٔ سبد خرید
            </Link>
          </div>
        </div>
      )}
    </Modal>
  );
}
