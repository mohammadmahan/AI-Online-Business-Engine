'use server';

import { revalidatePath } from 'next/cache';

import type { SellerOrderItemStatus } from '@/lib/seller-orders';

import { withSellerRepository } from '../auth/with-seller';
import type { CommerceActionResult } from '../db-context';
import { updateSellerOrderItemStatus } from '../services/seller-orders';

/**
 * D-205 Phase 3 — the seller's order Server Action.
 *
 * `withSellerRepository` re-checks the seller session (a Server Action id is a
 * global URL, so the proxy's page rule is not enough), and the seller id
 * ALWAYS comes from the verified session — never from an argument. The
 * service owns the transition rule and the SQL ownership predicate; this
 * action only maps a refusal to the serializable result the control renders.
 *
 * It writes ONLY the line's seller-facing status: nothing here touches
 * `orders.status`, the order's history, its tracking code or stock, and it
 * never edits another seller's line.
 */

export async function updateSellerOrderItemStatusAction(input: {
  orderId?: unknown;
  itemId?: unknown;
  to?: unknown;
}): Promise<
  CommerceActionResult<{ orderId: string; itemId: string; status: SellerOrderItemStatus }>
> {
  return withSellerRepository<{
    orderId: string;
    itemId: string;
    status: SellerOrderItemStatus;
  }>(async (repository, session) => {
    const payload = typeof input === 'object' && input !== null ? input : {};
    const result = await updateSellerOrderItemStatus(repository, session.sellerId, {
      orderId: payload.orderId,
      itemId: payload.itemId,
      to: payload.to,
    });
    if (!result.ok) {
      return { ok: false as const, code: result.code, message: result.message };
    }
    revalidatePath('/seller/orders');
    revalidatePath(`/seller/orders/${result.orderId}`);
    return {
      ok: true as const,
      data: { orderId: result.orderId, itemId: result.itemId, status: result.status },
    };
  });
}
