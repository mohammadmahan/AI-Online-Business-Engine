'use client';

import { ArrowLeft, ShieldCheck, ShoppingBag } from 'lucide-react';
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
 * D-172 §3.4 / D-177 Step 5 / eShop One — the slide-over cart drawer.
 *
 * Radix's dialog primitive supplies the focus trap, escape handling, overlay
 * dismissal and focus return, so the drawer is usable with a keyboard and a
 * screen reader rather than merely looking modal. The storefront chrome slides
 * in from the inline-end edge (left in RTL, beside the header cart trigger) over
 * a blurred backdrop, and both respect `prefers-reduced-motion`.
 *
 * The drawer is a flex column: the item list scrolls inside itself while the
 * order summary footer (items count, display-only subtotal, notes, the dark
 * checkout CTA and the trust line) stays pinned to the bottom edge. A coupon or
 * discount is never invented here — no promo is applied in the cart store, and
 * the coupon is verified by the server on the checkout form.
 *
 * The shared `CartLineItem` renders the same 4:5 row and 48px controls as
 * `/cart`. Every accessible name, role, heading level, live region, focus target
 * and cart action is unchanged. The subtotal is still explicitly display-only:
 * totals are computed on the server at checkout.
 */
export function CartDrawer() {
  const { isOpen, openCart, closeCart, lines, count, subtotal, hydrated } = useCart();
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

  const title =
    hydrated && count > 0 ? `سبد خرید (${formatCountFa(count)} کالا)` : 'سبد خرید';

  return (
    <Modal
      open={isOpen}
      onOpenChange={handleOpenChange}
      title={title}
      description="اقلام انتخابی شما؛ تعداد هر قلم را می‌توانید همین‌جا تغییر دهید."
      surface="storefront"
      layout="drawer"
      onOpenAutoFocus={rememberOpener}
      onCloseAutoFocus={returnFocus}
    >
      {!hydrated ? (
        <CartDrawerSkeleton />
      ) : lines.length === 0 ? (
        <div data-cart-empty className="flex flex-col items-center gap-4 px-2 py-10 text-center">
          <span
            aria-hidden="true"
            className="flex size-16 items-center justify-center rounded-sf-pill bg-sf-muted text-sf-ink-muted"
          >
            <ShoppingBag size={26} strokeWidth={1.25} />
          </span>
          <div className="flex flex-col gap-1.5">
            <p className="font-display text-lg font-bold text-sf-ink">سبد خرید خالی است</p>
            <p className="max-w-xs text-sf-caption leading-relaxed text-sf-ink-muted">
              از فهرست محصولات یک رنگ و اندازه انتخاب کنید تا اینجا دیده شود.
            </p>
          </div>
          <Link
            className={cn(sfButton.primary, 'mt-1 w-full')}
            href="/catalog"
            onClick={closeCart}
          >
            رفتن به فهرست محصولات
          </Link>
        </div>
      ) : (
        <div className="flex min-h-0 flex-1 flex-col">
          <ul className="sf-scroll -mx-1 flex min-h-0 flex-1 flex-col overflow-y-auto px-1">
            {lines.map((line) => (
              <CartLineItem
                key={line.variantId}
                line={line}
                layout="drawer"
                onNavigate={closeCart}
              />
            ))}
          </ul>

          {/* Pinned summary footer: full-bleed inside the drawer's side padding,
              clear of the home indicator via the safe-area inset. */}
          <div className="-mx-6 -mb-[calc(1.5rem+env(safe-area-inset-bottom))] mt-4 shrink-0 border-t border-sf-edge bg-sf-surface px-6 pb-[calc(1rem+env(safe-area-inset-bottom))] pt-4 sm:-mx-7 sm:-mb-[calc(1.75rem+env(safe-area-inset-bottom))] sm:px-7 sm:pb-[calc(1.25rem+env(safe-area-inset-bottom))]">
            <dl className="flex flex-col gap-2 text-sf-caption">
              <div className="flex items-center justify-between gap-4">
                <dt className="text-sf-ink-muted">تعداد اقلام</dt>
                <dd className="sf-code text-[0.75rem] text-sf-ink">
                  {formatCountFa(lines.length)}
                </dd>
              </div>
              <div className="flex items-baseline justify-between gap-4">
                <dt className="text-sf-ink-muted">
                  جمع کالاها{' '}
                  <span className="text-[0.6875rem] text-sf-ink-muted">(نمایشی)</span>
                </dt>
                <dd className="whitespace-nowrap font-display text-xl font-bold text-sf-ink">
                  {formatToman(subtotal)}
                </dd>
              </div>
            </dl>
            <p className="mt-2 text-[0.6875rem] leading-relaxed text-sf-ink-muted">
              هزینهٔ ارسال و کد تخفیف در مرحلهٔ پرداخت روی سرور بررسی می‌شود.
            </p>
            <Link
              className={cn(sfButton.primary, 'mt-3 w-full')}
              href="/checkout"
              onClick={closeCart}
            >
              تکمیل خرید
              <ArrowLeft aria-hidden="true" size={16} />
            </Link>
            <p className="mt-2.5 flex items-center justify-center gap-1.5 text-[0.6875rem] text-sf-ink-muted">
              <ShieldCheck aria-hidden="true" size={13} className="text-sf-accent" />
              ضمانت بازگشت ۷ روزه · پرداخت امن
            </p>
            <Link
              className="sf-link mt-0.5 inline-flex min-h-11 w-full items-center justify-center text-sf-caption font-medium"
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
