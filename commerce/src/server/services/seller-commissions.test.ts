import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  DEFAULT_SELLER_COMMISSION_PERCENT,
  SELLER_COMMISSION_RATE_INVALID_MESSAGE,
  resolveEffectiveCommissionPercent,
} from '@/lib/seller-settlements';
import { hashSellerPassword } from '@/server/auth/seller-auth';
import type { CommerceRepository } from '@/server/repository';
import { createMemoryRepository } from '@/server/repository-memory';
import {
  SELLER_COMMISSION_NOT_FOUND_MESSAGE,
  clearSellerCommissionPercent,
  listSellerCommissionSettings,
  setSellerCommissionPercent,
} from '@/server/services/seller-commissions';

/**
 * Per-seller commission settings service (admin-only): list raw overrides,
 * set a validated integer 0..100, clear back to NULL (= global default 10%).
 * All writes are server-side and never touch settlement snapshots.
 */

let phoneCursor = 0;

async function harness(): Promise<{
  repo: CommerceRepository;
  sellerA: string;
  sellerB: string;
}> {
  const repo = createMemoryRepository();
  phoneCursor += 1;
  const a = await repo.createSellerAccount({
    phone: `09120008${String(phoneCursor).padStart(3, '0')}`,
    passwordHash: hashSellerPassword('commission-a'),
    shopName: 'فروشگاه کمیسیون الف',
    slug: `commission-a-${phoneCursor}`,
  });
  phoneCursor += 1;
  const b = await repo.createSellerAccount({
    phone: `09120008${String(phoneCursor).padStart(3, '0')}`,
    passwordHash: hashSellerPassword('commission-b'),
    shopName: 'فروشگاه کمیسیون ب',
    slug: `commission-b-${phoneCursor}`,
  });
  assert.ok(a && b);
  return { repo, sellerA: a.sellerId, sellerB: b.sellerId };
}

describe('per-seller commission settings service', () => {
  it('lists every seller with NULL override by default and resolves to the global 10%', async () => {
    const h = await harness();
    const listed = await listSellerCommissionSettings(h.repo);
    assert.ok(listed.ok);
    assert.equal(listed.rows.length, 2);
    for (const row of listed.rows) {
      assert.equal(row.commissionPercent, null);
      assert.equal(
        resolveEffectiveCommissionPercent(row.commissionPercent),
        DEFAULT_SELLER_COMMISSION_PERCENT,
      );
    }
    assert.deepEqual(
      listed.rows.map((row) => row.shopName).sort(),
      ['فروشگاه کمیسیون الف', 'فروشگاه کمیسیون ب'],
    );
  });

  it('sets an integer override for one seller only, including 0 and 100 boundaries', async () => {
    const h = await harness();
    const set = await setSellerCommissionPercent(h.repo, {
      sellerId: h.sellerA,
      commissionPercent: 15,
    });
    assert.ok(set.ok);
    assert.equal(set.setting.sellerId, h.sellerA);
    assert.equal(set.setting.commissionPercent, 15);
    assert.equal(set.effectiveCommissionPercent, 15);

    const listed = await listSellerCommissionSettings(h.repo);
    assert.ok(listed.ok);
    const byId = new Map(listed.rows.map((row) => [row.sellerId, row]));
    assert.equal(byId.get(h.sellerA)?.commissionPercent, 15);
    assert.equal(byId.get(h.sellerB)?.commissionPercent, null);

    for (const boundary of [0, 100, ' 15 ', '۱۵']) {
      const result = await setSellerCommissionPercent(h.repo, {
        sellerId: h.sellerB,
        commissionPercent: boundary,
      });
      assert.ok(result.ok, String(boundary));
    }
    const clears = await clearSellerCommissionPercent(h.repo, { sellerId: h.sellerB });
    assert.ok(clears.ok);
    assert.equal(clears.effectiveCommissionPercent, DEFAULT_SELLER_COMMISSION_PERCENT);
  });

  it('clears one override back to NULL (global default) without touching the other seller', async () => {
    const h = await harness();
    assert.ok(
      (
        await setSellerCommissionPercent(h.repo, {
          sellerId: h.sellerA,
          commissionPercent: 22,
        })
      ).ok,
    );
    assert.ok(
      (
        await setSellerCommissionPercent(h.repo, {
          sellerId: h.sellerB,
          commissionPercent: 30,
        })
      ).ok,
    );
    const cleared = await clearSellerCommissionPercent(h.repo, { sellerId: h.sellerA });
    assert.ok(cleared.ok);
    assert.equal(cleared.setting.commissionPercent, null);
    assert.equal(cleared.effectiveCommissionPercent, 10);

    const listed = await listSellerCommissionSettings(h.repo);
    assert.ok(listed.ok);
    const byId = new Map(listed.rows.map((row) => [row.sellerId, row]));
    assert.equal(byId.get(h.sellerA)?.commissionPercent, null);
    assert.equal(byId.get(h.sellerB)?.commissionPercent, 30);
  });

  it('refuses invalid rates server-side and writes nothing', async () => {
    const h = await harness();
    assert.ok(
      (
        await setSellerCommissionPercent(h.repo, {
          sellerId: h.sellerA,
          commissionPercent: 15,
        })
      ).ok,
    );
    for (const invalid of [
      -1,
      101,
      10.5,
      '10.5',
      'abc',
      '15%',
      '',
      '   ',
      null,
      undefined,
      NaN,
      Infinity,
      true,
      {},
      [],
    ]) {
      const result = await setSellerCommissionPercent(h.repo, {
        sellerId: h.sellerA,
        commissionPercent: invalid,
      });
      assert.equal(result.ok, false, JSON.stringify(invalid));
      if (result.ok) continue;
      assert.equal(result.code, 'VALIDATION_ERROR', JSON.stringify(invalid));
      assert.equal(result.field, 'commissionPercent');
      assert.ok(
        result.message === SELLER_COMMISSION_RATE_INVALID_MESSAGE ||
          result.message === 'نرخ کمیسیون را وارد کنید.',
        result.message,
      );
    }
    const listed = await listSellerCommissionSettings(h.repo);
    assert.ok(listed.ok);
    assert.equal(
      listed.rows.find((row) => row.sellerId === h.sellerA)?.commissionPercent,
      15,
    );
    assert.equal(
      listed.rows.find((row) => row.sellerId === h.sellerB)?.commissionPercent,
      null,
    );
  });

  it('refuses malformed or unknown seller ids with NOT_FOUND', async () => {
    const h = await harness();
    for (const sellerId of [
      'bad',
      '',
      null,
      undefined,
      '00000000-0000-4000-8000-000000000000',
    ]) {
      const set = await setSellerCommissionPercent(h.repo, {
        sellerId,
        commissionPercent: 15,
      });
      assert.equal(set.ok, false, String(sellerId));
      if (!set.ok) {
        assert.equal(set.code, 'NOT_FOUND');
        assert.equal(set.message, SELLER_COMMISSION_NOT_FOUND_MESSAGE);
      }
      const cleared = await clearSellerCommissionPercent(h.repo, { sellerId });
      assert.equal(cleared.ok, false, String(sellerId));
      if (!cleared.ok) {
        assert.equal(cleared.code, 'NOT_FOUND');
      }
    }
  });
});
