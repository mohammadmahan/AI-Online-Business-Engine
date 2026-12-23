'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';

import { Banner, buttonClass } from '@/components/ui/primitives';
import { nextSellerItemStatuses, type SellerOrderItemStatus } from '@/lib/seller-orders';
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
 * The Persian labels for the three states are OD-P3-1 (an open owner
 * decision), so the button says «تغییر وضعیت به» and shows the approved
 * canonical code — no state label is invented here.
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
  const [busy, setBusy] = useState<string | null>(null);
  const [outcome, setOutcome] = useState<Outcome | null>(null);

  const next = nextSellerItemStatuses(status);
  if (next.length === 0) {
    return null;
  }

  async function move(to: SellerOrderItemStatus) {
    if (busy !== null) {
      return;
    }
    setBusy(to);
    setOutcome(null);
    try {
      const result = await updateSellerOrderItemStatusAction({ orderId, itemId, to });
      if (!result.ok) {
        setOutcome({ tone: 'danger', text: result.message });
        return;
      }
      setOutcome({ tone: 'success', text: `وضعیت قلم به «${to}» ثبت شد.` });
      router.refresh();
    } catch {
      setOutcome({ tone: 'danger', text: 'ثبت وضعیت قلم انجام نشد؛ دوباره تلاش کنید.' });
    } finally {
      setBusy(null);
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
          onClick={() => void move(to)}
        >
          {busy === to ? (
            'در حال ثبت…'
          ) : (
            <>
              تغییر وضعیت به <span className="cp-code" dir="ltr">{to}</span>
            </>
          )}
        </button>
      ))}
    </div>
  );
}
