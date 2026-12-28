import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, it } from 'node:test';

import { maskIranianIban } from '@/lib/seller-payout-requests';
import { createMemoryRepository } from '@/server/repository-memory';
import type { AdminSellerPayoutRequestRow } from '@/server/repository';

/**
 * B-01 — the admin payout list must never serialize the full IBAN into the
 * client payload. The row carries only the masked display form (last four
 * digits); the full value is fetched on demand by the admin action view.
 */

const VALID_IBAN = 'IR820540102680020817909002';
const MASKED_IBAN = maskIranianIban(VALID_IBAN);

function isAdminRow(value: unknown): value is AdminSellerPayoutRequestRow {
  return typeof value === 'object' && value !== null && 'ibanMasked' in value;
}

describe('B-01 — admin payout list payload carries only the masked IBAN', () => {
  it('list rows expose ibanMasked and no full iban field', async () => {
    const repo = createMemoryRepository();
    const seller = await repo.createSellerAccount({
      phone: '09120009001',
      passwordHash: 'scrypt:16384:8:1:00:00',
      shopName: 'فروشگاه آزمون B-01',
      slug: 'b01-shop',
    });
    assert.ok(seller);
    const periodStart = new Date('2026-05-01T00:00:00.000Z');
    const periodEnd = new Date('2026-05-02T00:00:00.000Z');
    const created = await repo.createSellerSettlementIfAbsent({
      sellerId: seller.sellerId,
      periodStart,
      periodEnd,
      grossAmount: 1_000_000,
      commissionRatePercent: 10,
      commissionAmount: 100_000,
      payableAmount: 900_000,
      currency: 'IRT',
    });
    const approved = await repo.approveSellerSettlement(
      created.settlement.id,
      'owner',
      new Date('2026-05-03T00:00:00.000Z'),
    );
    assert.ok(approved);
    const request = await repo.createSellerPayoutRequest({
      settlementId: created.settlement.id,
      sellerId: seller.sellerId,
      iban: VALID_IBAN,
      note: null,
    });
    assert.ok(request);

    const rows = await repo.listAdminSellerPayoutRequests([created.settlement.id]);
    assert.equal(rows.length, 1);
    const row = rows[0];
    assert.ok(row);
    assert.equal(isAdminRow(row), true);
    assert.equal('iban' in row, false);
    assert.equal(row.ibanMasked, MASKED_IBAN);
    assert.equal(JSON.stringify(row).includes(VALID_IBAN), false);
  });

  it('has no full-iban field on the admin row type', () => {
    const source = readFileSync(
      resolve(process.cwd(), 'src/server/repository.ts'),
      'utf8',
    );
    assert.match(
      source,
      /AdminSellerPayoutRequestRow[\s\S]*?Omit<SellerPayoutRequestRecord, 'iban'>/,
    );
    assert.match(source, /ibanMasked: string;/);
  });

  it('fetches the full IBAN only through the admin-guarded action', () => {
    const source = readFileSync(
      resolve(process.cwd(), 'src/server/actions/finance.ts'),
      'utf8',
    );
    assert.match(source, /export async function getSellerPayoutRequestIbanAction/);
    assert.match(source, /const actor = await adminActor\(\);/);
    const component = readFileSync(
      resolve(process.cwd(), 'src/components/admin/payout-request-manager.tsx'),
      'utf8',
    );
    assert.match(component, /getSellerPayoutRequestIbanAction/);
    assert.equal(/row\.iban\b(?!Masked)/.test(component), false);
  });

  it('exposes the full IBAN only for a REQUESTED request', () => {
    const source = readFileSync(
      resolve(process.cwd(), 'src/server/services/seller-payout-requests.ts'),
      'utf8',
    );
    assert.match(
      source,
      /request === null \|\| request\.status !== 'REQUESTED'[\s\S]*?PAYOUT_REQUEST_NOT_FOUND_MESSAGE/,
    );
  });
});
