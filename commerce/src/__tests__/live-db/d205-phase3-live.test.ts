import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { after, before, describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { Pool } from 'pg';

import { createCommerceDb, type CommerceDb } from '@/db';
import { DEFAULT_SHIPPING_METHOD_ID } from '@/lib/shipping';
import type { SellerOrderItemStatus } from '@/lib/seller-orders';
import { hashSellerPassword } from '@/server/auth/seller-auth';
import type { CommerceRepository } from '@/server/repository';
import { createPostgresRepository } from '@/server/repository';
import {
  listSellerOrders,
  readSellerOrderDetail,
  updateSellerOrderItemStatus,
} from '@/server/services/seller-orders';

/**
 * D-205 Phase 3 — seller orders and the per-item seller status against REAL
 * PostgreSQL.
 *
 * Proves what only the database can: migration 0024 (the closed
 * `order_item_seller_status` enum and the NOT NULL DEFAULT 'NEW' column on
 * `order_items`), the SQL ownership predicates (a seller reads only orders
 * holding their own lines and only their own items; another seller's line, a
 * store-owned line and an unknown id write nothing), the transaction-free
 * single-column write (orders.status, order_status_history,
 * orders.tracking_code and stock are unchanged byte for byte), and the
 * storage-level refusal of a stale write.
 *
 * ISOLATION: this suite DROPS AND RE-MIGRATES its target schema, so it REFUSES
 * the shared harness database `/commerce_smoke` to preserve its fixtures —
 * point COMMERCE_DATABASE_URL at an isolated disposable database on the same
 * loopback instance (e.g. `commerce_seller_phase3_test`). Never port 55433.
 */

const TARGET_URL = process.env.COMMERCE_DATABASE_URL?.trim();
const LOOPBACK_HOSTS = new Set(['127.0.0.1', 'localhost', '::1', '[::1]']);

function skipReason(): string | undefined {
  if (!TARGET_URL) {
    return 'COMMERCE_DATABASE_URL not set — live D-205 Phase 3 suite skipped (fail-closed)';
  }
  try {
    const target = new URL(TARGET_URL);
    if (!LOOPBACK_HOSTS.has(target.hostname)) {
      return `COMMERCE_DATABASE_URL host "${target.hostname}" is not loopback — refusing a non-local instance`;
    }
    if (target.pathname === '/commerce_smoke') {
      return 'this suite resets its target schema — refusing the shared harness DB `/commerce_smoke`; point COMMERCE_DATABASE_URL at an isolated database (e.g. `/commerce_seller_phase3_test`)';
    }
  } catch {
    return 'COMMERCE_DATABASE_URL is not a parseable URL — skipped';
  }
  return undefined;
}

const MIGRATIONS_FOLDER = fileURLToPath(new URL('../../../drizzle', import.meta.url));
const PASSWORD = 'live-phase3-password';

describe(
  'D-205 Phase 3 — seller orders and per-item status (live PostgreSQL)',
  { skip: skipReason() },
  () => {
    let pool!: Pool;
    let db!: CommerceDb;
    let repo!: CommerceRepository;
    let categoryId = '';
    let sellerA = '';
    let sellerB = '';
    let variantA1 = '';
    let variantA2 = '';
    let variantB1 = '';
    let variantStore = '';
    let orderA = '';
    let orderAMulti = '';
    let orderB = '';
    let orderStore = '';
    let orderMixed = '';

    async function createProduct(
      sellerId: string | null,
      key: string,
      variantKeys: string[],
    ): Promise<{ productId: string; variantIds: string[] }> {
      const created = await repo.createProductGraph({
        product: {
          categoryId,
          title: `محصول ${key}`,
          slug: `d205p3-${key}`,
          basePrice: 1_500_000,
          discountPrice: null,
          descriptionRaw: 'توضیح آزمون D-205 Phase 3.',
          descriptionHtml: '<p>توضیح آزمون D-205 Phase 3.</p>',
          fabricType: 'کتان',
          season: 'تابستان',
          careInstructions: null,
          status: 'PUBLISHED',
          sellerId,
        },
        variants: variantKeys.map((variantKey, index) => ({
          sku: `D205P3-${variantKey}`,
          colorName: 'مشکی',
          colorHex: '#111111',
          // The matrix is unique per (product, size, colour): one size per row.
          size: ['M', 'L', 'XL'][index] ?? 'XXL',
          stockQuantity: 10,
          priceOverride: null,
        })),
        images: [],
      });
      return { productId: created.productId, variantIds: created.variantIds };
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
      assert.ok(placed.ok, `the fixture order must be written: ${JSON.stringify(placed)}`);
      return placed.orderId;
    }

    async function itemIdBySku(orderId: string, sku: string): Promise<string> {
      const { rows } = await pool.query<{ id: string }>(
        `select oi.id from commerce.order_items oi
           join commerce.product_variants pv on pv.id = oi.variant_id
          where oi.order_id = $1 and pv.sku = $2`,
        [orderId, sku],
      );
      assert.equal(rows.length, 1, `line ${sku} on order ${orderId}`);
      return rows[0]?.id as string;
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

      const { rows } = await pool.query<{ id: string }>(
        `insert into commerce.categories (name, slug, description)
         values ('مانتو', 'd205p3-cat', 'دستهٔ آزمون D-205 Phase 3') returning id`,
      );
      categoryId = rows[0]?.id as string;
      assert.ok(categoryId);

      const a = await repo.createSellerAccount({
        phone: '09120004001',
        passwordHash: hashSellerPassword(PASSWORD),
        shopName: 'فروشگاه الف',
        slug: 'd205p3-shop-a',
      });
      const b = await repo.createSellerAccount({
        phone: '09120004002',
        passwordHash: hashSellerPassword(PASSWORD),
        shopName: 'فروشگاه ب',
        slug: 'd205p3-shop-b',
      });
      assert.ok(a && b);
      sellerA = a.sellerId;
      sellerB = b.sellerId;
      await pool.query(`update commerce.sellers set status = 'ACTIVE' where id = any($1::uuid[])`, [
        [sellerA, sellerB],
      ]);

      const createdA = await createProduct(sellerA, 'a', ['A1', 'A2']);
      const createdB = await createProduct(sellerB, 'b', ['B1']);
      const createdStore = await createProduct(null, 'store', ['S1']);
      variantA1 = createdA.variantIds[0] as string;
      variantA2 = createdA.variantIds[1] as string;
      variantB1 = createdB.variantIds[0] as string;
      variantStore = createdStore.variantIds[0] as string;

      orderA = await placeOrder([{ variantId: variantA1, quantity: 2 }], '09121110021');
      orderAMulti = await placeOrder(
        [
          { variantId: variantA1, quantity: 1 },
          { variantId: variantA2, quantity: 1 },
        ],
        '09121110022',
      );
      orderB = await placeOrder([{ variantId: variantB1, quantity: 1 }], '09121110023');
      orderStore = await placeOrder([{ variantId: variantStore, quantity: 1 }], '09121110024');
      orderMixed = await placeOrder(
        [
          { variantId: variantA2, quantity: 1 },
          { variantId: variantB1, quantity: 3 },
        ],
        '09121110025',
      );
    });

    after(async () => {
      await pool.end();
    });

    it('applies migration 0024: the closed enum, the NOT NULL DEFAULT NEW column', async () => {
      const enumRows = await pool.query<{ labels: string }>(
        `select enum_range(null::commerce.order_item_seller_status)::text as labels`,
      );
      assert.equal(enumRows.rows[0]?.labels, '{NEW,PREPARING,SHIPPED}');

      const column = await pool.query<{
        data_type: string;
        udt_name: string;
        is_nullable: string;
        column_default: string | null;
      }>(
        `select data_type, udt_name, is_nullable, column_default
           from information_schema.columns
          where table_schema = 'commerce' and table_name = 'order_items'
            and column_name = 'seller_status'`,
      );
      assert.equal(column.rows.length, 1);
      assert.equal(column.rows[0]?.is_nullable, 'NO');
      assert.equal(column.rows[0]?.udt_name, 'order_item_seller_status');
      assert.match(column.rows[0]?.column_default ?? '', /'NEW'/);

      // Every existing line was given the default — nothing was rewritten.
      const values = await pool.query<{ seller_status: string }>(
        `select distinct seller_status::text as seller_status from commerce.order_items`,
      );
      assert.deepEqual(
        values.rows.map((row) => row.seller_status),
        ['NEW'],
      );

      // The closed set is enforced by PostgreSQL: an unknown value is refused.
      await assert.rejects(
        pool.query(
          `update commerce.order_items set seller_status = 'CANCELLED' where order_id = $1`,
          [orderA],
        ),
        (error: { code?: string }) => error.code === '22P02',
      );
    });

    it('lists only the orders holding the seller’s own lines, with own quantities', async () => {
      const listedA = await listSellerOrders(repo, sellerA);
      assert.ok(listedA.ok);
      assert.deepEqual(
        listedA.rows.map((row) => row.id).sort(),
        [orderA, orderAMulti, orderMixed].sort(),
      );
      assert.equal(listedA.rows.find((row) => row.id === orderMixed)?.itemCount, 1);

      const listedB = await listSellerOrders(repo, sellerB);
      assert.ok(listedB.ok);
      assert.deepEqual(
        listedB.rows.map((row) => row.id).sort(),
        [orderB, orderMixed].sort(),
      );
      assert.equal(listedB.rows.find((row) => row.id === orderMixed)?.itemCount, 3);
      assert.equal(listedB.rows.some((row) => row.id === orderStore), false);
      assert.equal(listedA.rows.some((row) => row.id === orderStore), false);

      // The admin list still reads every order.
      const adminIds = (await repo.listOrders()).map((row) => row.id);
      for (const id of [orderA, orderB, orderStore, orderMixed]) {
        assert.ok(adminIds.includes(id));
      }
    });

    it('shows only own items in the detail, including on the mixed-seller order', async () => {
      const mixedA = await readSellerOrderDetail(repo, sellerA, orderMixed);
      assert.ok(mixedA.ok && mixedA.order);
      assert.deepEqual(
        mixedA.order.items.map((item) => item.sku),
        ['D205P3-A2'],
      );
      assert.equal(mixedA.order.items[0]?.sellerStatus, 'NEW');

      const mixedB = await readSellerOrderDetail(repo, sellerB, orderMixed);
      assert.ok(mixedB.ok && mixedB.order);
      assert.deepEqual(
        mixedB.order.items.map((item) => item.sku),
        ['D205P3-B1'],
      );

      // Another seller's order, the store-owned order and a bad id are absent.
      for (const orderId of [orderB, orderStore, '00000000-0000-4000-8000-000000000000']) {
        const read = await readSellerOrderDetail(repo, sellerA, orderId);
        assert.ok(read.ok);
        assert.equal(read.order, null, orderId);
      }

      // The admin detail still reads BOTH lines of the mixed order.
      const adminMixed = await repo.getOrderDetail(orderMixed);
      assert.equal(adminMixed?.items.length, 2);
      assert.equal(adminMixed?.itemCount, 4);
    });

    it('writes only an own line: guessed ids of another seller or the store write nothing', async () => {
      const bOnMixed = await itemIdBySku(orderMixed, 'D205P3-B1');
      const bItem = await itemIdBySku(orderB, 'D205P3-B1');
      const storeItem = await itemIdBySku(orderStore, 'D205P3-S1');

      for (const attempt of [
        { orderId: orderB, itemId: bItem },
        { orderId: orderStore, itemId: storeItem },
        { orderId: orderMixed, itemId: bOnMixed },
        { orderId: orderA, itemId: bOnMixed },
      ]) {
        const result = await updateSellerOrderItemStatus(repo, sellerA, {
          ...attempt,
          to: 'PREPARING',
        });
        assert.equal(result.ok, false, JSON.stringify(attempt));
        if (result.ok) continue;
        assert.equal(result.code, 'NOT_FOUND', JSON.stringify(attempt));
      }

      // Nothing was written by any of the refused calls.
      const { rows } = await pool.query<{ seller_status: string }>(
        `select seller_status::text as seller_status from commerce.order_items
          where id = any($1::uuid[])`,
        [[bOnMixed, bItem, storeItem]],
      );
      assert.deepEqual(
        rows.map((row) => row.seller_status),
        ['NEW', 'NEW', 'NEW'],
      );
    });

    it('moves a line only along NEW → PREPARING → SHIPPED and refuses every other move', async () => {
      const itemId = await itemIdBySku(orderA, 'D205P3-A1');

      for (const to of ['SHIPPED', 'NEW'] as SellerOrderItemStatus[]) {
        const refused = await updateSellerOrderItemStatus(repo, sellerA, {
          orderId: orderA,
          itemId,
          to,
        });
        assert.equal(refused.ok, false, to);
        if (!refused.ok) assert.equal(refused.code, 'ILLEGAL_TRANSITION', to);
      }

      const preparing = await updateSellerOrderItemStatus(repo, sellerA, {
        orderId: orderA,
        itemId,
        to: 'PREPARING',
      });
      assert.ok(preparing.ok);
      // The SQL write is guarded by the expected `from` status: a stale
      // caller (still reading NEW) answers STALE and writes nothing.
      assert.deepEqual(
        await repo.updateSellerOrderItemStatus(sellerA, orderA, itemId, 'NEW', 'PREPARING'),
        { ok: false, reason: 'STALE' },
      );

      for (const to of ['NEW', 'PREPARING'] as SellerOrderItemStatus[]) {
        const refused = await updateSellerOrderItemStatus(repo, sellerA, {
          orderId: orderA,
          itemId,
          to,
        });
        assert.equal(refused.ok, false, `PREPARING → ${to}`);
        if (!refused.ok) assert.equal(refused.code, 'ILLEGAL_TRANSITION', `PREPARING → ${to}`);
      }

      const shipped = await updateSellerOrderItemStatus(repo, sellerA, {
        orderId: orderA,
        itemId,
        to: 'SHIPPED',
      });
      assert.ok(shipped.ok);
      for (const to of ['NEW', 'PREPARING', 'SHIPPED'] as SellerOrderItemStatus[]) {
        const terminal = await updateSellerOrderItemStatus(repo, sellerA, {
          orderId: orderA,
          itemId,
          to,
        });
        assert.equal(terminal.ok, false, `SHIPPED → ${to}`);
        if (!terminal.ok) assert.equal(terminal.code, 'ILLEGAL_TRANSITION', `SHIPPED → ${to}`);
      }

      const { rows } = await pool.query<{ seller_status: string }>(
        `select seller_status::text as seller_status from commerce.order_items where id = $1`,
        [itemId],
      );
      assert.equal(rows[0]?.seller_status, 'SHIPPED');
    });

    it('moves ONE line only and never the shared order, its history, tracking code or stock', async () => {
      const first = await itemIdBySku(orderAMulti, 'D205P3-A1');
      const second = await itemIdBySku(orderAMulti, 'D205P3-A2');

      // A shared tracking code and a moved order make any accidental write visible.
      assert.equal(await repo.updateOrderTracking(orderAMulti, 'D205P3-TRK-0001'), true);
      assert.equal(
        await repo.updateOrderStatus(orderAMulti, 'PAID', { source: 'MERCHANT_PANEL' }),
        true,
      );

      const beforeOrder = await pool.query<{
        status: string;
        tracking_code: string | null;
        updated_at: Date;
        total_amount: string;
        discount_amount: string;
        shipping_amount: string;
        item_count: string;
      }>(
        `select status::text as status, tracking_code, updated_at,
                total_amount::text as total_amount, discount_amount::text as discount_amount,
                shipping_amount::text as shipping_amount,
                (select coalesce(sum(quantity), 0)::text from commerce.order_items
                  where order_id = orders.id) as item_count
           from commerce.orders where id = $1`,
        [orderAMulti],
      );
      const beforeHistory = await pool.query(
        `select id, from_status::text, to_status::text, source::text, created_at
           from commerce.order_status_history where order_id = $1 order by created_at, id`,
        [orderAMulti],
      );
      const beforeStock = await pool.query(
        `select id, stock_quantity from commerce.product_variants
          where id = any($1::uuid[]) order by id`,
        [[variantA1, variantA2]],
      );
      const beforeLedger = await pool.query(
        `select id, variant_id, quantity_delta, resulting_stock from commerce.stock_movements
          where order_id = $1 order by created_at, id`,
        [orderAMulti],
      );
      assert.ok(beforeHistory.rows.length > 0);
      assert.ok(beforeLedger.rows.length > 0);

      const preparing = await updateSellerOrderItemStatus(repo, sellerA, {
        orderId: orderAMulti,
        itemId: first,
        to: 'PREPARING',
      });
      assert.ok(preparing.ok);
      const shipped = await updateSellerOrderItemStatus(repo, sellerA, {
        orderId: orderAMulti,
        itemId: first,
        to: 'SHIPPED',
      });
      assert.ok(shipped.ok);

      const afterOrder = await pool.query(
        `select status::text as status, tracking_code, updated_at,
                total_amount::text as total_amount, discount_amount::text as discount_amount,
                shipping_amount::text as shipping_amount,
                (select coalesce(sum(quantity), 0)::text from commerce.order_items
                  where order_id = orders.id) as item_count
           from commerce.orders where id = $1`,
        [orderAMulti],
      );
      assert.deepEqual(afterOrder.rows, beforeOrder.rows);
      const afterHistory = await pool.query(
        `select id, from_status::text, to_status::text, source::text, created_at
           from commerce.order_status_history where order_id = $1 order by created_at, id`,
        [orderAMulti],
      );
      assert.deepEqual(afterHistory.rows, beforeHistory.rows);
      const afterStock = await pool.query(
        `select id, stock_quantity from commerce.product_variants
          where id = any($1::uuid[]) order by id`,
        [[variantA1, variantA2]],
      );
      assert.deepEqual(afterStock.rows, beforeStock.rows);
      const afterLedger = await pool.query(
        `select id, variant_id, quantity_delta, resulting_stock from commerce.stock_movements
          where order_id = $1 order by created_at, id`,
        [orderAMulti],
      );
      assert.deepEqual(afterLedger.rows, beforeLedger.rows);

      // The moved line changed; the other own line of the SAME order did not.
      const { rows } = await pool.query<{ id: string; seller_status: string }>(
        `select id, seller_status::text as seller_status from commerce.order_items
          where id = any($1::uuid[])`,
        [[first, second]],
      );
      const byId = new Map(rows.map((row) => [row.id, row.seller_status]));
      assert.equal(byId.get(first), 'SHIPPED');
      assert.equal(byId.get(second), 'NEW');
    });
  },
);
