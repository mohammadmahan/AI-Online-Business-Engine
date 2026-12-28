import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, it } from 'node:test';

import {
  ADMIN_REQUIRED_MESSAGE,
  decideAdminAccess,
  createAdminSessionToken,
  type AdminAuthConfig,
} from '@/server/auth/admin-auth';
import {
  approveSellerSettlementAction,
  generateSellerSettlementsAction,
  getSellerPayoutRequestIbanAction,
  markSellerSettlementPaidAction,
  rejectSellerSettlementAction,
} from '@/server/actions/finance';

/**
 * D-205 Phase 5 Step 2 — `/admin/finance` and its actions are admin-only.
 *
 * Two layers are pinned:
 *  - the existing route guard (`decideAdminAccess` used by `proxy.ts`, whose
 *    matcher covers `/admin/:path*`) redirects an anonymous or non-admin
 *    `/admin/finance` request to the admin login with the destination kept;
 *  - every finance Server Action re-checks the admin session BEFORE validating
 *    its payload (with no request scope `getAdminSession` answers `null`, which
 *    is exactly what an anonymous caller looks like).
 */

const SECRET = 'a'.repeat(48);
const CONFIG: AdminAuthConfig = {
  username: 'owner',
  passwordHash: 'scrypt:16384:8:1:00112233445566778899aabbccddeeff:00112233445566778899aabbccddeeff00112233445566778899aabbccddeeff',
  sessionSecret: SECRET,
};

describe('admin finance page — existing admin guard', () => {
  const configured = { configured: true as const, config: CONFIG };
  const absent = { configured: false as const, problem: 'ABSENT' as const };

  it('redirects anonymous /admin/finance access to admin login with the destination', () => {
    assert.deepEqual(decideAdminAccess({ pathname: '/admin/finance', state: configured }), {
      action: 'login',
      next: '/admin/finance',
    });
    assert.deepEqual(
      decideAdminAccess({ pathname: '/admin/finance', search: '?status=PENDING', state: configured }),
      { action: 'login', next: '/admin/finance?status=PENDING' },
    );
    assert.deepEqual(decideAdminAccess({ pathname: '/admin/finance', state: absent }), {
      action: 'misconfigured',
      problem: 'ABSENT',
    });
  });

  it('refuses a non-admin/foreign or expired token, allows a valid admin token', () => {
    const now = 1_700_000_000_000;
    const { token } = createAdminSessionToken(CONFIG, { now });
    assert.equal(
      decideAdminAccess({ pathname: '/admin/finance', state: configured, now }).action,
      'login',
    );
    assert.equal(
      decideAdminAccess({
        pathname: '/admin/finance',
        sessionToken: '1700000000.b3duZXI.invalid',
        state: configured,
        now,
      }).action,
      'login',
    );
    assert.equal(
      decideAdminAccess({
        pathname: '/admin/finance',
        sessionToken: 12345 as unknown as string,
        state: configured,
        now,
      }).action,
      'login',
    );
    assert.deepEqual(
      decideAdminAccess({ pathname: '/admin/finance', sessionToken: token, state: configured, now }),
      { action: 'allow' },
    );
  });

  it('is covered by the existing proxy matcher for /admin/**', () => {
    const proxy = readFileSync(resolve(process.cwd(), 'src/proxy.ts'), 'utf8');
    assert.match(proxy, /'\/admin\/:path\*'/);
  });
});

describe('admin finance actions — anonymous denial before validation', () => {
  it('generate refuses with UNAUTHORIZED before parsing the period', async () => {
    for (const input of [
      { periodStart: '2026-03-01T00:00:00.000Z', periodEnd: '2026-03-02T00:00:00.000Z' },
      { periodStart: 'not-a-date', periodEnd: '' },
      null,
      'nope',
    ]) {
      const result = await generateSellerSettlementsAction(input as never);
      assert.equal(result.ok, false);
      if (result.ok) continue;
      assert.equal(result.code, 'UNAUTHORIZED');
      assert.equal(result.message, ADMIN_REQUIRED_MESSAGE);
    }
  });

  it('approve refuses with UNAUTHORIZED before validating the settlement id', async () => {
    for (const id of [
      '00000000-0000-4000-8000-000000000000',
      'not-a-uuid',
      null,
      undefined,
      7,
    ]) {
      const result = await approveSellerSettlementAction(id as never);
      assert.equal(result.ok, false);
      if (result.ok) continue;
      assert.equal(result.code, 'UNAUTHORIZED');
      assert.equal(result.message, ADMIN_REQUIRED_MESSAGE);
    }
  });

  it('reject refuses with UNAUTHORIZED before validating the id or reason', async () => {
    for (const input of [
      { settlementId: '00000000-0000-4000-8000-000000000000', reason: 'دلیل' },
      { settlementId: 'not-a-uuid', reason: '' },
      { settlementId: null, reason: null },
      null,
    ]) {
      const result = await rejectSellerSettlementAction(input as never);
      assert.equal(result.ok, false);
      if (result.ok) continue;
      assert.equal(result.code, 'UNAUTHORIZED');
      assert.equal(result.message, ADMIN_REQUIRED_MESSAGE);
    }
  });

  it('mark-paid refuses with UNAUTHORIZED before validating the id', async () => {
    for (const id of ['00000000-0000-4000-8000-000000000000', 'not-a-uuid', null]) {
      const result = await markSellerSettlementPaidAction(id as never);
      assert.equal(result.ok, false);
      if (result.ok) continue;
      assert.equal(result.code, 'UNAUTHORIZED');
      assert.equal(result.message, ADMIN_REQUIRED_MESSAGE);
    }
  });

  it('B-01: the on-demand full-IBAN action refuses anonymous callers first', async () => {
    for (const id of ['912bf2f4-5299-47f8-bc74-5f90ab347a5a', 'not-a-uuid', null, undefined, 7]) {
      const result = await getSellerPayoutRequestIbanAction(id as never);
      assert.equal(result.ok, false);
      if (result.ok) continue;
      assert.equal(result.code, 'UNAUTHORIZED');
      assert.equal(result.message, ADMIN_REQUIRED_MESSAGE);
    }
  });
});
