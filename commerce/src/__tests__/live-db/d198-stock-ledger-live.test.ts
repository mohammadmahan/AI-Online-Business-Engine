import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { after, before, describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { Pool } from 'pg';

import type { CheckoutDraft } from '@/contracts/storefront';
import { createCommerceDb, type CommerceDb } from '@/db';
import { categories } from '@/db/schema';
import { DEFAULT_SHIPPING_METHOD_ID } from '@/lib/shipping';
import { STOCK_MOVEMENT_REASONS } from '@/lib/stock-ledger';
import { mockPaymentGateway } from '@/server/payments/gateway';
import {
  createPostgresRepository,
  type CommerceRepository,
} from '@/server/repository';
import { placeCheckoutOrder } from '@/server/services/checkout';
import { MERCHANT_TRANSITION } from '@/server/services/orders';
import { createProduct } from '@/server/services/products';

/**
 * D-198 Milestone 2 — stock history / restock ledger against REAL PostgreSQL.
 *
 * The unit suite proves the service rules on the in-memory double; this suite
 * proves the storage properties only PostgreSQL can enforce:
 *
 *  - migration `0017_stock_movements` creates the table, enums, CHECKs and the
 *    partial unique index for order-driven movements;
 *  - checkout reservation, cancellation, return, abandoned sweep and manual
 *    adjustment each write the ledger row in the SAME transaction as the stock
 *    change, with the correct resulting stock and source/reason;
 *  - replaying a transition or idempotent checkout writes exactly one movement;
 *    a direct duplicate order-driven insert is refused with 23505;
 *  - an injected ledger failure rolls the stock change back with it;
 *  - the PostgreSQL read methods match the in-memory double's contract.
 *
 * Target is the disposable loopback harness (`docker-compose.db.yml`). An absent
 * or non-loopback `COMMERCE_DATABASE_URL` skips fail-closed, and the schema is
 * dropped and the COMMITTED migrations re-applied so every run starts empty.
 */

const HARNESS_URL = process.env.COMMERCE_DATABASE_URL?.trim();
const LOOPBACK_HOSTS = new Set(['127.0.0.1', 'localhost', '::1', '[::1]']);

function skipReason(): string | undefined {
  if (!HARNESS_URL) {
    return 'COMMERCE_DATABASE_URL not set — live stock-ledger suite skipped (fail-closed)';
  }
  try {
    const target = new URL(HARNESS_URL);
    if (!LOOPBACK_HOSTS.has(target.hostname)) {
      return `COMMERCE_DATABASE_URL host "${target.hostname}" is not loopback — refusing to write to a non-local instance`;
    }
  } catch {
    return 'COMMERCE_DATABASE_URL is not a parseable URL — skipped';
  }
  return undefined;
}

const MIGRATIONS_FOLDER = fileURLToPath(new URL('../../../drizzle', import.meta.url));

describe(
  'D-198 Milestone 2 — stock history ledger (live PostgreSQL)',
  { skip: skipReason() },
  () => {
    let pool!: Pool;
    let db!: CommerceDb;
    let repo!: CommerceRepository;
    let categoryId = '';

    let sequence = 0;

    function draft(
      variantId: string,
      quantity: number,
      idempotencyKey: string = crypto.randomUUID(),
    ): CheckoutDraft {
      return {
        customer: {
          fullName: 'زهرا محمدی',
          phoneNumber: '09123456789',
          address: 'تهران، خیابان ولیعصر، پلاک ۱۲',
          postalCode: '1999999999',
        },
        couponCode: null,
        shippingMethodId: DEFAULT_SHIPPING_METHOD_ID,
        lines: [{ variantId, quantity }],
        idempotencyKey,
      };
    }

    async function seedVariant(stockQuantity = 5): Promise<string> {
      sequence += 1;
      const slug = `stock-ledger-live-${sequence}`;
      const created = await createProduct(repo, {
        categoryId,
        title: 'مانتو دفترچه زنده',
        slug,
        basePrice: 1_200_000,
        discountPrice: null,
        descriptionRaw: 'مانتو برای آزمون دفترچهٔ موجودی زنده.',
        descriptionHtml: '<p>مانتو</p>',
        fabricType: 'کتان',
        season: 'تابستان',
        status: 'PUBLISHED',
        variants: [
          {
            sku: `${slug}-M`,
            colorName: 'مشکی',
            colorHex: '#111111',
            size: 'M',
            stockQuantity,
          },
        ],
        images: [],
      });
      assert.equal(created.ok, true, JSON.stringify(created));
      if (!created.ok) {
        throw new Error('fixture product refused');
      }
      return created.variantIds[0] as string;
    }

    async function stockOf(variantId: string): Promise<number> {
      const { rows } = await pool.query<{ stock_quantity: number }>(
        'select stock_quantity from commerce.product_variants where id = $1',
        [variantId],
      );
      assert.equal(rows.length, 1);
      return rows[0]?.stock_quantity as number;
    }

    async function movementCount(where: string, params: unknown[]): Promise<number> {
      const { rows } = await pool.query<{ n: number }>(
        `select count(*)::int as n from commerce.stock_movements where ${where}`,
        params,
      );
      return rows[0]?.n as number;
    }

    async function refusalCode(run: () => Promise<unknown>): Promise<string> {
      try {
        await run();
      } catch (error) {
        let current: unknown = error;
        for (let depth = 0; depth < 6 && typeof current === 'object' && current !== null; depth += 1) {
          const candidate = current as { code?: unknown; cause?: unknown };
          if (typeof candidate.code === 'string' && /^[0-9A-Z]{5}$/.test(candidate.code)) {
            return candidate.code;
          }
          current = candidate.cause;
        }
        return 'unknown';
      }
      assert.fail('the database ACCEPTED a statement the ledger must refuse');
    }

    async function installFailingTrigger(): Promise<void> {
      await pool.query(`
        create or replace function commerce.test_fail_stock_movement()
        returns trigger language plpgsql as $$
        begin
          raise exception 'injected_stock_ledger_failure';
        end;
        $$;
      `);
      await pool.query(`
        create trigger test_fail_stock_movement
        before insert on commerce.stock_movements
        for each row execute function commerce.test_fail_stock_movement();
      `);
    }

    async function removeFailingTrigger(): Promise<void> {
      await pool.query(
        'drop trigger if exists test_fail_stock_movement on commerce.stock_movements',
      );
      await pool.query('drop function if exists commerce.test_fail_stock_movement()');
    }

    before(async () => {
      const handle = createCommerceDb(HARNESS_URL as string);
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

      const [category] = await db
        .insert(categories)
        .values({ name: 'مانتو', slug: 'stock-ledger-live', description: 'دستهٔ آزمون' })
        .returning({ id: categories.id });
      assert.ok(category);
      categoryId = category.id;
    });

    after(async () => {
      await removeFailingTrigger();
      await pool.end();
    });

    it('applies migration 0017 with closed enums, checks and the order-driven unique index', async () => {
      const table = await pool.query<{ n: string }>(
        `select to_regclass('commerce.stock_movements')::text as n`,
      );
      assert.equal(table.rows[0]?.n, 'commerce.stock_movements');

      const kinds = await pool.query<{ n: string }>(
        `select e.enumlabel as n from pg_enum e
           join pg_type t on t.oid = e.enumtypid
           join pg_namespace ns on ns.oid = t.typnamespace
          where ns.nspname = 'commerce' and t.typname = 'stock_movement_kind'
          order by e.enumsortorder`,
      );
      assert.deepEqual(
        kinds.rows.map((row) => row.n),
        ['RESERVATION', 'CANCEL', 'RETURN', 'MANUAL_ADJUST'],
      );
      const sources = await pool.query<{ n: string }>(
        `select e.enumlabel as n from pg_enum e
           join pg_type t on t.oid = e.enumtypid
           join pg_namespace ns on ns.oid = t.typnamespace
          where ns.nspname = 'commerce' and t.typname = 'stock_movement_source'
          order by e.enumsortorder`,
      );
      assert.deepEqual(
        sources.rows.map((row) => row.n),
        ['STOREFRONT', 'MERCHANT_PANEL', 'PAYMENT_CALLBACK', 'SYSTEM'],
      );

      const checks = await pool.query<{ n: string }>(
        `select conname as n from pg_constraint
           join pg_namespace ns on ns.oid = connamespace
          where ns.nspname = 'commerce'
            and conrelid = 'commerce.stock_movements'::regclass
            and contype = 'c'
          order by conname`,
      );
      assert.deepEqual(
        checks.rows.map((row) => row.n),
        [
          'stock_movements_quantity_delta_non_zero',
          'stock_movements_reason_length',
          'stock_movements_resulting_stock_non_negative',
        ],
      );

      const index = await pool.query<{ def: string }>(
        `select indexdef as def from pg_indexes
          where schemaname = 'commerce' and indexname = 'stock_movements_order_driven_unique'`,
      );
      assert.match(index.rows[0]?.def ?? '', /UNIQUE INDEX/);
      assert.match(index.rows[0]?.def ?? '', /WHERE/);
      assert.match(index.rows[0]?.def ?? '', /RESERVATION/);
    });

    it('writes one RESERVATION at checkout, dedupes the replay and refuses a duplicate order-driven insert', async () => {
      const variantId = await seedVariant(5);
      const key = crypto.randomUUID();
      const placed = await placeCheckoutOrder(repo, mockPaymentGateway, draft(variantId, 2, key));
      assert.equal(placed.ok, true, JSON.stringify(placed));
      if (!placed.ok) return;
      assert.equal(await stockOf(variantId), 3);

      const rows = await repo.listOrderStockMovements(placed.orderId);
      assert.equal(rows.length, 1);
      assert.equal(rows[0]?.movementKind, 'RESERVATION');
      assert.equal(rows[0]?.quantityDelta, -2);
      assert.equal(rows[0]?.resultingStock, 3);
      assert.equal(rows[0]?.source, 'STOREFRONT');
      assert.equal(rows[0]?.reason, STOCK_MOVEMENT_REASONS.CHECKOUT_RESERVATION);
      assert.equal(rows[0]?.sku.endsWith('-M'), true);

      const replay = await placeCheckoutOrder(
        repo,
        mockPaymentGateway,
        draft(variantId, 2, key),
      );
      assert.equal(replay.ok, true);
      assert.equal(replay.ok && replay.replayed, true);
      assert.equal(await stockOf(variantId), 3);
      assert.equal(await movementCount('order_id = $1', [placed.orderId]), 1);

      const duplicate = await refusalCode(() =>
        pool.query(
          `insert into commerce.stock_movements
             (variant_id, order_id, movement_kind, quantity_delta, resulting_stock, source, reason)
           values ($1, $2, 'RESERVATION', -2, 3, 'STOREFRONT', $3)`,
          [variantId, placed.orderId, STOCK_MOVEMENT_REASONS.CHECKOUT_RESERVATION],
        ),
      );
      assert.equal(duplicate, '23505');

      const recent = await repo.listRecentStockMovements(50);
      assert.equal(
        recent.some((row) => row.id === rows[0]?.id && row.orderId === placed.orderId),
        true,
      );
    });

    it('writes CANCEL and RETURN once each and ignores a replayed transition', async () => {
      const cancelVariant = await seedVariant(5);
      const cancelled = await placeCheckoutOrder(
        repo,
        mockPaymentGateway,
        draft(cancelVariant, 2),
      );
      assert.equal(cancelled.ok, true);
      if (!cancelled.ok) return;
      assert.equal(await stockOf(cancelVariant), 3);

      assert.equal(
        await repo.updateOrderStatus(cancelled.orderId, 'CANCELLED', MERCHANT_TRANSITION),
        true,
      );
      assert.equal(await stockOf(cancelVariant), 5);
      let rows = await repo.listOrderStockMovements(cancelled.orderId);
      assert.deepEqual(
        rows.map((row) => [row.movementKind, row.quantityDelta, row.resultingStock]),
        [
          ['RESERVATION', -2, 3],
          ['CANCEL', 2, 5],
        ],
      );
      assert.equal(rows[1]?.source, 'MERCHANT_PANEL');
      assert.equal(rows[1]?.reason, STOCK_MOVEMENT_REASONS.ORDER_CANCELLED);

      assert.equal(
        await repo.updateOrderStatus(cancelled.orderId, 'CANCELLED', MERCHANT_TRANSITION),
        true,
      );
      assert.equal(await stockOf(cancelVariant), 5);
      assert.equal((await repo.listOrderStockMovements(cancelled.orderId)).length, 2);

      const returnVariant = await seedVariant(5);
      const returned = await placeCheckoutOrder(
        repo,
        mockPaymentGateway,
        draft(returnVariant, 1),
      );
      assert.equal(returned.ok, true);
      if (!returned.ok) return;
      for (const next of ['PAID', 'PROCESSING', 'SHIPPED', 'RETURNED'] as const) {
        assert.equal(
          await repo.updateOrderStatus(returned.orderId, next, MERCHANT_TRANSITION),
          true,
          `must reach ${next}`,
        );
      }
      assert.equal(await stockOf(returnVariant), 5);
      rows = await repo.listOrderStockMovements(returned.orderId);
      assert.deepEqual(
        rows.map((row) => [row.movementKind, row.quantityDelta, row.resultingStock]),
        [
          ['RESERVATION', -1, 4],
          ['RETURN', 1, 5],
        ],
      );
      assert.equal(rows[1]?.source, 'MERCHANT_PANEL');
      assert.equal(rows[1]?.reason, STOCK_MOVEMENT_REASONS.ORDER_RETURNED);

      assert.equal(
        await repo.updateOrderStatus(returned.orderId, 'RETURNED', MERCHANT_TRANSITION),
        true,
      );
      assert.equal(await stockOf(returnVariant), 5);
      assert.equal((await repo.listOrderStockMovements(returned.orderId)).length, 2);
    });

    it('writes a SYSTEM CANCEL on the abandoned sweep once', async () => {
      const variantId = await seedVariant(6);
      const placed = await placeCheckoutOrder(
        repo,
        mockPaymentGateway,
        draft(variantId, 2),
      );
      assert.equal(placed.ok, true);
      if (!placed.ok) return;
      assert.equal(await stockOf(variantId), 4);

      const released = await repo.releaseAbandonedOrders(
        new Date(Date.now() + 60_000),
        new Date(),
      );
      assert.equal(released.includes(placed.orderId), true);
      assert.equal(await stockOf(variantId), 6);
      const rows = await repo.listOrderStockMovements(placed.orderId);
      assert.deepEqual(
        rows.map((row) => [row.movementKind, row.quantityDelta, row.resultingStock]),
        [
          ['RESERVATION', -2, 4],
          ['CANCEL', 2, 6],
        ],
      );
      assert.equal(rows[1]?.source, 'SYSTEM');
      assert.equal(rows[1]?.reason, STOCK_MOVEMENT_REASONS.ABANDONED_PENDING_TIMEOUT);

      const again = await repo.releaseAbandonedOrders(
        new Date(Date.now() + 60_000),
        new Date(),
      );
      assert.equal(again.includes(placed.orderId), false);
      assert.equal((await repo.listOrderStockMovements(placed.orderId)).length, 2);
      assert.equal(await stockOf(variantId), 6);
    });

    it('writes MANUAL_ADJUST, skips a no-op and rolls rollback on an injected ledger failure', async () => {
      const variantId = await seedVariant(5);
      assert.equal(await repo.updateVariantStock(variantId, 9), true);
      assert.equal(await stockOf(variantId), 9);
      let rows = await repo.listRecentStockMovements(100);
      const first = rows.find((row) => row.variantId === variantId);
      assert.ok(first);
      assert.equal(first.movementKind, 'MANUAL_ADJUST');
      assert.equal(first.quantityDelta, 4);
      assert.equal(first.resultingStock, 9);
      assert.equal(first.orderId, null);
      assert.equal(first.source, 'MERCHANT_PANEL');
      assert.equal(first.reason, STOCK_MOVEMENT_REASONS.MANUAL_ADJUSTMENT);

      assert.equal(await repo.updateVariantStock(variantId, 9), true);
      assert.equal(await movementCount('variant_id = $1', [variantId]), 1);

      assert.equal(await repo.updateVariantStock(variantId, 2), true);
      rows = await repo.listRecentStockMovements(2);
      assert.equal(rows[0]?.variantId, variantId);
      assert.equal(rows[0]?.quantityDelta, -7);
      assert.equal(rows[0]?.resultingStock, 2);
      assert.equal(rows[1]?.variantId, variantId);
      assert.equal(rows[1]?.quantityDelta, 4);
      assert.equal(rows[1]?.resultingStock, 9);

      // An injected ledger failure rolls the stock change back with it.
      const rollbackVariant = await seedVariant(5);
      await installFailingTrigger();
      try {
        await assert.rejects(() => repo.updateVariantStock(rollbackVariant, 8));
      } finally {
        await removeFailingTrigger();
      }
      assert.equal(await stockOf(rollbackVariant), 5);
      assert.equal(
        await movementCount('variant_id = $1', [rollbackVariant]),
        0,
      );
    });

    it('rolls back a checkout order and its stock when the ledger insert fails', async () => {
      const variantId = await seedVariant(5);
      const key = crypto.randomUUID();
      await installFailingTrigger();
      let placed;
      try {
        placed = await placeCheckoutOrder(
          repo,
          mockPaymentGateway,
          draft(variantId, 2, key),
        );
      } finally {
        await removeFailingTrigger();
      }
      assert.equal(placed?.ok, false);
      assert.equal(placed?.ok === false ? placed.code : '', 'UNEXPECTED');
      assert.equal(await stockOf(variantId), 5);
      const orders = await pool.query<{ n: number }>(
        'select count(*)::int as n from commerce.orders where idempotency_key = $1',
        [key],
      );
      assert.equal(orders.rows[0]?.n, 0);
      assert.equal(await movementCount('variant_id = $1', [variantId]), 0);
    });
  },
);
