import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { after, before, describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { Pool } from 'pg';

import type { ProductStatus } from '@/db/schema';
import { createCommerceDb, type CommerceDb } from '@/db';
import { DEFAULT_SHIPPING_METHOD_ID } from '@/lib/shipping';
import {
  SELLER_PENDING_MESSAGE,
  SELLER_SUSPENDED_MESSAGE,
  INVALID_SELLER_CREDENTIALS_MESSAGE,
  hashSellerPassword,
  verifySellerPassword,
} from '@/server/auth/seller-auth';
import type { CommerceRepository, ProductDetailsWrite } from '@/server/repository';
import { createPostgresRepository } from '@/server/repository';
import { authenticateSeller } from '@/server/services/sellers';

/**
 * D-205 Phase 0 — seller identity, schema and isolation against REAL
 * PostgreSQL.
 *
 * The offline suite proves the service and double rules; this one proves what
 * only the database can: migration 0021's enums, tables, columns, uniques,
 * FKs and checks; the seller login lookup joining `sellers` + `users`; and
 * that every seller-scoped read/write (`seller_id` in the WHERE, the filtered
 * order-items join, the EXISTS ownership check) excludes another seller's
 * rows in SQL — not only in the page.
 *
 * Target is the disposable loopback harness (`docker-compose.db.yml`). An
 * absent or non-loopback `COMMERCE_DATABASE_URL` skips the suite rather than
 * guessing a target, and the schema is dropped and re-migrated so every run
 * starts empty. NEVER points at the demo DB on 55433.
 */

const HARNESS_URL = process.env.COMMERCE_DATABASE_URL?.trim();
const LOOPBACK_HOSTS = new Set(['127.0.0.1', 'localhost', '::1', '[::1]']);

function skipReason(): string | undefined {
  if (!HARNESS_URL) {
    return 'COMMERCE_DATABASE_URL not set — live D-205 suite skipped (fail-closed)';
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
const PASSWORD_A = 'live-seller-a-password';
const PASSWORD_B = 'live-seller-b-password';
const PHONE_A = '09120001001';
const PHONE_B = '09120001002';
const PHONE_PENDING = '09120001003';

let sellerA = '';
let sellerB = '';
let userA = '';
let userB = '';

async function createOwnedProduct(
  repo: CommerceRepository,
  categoryId: string,
  sellerId: string | null,
  key: string,
  status: ProductStatus = 'PUBLISHED',
  stock = 5,
): Promise<{ productId: string; variantId: string }> {
  const created = await repo.createProductGraph({
    product: {
      categoryId,
      title: `محصول ${key}`,
      slug: `d205-${key}`,
      basePrice: 1_500_000,
      discountPrice: null,
      descriptionRaw: 'توضیح آزمون D-205.',
      descriptionHtml: '<p>توضیح آزمون D-205.</p>',
      fabricType: 'کتان',
      season: 'تابستان',
      careInstructions: null,
      status,
      sellerId,
    },
    variants: [
      {
        sku: `D205-${key}`,
        colorName: 'مشکی',
        colorHex: '#111111',
        size: 'M',
        stockQuantity: stock,
        priceOverride: null,
      },
    ],
    images: [],
  });
  return { productId: created.productId, variantId: created.variantIds[0] as string };
}

async function place(
  repo: CommerceRepository,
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

function details(overrides: Partial<ProductDetailsWrite> = {}): ProductDetailsWrite {
  return {
    categoryId: '',
    title: 'عنوان تازه',
    slug: 'd205-a-1',
    basePrice: 1_600_000,
    discountPrice: null,
    descriptionRaw: 'توضیح تازه.',
    descriptionHtml: '<p>توضیح تازه.</p>',
    metaDescription: null,
    fabricType: 'کتان',
    season: 'تابستان',
    careInstructions: null,
    status: 'PUBLISHED',
    ...overrides,
  };
}

describe('D-205 Phase 0 — seller identity and isolation (live PostgreSQL)', { skip: skipReason() }, () => {
  let pool!: Pool;
  let db!: CommerceDb;
  let repo!: CommerceRepository;
  let categoryId = '';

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

    const { rows } = await pool.query<{ id: string }>(
      `insert into commerce.categories (name, slug, description)
       values ('مانتو', 'd205-cat', 'دستهٔ آزمون D-205') returning id`,
    );
    categoryId = rows[0]?.id as string;
    assert.ok(categoryId);

    const a = await repo.createSellerAccount({
      phone: PHONE_A,
      passwordHash: hashSellerPassword(PASSWORD_A),
      shopName: 'فروشگاه الف',
      slug: 'd205-shop-a',
    });
    const b = await repo.createSellerAccount({
      phone: PHONE_B,
      passwordHash: hashSellerPassword(PASSWORD_B),
      shopName: 'فروشگاه ب',
      slug: 'd205-shop-b',
      commissionPercent: 15,
    });
    assert.ok(a && b, 'the two seller accounts must be written');
    sellerA = a.sellerId;
    userA = a.userId;
    sellerB = b.sellerId;
    userB = b.userId;

    // Approve both shops the way the owner will (PENDING → ACTIVE).
    await pool.query(`update commerce.sellers set status = 'ACTIVE' where id = any($1::uuid[])`, [
      [sellerA, sellerB],
    ]);
  });

  after(async () => {
    await pool.end();
  });

  it('applies migration 0021: users, sellers, seller_payouts, product_approvals and the seller_id columns', async () => {
    const tables = await pool.query<{ table_name: string }>(
      `select table_name from information_schema.tables
        where table_schema = 'commerce'
          and table_name in ('users', 'sellers', 'seller_payouts', 'product_approvals')
        order by table_name`,
    );
    assert.deepEqual(
      tables.rows.map((row) => row.table_name),
      ['product_approvals', 'seller_payouts', 'sellers', 'users'],
    );

    const columns = await pool.query<{ table_name: string; column_name: string }>(
      `select table_name, column_name from information_schema.columns
        where table_schema = 'commerce'
          and ((table_name = 'products' and column_name = 'seller_id')
            or (table_name = 'order_items' and column_name = 'seller_id'))`,
    );
    assert.equal(columns.rows.length, 2);

    const enums = await pool.query<{ typname: string }>(
      `select t.typname from pg_type t
         join pg_namespace n on n.oid = t.typnamespace
        where n.nspname = 'commerce' and t.typtype = 'e'
          and t.typname in ('user_role', 'seller_status', 'seller_payout_status',
                            'product_approval_action', 'product_approval_status')
        order by 1`,
    );
    assert.deepEqual(
      enums.rows.map((row) => row.typname),
      [
        'product_approval_action',
        'product_approval_status',
        'seller_payout_status',
        'seller_status',
        'user_role',
      ],
    );

    // The seller account is a users+sellers pair: PENDING on creation, role
    // SELLER, no individual override for A (global default applies) and the
    // explicit 15% override for B.
    const pending = await repo.createSellerAccount({
      phone: PHONE_PENDING,
      passwordHash: hashSellerPassword('live-pending-password'),
      shopName: 'فروشگاه در انتظار',
      slug: 'd205-shop-pending',
    });
    assert.ok(pending);
    assert.equal(pending.status, 'PENDING');
    const pendingLogin = await repo.findSellerLogin(PHONE_PENDING);
    assert.ok(pendingLogin);
    assert.equal(pendingLogin.role, 'SELLER');
    assert.equal(pendingLogin.status, 'PENDING');
    assert.equal(pendingLogin.commissionPercent, null);
    assert.equal(pendingLogin.userId, pending.userId);

    const loginB = await repo.findSellerLogin(PHONE_B);
    assert.ok(loginB);
    assert.equal(loginB.commissionPercent, 15);
    assert.equal(loginB.role, 'SELLER');
    assert.equal(loginB.userId, userB);

    // UNIQUE phone / slug refusals are `null`, not an exception.
    assert.equal(
      await repo.createSellerAccount({
        phone: PHONE_A,
        passwordHash: hashSellerPassword('dup'),
        shopName: 'تکراری',
        slug: 'd205-shop-dup',
      }),
      null,
    );
    assert.equal(
      await repo.createSellerAccount({
        phone: '09120001999',
        passwordHash: hashSellerPassword('dup'),
        shopName: 'تکراری',
        slug: 'd205-shop-a',
      }),
      null,
    );

    // The two new tables exist and enforce their constraints: an approval
    // that is APPROVED without a reviewer and a zero payout are both REFUSED,
    // while the valid rows (PENDING without reviewer / positive payout) pass.
    const probe = await createOwnedProduct(repo, categoryId, null, 'approval-probe');
    const pendingApproval = await pool.query<{ id: string }>(
      `insert into commerce.product_approvals (product_id, action, status)
       values ($1, 'CREATE', 'PENDING') returning id`,
      [probe.productId],
    );
    assert.ok(pendingApproval.rows[0]?.id);
    await assert.rejects(
      pool.query(
        `insert into commerce.product_approvals (product_id, action, status)
         values ($1, 'CREATE', 'APPROVED')`,
        [probe.productId],
      ),
      (error: { code?: string }) => error.code === '23514',
    );
    const approved = await pool.query<{ id: string }>(
      `insert into commerce.product_approvals (product_id, action, status, reviewed_by)
       values ($1, 'EDIT_PRICE', 'APPROVED', 'owner') returning id`,
      [probe.productId],
    );
    assert.ok(approved.rows[0]?.id);

    await assert.rejects(
      pool.query(
        `insert into commerce.seller_payouts (seller_id, amount) values ($1, 0)`,
        [sellerA],
      ),
      (error: { code?: string }) => error.code === '23514',
    );
    const payout = await pool.query<{ id: string; status: string }>(
      `insert into commerce.seller_payouts (seller_id, amount) values ($1, 250000)
       returning id, status`,
      [sellerA],
    );
    assert.equal(payout.rows[0]?.status, 'REQUESTED');
  });

  it('signs in only an ACTIVE seller with the right password', async () => {
    const ok = await authenticateSeller(repo, { phone: PHONE_A, password: PASSWORD_A });
    assert.ok(ok.ok);
    assert.equal(ok.sellerId, sellerA);
    assert.equal(ok.userId, userA);

    const wrong = await authenticateSeller(repo, { phone: PHONE_A, password: 'nope' });
    assert.ok(!wrong.ok);
    assert.equal(wrong.message, INVALID_SELLER_CREDENTIALS_MESSAGE);

    const pending = await authenticateSeller(repo, {
      phone: PHONE_PENDING,
      password: 'live-pending-password',
    });
    assert.ok(!pending.ok);
    assert.equal(pending.message, SELLER_PENDING_MESSAGE);

    // Suspend seller B: the login refuses AND the guard's re-read says SUSPENDED.
    await pool.query(`update commerce.sellers set status = 'SUSPENDED' where id = $1`, [sellerB]);
    const suspended = await authenticateSeller(repo, { phone: PHONE_B, password: PASSWORD_B });
    assert.ok(!suspended.ok);
    assert.equal(suspended.message, SELLER_SUSPENDED_MESSAGE);
    const recordB = await repo.getSellerSessionRecord(sellerB);
    assert.equal(recordB?.status, 'SUSPENDED');
    assert.equal(recordB?.role, 'SELLER');
    // Put B back to ACTIVE for the isolation cases below.
    await pool.query(`update commerce.sellers set status = 'ACTIVE' where id = $1`, [sellerB]);
    assert.equal((await repo.getSellerSessionRecord(sellerB))?.status, 'ACTIVE');
    assert.equal(await repo.getSellerSessionRecord('99999999-9999-4999-8999-999999999999'), null);
  });

  it('keeps Seller A out of Seller B products and leaves store-owned products to the store', async () => {
    const productA = await createOwnedProduct(repo, categoryId, sellerA, 'a-1');
    const productA2 = await createOwnedProduct(repo, categoryId, sellerA, 'a-2');
    const productB = await createOwnedProduct(repo, categoryId, sellerB, 'b-1');
    const productStore = await createOwnedProduct(repo, categoryId, null, 'store-1');

    // Each seller reads ONLY their own rows (SQL WHERE seller_id = …).
    assert.deepEqual(
      (await repo.listSellerProducts(sellerA)).map((row) => row.id).sort(),
      [productA.productId, productA2.productId].sort(),
    );
    assert.deepEqual(
      (await repo.listSellerProducts(sellerB)).map((row) => row.id),
      [productB.productId],
    );

    // The admin list reads EVERY product, the store-owned one included; the
    // single storefront still shows seller products next to the store's.
    const adminIds = (await repo.listProducts()).map((row) => row.id);
    for (const id of [
      productA.productId,
      productA2.productId,
      productB.productId,
      productStore.productId,
    ]) {
      assert.ok(adminIds.includes(id), `admin list must include ${id}`);
    }
    const storefrontIds = (await repo.listStorefrontProducts()).map((row) => row.id);
    assert.ok(storefrontIds.includes(productStore.productId));
    assert.ok(storefrontIds.includes(productA.productId));
    assert.ok(storefrontIds.includes(productB.productId));

    // The store-owned product's seller_id is NULL in the table.
    const { rows } = await pool.query<{ seller_id: string | null }>(
      `select seller_id from commerce.products where id = $1`,
      [productStore.productId],
    );
    assert.equal(rows[0]?.seller_id, null);

    // Edit reads and writes are ownership-scoped in SQL.
    assert.equal(
      (await repo.getSellerProductForEdit(sellerA, productA.productId))?.id,
      productA.productId,
    );
    assert.equal(await repo.getSellerProductForEdit(sellerA, productB.productId), null);
    assert.equal(await repo.getSellerProductForEdit(sellerA, productStore.productId), null);

    const hijack = await repo.updateSellerProductDetails(
      sellerA,
      productB.productId,
      details({ categoryId, title: 'تصاحب توسط الف', slug: 'd205-hijack-a' }),
    );
    assert.deepEqual(hijack, { ok: false, reason: 'NOT_FOUND' });
    assert.equal((await repo.getProductForEdit(productB.productId))?.title, 'محصول b-1');

    const own = await repo.updateSellerProductDetails(
      sellerA,
      productA.productId,
      details({ categoryId, title: 'عنوان ویرایش‌شدهٔ الف', slug: 'd205-a-1' }),
    );
    assert.deepEqual(own, { ok: true });
    assert.equal(
      (await repo.getProductForEdit(productA.productId))?.title,
      'عنوان ویرایش‌شدهٔ الف',
    );
    // B still cannot edit A's product after that.
    assert.deepEqual(
      await repo.updateSellerProductDetails(
        sellerB,
        productA.productId,
        details({ categoryId, title: 'تصاحب توسط ب', slug: 'd205-hijack-b' }),
      ),
      { ok: false, reason: 'NOT_FOUND' },
    );
    assert.equal(
      (await repo.getProductForEdit(productA.productId))?.title,
      'عنوان ویرایش‌شدهٔ الف',
    );
  });

  it('snapshots the seller onto order items and keeps Seller A out of Seller B orders', async () => {
    const productA = (await repo.listSellerProducts(sellerA)).find((row) =>
      row.title.includes('a-2'),
    );
    const productB = (await repo.listSellerProducts(sellerB)).find((row) =>
      row.title.includes('b-1'),
    );
    assert.ok(productA && productB);
    const variantOf = async (productId: string): Promise<string> => {
      const inventory = await repo.listInventory();
      const row = inventory.find((entry) => entry.productId === productId);
      assert.ok(row);
      return row.variantId;
    };
    const variantA = await variantOf(productA.id);
    const variantB = await variantOf(productB.id);

    const storeProduct = (await repo.listProducts()).find((row) =>
      row.title.includes('store-1'),
    );
    assert.ok(storeProduct);
    const variantStore = await variantOf(storeProduct.id);

    const orderA = await place(repo, [{ variantId: variantA, quantity: 1 }], '09121110011');
    const orderB = await place(repo, [{ variantId: variantB, quantity: 1 }], '09121110012');
    const orderStore = await place(repo, [{ variantId: variantStore, quantity: 1 }], '09121110013');
    const orderMixed = await place(
      repo,
      [
        { variantId: variantA, quantity: 2 },
        { variantId: variantB, quantity: 3 },
      ],
      '09121110014',
    );

    // The order line carries the product's seller — NOT NULL for a seller's
    // product, NULL for the store's own.
    const lines = await pool.query<{ order_id: string; seller_id: string | null; quantity: number }>(
      `select order_id, seller_id, quantity from commerce.order_items
        where order_id = any($1::uuid[]) order by order_id, quantity`,
      [[orderA, orderB, orderStore, orderMixed]],
    );
    const byOrder = (id: string) => lines.rows.filter((row) => row.order_id === id);
    assert.equal(byOrder(orderA)[0]?.seller_id, sellerA);
    assert.equal(byOrder(orderB)[0]?.seller_id, sellerB);
    assert.equal(byOrder(orderStore)[0]?.seller_id, null);
    assert.deepEqual(
      byOrder(orderMixed).map((row) => row.seller_id).sort(),
      [sellerA, sellerB].sort(),
    );

    // The seller's order list is the orders holding THEIR items only.
    assert.deepEqual(
      (await repo.listSellerOrders(sellerA)).map((row) => row.id).sort(),
      [orderA, orderMixed].sort(),
    );
    assert.deepEqual(
      (await repo.listSellerOrders(sellerB)).map((row) => row.id).sort(),
      [orderB, orderMixed].sort(),
    );
    // The mixed order's itemCount is each seller's OWN quantities only.
    assert.equal(
      (await repo.listSellerOrders(sellerA)).find((row) => row.id === orderMixed)?.itemCount,
      2,
    );
    assert.equal(
      (await repo.listSellerOrders(sellerB)).find((row) => row.id === orderMixed)?.itemCount,
      3,
    );
    // The admin list still reads every order.
    const adminOrderIds = (await repo.listOrders()).map((row) => row.id);
    for (const id of [orderA, orderB, orderStore, orderMixed]) {
      assert.ok(adminOrderIds.includes(id));
    }

    // Detail: own items only; a foreign order is `null`.
    assert.equal(await repo.getSellerOrderDetail(sellerA, orderB), null);
    assert.equal(await repo.getSellerOrderDetail(sellerA, orderStore), null);
    assert.equal(await repo.getSellerOrderDetail(sellerB, orderA), null);
    const detailMixedA = await repo.getSellerOrderDetail(sellerA, orderMixed);
    assert.ok(detailMixedA);
    assert.deepEqual(
      detailMixedA.items.map((item) => item.sku),
      ['D205-a-2'],
    );
    assert.equal(detailMixedA.itemCount, 2);
    const adminMixed = await repo.getOrderDetail(orderMixed);
    assert.equal(adminMixed?.items.length, 2);
    assert.equal(adminMixed?.itemCount, 5);

    // Tracking: only an order holding one of the seller's items can be edited.
    assert.equal(await repo.updateSellerOrderTracking(sellerA, orderB, 'D205-NA-0001'), false);
    assert.equal((await repo.getOrderDetail(orderB))?.trackingCode, null);
    assert.equal(await repo.updateSellerOrderTracking(sellerA, orderStore, 'D205-NA-0002'), false);
    assert.equal((await repo.getOrderDetail(orderStore))?.trackingCode, null);
    assert.equal(await repo.updateSellerOrderTracking(sellerA, orderA, 'D205-A-000001'), true);
    assert.equal((await repo.getOrderDetail(orderA))?.trackingCode, 'D205-A-000001');
    assert.equal(await repo.updateSellerOrderTracking(sellerB, orderB, 'D205-B-000001'), true);
    assert.equal((await repo.getOrderDetail(orderB))?.trackingCode, 'D205-B-000001');
  });

  it('create-seller.mjs writes a seller the login verifier accepts (one scrypt format)', async () => {
    const script = spawnSync(
      process.execPath,
      [
        'scripts/create-seller.mjs',
        '--phone',
        '09120001077',
        '--password',
        'script-created-password',
        '--shop-name',
        'فروشگاه اسکریپت',
        '--slug',
        'd205-script-shop',
        '--status',
        'active',
        '--commission',
        '12',
      ],
      {
        cwd: process.cwd(),
        encoding: 'utf8',
        env: { ...process.env, COMMERCE_DATABASE_URL: HARNESS_URL },
      },
    );
    assert.equal(script.status, 0, script.stderr);
    const created = await repo.findSellerLogin('09120001077');
    assert.ok(created, 'the script must create a seller the lookup finds');
    assert.equal(created.status, 'ACTIVE');
    assert.equal(created.role, 'SELLER');
    assert.equal(created.commissionPercent, 12);
    assert.equal(created.shopName, 'فروشگاه اسکریپت');
    assert.equal(verifySellerPassword('script-created-password', created.passwordHash), true);
    assert.equal(verifySellerPassword('another-password', created.passwordHash), false);

    // A second run with the same phone is refused and writes nothing.
    const duplicate = spawnSync(
      process.execPath,
      [
        'scripts/create-seller.mjs',
        '--phone',
        '09120001077',
        '--password',
        'another-password',
        '--shop-name',
        'تکراری',
        '--slug',
        'd205-script-shop-2',
      ],
      {
        cwd: process.cwd(),
        encoding: 'utf8',
        env: { ...process.env, COMMERCE_DATABASE_URL: HARNESS_URL },
      },
    );
    assert.equal(duplicate.status, 1);
    assert.match(duplicate.stderr, /already holds that phone/);
    const stillOne = await pool.query<{ count: number }>(
      `select count(*)::int as count from commerce.sellers where phone = '09120001077'`,
    );
    assert.equal(stillOne.rows[0]?.count, 1);
  });
});
