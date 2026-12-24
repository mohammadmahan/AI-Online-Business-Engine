import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { ADMIN_REQUIRED_MESSAGE } from '@/server/auth/admin-auth';
import {
  approveSellerSocialRequestAction,
  createSellerSocialRequestAction,
  rejectSellerSocialRequestAction,
} from '@/server/actions/social-requests';

/**
 * D-205 Phase 4 — the seller social-request actions enforce their session
 * BEFORE anything is validated or read.
 *
 * A Server Action has its own entry point (its id is a global URL), so the
 * proxy's path rule alone is not enough:
 *  - `createSellerSocialRequestAction` runs inside `withSellerRepository`, so
 *    with no request scope (no cookie jar) it answers UNAUTHORIZED before the
 *    payload is looked at;
 *  - the approve/reject actions require the ADMIN session (`getAdminSession`)
 *    before they validate the request id or the rejection reason.
 */

describe('createSellerSocialRequestAction — anonymous seller denial', () => {
  it('refuses with UNAUTHORIZED and a seller-facing message', async () => {
    const result = await createSellerSocialRequestAction({
      productId: '00000000-0000-4000-8000-000000000000',
    });
    assert.equal(result.ok, false);
    if (result.ok) return;
    assert.equal(result.code, 'UNAUTHORIZED');
    assert.match(result.message, /ورود|فروشنده/);
  });

  it('refuses before payload validation, so a malformed body reveals nothing', async () => {
    for (const input of [
      { productId: 'not-a-uuid' },
      { productId: null, channel: 'INSTAGRAM' },
      null,
      'nope',
    ]) {
      const result = await createSellerSocialRequestAction(input);
      assert.equal(result.ok, false);
      if (result.ok) continue;
      assert.equal(result.code, 'UNAUTHORIZED');
    }
  });
});

describe('seller social request decision actions — admin-only', () => {
  it('approve refuses with UNAUTHORIZED before validating the request id', async () => {
    for (const requestId of [
      '00000000-0000-4000-8000-000000000000',
      'not-a-uuid',
      null,
      undefined,
      7,
    ]) {
      const result = await approveSellerSocialRequestAction(requestId);
      assert.equal(result.ok, false);
      if (result.ok) continue;
      assert.equal(result.code, 'UNAUTHORIZED');
      assert.equal(result.message, ADMIN_REQUIRED_MESSAGE);
    }
  });

  it('reject refuses with UNAUTHORIZED before validating the id or the reason', async () => {
    for (const input of [
      { requestId: '00000000-0000-4000-8000-000000000000', reason: 'دلیل' },
      { requestId: 'not-a-uuid', reason: '' },
      { requestId: null, reason: null },
      null,
    ]) {
      const result = await rejectSellerSocialRequestAction(input as never);
      assert.equal(result.ok, false);
      if (result.ok) continue;
      assert.equal(result.code, 'UNAUTHORIZED');
      assert.equal(result.message, ADMIN_REQUIRED_MESSAGE);
    }
  });
});
