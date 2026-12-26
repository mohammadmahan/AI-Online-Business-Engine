import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { after, before, describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { Pool } from 'pg';

import { createCommerceDb, type CommerceDb } from '@/db';
import type { OrderStatus } from '@/db/schema';
import { DEFAULT_SHIPPING_METHOD_ID } from '@/lib/shipping';
import { hashSellerPassword } from '@/server/auth/seller-auth';
import type { CommerceRepository, SellerSettlementRecord } from '@/server/repository';
import { createPostgresRepository } from '@/server/repository';
import {
  approveSellerSettlement,
  generateSellerSettlementsForPeriod,
  listAdminSellerSettlements,
  listSellerOwnSettlements,
  listSellerShopOptions,
  markSellerSettlementPaid,
  readSellerOwnSettlement,
  rejectSellerSettlement,
} from '@/server/services/seller-settlements';

/**
 * D-205 Phase 5 — settlement ledger against REAL PostgreSQL.
 *
 * Proves what only the database can: migration 0026's enum, table, checks and
 * unique index; the SQL eligibility aggregate (own eligible lines only, period
 * half-open, store-owned and ineligible orders excluded); idempotent insert via
 * `ON CONFLICT DO NOTHING`; the stored snapshot surviving a later rate change;
 * and SQL-level seller ownership on the reads.
 *
 * ISOLATION: this suite DROPS AND RE-MIGRATES its target schema, so it REFUSES
 * the shared harness database `/commerce_smoke` to preserve its fixtures —
 * point COMMERCE_DATABASE_URL at an isolated disposable database on the same
 * loopback instance (e.g. `commerce_phase5_finance_test`). Never port 55433.
 */

const TARGET_URL = process.env.COMMERCE_DATABASE_URL?.trim();
const LOOPBACK_HOSTS = new Set(['127.0.0.1', 'localhost', '::1', '[::1]']);

function skipReason(): string | undefined {
  if (!TARGET_URL) {
    return 'COMMERCE_DATABASE_URL not set — live Phase 5 settlement suite skipped (fail-closed)';
  }
  try {
    const target = new URL(TARGET_URL);
    if (!LOOPBACK_HOSTS.has(target.hostname)) {
      return `COMMERCE_DATABASE_URL host "${target.hostname}" is not loopback — refusing a non-local instance`;
    }
    if (target.pathname === '/commerce_smoke') {
      return 'this suite resets its target schema — refusing the shared harness DB `/commerce_smoke`; point COMMERCE_DATABASE_URL at an isolated database (e.g. `/commerce_phase5_finance_test`)';
    }
  } catch {
    return 'COMMERCE_DATABASE_URL is not a parseable URL — skipped';
  }
  return undefined;
}

const MIGRATIONS_FOLDER = fileURLToPath(new URL('../../../drizzle', import.meta.url));
const PASSWORD = 'live-phase5-password';
const PRICE = 1_500_000;

describe(
  'D-205 Phase 5 — seller settlements (live PostgreSQL)',
  { skip: skipReason() },
  () => {
    let pool!: Pool;
    let db!: CommerceDb;
    let repo!: CommerceRepository;
    let categoryId = '';
    let sellerA = '';
    let sellerB = '';
    let sellerC = '';
    let periodStart = new Date();
    let periodEnd = new Date();

    async function createProduct(
      sellerId: string | null,
      key: string,
    ): Promise<{ productId: string; variantId: string }> {
      const created = await repo.createProductGraph({
        product: {
          categoryId,
          title: `محصول ${key}`,
          slug: `d205p5-${key}`,
          basePrice: PRICE,
          discountPrice: null,
          descriptionRaw: 'توضیح آزمون D-205 Phase 5.',
          descriptionHtml: '<p>توضیح آزمون D-205 Phase 5.</p>',
          fabricType: 'کتان',
          season: 'تابستان',
          careInstructions: null,
          status: 'PUBLISHED',
          sellerId,
        },
        variants: [
          {
            sku: `D205P5-${key}`,
            colorName: 'مشکی',
            colorHex: '#111111',
            size: 'M',
            stockQuantity: 100,
            priceOverride: null,
          },
        ],
        images: [],
      });
      return { productId: created.productId, variantId: created.variantIds[0] as string };
    }

    async function placeOrder(
      items: Array<{ variantId: string; quantity: number }>,
      phoneNumber: string,
    ): Promise<string> {
      const placed = await repo.placeOrder({
        customer: {
          fullName: 'زهرا محمدی',
          phoneNumber,
          address: 'تهران، خیابان ولیعصر، پلاک ۱۲',
          postalCode: '1999999999',
        },
        shippingAddress: 'تهران، خیابان ولیعصر، پلاک ۱۲',
        shippingMethodId: DEFAULT_SHIPPING_METHOD_ID,
        items,
        couponCode: null,
        paymentRefId: null,
        source: 'STOREFRONT',
      });
      assert.ok(placed.ok, `fixture order must be written: ${JSON.stringify(placed)}`);
      return placed.orderId;
    }

    async function moveOrder(orderId: string, path: OrderStatus[]): Promise<void> {
      for (const status of path) {
        assert.equal(
          await repo.updateOrderStatus(orderId, status, {
            source: status === 'PAID' ? 'PAYMENT_CALLBACK' : 'MERCHANT_PANEL',
          }),
          true,
          `order ${orderId} → ${status}`,
        );
      }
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
         values ('مانتو', 'd205p5-cat', 'دستهٔ آزمون D-205 Phase 5') returning id`,
      );
      categoryId = category.rows[0]?.id as string;
      assert.ok(categoryId);

      const a = await repo.createSellerAccount({
        phone: '09120008001',
        passwordHash: hashSellerPassword(PASSWORD),
        shopName: 'فروشگاه الف',
        slug: 'd205p5-shop-a',
      });
      const b = await repo.createSellerAccount({
        phone: '09120008002',
        passwordHash: hashSellerPassword(PASSWORD),
        shopName: 'فروشگاه ب',
        slug: 'd205p5-shop-b',
      });
      const c = await repo.createSellerAccount({
        phone: '09120008003',
        passwordHash: hashSellerPassword(PASSWORD),
        shopName: 'فروشگاه ج',
        slug: 'd205p5-shop-c',
      });
      assert.ok(a && b && c);
      sellerA = a.sellerId;
      sellerB = b.sellerId;
      sellerC = c.sellerId;

      const productA = await createProduct(sellerA, 'a');
      const productB = await createProduct(sellerB, 'b');
      const productStore = await createProduct(null, 'store');

      // Seller A eligible: 2×PAID + 1×PROCESSING + 1×SHIPPED + 1×DELIVERED +
      // 1 mixed line = 9,000,000. Ineligible orders are excluded.
      const aPaid = await placeOrder(
        [{ variantId: productA.variantId, quantity: 2 }],
        '09121120001',
      );
      await moveOrder(aPaid, ['PAID']);
      const aProcessing = await placeOrder(
        [{ variantId: productA.variantId, quantity: 1 }],
        '09121120002',
      );
      await moveOrder(aProcessing, ['PAID', 'PROCESSING']);
      const aShipped = await placeOrder(
        [{ variantId: productA.variantId, quantity: 1 }],
        '09121120003',
      );
      await moveOrder(aShipped, ['PAID', 'PROCESSING', 'SHIPPED']);
      const aDelivered = await placeOrder(
        [{ variantId: productA.variantId, quantity: 1 }],
        '09121120004',
      );
      await moveOrder(aDelivered, ['PAID', 'PROCESSING', 'SHIPPED', 'DELIVERED']);
      const aPending = await placeOrder(
        [{ variantId: productA.variantId, quantity: 3 }],
        '09121120005',
      );
      void aPending;
      const aCancelled = await placeOrder(
        [{ variantId: productA.variantId, quantity: 1 }],
        '09121120006',
      );
      await moveOrder(aCancelled, ['CANCELLED']);
      const aReturned = await placeOrder(
        [{ variantId: productA.variantId, quantity: 1 }],
        '09121120007',
      );
      await moveOrder(aReturned, ['PAID', 'PROCESSING', 'SHIPPED', 'RETURNED']);

      const mixed = await placeOrder(
        [
          { variantId: productA.variantId, quantity: 1 },
          { variantId: productB.variantId, quantity: 2 },
        ],
        '09121120008',
      );
      await moveOrder(mixed, ['PAID']);

      const bPaid = await placeOrder(
        [{ variantId: productB.variantId, quantity: 3 }],
        '09121120009',
      );
      await moveOrder(bPaid, ['PAID']);
      const storePaid = await placeOrder(
        [{ variantId: productStore.variantId, quantity: 2 }],
        '09121120010',
      );
      await moveOrder(storePaid, ['PAID']);

      const bounds = await pool.query<{ min_at: Date; max_at: Date }>(
        `select min(created_at) as min_at, max(created_at) as max_at from commerce.orders`,
      );
      const minAt = bounds.rows[0]?.min_at;
      const maxAt = bounds.rows[0]?.max_at;
      assert.ok(minAt && maxAt);
      periodStart = new Date(minAt.getTime() - 60_000);
      periodEnd = new Date(maxAt.getTime() + 60_000);
    });

    after(async () => {
      await pool.end();
    });

    it('applies migration 0026: enum, table, checks and the unique (seller, period) index', async () => {
      const enumRows = await pool.query<{ labels: string }>(
        `select enum_range(null::commerce.seller_settlement_status)::text as labels`,
      );
      assert.equal(enumRows.rows[0]?.labels, '{PENDING,APPROVED,PAID,REJECTED}');

      const columns = await pool.query<{ column_name: string; is_nullable: string }>(
        `select column_name, is_nullable from information_schema.columns
          where table_schema = 'commerce' and table_name = 'seller_settlements'`,
      );
      const names = new Set(columns.rows.map((row) => row.column_name));
      for (const required of [
        'seller_id',
        'period_start',
        'period_end',
        'gross_amount',
        'commission_rate_percent',
        'commission_amount',
        'payable_amount',
        'currency',
        'status',
        'created_at',
        'updated_at',
      ]) {
        assert.ok(names.has(required), `column ${required}`);
      }

      const indexes = await pool.query<{ indexname: string }>(
        `select indexname from pg_indexes
          where schemaname = 'commerce' and tablename = 'seller_settlements'`,
      );
      assert.ok(
        indexes.rows.some((row) => row.indexname === 'seller_settlements_seller_period_unique'),
      );

      // The checks are enforced by PostgreSQL, not only by the service.
      // (All four inserts are refused, so they leave no row behind.)
      const insert = (overrides: string) =>
        pool.query(
          `insert into commerce.seller_settlements
             (seller_id, period_start, period_end, gross_amount, commission_rate_percent,
              commission_amount, payable_amount, currency, status, reviewed_by, reviewed_at)
           values (${overrides})`,
        );
      // Bad reconciliation: 100 ≠ 60 + 30.
      await assert.rejects(insert(`'${sellerA}', now() - interval '1 hour', now(), 100, 10, 60, 30, 'IRT', 'PENDING', null, null`), (e: { code?: string }) => e.code === '23514');
      // Bad currency.
      await assert.rejects(insert(`'${sellerA}', now() - interval '1 hour', now(), 100, 10, 10, 90, 'USD', 'PENDING', null, null`), (e: { code?: string }) => e.code === '23514');
      // APPROVED without a reviewer.
      await assert.rejects(insert(`'${sellerA}', now() - interval '1 hour', now(), 100, 10, 10, 90, 'IRT', 'APPROVED', null, null`), (e: { code?: string }) => e.code === '23514');
      // REJECTED without a reason.
      await assert.rejects(insert(`'${sellerA}', now() - interval '1 hour', now(), 100, 10, 10, 90, 'IRT', 'REJECTED', 'admin', now()`), (e: { code?: string }) => e.code === '23514');
    });

    it('computes eligible SQL totals from own PAID/PROCESSING/SHIPPED/DELIVERED lines only', async () => {
      const summaries = await repo.listEligibleSellerSalesForSettlement(periodStart, periodEnd);
      const bySeller = new Map(summaries.map((row) => [row.sellerId, row.grossAmount]));
      assert.equal(bySeller.get(sellerA), 9_000_000);
      assert.equal(bySeller.get(sellerB), 7_500_000);
      assert.equal(bySeller.has(sellerC), false);
      assert.equal(summaries.length, 2);

      const outside = await repo.listEligibleSellerSalesForSettlement(
        new Date(periodStart.getTime() - 7 * 24 * 3600_000),
        new Date(periodStart.getTime() - 60_001),
      );
      assert.deepEqual(outside, []);
    });

    it('creates snapshot rows once, idempotently, and never rewrites history when the rate changes', async () => {
      const first = await generateSellerSettlementsForPeriod(repo, { periodStart, periodEnd });
      assert.ok(first.ok);
      assert.equal(first.created.length, 2);
      const a = first.created.find((row) => row.sellerId === sellerA);
      const b = first.created.find((row) => row.sellerId === sellerB);
      assert.ok(a && b);
      assert.equal(a.grossAmount, 9_000_000);
      assert.equal(a.commissionRatePercent, 10);
      assert.equal(a.commissionAmount, 900_000);
      assert.equal(a.payableAmount, 8_100_000);
      assert.equal(a.currency, 'IRT');
      assert.equal(a.status, 'PENDING');
      assert.equal(b.grossAmount, 7_500_000);
      assert.equal(b.commissionAmount, 750_000);
      assert.equal(b.payableAmount, 6_750_000);

      // Second run at a DIFFERENT rate for the same period: no duplicate and
      // the stored snapshot (rate 10) is returned unchanged.
      const second = await generateSellerSettlementsForPeriod(repo, {
        periodStart,
        periodEnd,
        commissionRatePercent: 25,
      });
      assert.ok(second.ok);
      assert.equal(second.created.length, 0);
      assert.equal(second.existing.length, 2);
      const keptA = second.existing.find((row) => row.sellerId === sellerA);
      assert.ok(keptA);
      assert.equal(keptA.id, a.id);
      assert.equal(keptA.commissionRatePercent, 10);
      assert.equal(keptA.commissionAmount, 900_000);
      assert.equal(keptA.payableAmount, 8_100_000);

      const rows = await pool.query<{ count: string }>(
        `select count(*)::text as count from commerce.seller_settlements`,
      );
      assert.equal(rows.rows[0]?.count, '2');
    });

    it('enforces seller ownership in SQL on history and detail reads', async () => {
      const settledA = await listSellerOwnSettlements(repo, sellerA);
      const settledB = await listSellerOwnSettlements(repo, sellerB);
      assert.ok(settledA.ok && settledB.ok);
      assert.equal(settledA.settlements.length, 1);
      assert.equal(settledB.settlements.length, 1);
      const [recordA] = settledA.settlements as [SellerSettlementRecord];
      const [recordB] = settledB.settlements as [SellerSettlementRecord];
      assert.equal(recordA.sellerId, sellerA);
      assert.equal(recordB.sellerId, sellerB);

      const bFromA = await readSellerOwnSettlement(repo, sellerA, recordB.id);
      assert.ok(bFromA.ok);
      assert.equal(bFromA.settlement, null);
      const aFromB = await readSellerOwnSettlement(repo, sellerB, recordA.id);
      assert.ok(aFromB.ok);
      assert.equal(aFromB.settlement, null);
      const own = await repo.getSellerSettlement(sellerA, recordA.id);
      assert.ok(own);
      assert.equal(own.id, recordA.id);
    });

    it('performs admin ledger reads and strict status transitions in SQL', async () => {
      const listed = await listAdminSellerSettlements(repo);
      assert.ok(listed.ok);
      assert.equal(listed.rows.length, 2);
      const rowA = listed.rows.find((row) => row.sellerId === sellerA);
      const rowB = listed.rows.find((row) => row.sellerId === sellerB);
      assert.ok(rowA && rowB);
      assert.equal(rowA.sellerShopName, 'فروشگاه الف');
      assert.equal(rowB.sellerShopName, 'فروشگاه ب');

      const filtered = await listAdminSellerSettlements(repo, {
        status: 'PENDING',
        sellerId: sellerA,
      });
      assert.ok(filtered.ok);
      assert.deepEqual(filtered.rows.map((row) => row.id), [rowA.id]);
      const paidOnly = await listAdminSellerSettlements(repo, { status: 'PAID' });
      assert.ok(paidOnly.ok);
      assert.deepEqual(paidOnly.rows, []);

      const shops = await listSellerShopOptions(repo);
      assert.ok(shops.ok);
      assert.deepEqual(
        shops.shops
          .filter((shop) => shop.sellerId === sellerA || shop.sellerId === sellerB)
          .map((shop) => shop.shopName)
          .sort(),
        ['فروشگاه الف', 'فروشگاه ب'].sort(),
      );

      const now = new Date('2026-12-26T10:00:00.000Z');
      const paidNow = new Date('2026-12-27T10:00:00.000Z');

      // PENDING → PAID is not a legal direct transition.
      const early = await markSellerSettlementPaid(repo, {
        settlementId: rowA.id,
        paidBy: 'owner',
        now: paidNow,
      });
      assert.equal(early.ok, false);
      if (!early.ok) assert.equal(early.code, 'ILLEGAL_TRANSITION');

      // PENDING → APPROVED, then PENDING-only moves are refused.
      const approved = await approveSellerSettlement(repo, {
        settlementId: rowA.id,
        reviewedBy: 'owner',
        now,
      });
      assert.ok(approved.ok);
      assert.equal(approved.settlement.status, 'APPROVED');
      assert.equal(approved.settlement.reviewedBy, 'owner');
      assert.equal(approved.settlement.reviewedAt?.getTime(), now.getTime());
      const approveAgain = await approveSellerSettlement(repo, {
        settlementId: rowA.id,
        reviewedBy: 'owner-2',
        now,
      });
      assert.equal(approveAgain.ok, false);
      if (!approveAgain.ok) assert.equal(approveAgain.code, 'ILLEGAL_TRANSITION');
      const rejectApproved = await rejectSellerSettlement(repo, {
        settlementId: rowA.id,
        reviewedBy: 'owner',
        reason: 'دلیل',
        now,
      });
      assert.equal(rejectApproved.ok, false);
      if (!rejectApproved.ok) assert.equal(rejectApproved.code, 'ILLEGAL_TRANSITION');

      // PENDING → REJECTED requires a reason and is terminal.
      const rejectEmpty = await rejectSellerSettlement(repo, {
        settlementId: rowB.id,
        reviewedBy: 'owner',
        reason: '   ',
        now,
      });
      assert.equal(rejectEmpty.ok, false);
      if (!rejectEmpty.ok) assert.equal(rejectEmpty.code, 'VALIDATION_ERROR');
      const rejected = await rejectSellerSettlement(repo, {
        settlementId: rowB.id,
        reviewedBy: 'owner',
        reason: '  مغایرت مبلغ  ',
        now,
      });
      assert.ok(rejected.ok);
      assert.equal(rejected.settlement.status, 'REJECTED');
      assert.equal(rejected.settlement.rejectionReason, 'مغایرت مبلغ');
      const payRejected = await markSellerSettlementPaid(repo, {
        settlementId: rowB.id,
        paidBy: 'owner',
        now: paidNow,
      });
      assert.equal(payRejected.ok, false);
      if (!payRejected.ok) assert.equal(payRejected.code, 'ILLEGAL_TRANSITION');

      // APPROVED → PAID records payer/time and keeps the reviewer + snapshot.
      const paid = await markSellerSettlementPaid(repo, {
        settlementId: rowA.id,
        paidBy: 'owner-pay',
        now: paidNow,
      });
      assert.ok(paid.ok);
      assert.equal(paid.settlement.status, 'PAID');
      assert.equal(paid.settlement.paidBy, 'owner-pay');
      assert.equal(paid.settlement.paidAt?.getTime(), paidNow.getTime());
      assert.equal(paid.settlement.reviewedBy, 'owner');
      assert.equal(paid.settlement.reviewedAt?.getTime(), now.getTime());

      // The SQL rows keep the snapshot and the recorded audit fields.
      const stored = await pool.query<{
        id: string;
        status: string;
        gross_amount: string;
        commission_rate_percent: number;
        commission_amount: string;
        payable_amount: string;
        reviewed_by: string | null;
        reviewed_at: Date | null;
        rejection_reason: string | null;
        paid_by: string | null;
        paid_at: Date | null;
      }>(
        `select id, status::text as status, gross_amount::text, commission_rate_percent,
                commission_amount::text, payable_amount::text,
                reviewed_by, reviewed_at, rejection_reason, paid_by, paid_at
           from commerce.seller_settlements order by seller_id`,
      );
      const rawA = stored.rows.find((row) => row.id === rowA.id);
      const rawB = stored.rows.find((row) => row.id === rowB.id);
      assert.ok(rawA && rawB);
      assert.equal(rawA.status, 'PAID');
      assert.equal(rawA.gross_amount, String(rowA.grossAmount));
      assert.equal(rawA.commission_amount, String(rowA.commissionAmount));
      assert.equal(rawA.payable_amount, String(rowA.payableAmount));
      assert.equal(rawA.commission_rate_percent, rowA.commissionRatePercent);
      assert.equal(rawA.reviewed_by, 'owner');
      assert.ok(rawA.reviewed_at !== null);
      assert.equal(rawA.paid_by, 'owner-pay');
      assert.ok(rawA.paid_at !== null);
      assert.equal(rawB.status, 'REJECTED');
      assert.equal(rawB.reviewed_by, 'owner');
      assert.equal(rawB.rejection_reason, 'مغایرت مبلغ');
      assert.equal(rawB.paid_by, null);
      assert.equal(rawB.gross_amount, String(rowB.grossAmount));

      // Seller-scoped reads still expose only each seller's own row.
      const ownA = await listSellerOwnSettlements(repo, sellerA);
      const ownB = await listSellerOwnSettlements(repo, sellerB);
      assert.ok(ownA.ok && ownB.ok);
      assert.deepEqual(ownA.settlements.map((row) => row.id), [rowA.id]);
      assert.deepEqual(ownB.settlements.map((row) => row.id), [rowB.id]);
      const cross = await readSellerOwnSettlement(repo, sellerA, rowB.id);
      assert.ok(cross.ok);
      assert.equal(cross.settlement, null);
    });
  },
);
