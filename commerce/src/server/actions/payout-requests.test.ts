import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, it } from 'node:test';

import { completeSellerPayoutRequestAction, rejectSellerPayoutRequestAction } from '@/server/actions/finance';
import { createSellerPayoutRequestAction } from '@/server/actions/payout-requests';
import {
  ADMIN_REQUIRED_MESSAGE,
  createAdminSessionToken,
  decideAdminAccess,
  hashAdminPassword,
  type AdminAuthConfig,
} from '@/server/auth/admin-auth';
import {
  SELLER_REQUIRED_MESSAGE,
  createSellerSessionToken,
  decideSellerAccess,
  type SellerAccessSeller,
  type SellerAuthState,
} from '@/server/auth/seller-auth';

/**
 * D-205 Phase 6 Step 1 — payout-request actions and guards.
 *
 *  - The seller create action is wrapped in `withSellerRepository` and returns
 *    UNAUTHORIZED before validating anything when there is no seller session.
 *  - The admin complete/reject actions return UNAUTHORIZED before validating
 *    arguments when there is no admin session.
 *  - The existing seller/admin route guards still govern `/seller/finance` and
 *    `/admin/finance` (anonymous, admin-at-seller, seller-at-admin and inactive
 *    seller all refused; ACTIVE seller / valid admin allowed).
 *  - Structural checks: the seller id/actor never come from browser arguments,
 *    and the seller page takes no seller id from query parameters.
 */

const SELLER_SECRET = 's'.repeat(48);
const SELLER_ID = '11111111-1111-4111-8111-111111111111';
const USER_ID = '33333333-3333-4333-8333-333333333333';
const ADMIN_CONFIG: AdminAuthConfig = {
  username: 'owner',
  passwordHash: hashAdminPassword(
    'owner-password',
    Buffer.from('00112233445566778899aabbccddeeff', 'hex'),
  ),
  sessionSecret: 'a'.repeat(48),
};

const source = (path: string) => readFileSync(resolve(process.cwd(), path), 'utf8');

describe('D-205 Phase 6 Step 1 — payout actions reject anonymous callers first', () => {
  it('seller create action answers UNAUTHORIZED before validating settlement/IBAN/note', async () => {
    for (const payload of [
      {
        settlementId: '00000000-0000-4000-8000-000000000000',
        iban: 'IR820540102680020817909002',
        note: '',
      },
      { settlementId: 'bad', iban: 'bad', note: 'x' },
      {},
      null,
      'nope',
    ]) {
      const result = await createSellerPayoutRequestAction(payload as never);
      assert.equal(result.ok, false);
      if (result.ok) continue;
      assert.equal(result.code, 'UNAUTHORIZED');
      assert.equal(result.message, SELLER_REQUIRED_MESSAGE);
    }
  });

  it('admin complete action answers UNAUTHORIZED before looking at the request id', async () => {
    for (const id of ['00000000-0000-4000-8000-000000000000', 'bad', null, undefined, 7]) {
      const result = await completeSellerPayoutRequestAction(id as never);
      assert.equal(result.ok, false);
      if (result.ok) continue;
      assert.equal(result.code, 'UNAUTHORIZED');
      assert.equal(result.message, ADMIN_REQUIRED_MESSAGE);
    }
  });

  it('admin reject action answers UNAUTHORIZED before validating reason/request id', async () => {
    for (const payload of [
      { requestId: '00000000-0000-4000-8000-000000000000', reason: 'دلیل' },
      { requestId: 'bad', reason: '' },
      {},
      null,
      'nope',
    ]) {
      const result = await rejectSellerPayoutRequestAction(payload as never);
      assert.equal(result.ok, false);
      if (result.ok) continue;
      assert.equal(result.code, 'UNAUTHORIZED');
      assert.equal(result.message, ADMIN_REQUIRED_MESSAGE);
    }
  });
});

describe('D-205 Phase 6 Step 1 — existing route guards cover the finance pages', () => {
  it('refuses anonymous, admin-token and inactive sellers at /seller/finance; allows ACTIVE seller', () => {
    const now = 1_700_000_000_000;
    const sellerState: SellerAuthState = {
      configured: true,
      config: { sessionSecret: SELLER_SECRET },
    };
    const activeSeller: SellerAccessSeller = {
      sellerId: SELLER_ID,
      userId: USER_ID,
      status: 'ACTIVE',
      role: 'SELLER',
    };
    const sellerToken = createSellerSessionToken(
      { sessionSecret: SELLER_SECRET },
      { sellerId: SELLER_ID, userId: USER_ID },
      { now },
    ).token;
    const adminToken = createAdminSessionToken(ADMIN_CONFIG, { now }).token;

    assert.deepEqual(decideSellerAccess({ pathname: '/seller/finance', state: sellerState, now }), {
      action: 'login',
      next: '/seller/finance',
      reason: 'signed_out',
    });
    assert.deepEqual(
      decideSellerAccess({
        pathname: '/seller/finance',
        state: sellerState,
        sessionToken: adminToken,
        seller: activeSeller,
        now,
      }),
      { action: 'login', next: '/seller/finance', reason: 'signed_out' },
    );
    assert.deepEqual(
      decideSellerAccess({
        pathname: '/seller/finance',
        state: sellerState,
        sessionToken: sellerToken,
        seller: { ...activeSeller, status: 'SUSPENDED' },
        now,
      }),
      { action: 'login', next: '/seller/finance', reason: 'inactive' },
    );
    assert.deepEqual(
      decideSellerAccess({
        pathname: '/seller/finance',
        state: sellerState,
        sessionToken: sellerToken,
        seller: activeSeller,
        now,
      }),
      { action: 'allow' },
    );
  });

  it('refuses anonymous and seller-token callers at /admin/finance; allows valid admin token', () => {
    const now = 1_700_000_000_000;
    const adminState = { configured: true as const, config: ADMIN_CONFIG };
    const sellerToken = createSellerSessionToken(
      { sessionSecret: SELLER_SECRET },
      { sellerId: SELLER_ID, userId: USER_ID },
      { now },
    ).token;
    const adminToken = createAdminSessionToken(ADMIN_CONFIG, { now }).token;

    assert.deepEqual(decideAdminAccess({ pathname: '/admin/finance', state: adminState, now }), {
      action: 'login',
      next: '/admin/finance',
    });
    assert.deepEqual(
      decideAdminAccess({
        pathname: '/admin/finance',
        state: adminState,
        sessionToken: sellerToken,
        now,
      }),
      { action: 'login', next: '/admin/finance' },
    );
    assert.deepEqual(
      decideAdminAccess({
        pathname: '/admin/finance',
        state: adminState,
        sessionToken: adminToken,
        now,
      }),
      { action: 'allow' },
    );
  });
});

describe('D-205 Phase 6 Step 1 — seller id/actor come only from verified sessions', () => {
  const SELLER_ACTION = source('src/server/actions/payout-requests.ts');
  const FINANCE_ACTION = source('src/server/actions/finance.ts');
  const SELLER_PAGE = source('src/app/(seller)/seller/finance/page.tsx');

  it('seller action runs in withSellerRepository and passes session.sellerId only', () => {
    assert.match(SELLER_ACTION, /withSellerRepository\(/);
    assert.match(SELLER_ACTION, /sellerId: session\.sellerId/);
    assert.doesNotMatch(SELLER_ACTION, /input\??\.sellerId/);
    assert.match(SELLER_ACTION, /revalidatePath\('\/seller\/finance'\)/);
    assert.match(SELLER_ACTION, /revalidatePath\('\/admin\/finance'\)/);
  });

  it('admin payout actions use the verified admin session actor, never an argument', () => {
    assert.match(FINANCE_ACTION, /completeSellerPayoutRequestAction/);
    assert.match(FINANCE_ACTION, /rejectSellerPayoutRequestAction/);
    assert.match(FINANCE_ACTION, /completedBy: actor/);
    assert.match(FINANCE_ACTION, /reviewedBy: actor/);
    assert.doesNotMatch(FINANCE_ACTION, /completedBy: input|reviewedBy: input/);
  });

  it('seller finance page reads its own settlements/requests by session id and ignores query params', () => {
    assert.match(SELLER_PAGE, /listSellerOwnSettlements\(repository, session\.sellerId\)/);
    assert.match(SELLER_PAGE, /listSellerOwnPayoutRequests\(repository, session\.sellerId\)/);
    assert.doesNotMatch(SELLER_PAGE, /searchParams|useSearchParams|URLSearchParams/);
  });
});
