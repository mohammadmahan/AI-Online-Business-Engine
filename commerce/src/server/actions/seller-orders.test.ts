import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { updateSellerOrderItemStatusAction } from '@/server/actions/seller-orders';

/**
 * D-205 Phase 3 — the seller's item-status write is a SELLER write.
 *
 * The proxy already refuses an anonymous `/seller/**` page request, but a
 * Server Action has its own entry point: its id is a global URL, and the path
 * rule describes the PAGE a request came from, not the repository operation a
 * POST performs. So the action checks the seller session itself
 * (`withSellerRepository`), and this test drives the action with NO request
 * scope — which is exactly what an unauthenticated caller looks like
 * (`getSellerSession` answers `null` when there is no cookie jar).
 *
 * The refusal must come BEFORE the payload is validated or anything is
 * written: no repository is reached, so the answer cannot depend on the
 * payload, the database or another seller's rows.
 */

describe('updateSellerOrderItemStatusAction — anonymous write denial', () => {
  it('refuses with UNAUTHORIZED and a seller-facing message', async () => {
    const result = await updateSellerOrderItemStatusAction({
      orderId: '00000000-0000-4000-8000-000000000000',
      itemId: '00000000-0000-4000-8000-000000000001',
      to: 'PREPARING',
    });
    assert.equal(result.ok, false);
    if (result.ok) return;
    assert.equal(result.code, 'UNAUTHORIZED');
    assert.match(result.message, /ورود|فروشنده/);
  });

  it('refuses before payload validation, so a malformed body reveals nothing', async () => {
    const result = await updateSellerOrderItemStatusAction({
      orderId: 'not-a-uuid',
      itemId: 'not-a-uuid',
      to: 'CANCELLED',
    });
    assert.equal(result.ok, false);
    if (result.ok) return;
    assert.equal(result.code, 'UNAUTHORIZED');
  });
});
