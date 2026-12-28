'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';

import { Modal } from '@/components/ui/dialog';
import { useOpenerFocusReturn } from '@/components/ui/use-opener-focus';
import { Banner, buttonClass } from '@/components/ui/primitives';
import {
  SELLER_ORDER_ITEM_STATUS_LABELS,
  nextSellerItemStatuses,
  type SellerOrderItemStatus,
} from '@/lib/seller-orders';
import { updateSellerOrderItemStatusAction } from '@/server/actions/seller-orders';

/**
 * D-205 Phase 3 — the one control that moves ONE own order line to its next
 * seller-facing status.
 *
 * The allowed moves come from the pure map in `@/lib/seller-orders` — the same
 * map the server re-checks — so a `NEW` line offers `PREPARING`, a `PREPARING`
 * line offers `SHIPPED`, and a `SHIPPED` line is terminal and offers nothing.
 * The order id and the line id are the ONLY identifiers sent back; the seller
 * id is never sent — the Server Action reads it from the verified session and
 * the SQL write is scoped by it.
 *
 * OD-P3-1 (approved) — every label comes from the shared display map, and the
 * move is confirmed first with the existing Modal primitive: the copy states
 * that the move is one-way and cannot be undone. Focus returns to the opener
 * through the shared `useOpenerFocusReturn` hook.
 */

type Outcome = { tone: 'success' | 'danger'; text: string };

export function SellerOrderItemStatusControl({
  orderId,
  itemId,
  status,
}: {
  orderId: string;
  itemId: string;
  status: SellerOrderItemStatus;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState<SellerOrderItemStatus | null>(null);
  const [pending, setPending] = useState<SellerOrderItemStatus | null>(null);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const confirmFocus = useOpenerFocusReturn();

  const next = nextSellerItemStatuses(status);
  if (next.length === 0) {
    return null;
  }

  async function confirmMove() {
    if (pending === null || busy !== null) {
      return;
    }
    const to = pending;
    setBusy(to);
    setOutcome(null);
    try {
      const result = await updateSellerOrderItemStatusAction({ orderId, itemId, to });
      if (!result.ok) {
        setOutcome({ tone: 'danger', text: result.message });
        return;
      }
      setOutcome({
        tone: 'success',
        text: `وضعیت قلم به «${SELLER_ORDER_ITEM_STATUS_LABELS[to]}» ثبت شد.`,
      });
      router.refresh();
    } catch {
      setOutcome({ tone: 'danger', text: 'ثبت وضعیت قلم انجام نشد؛ دوباره تلاش کنید.' });
    } finally {
      setBusy(null);
      setPending(null);
    }
  }

  return (
    <div className="mt-3 flex flex-col gap-2">
      {outcome === null ? null : (
        <Banner
          tone={outcome.tone}
          title={outcome.tone === 'success' ? 'انجام شد' : 'انجام نشد'}
        >
          {outcome.text}
        </Banner>
      )}
      {next.map((to) => (
        <button
          key={to}
          type="button"
          className={`${buttonClass.primary} min-h-12 seller-target w-full`}
          disabled={busy !== null}
          onClick={() => setPending(to)}
        >
          {busy === to
            ? 'در حال ثبت…'
            : `تغییر وضعیت به «${SELLER_ORDER_ITEM_STATUS_LABELS[to]}»`}
        </button>
      ))}

      <Modal
        open={pending !== null}
        onOpenChange={(open) => {
          if (!open && busy === null) {
            setPending(null);
          }
        }}
        title={
          pending === null
            ? ''
            : `تغییر وضعیت به «${SELLER_ORDER_ITEM_STATUS_LABELS[pending]}»`
        }
        description="تغییر وضعیت قلم یک‌طرفه است؛ پس از ثبت، بازگشت به وضعیت پیشین ممکن نیست."
        {...confirmFocus}
      >
        {pending === null ? null : (
          <>
            <p className="text-cp-label leading-relaxed text-ink">
              وضعیت این قلم از «{SELLER_ORDER_ITEM_STATUS_LABELS[status]}» به «
              {SELLER_ORDER_ITEM_STATUS_LABELS[pending]}» تغییر می‌کند. وضعیت کلی سفارش
              تغییری نمی‌کند.
            </p>
            <p className="mt-2 text-cp-label font-medium leading-relaxed text-ink">
              این تغییر یک‌طرفه و بازگشت‌ناپذیر است؛ پس از ثبت امکان بازگشت به وضعیت پیشین
              وجود ندارد.
            </p>
            <div className="mt-4 flex gap-2">
              <button
                type="button"
                className={buttonClass.primary}
                disabled={busy !== null}
                onClick={() => void confirmMove()}
              >
                {busy !== null ? 'در حال ثبت…' : 'تأیید و ثبت'}
              </button>
              <button
                type="button"
                className={buttonClass.neutral}
                disabled={busy !== null}
                onClick={() => setPending(null)}
              >
                انصراف
              </button>
            </div>
          </>
        )}
      </Modal>
    </div>
  );
}
