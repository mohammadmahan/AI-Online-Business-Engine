import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { after, before, describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { Pool } from 'pg';

import type { ProductCreatePayload } from '@/contracts/catalog';
import type { CheckoutDraft } from '@/contracts/storefront';
import { createCommerceDb, type CommerceDb } from '@/db';
import { categories } from '@/db/schema';
import { orderReference } from '@/lib/notification-rules';
import { DEFAULT_SHIPPING_METHOD_ID } from '@/lib/shipping';
import type { PaymentGateway } from '@/server/payments/gateway';
import { createPostgresRepository, type CommerceRepository } from '@/server/repository';
import { placeCheckoutOrder } from '@/server/services/checkout';
import { createProduct } from '@/server/services/products';

/**
 * D-198 Phase 1 — the order/checkout integrity work against REAL PostgreSQL.
 *
 * The offline suite proves the service rules on the in-memory double; this one
 * proves what only the database can: the new `order_payment_method` enum and
 * column, the extended `order_status` enum, the RETURNED restock running inside
 * the transition transaction, the abandoned-order sweep's row locking and audit
 * row, and the phone + reference tracking lookup.
 *
 * Target is the disposable loopback harness (`docker-compose.db.yml`). An absent
 * or non-loopback `COMMERCE_DATABASE_URL` skips the suite rather than guessing a
 * target, and the schema is dropped and re-migrated so every run starts empty.
 */

const HARNESS_URL = process.env.COMMERCE_DATABASE_URL?.trim();
const LOOPBACK_HOSTS = new Set(['127.0.0.1', 'localhost', '::1', '[::1]']);

function skipReason(): string | undefined {
  if (!HARNESS_URL) {
    return 'COMMERCE_DATABASE_URL not set — live D-198 suite skipped (fail-closed)';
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

const PRODUCT: ProductCreatePayload = {
  categoryId: '',
  title: 'مانتو کتان D-198',
  slug: 'd198-manto-live',
  basePrice: 1_500_000,
  discountPrice: null,
  descriptionRaw: 'مانتو کتان برای آزمون D-198.',
  descriptionHtml: '<p>مانتو کتان</p>',
  fabricType: 'کتان',
  season: 'تابستان',
  status: 'PUBLISHED',
  variants: [
    { sku: 'D198-A', colorName: 'مشکی', colorHex: '#111111', size: 'M', stockQuantity: 5 },
    { sku: 'D198-B', colorName: 'سفید', colorHex: '#FFFFFF', size: 'L', stockQuantity: 5 },
  ],
  images: [],
};

describe('D-198 Phase 1 — order and checkout integrity (live PostgreSQL)', { skip: skipReason() }, () => {
  let pool!: Pool;
  let db!: CommerceDb;
  let repo!: CommerceRepository;
  const variants: Record<string, string> = {};

  function draft(
    variantId: string,
    shippingMethodId: string,
    phoneNumber: string,
    quantity = 1,
  ): CheckoutDraft {
    return {
      customer: {
        fullName: 'زهرا محمدی',
        phoneNumber,
        address: 'تهران، خیابان ولیعصر، پلاک ۱۲',
        postalCode: '1999999999',
      },
      couponCode: null,
      shippingMethodId,
      lines: [{ variantId, quantity }],
      idempotencyKey: crypto.randomUUID(),
    };
  }

  function countingGateway(): { gateway: PaymentGateway; calls: () => number } {
    let calls = 0;
    const unavailable = () => ({
      status: 'UNAVAILABLE' as const,
      code: 'GATEWAY_NOT_CONFIGURED',
      message: 'درگاه پرداخت متصل نیست.',
      reference: null,
    });
    return {
      calls: () => calls,
      gateway: {
        id: 'counting-gateway',
        authorize: async () => {
          calls += 1;
          return unavailable();
        },
        verifyCallback: async () => unavailable(),
      },
    };
  }

  async function stockOf(sku: string): Promise<number> {
    const { rows } = await pool.query<{ stock_quantity: number }>(
      'select stock_quantity from commerce.product_variants where id = $1',
      [variants[sku]],
    );
    assert.equal(rows.length, 1);
    return rows[0]?.stock_quantity as number;
  }

  async function statusOf(orderId: string): Promise<string> {
    const { rows } = await pool.query<{ status: string }>(
      'select status from commerce.orders where id = $1',
      [orderId],
    );
    assert.equal(rows.length, 1);
    return rows[0]?.status as string;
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
      .values({ name: 'مانتو', slug: 'd198-live', description: 'دستهٔ آزمون D-198' })
      .returning({ id: categories.id });
    assert.ok(category);

    const created = await createProduct(repo, { ...PRODUCT, categoryId: category.id });
    assert.ok(created.ok, `the fixture product must be written: ${JSON.stringify(created)}`);
    variants['D198-A'] = created.variantIds[0] as string;
    variants['D198-B'] = created.variantIds[1] as string;
  });

  after(async () => {
    await pool.end();
  });

  it('writes a COD order without calling the gateway', async () => {
    const { gateway, calls } = countingGateway();
    const placed = await placeCheckoutOrder(
      repo,
      gateway,
      draft(variants['D198-A'] as string, 'TIPAX_PAY_ON_DELIVERY', '09121110001'),
    );
    assert.ok(placed.ok, JSON.stringify(placed));

    assert.equal(calls(), 0);
    assert.equal(placed.payment.status, 'CASH_ON_DELIVERY');
    assert.equal(placed.paymentMethod, 'CASH_ON_DELIVERY');

    const { rows } = await pool.query<{ payment_method: string; status: string }>(
      'select payment_method, status from commerce.orders where id = $1',
      [placed.orderId],
    );
    assert.equal(rows[0]?.payment_method, 'CASH_ON_DELIVERY');
    assert.equal(rows[0]?.status, 'PENDING');
    assert.equal(await stockOf('D198-A'), 4);
  });

  it('advances SHIPPED → DELIVERED → RETURNED and restocks the return', async () => {
    const placed = await placeCheckoutOrder(
      repo,
      countingGateway().gateway,
      draft(variants['D198-B'] as string, DEFAULT_SHIPPING_METHOD_ID, '09121110002'),
    );
    assert.ok(placed.ok);
    assert.equal(await stockOf('D198-B'), 4);

    for (const next of ['PAID', 'PROCESSING', 'SHIPPED', 'DELIVERED'] as const) {
      const moved = await repo.updateOrderStatus(placed.orderId, next, {
        source: 'MERCHANT_PANEL',
      });
      assert.equal(moved, true, `the order must reach ${next}`);
    }
    await repo.updateOrderTracking(placed.orderId, 'TRK-D198-1');
    assert.equal(await statusOf(placed.orderId), 'DELIVERED');

    assert.equal(
      await repo.updateOrderStatus(placed.orderId, 'RETURNED', { source: 'MERCHANT_PANEL' }),
      true,
    );
    assert.equal(await statusOf(placed.orderId), 'RETURNED');
    assert.equal(await stockOf('D198-B'), 5, 'a return puts the piece back on the shelf');

    const history = await repo.listOrderStatusHistory(placed.orderId);
    assert.deepEqual(
      history.map((row) => row.toStatus),
      ['PENDING', 'PAID', 'PROCESSING', 'SHIPPED', 'DELIVERED', 'RETURNED'],
    );
  });

  it('releases an abandoned online order and records a SYSTEM row', async () => {
    const placed = await placeCheckoutOrder(
      repo,
      countingGateway().gateway,
      draft(variants['D198-A'] as string, DEFAULT_SHIPPING_METHOD_ID, '09121110003'),
    );
    assert.ok(placed.ok);
    assert.equal(await stockOf('D198-A'), 3);

    const released = await repo.releaseAbandonedOrders(new Date(Date.now() + 60_000));
    assert.ok(released.includes(placed.orderId), 'the pending online order must be released');
    assert.equal(await statusOf(placed.orderId), 'CANCELLED');
    assert.equal(await stockOf('D198-A'), 4);

    const history = await repo.listOrderStatusHistory(placed.orderId);
    assert.equal(history.at(-1)?.source, 'SYSTEM');
    assert.deepEqual(history.at(-1)?.metadata, { reason: 'ABANDONED_PENDING_TIMEOUT' });
  });

  it('finds an order by its reference and phone, and not by the reference alone', async () => {
    const placed = await placeCheckoutOrder(
      repo,
      countingGateway().gateway,
      draft(variants['D198-A'] as string, 'TIPAX_PAY_ON_DELIVERY', '09121110004'),
    );
    assert.ok(placed.ok);

    const found = await repo.findOrderForTracking({
      orderNumber: orderReference(placed.orderId),
      phoneNumber: '+989121110004',
    });
    assert.ok(found, 'the reference and phone must resolve the order');
    assert.equal(found.orderNumber, orderReference(placed.orderId));
    assert.equal(found.paymentMethod, 'CASH_ON_DELIVERY');
    assert.equal(found.itemCount, 1);

    assert.equal(
      await repo.findOrderForTracking({
        orderNumber: orderReference(placed.orderId),
        phoneNumber: '09120000000',
      }),
      null,
    );
  });
});
