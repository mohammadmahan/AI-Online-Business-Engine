'use server';

import { revalidatePath } from 'next/cache';

import { withSellerRepository } from '../auth/with-seller';
import type { CommerceActionResult } from '../db-context';
import { createSellerPayoutRequest } from '../services/seller-payout-requests';

/**
 * D-205 Phase 6 Step 1 — the seller's payout-request Server Action.
 *
 * Runs inside `withSellerRepository`, so the seller id ALWAYS comes from the
 * verified seller session (an ACTIVE seller re-checked on every action) — never
 * from an argument the browser sent. The service owns the rules (ownership,
 * APPROVED settlement, IBAN validation, one active request) and the action
 * only maps the refusal to the serializable result the form renders.
 */
export async function createSellerPayoutRequestAction(input: {
  settlementId?: unknown;
  iban?: unknown;
  note?: unknown;
}): Promise<CommerceActionResult<{ requestId: string; settlementId: string }>> {
  const result = await withSellerRepository(async (repository, session) => {
    const created = await createSellerPayoutRequest(repository, {
      sellerId: session.sellerId,
      settlementId: input?.settlementId,
      iban: input?.iban,
      note: input?.note,
    });
    if (!created.ok) {
      return {
        ok: false as const,
        code: created.code,
        message: created.message,
        ...(created.field === undefined ? {} : { field: created.field }),
      };
    }
    return {
      ok: true as const,
      data: { requestId: created.request.id, settlementId: created.request.settlementId },
    };
  });
  if (result.ok) {
    revalidatePath('/seller/finance');
    revalidatePath('/admin/finance');
  }
  return result;
}
