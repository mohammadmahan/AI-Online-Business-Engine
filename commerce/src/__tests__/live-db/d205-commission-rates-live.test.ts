import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { after, before, describe, it } from 'node:test';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { Pool } from 'pg';

import { createCommerceDb, type CommerceDb } from '@/db';
import { DEFAULT_SHIPPING_METHOD_ID } from '@/lib/shipping';
import { hashSellerPassword } from '@/server/auth/seller-auth';
import type { CommerceRepository } from '@/server/repository';
import { createPostgresRepository } from '@/server/repository';
import {
  clearSellerCommissionPercent,
  listSellerCommissionSettings,
  setSellerCommissionPercent,
} from '@/server/services/seller-commissions';
import {
  generateSellerSettlementsForPeriod,
  listSellerOwnSettlements,
} from '@/server/services/seller-settlements';

/**
 * D-205 per-seller commission rates against REAL PostgreSQL.
 *
 * Proves migration 0028 made `sellers.commission_percent` a nullable override
 * (no default), the admin-only repository/service writes, invalid values are
 * refused, and settlement generation reads each seller's effective rate at
 * generation time: an override seller gets their rate, a NULL seller gets the
 * global 10% default, rate changes leave existing snapshots untouched, and
 * clearing the override restores 10% for future generations only.
 *
 * ISOLATION: drops/re-migrates its target schema, so it REFUSES the shared
 * harness database `/commerce_smoke`.
 */

const TARGET_URL = process.env.COMMERCE_DATABASE_URL?.trim();
const LOOPBACK_HOSTS = new Set(['127.0.0.1', 'localhost', '::1', '[::1]']);

function skipReason(): string | undefined {
  if (!TARGET_URL) {
    return 'COMMERCE_DATABASE_URL not set — live commission suite skipped (fail-closed)';
  }
  try {
    const target = new URL(TARGET_URL);
    if (!LOOPBACK_HOSTS.has(target.hostname)) {
      return `COMMERCE_DATABASE_URL host "${target.hostname}" is not loopback — refusing a non-local instance`;
    }
    if (target.pathname === '/commerce_smoke') {
      return 'this suite resets its target schema — refusing the shared harness DB `/commerce_smoke`; point COMMERCE_DATABASE_URL at an isolated database';
    }
  } catch {
    return 'COMMERCE_DATABASE_URL is not a parseable URL — skipped';
  }
  return undefined;
}

const MIGRATIONS_FOLDER = fileURLToPath(new URL('../../../drizzle', import.meta.url));
const P1_START = new Date('2026-01-01T00:00:00.000Z');
const P1_END = new Date('2026-01-15T00:00:00.000Z');
const P2_START = new Date('2026-02-01T00:00:00.000Z');
const P2_END = new Date('2026-02-15T00:00:00.000Z');
const P3_START = new Date('2026-03-01T00:00:00.000Z');
const P3_END = new Date('2026-03-15T00:00:00.000Z');
const PRICE_A = 1_000_000;
const PRICE_B = 555_555;

function commissionOf(grossAmount: number, rate: number): number {
  return Number((BigInt(grossAmount) * BigInt(rate) + 50n) / 100n);
}

describe(
  'D-205 per-seller commission rates (live PostgreSQL)',
  { skip: skipReason() },
  () => {
    let pool!: Pool;
    let db!: CommerceDb;
    let repo!: CommerceRepository;
    let categoryId = '';
    let sellerA = '';
    let sellerB = '';
    let phoneCursor = 0;

    async function createProduct(sellerId: string, key: string, basePrice: number) {
      const created = await repo.createProductGraph({
        product: {
          categoryId,
          title: `محصول کمیسیون ${key}`,
          slug: `d205commission-${key}`,
          basePrice,
          discountPrice: null,
          descriptionRaw: 'توضیح آزمون کمیسیون.',
          descriptionHtml: '<p>توضیح آزمون کمیسیون.</p>',
          fabricType: 'کتان',
          season: 'تابستان',
          careInstructions: null,
          status: 'PUBLISHED',
          sellerId,
        },
        variants: [
          {
            sku: `D205COMM-${key}`,
            colorName: 'مشکی',
            colorHex: '#111111',
            size: 'M',
            stockQuantity: 100,
            priceOverride: null,
          },
        ],
        images: [],
      });
      return created.variantIds[0] as string;
    }

    async function seedPaidOrder(
      variantId: string,
      quantity: number,
      createdAt: Date,
    ): Promise<string> {
      phoneCursor += 1;
      const placed = await repo.placeOrder({
        customer: {
          fullName: 'مشتری آزمون کمیسیون',
          phoneNumber: `0912666${String(phoneCursor).padStart(4, '0')}`,
          address: 'تهران، خیابان ولیعصر، پلاک ۱۲',
          postalCode: '1999999999',
        },
        shippingAddress: 'تهران، خیابان ولیعصر، پلاک ۱۲',
        shippingMethodId: DEFAULT_SHIPPING_METHOD_ID,
        items: [{ variantId, quantity }],
        couponCode: null,
        paymentRefId: null,
        source: 'STOREFRONT',
      });
      assert.ok(placed.ok, `order fixture: ${JSON.stringify(placed)}`);
      assert.equal(
        await repo.updateOrderStatus(placed.orderId, 'PAID', { source: 'PAYMENT_CALLBACK' }),
        true,
      );
      await pool.query(`update commerce.orders set created_at = $1 where id = $2`, [
        createdAt,
        placed.orderId,
      ]);
      return placed.orderId;
    }

    async function dbCommission(sellerId: string): Promise<number | null> {
      const res = await pool.query<{ commission_percent: number | null }>(
        `select commission_percent from commerce.sellers where id = $1`,
        [sellerId],
      );
      return res.rows[0]?.commission_percent ?? null;
    }

    async function settlementRow(sellerId: string, periodStart: Date) {
      const res = await pool.query<{
        id: string;
        gross_amount: string;
        commission_rate_percent: number;
        commission_amount: string;
        payable_amount: string;
        status: string;
      }>(
        `select id, gross_amount::text as gross_amount, commission_rate_percent,
                commission_amount::text as commission_amount,
                payable_amount::text as payable_amount, status::text as status
           from commerce.seller_settlements
          where seller_id = $1 and period_start = $2`,
        [sellerId, periodStart],
      );
      return res.rows[0] ?? null;
    }

    before(async () => {
      const handle = createCommerceDb(TARGET_URL as string);
      pool = handle.pool;
      db = handle.db;
      repo = createPostgresRepository(db);

      await pool.query('drop schema if exists "commerce" cascade');
      const journal = await pool.query<{ schema: string; table: string }>(
        `select schemaname as schema, tablename as table from pg_tables
          where tablename = '__drizzle_migrations' order by schemaname limit 1`,
      );
      const found = journal.rows[0];
      if (found) {
        await pool.query(`delete from "${found.schema}"."${found.table}"`);
      }
      assert.ok(existsSync(`${MIGRATIONS_FOLDER}/meta/_journal.json`));
      await migrate(db, { migrationsFolder: MIGRATIONS_FOLDER });

      const category = await pool.query<{ id: string }>(
        `insert into commerce.categories (name, slug, description)
         values ('مانتو', 'd205commission-cat', 'دستهٔ آزمون کمیسیون') returning id`,
      );
      categoryId = category.rows[0]?.id as string;
      assert.ok(categoryId);

      const a = await repo.createSellerAccount({
        phone: '09120009201',
        passwordHash: hashSellerPassword('commission-live-a'),
        shopName: 'فروشگاه نرخ پیش‌فرض آزمون',
        slug: 'd205commission-a',
      });
      const b = await repo.createSellerAccount({
        phone: '09120009202',
        passwordHash: hashSellerPassword('commission-live-b'),
        shopName: 'فروشگاه نرخ اختصاصی آزمون',
        slug: 'd205commission-b',
        commissionPercent: 15,
      });
      assert.ok(a && b);
      sellerA = a.sellerId;
      sellerB = b.sellerId;
      await pool.query(`update commerce.sellers set status = 'ACTIVE' where id = any($1::uuid[])`, [
        [sellerA, sellerB],
      ]);

      const variantA = await createProduct(sellerA, 'a', PRICE_A);
      const variantB = await createProduct(sellerB, 'b', PRICE_B);

      // Period 1.
      await seedPaidOrder(variantA, 2, new Date('2026-01-10T12:00:00.000Z'));
      await seedPaidOrder(variantB, 1, new Date('2026-01-10T12:00:00.000Z'));
      // Period 2.
      await seedPaidOrder(variantA, 1, new Date('2026-02-10T12:00:00.000Z'));
      await seedPaidOrder(variantB, 2, new Date('2026-02-10T12:00:00.000Z'));
      // Period 3.
      await seedPaidOrder(variantA, 3, new Date('2026-03-10T12:00:00.000Z'));
      await seedPaidOrder(variantB, 1, new Date('2026-03-10T12:00:00.000Z'));
    });

    after(async () => {
      await pool.end();
    });

    it('applies migration 0028: commission_percent is nullable with no default, range check intact', async () => {
      const column = await pool.query<{
        is_nullable: string;
        column_default: string | null;
        data_type: string;
      }>(
        `select is_nullable, column_default, data_type
           from information_schema.columns
          where table_schema = 'commerce' and table_name = 'sellers'
            and column_name = 'commission_percent'`,
      );
      assert.equal(column.rows[0]?.is_nullable, 'YES');
      assert.equal(column.rows[0]?.column_default, null);
      assert.equal(column.rows[0]?.data_type, 'integer');

      assert.equal(await dbCommission(sellerA), null);
      assert.equal(await dbCommission(sellerB), 15);

      const constraint = await pool.query<{ conname: string }>(
        `select conname from pg_constraint
          where conrelid = 'commerce.sellers'::regclass
            and conname = 'sellers_commission_percent_range'`,
      );
      assert.equal(constraint.rows.length, 1);
      await assert.rejects(
        pool.query(`update commerce.sellers set commission_percent = 101 where id = $1`, [sellerA]),
        (error: { code?: string }) => error.code === '23514',
      );
      assert.equal(await dbCommission(sellerA), null);
    });

    it('lists, sets and clears overrides through the real service + SQL; invalid rates refused', async () => {
      const initial = await listSellerCommissionSettings(repo);
      assert.ok(initial.ok);
      const byId = new Map(initial.rows.map((row) => [row.sellerId, row]));
      assert.equal(byId.get(sellerA)?.commissionPercent, null);
      assert.equal(byId.get(sellerB)?.commissionPercent, 15);

      const set = await setSellerCommissionPercent(repo, {
        sellerId: sellerA,
        commissionPercent: '25',
      });
      assert.ok(set.ok);
      assert.equal(set.setting.commissionPercent, 25);
      assert.equal(set.effectiveCommissionPercent, 25);
      assert.equal(await dbCommission(sellerA), 25);
      assert.equal(await dbCommission(sellerB), 15);

      for (const invalid of [-1, 101, 10.5, '10.5', 'abc', '', null, undefined, NaN, true]) {
        const result = await setSellerCommissionPercent(repo, {
          sellerId: sellerA,
          commissionPercent: invalid,
        });
        assert.equal(result.ok, false, String(invalid));
        if (!result.ok) assert.equal(result.code, 'VALIDATION_ERROR');
      }
      assert.equal(await dbCommission(sellerA), 25);

      const cleared = await clearSellerCommissionPercent(repo, { sellerId: sellerA });
      assert.ok(cleared.ok);
      assert.equal(cleared.setting.commissionPercent, null);
      assert.equal(cleared.effectiveCommissionPercent, 10);
      assert.equal(await dbCommission(sellerA), null);
      assert.equal(await dbCommission(sellerB), 15);
    });

    it('generates settlements at the seller override (15%) and the global default (10%)', async () => {
      const generated = await generateSellerSettlementsForPeriod(repo, {
        periodStart: P1_START,
        periodEnd: P1_END,
      });
      assert.ok(generated.ok);
      assert.equal(generated.created.length, 2);
      const a = generated.created.find((row) => row.sellerId === sellerA);
      const b = generated.created.find((row) => row.sellerId === sellerB);
      assert.ok(a && b);

      // A (no override) → 10%; B (15% override) → 15%.
      assert.equal(a.commissionRatePercent, 10);
      assert.equal(a.grossAmount, 2 * PRICE_A);
      assert.equal(a.commissionAmount, commissionOf(2 * PRICE_A, 10));
      assert.equal(a.payableAmount, a.grossAmount - a.commissionAmount);
      assert.equal(b.commissionRatePercent, 15);
      assert.equal(b.grossAmount, PRICE_B);
      assert.equal(b.commissionAmount, commissionOf(PRICE_B, 15));
      assert.equal(b.payableAmount, b.grossAmount - b.commissionAmount);

      const rowA = await settlementRow(sellerA, P1_START);
      const rowB = await settlementRow(sellerB, P1_START);
      assert.equal(rowA?.commission_rate_percent, 10);
      assert.equal(rowA?.commission_amount, String(a.commissionAmount));
      assert.equal(rowB?.commission_rate_percent, 15);
      assert.equal(rowB?.commission_amount, String(b.commissionAmount));
    });

    it('changing a rate leaves existing snapshots untouched and the next generation uses it', async () => {
      const beforeA = await settlementRow(sellerA, P1_START);
      const beforeB = await settlementRow(sellerB, P1_START);
      assert.ok(beforeA && beforeB);

      const set = await setSellerCommissionPercent(repo, {
        sellerId: sellerA,
        commissionPercent: 20,
      });
      assert.ok(set.ok);

      // Re-running period 1 returns the stored 10%/15% snapshots unchanged.
      const replay = await generateSellerSettlementsForPeriod(repo, {
        periodStart: P1_START,
        periodEnd: P1_END,
      });
      assert.ok(replay.ok);
      assert.equal(replay.created.length, 0);
      assert.equal(replay.existing.length, 2);
      assert.deepEqual(await settlementRow(sellerA, P1_START), beforeA);
      assert.deepEqual(await settlementRow(sellerB, P1_START), beforeB);

      // Period 2 uses A's new 20%; B stays at 15%.
      const second = await generateSellerSettlementsForPeriod(repo, {
        periodStart: P2_START,
        periodEnd: P2_END,
      });
      assert.ok(second.ok);
      const a2 = second.created.find((row) => row.sellerId === sellerA);
      const b2 = second.created.find((row) => row.sellerId === sellerB);
      assert.ok(a2 && b2);
      assert.equal(a2.grossAmount, PRICE_A);
      assert.equal(a2.commissionRatePercent, 20);
      assert.equal(a2.commissionAmount, commissionOf(PRICE_A, 20));
      assert.equal(a2.payableAmount, a2.grossAmount - a2.commissionAmount);
      assert.equal(b2.grossAmount, 2 * PRICE_B);
      assert.equal(b2.commissionRatePercent, 15);
      assert.equal(b2.commissionAmount, commissionOf(2 * PRICE_B, 15));
      assert.equal(b2.payableAmount, b2.grossAmount - b2.commissionAmount);

      const ownA = await listSellerOwnSettlements(repo, sellerA);
      assert.ok(ownA.ok);
      const p1 = ownA.settlements.find((row) =>
        row.periodStart.getTime() === P1_START.getTime(),
      );
      assert.ok(p1);
      assert.equal(p1.id, beforeA.id);
      assert.equal(p1.commissionRatePercent, 10);
      assert.equal(p1.commissionAmount, Number(beforeA.commission_amount));
    });

    it('clearing the override restores the 10% default for future generations only', async () => {
      const beforeA1 = await settlementRow(sellerA, P1_START);
      const beforeA2 = await settlementRow(sellerA, P2_START);
      assert.ok(beforeA1 && beforeA2);

      const cleared = await clearSellerCommissionPercent(repo, { sellerId: sellerA });
      assert.ok(cleared.ok);
      assert.equal(await dbCommission(sellerA), null);

      const third = await generateSellerSettlementsForPeriod(repo, {
        periodStart: P3_START,
        periodEnd: P3_END,
      });
      assert.ok(third.ok);
      const a3 = third.created.find((row) => row.sellerId === sellerA);
      const b3 = third.created.find((row) => row.sellerId === sellerB);
      assert.ok(a3 && b3);
      assert.equal(a3.grossAmount, 3 * PRICE_A);
      assert.equal(a3.commissionRatePercent, 10);
      assert.equal(a3.commissionAmount, commissionOf(3 * PRICE_A, 10));
      assert.equal(a3.payableAmount, a3.grossAmount - a3.commissionAmount);
      assert.equal(b3.commissionRatePercent, 15);
      assert.equal(b3.commissionAmount, commissionOf(PRICE_B, 15));

      // Earlier snapshots remain exactly as generated (10% and 20% for A).
      assert.deepEqual(await settlementRow(sellerA, P1_START), beforeA1);
      assert.deepEqual(await settlementRow(sellerA, P2_START), beforeA2);
    });
  },
);
