'use client';

import { useState } from 'react';

import { Banner, buttonClass } from '@/components/ui/primitives';
import {
  SELLER_SOCIAL_BLOCKED_LABEL,
  SELLER_SOCIAL_SUBMIT_LABEL,
} from '@/lib/seller-social-ui';
import { createSellerSocialRequestAction } from '@/server/actions/social-requests';

/**
 * D-205 Phase 4 (Step 3) — the seller's ONE write on `/seller/social`: ask for
 * a Telegram post on one of their own PUBLISHED products.
 *
 * The component sends ONLY the product id to the existing Step 2 server
 * action; the seller id comes from the verified session and the channel is
 * fixed server-side. While the request is in flight the button is disabled,
 * and after a success it shows the blocked label until the refreshed page
 * renders the new request (the action revalidates `/seller/social`). The
 * server stays authoritative: a duplicate pending or in-progress request is
 * refused there as well.
 *
 * No `useRouter` on purpose: the action's `revalidatePath` refreshes the
 * route, and avoiding the hook keeps this component renderable in the unit
 * suite (the same reason the admin draft form uses a link).
 */
export function SellerSocialRequestButton({
  productId,
  productTitle,
}: {
  productId: string;
  productTitle: string;
}) {
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    if (busy || done) {
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const result = await createSellerSocialRequestAction({ productId });
      if (!result.ok) {
        setError(result.message);
        return;
      }
      setDone(true);
    } catch {
      setError('ثبت درخواست انتشار انجام نشد؛ دوباره تلاش کنید.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mt-3 flex flex-col gap-2">
      {error === null ? null : (
        <Banner tone="danger" title="ثبت درخواست انجام نشد">
          {error}
        </Banner>
      )}
      <button
        type="button"
        className={`${buttonClass.primary} min-h-12 seller-target w-full`}
        disabled={busy || done}
        aria-label={`${SELLER_SOCIAL_SUBMIT_LABEL} — ${productTitle}`}
        data-seller-social-submit={productId}
        onClick={() => void submit()}
      >
        {busy ? 'در حال ثبت…' : done ? SELLER_SOCIAL_BLOCKED_LABEL : SELLER_SOCIAL_SUBMIT_LABEL}
      </button>
    </div>
  );
}
