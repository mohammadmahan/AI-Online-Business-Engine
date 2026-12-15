'use client';

import * as RadixDialog from '@radix-ui/react-dialog';
import { useEffect, useRef } from 'react';
import type { ReactNode, RefObject } from 'react';

/**
 * D-172 §2 — the panel's only modal primitive.
 *
 * Radix is used (not hand-rolled) because focus trapping, `aria-modal`, escape
 * handling and returning focus to the trigger are accessibility requirements,
 * not decoration — the same reason the control plane depends on it (D-171 §3).
 */
/**
 * Two chromes, one behaviour.
 *
 * `panel` is the merchant panel's D-171 §3 chrome and is the DEFAULT, so every
 * existing admin dialog renders exactly as before. `storefront` is the editorial
 * customer chrome (D-177): ivory surface, hairlines, display-face heading and the
 * warm-ink focus ring. It also carries `data-surface="storefront"` because Radix
 * portals the content OUTSIDE the storefront layout wrapper — without it the
 * scoped focus ring would never reach a drawer control.
 *
 * Only appearance changes between the two: focus trap, escape handling, focus
 * return, heading level and the close button's accessible name are shared.
 */
/**
 * Runs inside a non-modal dialog's content, so it mounts with the portal
 * content and can lock scrolling, move focus inside and trap Tab/Shift+Tab.
 * Radix's own modal behaviour handles this for `modal` dialogs; the catalog
 * filter sheet opts out so its external trigger stays in the accessibility tree.
 */
function NonModalDialogGuard({ contentRef }: { contentRef: RefObject<HTMLDivElement | null> }) {
  useEffect(() => {
    const node =
      contentRef.current ?? document.querySelector<HTMLElement>('[role="dialog"][data-state="open"]');
    if (node === null) {
      return undefined;
    }
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const focusable = () =>
      Array.from(
        node.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
        ),
      ).filter((element) => element.getClientRects().length > 0);
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Tab') {
        return;
      }
      const items = focusable();
      const first = items[0];
      const last = items[items.length - 1];
      if (first === undefined || last === undefined) {
        event.preventDefault();
        node.focus();
        return;
      }
      const active = document.activeElement;
      if (event.shiftKey) {
        if (active === first || !node.contains(active)) {
          event.preventDefault();
          last.focus();
        }
      } else if (active === last || !node.contains(active)) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', onKeyDown, true);
    focusable()[0]?.focus({ preventScroll: true });
    return () => {
      document.removeEventListener('keydown', onKeyDown, true);
      document.body.style.overflow = previousOverflow;
    };
  }, [contentRef]);
  return null;
}

const SURFACE = {
  panel: {
    overlay: 'fixed inset-0 z-40 bg-ink/40 overscroll-contain',
    content:
      'fixed left-1/2 top-1/2 z-50 w-[min(32rem,calc(100vw-2rem))] -translate-x-1/2 -translate-y-1/2 rounded-[var(--radius-cp)] border border-edge bg-surface p-6 shadow-lg',
    // The panel's close button sits on the inline start (right in RTL), so the
    // title reserves that side (`ps-12`) and a long two-line title never runs
    // underneath it.
    title: 'ps-12 text-cp-heading font-semibold leading-snug text-ink',
    description: 'mt-1 text-cp-label text-ink-muted',
    close:
      'cp-target absolute start-4 top-4 rounded-[var(--radius-cp)] border border-edge-strong px-2 py-1 text-cp-caption text-ink',
  },
  storefront: {
    overlay: 'sf-fade-in fixed inset-0 z-40 bg-sf-inverse/40 backdrop-blur-[2px] overscroll-contain',
    content:
      // The drawer is fixed and vertically centred, so it must never grow past
      // the viewport: without a cap, a full basket pushed the checkout CTA below
      // the screen with no way to scroll to it. The glass fill blurs the page
      // underneath, while the text still sits on an opaque ivory surface for AA.
      'sf-dialog-in fixed left-1/2 top-1/2 z-50 max-h-[calc(100dvh-2rem)] w-[min(32rem,calc(100dvw-1rem))] max-w-[calc(100dvw-1rem)] -translate-x-1/2 -translate-y-1/2 overflow-y-auto overscroll-contain rounded-sf-lg border border-sf-edge bg-sf-surface/97 p-6 text-sf-ink shadow-sf-float backdrop-blur-2xl sm:p-7',
    // Bottom sheet chrome for the phone filter panel: full visual-viewport
    // width minus a small gutter, pinned to the bottom edge, scrolling inside
    // itself with overscroll containment. Radix still owns the focus trap.
    sheet:
      'sf-sheet-up fixed inset-x-0 bottom-0 z-50 mx-auto max-h-[85dvh] w-[min(100%,calc(100dvw-1rem))] overflow-y-auto overscroll-contain rounded-t-sf-xl border border-b-0 border-sf-edge bg-sf-surface p-5 pb-0 text-sf-ink shadow-sf-float sm:p-6 sm:pb-0',
    // `pe-12` reserves the inline-end gap the storefront close button occupies,
    // so a longer heading can never run underneath it (measured overlap at 390).
    title: 'pe-12 font-display text-sf-title font-semibold leading-snug text-sf-ink',
    description: 'mt-1.5 text-sf-caption leading-relaxed text-sf-ink-muted',
    close:
      'absolute end-4 top-4 inline-flex min-h-12 min-w-12 items-center justify-center rounded-sf border border-sf-edge-strong bg-sf-surface/70 px-3 py-2 text-sf-caption text-sf-ink backdrop-blur-sm transition-[background-color,border-color] hover:border-sf-ink hover:bg-sf-muted',
  },
} as const;

export function Modal({
  open,
  onOpenChange,
  trigger,
  title,
  description,
  children,
  surface = 'panel',
  layout = 'dialog',
  modal = true,
  onOpenAutoFocus,
  onCloseAutoFocus,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  trigger?: ReactNode;
  title: string;
  description?: string;
  children: ReactNode;
  /** Visual chrome only. Defaults to the merchant panel's, so admin is untouched. */
  surface?: keyof typeof SURFACE;
  /** Storefront layout: a centred dialog (cart, size chart) or a bottom sheet (filters). */
  layout?: 'dialog' | 'sheet';
  /**
   * Radix modal behaviour. The filter sheet runs non-modal so its external
   * disclosure trigger stays in the accessibility tree, and this component
   * supplies the same focus trap, scroll lock and overlay dismissal itself.
   */
  modal?: boolean;
  /**
   * Radix's own focus-lifecycle events, forwarded unchanged. They exist so the
   * storefront drawer — whose trigger is NOT a `Dialog.Trigger` — can remember
   * and restore its opener. Admin dialogs pass neither, so their focus behaviour
   * is exactly Radix's default.
   */
  onOpenAutoFocus?: (event: Event) => void;
  onCloseAutoFocus?: (event: Event) => void;
}) {
  const chrome = SURFACE[surface];
  const contentClass =
    surface === 'storefront' && layout === 'sheet' ? SURFACE.storefront.sheet : chrome.content;
  const contentRef = useRef<HTMLDivElement>(null);

  return (
    <RadixDialog.Root open={open} onOpenChange={onOpenChange} modal={modal}>
      {trigger ? <RadixDialog.Trigger asChild>{trigger}</RadixDialog.Trigger> : null}
      <RadixDialog.Portal>
        {modal ? (
          <RadixDialog.Overlay className={chrome.overlay} />
        ) : open ? (
          <div
            aria-hidden="true"
            className={chrome.overlay}
            onClick={() => onOpenChange(false)}
          />
        ) : null}
        <RadixDialog.Content
          ref={contentRef}
          // Centring is PHYSICAL on purpose: `start-1/2` resolves to `right: 50%`
          // in RTL, which the physical `-translate-x-1/2` then pushes further
          // left — measured, that put the dialog at `left: -128px`, clipping it
          // off-screen. Physical `left` + a negative physical translate centres
          // it the same way in both writing directions.
          className={contentClass}
          dir="rtl"
          aria-modal="true"
          data-surface={surface === 'storefront' ? 'storefront' : undefined}
          onOpenAutoFocus={onOpenAutoFocus}
          onCloseAutoFocus={onCloseAutoFocus}
        >
          {!modal ? <NonModalDialogGuard contentRef={contentRef} /> : null}
          <RadixDialog.Title className={chrome.title}>{title}</RadixDialog.Title>
          {description ? (
            <RadixDialog.Description className={chrome.description}>
              {description}
            </RadixDialog.Description>
          ) : null}
          <div className="mt-4">{children}</div>
          <RadixDialog.Close aria-label="بستن" className={chrome.close}>
            بستن
          </RadixDialog.Close>
        </RadixDialog.Content>
      </RadixDialog.Portal>
    </RadixDialog.Root>
  );
}
