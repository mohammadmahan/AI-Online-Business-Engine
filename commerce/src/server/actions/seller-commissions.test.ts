import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, it } from 'node:test';

import {
  clearSellerCommissionRateAction,
  setSellerCommissionRateAction,
} from '@/server/actions/finance';
import {
  ADMIN_REQUIRED_MESSAGE,
  createAdminSessionToken,
  decideAdminAccess,
  type AdminAuthConfig,
} from '@/server/auth/admin-auth';
import { createSellerSessionToken } from '@/server/auth/seller-auth';

/**
 * Per-seller commission admin actions and access rules:
 *  - anonymous callers (no admin session) are refused before validation;
 *  - a seller session/token never grants the admin action;
 *  - the admin commission write lives only in the admin-guarded finance
 *    action/service; no seller-side endpoint or UI edits commission.
 */

const ADMIN_CONFIG: AdminAuthConfig = {
  username: 'owner',
  passwordHash:
    'scrypt:16384:8:1:00112233445566778899aabbccddeeff:00112233445566778899aabbccddeeff00112233445566778899aabbccddeeff',
  sessionSecret: 'a'.repeat(48),
};
const SELLER_SECRET = 's'.repeat(48);
const SELLER_ID = '11111111-1111-4111-8111-111111111111';
const USER_ID = '33333333-3333-4333-8333-333333333333';

const source = (path: string) => readFileSync(resolve(process.cwd(), path), 'utf8');

describe('D-205 commission rate admin actions — anonymous/seller denial first', () => {
  it('set action answers UNAUTHORIZED before validating seller/rate input', async () => {
    for (const payload of [
      { sellerId: '00000000-0000-4000-8000-000000000000', commissionPercent: 15 },
      { sellerId: 'bad', commissionPercent: 'abc' },
      { sellerId: 'bad', commissionPercent: 101 },
      {},
      null,
      'nope',
    ]) {
      const result = await setSellerCommissionRateAction(payload as never);
      assert.equal(result.ok, false);
      if (result.ok) continue;
      assert.equal(result.code, 'UNAUTHORIZED');
      assert.equal(result.message, ADMIN_REQUIRED_MESSAGE);
    }
  });

  it('clear action answers UNAUTHORIZED before validating the seller id', async () => {
    for (const sellerId of ['00000000-0000-4000-8000-000000000000', 'bad', null, undefined, 7]) {
      const result = await clearSellerCommissionRateAction(sellerId as never);
      assert.equal(result.ok, false);
      if (result.ok) continue;
      assert.equal(result.code, 'UNAUTHORIZED');
      assert.equal(result.message, ADMIN_REQUIRED_MESSAGE);
    }
  });
});

describe('D-205 commission rate guard — only an admin reaches /admin/finance actions', () => {
  const now = 1_700_000_000_000;
  const adminState = { configured: true as const, config: ADMIN_CONFIG };
  const sellerToken = createSellerSessionToken(
    { sessionSecret: SELLER_SECRET },
    { sellerId: SELLER_ID, userId: USER_ID },
    { now },
  ).token;
  const adminToken = createAdminSessionToken(ADMIN_CONFIG, { now }).token;

  it('allows a valid admin token and refuses anonymous or seller-token callers', () => {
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

describe('D-205 commission editing surface is admin-only (no seller write)', () => {
  it('admin finance actions use adminActor and admin repository guard', () => {
    const finance = source('src/server/actions/finance.ts');
    assert.match(finance, /export async function setSellerCommissionRateAction/);
    assert.match(finance, /export async function clearSellerCommissionRateAction/);
    assert.match(finance, /setSellerCommissionPercent\(repository/);
    assert.match(finance, /clearSellerCommissionPercent\(repository/);
    assert.match(finance, /adminActor\(\)/);
    assert.doesNotMatch(finance, /withSellerRepository/);
  });

  it('the admin finance page renders the commission manager; seller pages do not', () => {
    const adminPage = source('src/app/admin/finance/page.tsx');
    assert.match(adminPage, /SellerCommissionManager/);
    assert.match(adminPage, /listSellerCommissionSettings\(repository\)/);
    assert.match(
      source('src/components/admin/seller-commission-manager.tsx'),
      /setSellerCommissionRateAction\(/,
    );
    assert.match(
      source('src/components/admin/seller-commission-manager.tsx'),
      /clearSellerCommissionRateAction\(/,
    );

    for (const sellerFile of [
      'src/app/(seller)/seller/finance/page.tsx',
      'src/components/seller/seller-finance-view.tsx',
      'src/components/seller/seller-payout-request-control.tsx',
    ]) {
      const text = source(sellerFile);
      assert.doesNotMatch(text, /setSellerCommissionRateAction|clearSellerCommissionRateAction|SellerCommissionManager/, sellerFile);
      assert.doesNotMatch(text, /updateSellerCommissionPercent|setSellerCommissionPercent/, sellerFile);
    }
    for (const sellerAction of [
      'src/server/actions/payout-requests.ts',
      'src/server/actions/seller-profile.ts',
      'src/server/actions/seller-products.ts',
      'src/server/actions/seller-orders.ts',
      'src/server/actions/seller-auth.ts',
    ]) {
      const text = source(sellerAction);
      assert.doesNotMatch(text, /SellerCommission|CommissionPercent|commissionPercent/, sellerAction);
    }
  });
});
