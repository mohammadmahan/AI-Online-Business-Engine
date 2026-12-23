import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { after, before, describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { Pool } from 'pg';

import { createCommerceDb, type CommerceDb } from '@/db';
import type { MediaEnvironment } from '@/server/media';
import { DEFAULT_SHIPPING_METHOD_ID } from '@/lib/shipping';
import {
  SELLER_DEV_LOGIN_DISABLED_MESSAGE,
  SELLER_DEV_LOGIN_MISSING_SELLER_MESSAGE,
  SELLER_DEV_LOGIN_NOT_ACTIVE_MESSAGE,
  hashSellerPassword,
} from '@/server/auth/seller-auth';
import type { CommerceRepository } from '@/server/repository';
import { createPostgresRepository } from '@/server/repository';
import {
  SELLER_DASHBOARD_READ_FAILED_MESSAGE,
  authenticateDevSeller,
  readSellerDashboard,
  readSellerProfile,
  saveSellerProfile,
} from '@/server/services/sellers';

/**
 * D-205 Phase 1 — seller profile + dashboard against REAL PostgreSQL.
 *
 * Proves what only the database can: migration 0022's columns and check
 * constraint, the seller-scoped profile UPDATE, the three dashboard aggregates
 * (own lines only, revenue statuses inside the Tehran day window, distinct
 * PENDING/PAID orders, and the NOT EXISTS out-of-stock rule) and the
 * dev-quick-login service against real seller rows.
 *
 * ISOLATION: this suite DROPS AND RE-MIGRATES its target schema (like every
 * live suite in this package), so it REFUSES the shared harness database
 * `commerce_smoke` to preserve its fixtures/canary evidence — point
 * COMMERCE_DATABASE_URL at an isolated disposable database on the same
 * loopback instance, e.g. `commerce_seller_phase1_test`. Never port 55433.
 */

const TARGET_URL = process.env.COMMERCE_DATABASE_URL?.trim();
const LOOPBACK_HOSTS = new Set(['127.0.0.1', 'localhost', '::1', '[::1]']);

function skipReason(): string | undefined {
  if (!TARGET_URL) {
    return 'COMMERCE_DATABASE_URL not set — live D-205 Phase 1 suite skipped (fail-closed)';
  }
  try {
    const target = new URL(TARGET_URL);
    if (!LOOPBACK_HOSTS.has(target.hostname)) {
      return `COMMERCE_DATABASE_URL host "${target.hostname}" is not loopback — refusing a non-local instance`;
    }
    if (target.pathname === '/commerce_smoke') {
      return 'this suite resets its target schema — refusing the shared harness DB `/commerce_smoke`; point COMMERCE_DATABASE_URL at an isolated database (e.g. `/commerce_seller_phase1_test`)';
    }
  } catch {
    return 'COMMERCE_DATABASE_URL is not a parseable URL — skipped';
  }
  return undefined;
}

const MIGRATIONS_FOLDER = fileURLToPath(new URL('../../../drizzle', import.meta.url));
const HARNESS_URL_FOR_GATE =
  'postgresql://commerce_smoke:commerce_smoke_local_only@127.0.0.1:55431/commerce_smoke';
const PASSWORD = 'live-phase1-password';
const STORAGE_PATH = `products/sha256/ab/ab${'c'.repeat(62)}.jpg`;
const PUBLIC_URL = `/media/${STORAGE_PATH}`;
const MEDIA_ENV = {
  NODE_ENV: 'development',
  MEDIA_PROVIDER: 'local',
  MEDIA_LOCAL_DIR: '/tmp/d205-phase1-live-media',
} as MediaEnvironment;
const PRICE = 1_500_000;

describe('D-205 Phase 1 — seller profile and dashboard (live PostgreSQL)', { skip: skipReason() }, () => {
  let pool!: Pool;
  let db!: CommerceDb;
  let repo!: CommerceRepository;
  let categoryId = '';
  let sellerA = '';
  let userA = '';
  let sellerB = '';
  let userB = '';
  let sellerPending = '';

  async function createOwnedProduct(
    sellerId: string | null,
    key: string,
    options: { status?: 'PUBLISHED' | 'DRAFT'; stock?: number } = {},
  ): Promise<{ productId: string; variantId: string }> {
    const created = await repo.createProductGraph({
      product: {
        categoryId,
        title: `محصول ${key}`,
        slug: `d205p1-${key}`,
        basePrice: PRICE,
        discountPrice: null,
        descriptionRaw: 'توضیح آزمون D-205 Phase 1.',
        descriptionHtml: '<p>توضیح آزمون D-205 Phase 1.</p>',
        fabricType: 'کتان',
        season: 'تابستان',
        careInstructions: null,
        status: options.status ?? 'PUBLISHED',
        sellerId,
      },
      variants: [
        {
          sku: `D205P1-${key}`,
          colorName: 'مشکی',
          colorHex: '#111111',
          size: 'M',
          stockQuantity: options.stock ?? 5,
          priceOverride: null,
        },
      ],
      images: [],
    });
    return { productId: created.productId, variantId: created.variantIds[0] as string };
  }

  async function place(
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
       values ('مانتو', 'd205p1-cat', 'دستهٔ آزمون D-205 Phase 1') returning id`,
    );
    categoryId = rows[0]?.id as string;
    assert.ok(categoryId);

    const a = await repo.createSellerAccount({
      phone: '09120002001',
      passwordHash: hashSellerPassword(PASSWORD),
      shopName: 'فروشگاه الف',
      slug: 'd205p1-shop-a',
    });
    const b = await repo.createSellerAccount({
      phone: '09120002002',
      passwordHash: hashSellerPassword(PASSWORD),
      shopName: 'فروشگاه ب',
      slug: 'd205p1-shop-b',
    });
    const pending = await repo.createSellerAccount({
      phone: '09120002003',
      passwordHash: hashSellerPassword(PASSWORD),
      shopName: 'فروشگاه در انتظار',
      slug: 'd205p1-shop-pending',
    });
    assert.ok(a && b && pending);
    sellerA = a.sellerId;
    userA = a.userId;
    sellerB = b.sellerId;
    userB = b.userId;
    sellerPending = pending.sellerId;

    await pool.query(`update commerce.sellers set status = 'ACTIVE' where id = any($1::uuid[])`, [
      [sellerA, sellerB],
    ]);
  });

  after(async () => {
    await pool.end();
  });

  it('applies migration 0022: profile columns and the image-pair check', async () => {
    const columns = await pool.query<{ column_name: string }>(
      `select column_name from information_schema.columns
        where table_schema = 'commerce' and table_name = 'sellers'
          and column_name in ('description', 'address', 'image_path', 'image_url', 'updated_at')
        order by column_name`,
    );
    assert.deepEqual(
      columns.rows.map((row) => row.column_name),
      ['address', 'description', 'image_path', 'image_url', 'updated_at'],
    );

    // Existing rows have NULL profile fields (nothing fabricated).
    const profile = await readSellerProfile(repo, sellerA);
    assert.ok(profile);
    assert.equal(profile.description, null);
    assert.equal(profile.address, null);
    assert.equal(profile.imagePath, null);
    assert.equal(profile.imageUrl, null);

    // The check refuses a HALF image reference at the storage level.
    await assert.rejects(
      pool.query(`update commerce.sellers set image_path = $1 where id = $2`, [
        STORAGE_PATH,
        sellerA,
      ]),
      (error: { code?: string }) => error.code === '23514',
    );
    await assert.rejects(
      pool.query(`update commerce.sellers set image_url = $1 where id = $2`, [
        PUBLIC_URL,
        sellerA,
      ]),
      (error: { code?: string }) => error.code === '23514',
    );
    // A complete pair is accepted by the storage, and then cleared so the
    // profile tests below start from a clean row.
    await pool.query(
      `update commerce.sellers set image_path = $1, image_url = $2 where id = $3`,
      [STORAGE_PATH, PUBLIC_URL, sellerA],
    );
    await pool.query(
      `update commerce.sellers set image_path = null, image_url = null where id = $1`,
      [sellerA],
    );
  });

  it('updates ONLY the signed seller row (A vs B), and validates the image reference', async () => {
    const beforeA = await readSellerProfile(repo, sellerA);
    const beforeB = await readSellerProfile(repo, sellerB);
    assert.ok(beforeA && beforeB);

    const saved = await saveSellerProfile(
      repo,
      sellerA,
      {
        shopName: 'فروشگاه تازهٔ الف',
        address: 'تهران، خیابان ولیعصر',
        description: 'مانتو و پوشاک زنانه',
        imagePath: STORAGE_PATH,
        imageUrl: PUBLIC_URL,
      },
      MEDIA_ENV,
    );
    assert.deepEqual(saved, { ok: true });

    const afterA = await readSellerProfile(repo, sellerA);
    assert.ok(afterA);
    assert.equal(afterA.shopName, 'فروشگاه تازهٔ الف');
    assert.equal(afterA.address, 'تهران، خیابان ولیعصر');
    assert.equal(afterA.description, 'مانتو و پوشاک زنانه');
    assert.equal(afterA.imagePath, STORAGE_PATH);
    assert.equal(afterA.imageUrl, PUBLIC_URL);
    // Identity, slug, phone, status and commission were NOT writable.
    assert.equal(afterA.sellerId, beforeA.sellerId);
    assert.equal(afterA.slug, beforeA.slug);
    assert.equal(afterA.phone, beforeA.phone);
    assert.equal(afterA.status, beforeA.status);
    assert.equal(afterA.commissionPercent, beforeA.commissionPercent);

    // Seller B is byte-for-byte unchanged in the database.
    assert.deepEqual(await readSellerProfile(repo, sellerB), beforeB);

    // A forged/foreign image URL is refused and writes nothing.
    const forged = await saveSellerProfile(
      repo,
      sellerA,
      {
        shopName: 'فروشگاه جعلی',
        address: '',
        description: '',
        imagePath: STORAGE_PATH,
        imageUrl: 'https://evil.test/x.jpg',
      },
      MEDIA_ENV,
    );
    assert.ok(!forged.ok);
    assert.equal(forged.code, 'VALIDATION_ERROR');
    assert.equal((await readSellerProfile(repo, sellerA))?.shopName, 'فروشگاه تازهٔ الف');

    // An unknown seller id answers NOT_FOUND.
    const unknown = await saveSellerProfile(
      repo,
      '99999999-9999-4999-8999-999999999999',
      { shopName: 'فروشگاه', address: '', description: '', imagePath: '', imageUrl: '' },
      MEDIA_ENV,
    );
    assert.ok(!unknown.ok);
    assert.equal(unknown.code, 'NOT_FOUND');
  });

  it('computes the dashboard in SQL for ONE seller (own lines, statuses, day window, stock)', async () => {
    const aIn = await createOwnedProduct(sellerA, 'a-in', { stock: 5 });
    const aOut = await createOwnedProduct(sellerA, 'a-out', { stock: 0 });
    const aDraftOut = await createOwnedProduct(sellerA, 'a-draft', {
      status: 'DRAFT',
      stock: 0,
    });
    const bOut = await createOwnedProduct(sellerB, 'b-out', { stock: 0 });
    const bIn = await createOwnedProduct(sellerB, 'b-in', { stock: 10 });
    assert.ok(aOut.productId && aDraftOut.productId && bOut.productId);

    // Out of stock: A's published stockless product only (draft and B's are
    // not counted for A).
    let dashboardA = await readSellerDashboard(repo, sellerA);
    assert.ok(dashboardA.ok);
    assert.deepEqual(dashboardA.stats, {
      todaySales: 0,
      newOrders: 0,
      outOfStockProducts: 1,
    });
    const dashboardB0 = await readSellerDashboard(repo, sellerB);
    assert.ok(dashboardB0.ok);
    assert.deepEqual(dashboardB0.stats, {
      todaySales: 0,
      newOrders: 0,
      outOfStockProducts: 1,
    });

    // PENDING order: one new order, no revenue yet.
    const orderA = await place([{ variantId: aIn.variantId, quantity: 2 }], '09121112011');
    dashboardA = await readSellerDashboard(repo, sellerA);
    assert.ok(dashboardA.ok);
    assert.deepEqual(dashboardA.stats, {
      todaySales: 0,
      newOrders: 1,
      outOfStockProducts: 1,
    });

    // PAID: own line becomes today's sales; PROCESSING leaves the "new" count.
    assert.equal(await repo.updateOrderStatus(orderA, 'PAID', { source: 'PAYMENT_CALLBACK' }), true);
    dashboardA = await readSellerDashboard(repo, sellerA);
    assert.ok(dashboardA.ok);
    assert.deepEqual(dashboardA.stats, {
      todaySales: 2 * PRICE,
      newOrders: 1,
      outOfStockProducts: 1,
    });
    assert.equal(
      await repo.updateOrderStatus(orderA, 'PROCESSING', { source: 'MERCHANT_PANEL' }),
      true,
    );
    dashboardA = await readSellerDashboard(repo, sellerA);
    assert.ok(dashboardA.ok);
    assert.deepEqual(dashboardA.stats, {
      todaySales: 2 * PRICE,
      newOrders: 0,
      outOfStockProducts: 1,
    });

    // A mixed order (A + B): "new orders" counts the DISTINCT order once per
    // seller; each seller's sales include ONLY its own line.
    const mixed = await place(
      [
        { variantId: aIn.variantId, quantity: 1 },
        { variantId: bIn.variantId, quantity: 2 },
      ],
      '09121112012',
    );
    dashboardA = await readSellerDashboard(repo, sellerA);
    assert.ok(dashboardA.ok);
    assert.equal(dashboardA.stats.newOrders, 1);
    assert.equal(await repo.updateOrderStatus(mixed, 'PAID', { source: 'PAYMENT_CALLBACK' }), true);
    dashboardA = await readSellerDashboard(repo, sellerA);
    assert.ok(dashboardA.ok);
    assert.deepEqual(dashboardA.stats, {
      todaySales: 3 * PRICE,
      newOrders: 1,
      outOfStockProducts: 1,
    });
    const dashboardB = await readSellerDashboard(repo, sellerB);
    assert.ok(dashboardB.ok);
    assert.deepEqual(dashboardB.stats, {
      todaySales: 2 * PRICE,
      newOrders: 1,
      outOfStockProducts: 1,
    });

    // Out-of-stock transition in SQL: consuming the last piece makes a
    // published product count; cancelling restocks it and it drops out again.
    const aLow = await createOwnedProduct(sellerA, 'a-low', { stock: 1 });
    const lowOrder = await place([{ variantId: aLow.variantId, quantity: 1 }], '09121112013');
    dashboardA = await readSellerDashboard(repo, sellerA);
    assert.ok(dashboardA.ok);
    assert.equal(dashboardA.stats.outOfStockProducts, 2);
    assert.equal(
      await repo.updateOrderStatus(lowOrder, 'CANCELLED', { source: 'MERCHANT_PANEL' }),
      true,
    );
    dashboardA = await readSellerDashboard(repo, sellerA);
    assert.ok(dashboardA.ok);
    assert.equal(dashboardA.stats.outOfStockProducts, 1);
    assert.equal(dashboardA.stats.newOrders, 1);
    assert.equal(dashboardA.stats.todaySales, 3 * PRICE);

    // The day window: moving a PAID order's created_at two days back removes
    // it from today's sales while "new orders" (not date-bounded) keeps it.
    const oldOrder = await place([{ variantId: aIn.variantId, quantity: 1 }], '09121112014');
    assert.equal(
      await repo.updateOrderStatus(oldOrder, 'PAID', { source: 'PAYMENT_CALLBACK' }),
      true,
    );
    dashboardA = await readSellerDashboard(repo, sellerA);
    assert.ok(dashboardA.ok);
    assert.equal(dashboardA.stats.todaySales, 4 * PRICE);
    assert.equal(dashboardA.stats.newOrders, 2);
    await pool.query(
      `update commerce.orders set created_at = created_at - interval '2 days' where id = $1`,
      [oldOrder],
    );
    dashboardA = await readSellerDashboard(repo, sellerA);
    assert.ok(dashboardA.ok);
    assert.equal(dashboardA.stats.todaySales, 3 * PRICE);
    assert.equal(dashboardA.stats.newOrders, 2);

    // A failing read returns the fixed message, never a driver/connection text.
    const failing: CommerceRepository = {
      ...repo,
      getSellerDashboardStats: async () => {
        throw new Error('connect postgresql://secret@db failed');
      },
    };
    const failed = await readSellerDashboard(failing, sellerA);
    assert.ok(!failed.ok);
    assert.equal(failed.message, SELLER_DASHBOARD_READ_FAILED_MESSAGE);
    assert.doesNotMatch(failed.message, /postgresql:\/\/|secret/);
  });

  it('dev quick-login service returns the configured ACTIVE seller only', async () => {
    const env = (overrides: Record<string, string | undefined> = {}): NodeJS.ProcessEnv =>
      ({
        NODE_ENV: 'development',
        SELLER_DEV_LOGIN_ENABLED: 'true',
        DATABASE_URL: HARNESS_URL_FOR_GATE,
        SELLER_DEV_LOGIN_ID: sellerA,
        ...overrides,
      }) as NodeJS.ProcessEnv;

    assert.deepEqual(await authenticateDevSeller(repo, env()), {
      ok: true,
      sellerId: sellerA,
      userId: userA,
    });
    assert.deepEqual(await authenticateDevSeller(repo, env({ NODE_ENV: 'production' })), {
      ok: false,
      message: SELLER_DEV_LOGIN_DISABLED_MESSAGE,
    });
    assert.deepEqual(await authenticateDevSeller(repo, env({ SELLER_DEV_LOGIN_ID: sellerPending })), {
      ok: false,
      message: SELLER_DEV_LOGIN_NOT_ACTIVE_MESSAGE,
    });
    assert.deepEqual(
      await authenticateDevSeller(repo, env({ SELLER_DEV_LOGIN_ID: sellerB })),
      { ok: true, sellerId: sellerB, userId: userB },
    );
    assert.deepEqual(
      await authenticateDevSeller(
        repo,
        env({ SELLER_DEV_LOGIN_ID: '99999999-9999-4999-8999-999999999999' }),
      ),
      { ok: false, message: SELLER_DEV_LOGIN_MISSING_SELLER_MESSAGE },
    );
    // Suspend seller B: the quick login now refuses it (the same ACTIVE rule
    // as the normal login/guard).
    await pool.query(`update commerce.sellers set status = 'SUSPENDED' where id = $1`, [sellerB]);
    assert.deepEqual(
      await authenticateDevSeller(repo, env({ SELLER_DEV_LOGIN_ID: sellerB })),
      { ok: false, message: SELLER_DEV_LOGIN_NOT_ACTIVE_MESSAGE },
    );
    await pool.query(`update commerce.sellers set status = 'ACTIVE' where id = $1`, [sellerB]);
  });
});
