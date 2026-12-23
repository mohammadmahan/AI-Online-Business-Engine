import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { after, before, describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { Pool } from 'pg';

import { createCommerceDb, type CommerceDb } from '@/db';
import { DEFAULT_SHIPPING_METHOD_ID } from '@/lib/shipping';
import type { MediaEnvironment } from '@/server/media';
import { hashSellerPassword } from '@/server/auth/seller-auth';
import type { CommerceRepository } from '@/server/repository';
import { createPostgresRepository } from '@/server/repository';
import {
  approveApproval,
  createSellerProduct,
  deleteSellerDraft,
  listPendingApprovals,
  listSellerProducts,
  readSellerProductEditor,
  rejectApproval,
  requestSellerPriceChange,
  requestSellerProductDeletion,
  requestSellerStockChange,
  saveSellerDraft,
  saveSellerLiveDetails,
  submitSellerProduct,
} from '@/server/services/seller-products';

/**
 * D-205 Phase 2 — seller products with admin approval against REAL PostgreSQL.
 *
 * Proves what only the database can: migration 0023 (the DELETE enum value,
 * the new columns, the one-pending-per-product unique index and the rejection
 * check), the atomic approval transaction (row locks, one-time apply,
 * idempotent retry), the stock ledger row written with an approved stock
 * change, the storefront visibility rules (unapproved DRAFT hidden; suspended
 * seller hidden), and seller isolation in SQL.
 *
 * ISOLATION: this suite DROPS AND RE-MIGRATES its target schema, so it REFUSES
 * the shared harness database `/commerce_smoke` to preserve its fixtures —
 * point COMMERCE_DATABASE_URL at an isolated disposable database on the same
 * loopback instance (e.g. `commerce_seller_phase2_test`). Never port 55433.
 */

const TARGET_URL = process.env.COMMERCE_DATABASE_URL?.trim();
const LOOPBACK_HOSTS = new Set(['127.0.0.1', 'localhost', '::1', '[::1]']);

function skipReason(): string | undefined {
  if (!TARGET_URL) {
    return 'COMMERCE_DATABASE_URL not set — live D-205 Phase 2 suite skipped (fail-closed)';
  }
  try {
    const target = new URL(TARGET_URL);
    if (!LOOPBACK_HOSTS.has(target.hostname)) {
      return `COMMERCE_DATABASE_URL host "${target.hostname}" is not loopback — refusing a non-local instance`;
    }
    if (target.pathname === '/commerce_smoke') {
      return 'this suite resets its target schema — refusing the shared harness DB `/commerce_smoke`; point COMMERCE_DATABASE_URL at an isolated database (e.g. `/commerce_seller_phase2_test`)';
    }
  } catch {
    return 'COMMERCE_DATABASE_URL is not a parseable URL — skipped';
  }
  return undefined;
}

const MIGRATIONS_FOLDER = fileURLToPath(new URL('../../../drizzle', import.meta.url));
const PASSWORD = 'live-phase2-password';
const HASH1 = `ab${'c'.repeat(62)}`;
const HASH2 = `ab${'d'.repeat(62)}`;
const PATH1 = `products/sha256/ab/${HASH1}.jpg`;
const URL1 = `/media/${PATH1}`;
const PATH2 = `products/sha256/ab/${HASH2}.jpg`;
const URL2 = `/media/${PATH2}`;
const MEDIA_ENV = {
  NODE_ENV: 'development',
  MEDIA_PROVIDER: 'local',
  MEDIA_LOCAL_DIR: '/tmp/d205-phase2-live-media',
} as MediaEnvironment;

const VALID_INPUT = {
  title: 'مانتو کتان فروشنده (آزمون)',
  descriptionRaw: 'توضیح آزمون D-205 Phase 2.',
  categoryId: '',
  fabricType: 'کتان',
  season: 'تابستان',
  basePrice: 1_500_000,
  variants: [
    { colorName: 'مشکی', size: 'M', stockQuantity: 5 },
    { colorName: 'سفید', size: 'L', stockQuantity: 3 },
  ],
  images: [],
};

describe('D-205 Phase 2 — seller products with admin approval (live PostgreSQL)', { skip: skipReason() }, () => {
  let pool!: Pool;
  let db!: CommerceDb;
  let repo!: CommerceRepository;
  let categoryId = '';
  let sellerA = '';
  let sellerB = '';
  let sellerSuspended = '';

  async function createDraft(
    sellerId: string,
    overrides: Record<string, unknown> = {},
  ): Promise<string> {
    const created = await createSellerProduct(
      repo,
      sellerId,
      { ...VALID_INPUT, categoryId, ...overrides },
      MEDIA_ENV,
    );
    assert.ok(created.ok, JSON.stringify(created));
    return created.productId;
  }

  async function publish(sellerId: string, overrides: Record<string, unknown> = {}): Promise<string> {
    const productId = await createDraft(sellerId, overrides);
    const submitted = await submitSellerProduct(repo, sellerId, productId);
    assert.ok(submitted.ok, JSON.stringify(submitted));
    const approved = await approveApproval(repo, submitted.approvalId, 'owner');
    assert.ok(approved.ok, JSON.stringify(approved));
    return productId;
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
       values ('مانتو', 'd205p2-cat', 'دستهٔ آزمون D-205 Phase 2') returning id`,
    );
    categoryId = rows[0]?.id as string;
    assert.ok(categoryId);

    const a = await repo.createSellerAccount({
      phone: '09120003001',
      passwordHash: hashSellerPassword(PASSWORD),
      shopName: 'فروشگاه الف',
      slug: 'd205p2-shop-a',
    });
    const b = await repo.createSellerAccount({
      phone: '09120003002',
      passwordHash: hashSellerPassword(PASSWORD),
      shopName: 'فروشگاه ب',
      slug: 'd205p2-shop-b',
    });
    const s = await repo.createSellerAccount({
      phone: '09120003003',
      passwordHash: hashSellerPassword(PASSWORD),
      shopName: 'فروشگاه معلق',
      slug: 'd205p2-shop-s',
    });
    assert.ok(a && b && s);
    sellerA = a.sellerId;
    sellerB = b.sellerId;
    sellerSuspended = s.sellerId;

    await pool.query(`update commerce.sellers set status = 'ACTIVE' where id = any($1::uuid[])`, [
      [sellerA, sellerB],
    ]);
    await pool.query(`update commerce.sellers set status = 'SUSPENDED' where id = $1`, [
      sellerSuspended,
    ]);
  });

  after(async () => {
    await pool.end();
  });

  it('applies migration 0023: DELETE action, approval columns, one-pending index and rejection check', async () => {
    const enumRows = await pool.query<{ labels: string }>(
      `select enum_range(null::commerce.product_approval_action)::text as labels`,
    );
    assert.match(enumRows.rows[0]?.labels ?? '', /DELETE/);

    const columns = await pool.query<{ column_name: string }>(
      `select column_name from information_schema.columns
        where table_schema = 'commerce' and table_name = 'product_approvals'
          and column_name in ('reviewed_at', 'reason', 'payload')
        order by column_name`,
    );
    assert.deepEqual(
      columns.rows.map((row) => row.column_name),
      ['payload', 'reason', 'reviewed_at'],
    );

    const index = await pool.query<{ indexdef: string }>(
      `select indexdef from pg_indexes
        where schemaname = 'commerce' and indexname = 'product_approvals_one_pending'`,
    );
    assert.equal(index.rows.length, 1);
    assert.match(index.rows[0]?.indexdef ?? '', /UNIQUE/);

    // A dedicated probe product for the storage-level refusals.
    const probe = await createDraft(sellerA);
    // REJECTED without a reason is refused by the check.
    await assert.rejects(
      pool.query(
        `insert into commerce.product_approvals
           (product_id, action, status, reviewed_by, reviewed_at, reason)
         values ($1, 'CREATE', 'REJECTED', 'owner', now(), null)`,
        [probe],
      ),
      (error: { code?: string }) => error.code === '23514',
    );
    // TWO pending requests for one product are refused by the unique index.
    await pool.query(
      `insert into commerce.product_approvals (product_id, action, status)
       values ($1, 'CREATE', 'PENDING')`,
      [probe],
    );
    await assert.rejects(
      pool.query(
        `insert into commerce.product_approvals (product_id, action, status)
         values ($1, 'EDIT_PRICE', 'PENDING')`,
        [probe],
      ),
      (error: { code?: string }) => error.code === '23505',
    );
    await pool.query(`delete from commerce.product_approvals where product_id = $1`, [probe]);
    await deleteSellerDraft(repo, sellerA, probe);
  });

  it('publishes a DRAFT exactly once on approval; retry does not duplicate; storefront hides it until then', async () => {
    const created = await createSellerProduct(
      repo,
      sellerA,
      {
        ...VALID_INPUT,
        categoryId,
        images: [
          { storagePath: PATH1, publicUrl: URL1, thumbnailPath: null, thumbnailUrl: null },
          { storagePath: PATH2, publicUrl: URL2, thumbnailPath: null, thumbnailUrl: null },
        ],
      },
      MEDIA_ENV,
    );
    assert.ok(created.ok, JSON.stringify(created));
    const productId = created.productId;

    const draft = await readSellerProductEditor(repo, sellerA, productId);
    assert.ok(draft);
    assert.equal(draft.status, 'DRAFT');
    assert.equal(draft.sellerId, sellerA);
    assert.match(draft.slug, /^p-[0-9a-f]{10}$/);
    assert.equal(draft.images.length, 2);
    assert.equal(draft.variants.length, 2);

    // Not public before approval.
    assert.equal((await repo.listStorefrontProducts()).some((card) => card.id === productId), false);
    assert.equal(await repo.getStorefrontProduct(draft.slug), null);

    const submitted = await submitSellerProduct(repo, sellerA, productId);
    assert.ok(submitted.ok, JSON.stringify(submitted));
    {
      const queue = await listPendingApprovals(repo);
      const item = queue.find((entry) => entry.approval.id === submitted.approvalId);
      assert.ok(item);
      assert.equal(item.seller?.shopName, 'فروشگاه الف');
      assert.equal(item.product.title, 'مانتو کتان فروشنده (آزمون)');
      assert.equal(item.images.length, 2);
      assert.equal(item.variants.length, 2);
    }
    const listedPending = await listSellerProducts(repo, sellerA);
    assert.ok(listedPending.ok);
    assert.equal(
      listedPending.rows.find((row) => row.id === productId)?.state,
      'PENDING_APPROVAL',
    );

    const approved = await approveApproval(repo, submitted.approvalId, 'owner');
    assert.ok(approved.ok && approved.applied === true);

    const published = await readSellerProductEditor(repo, sellerA, productId);
    assert.ok(published);
    assert.equal(published.status, 'PUBLISHED');
    assert.equal(published.variants.length, draft.variants.length);
    assert.equal(published.pendingApproval, null);
    assert.equal(published.latestApproval?.status, 'APPROVED');
    assert.equal(published.latestApproval?.reviewedBy, 'owner');
    assert.ok(published.latestApproval?.reviewedAt instanceof Date);

    const storefront = await repo.listStorefrontProducts();
    assert.equal(storefront.filter((card) => card.id === productId).length, 1);
    assert.ok(await repo.getStorefrontProduct(published.slug));

    // Retry: idempotent, nothing duplicated and no second storefront card.
    const retry = await approveApproval(repo, submitted.approvalId, 'owner');
    assert.ok(retry.ok);
    assert.equal(retry.already, true);
    assert.equal(retry.applied, false);
    const afterRetry = await readSellerProductEditor(repo, sellerA, productId);
    assert.equal(afterRetry?.variants.length, draft.variants.length);
    const counts = await pool.query<{ approvals: number; variants: number }>(
      `select
         (select count(*)::int from commerce.product_approvals where product_id = $1) as approvals,
         (select count(*)::int from commerce.product_variants where product_id = $1) as variants`,
      [productId],
    );
    assert.equal(counts.rows[0]?.approvals, 1);
    assert.equal(counts.rows[0]?.variants, 2);
  });

  it('rejects with reason (live untouched), seller revises and resubmits, then approval publishes', async () => {
    const productId = await createDraft(sellerB);
    const submitted = await submitSellerProduct(repo, sellerB, productId);
    assert.ok(submitted.ok);

    const noReason = await rejectApproval(repo, submitted.approvalId, 'owner', '');
    assert.ok(!noReason.ok && noReason.code === 'INVALID_REASON');

    const rejected = await rejectApproval(
      repo,
      submitted.approvalId,
      'owner',
      '  عکس باید واضح‌تر باشد  ',
    );
    assert.ok(rejected.ok);
    const stored = await repo.getProductApproval(submitted.approvalId);
    assert.equal(stored?.status, 'REJECTED');
    assert.equal(stored?.reason, 'عکس باید واضح‌تر باشد');
    assert.ok(stored?.reviewedAt instanceof Date);

    const editor = await readSellerProductEditor(repo, sellerB, productId);
    assert.equal(editor?.status, 'DRAFT');
    const listed = await listSellerProducts(repo, sellerB);
    assert.ok(listed.ok);
    const row = listed.rows.find((entry) => entry.id === productId);
    assert.equal(row?.state, 'REJECTED');
    assert.equal(row?.rejectionReason, 'عکس باید واضح‌تر باشد');
    assert.equal((await repo.listStorefrontProducts()).some((card) => card.id === productId), false);

    // Retry reject: idempotent (first reason stands).
    const retryReject = await rejectApproval(repo, submitted.approvalId, 'owner', 'دلیل دوم');
    assert.ok(retryReject.ok && retryReject.already === true);
    assert.equal((await repo.getProductApproval(submitted.approvalId))?.reason, 'عکس باید واضح‌تر باشد');
    // Approved-then-reject is refused.
    const rejectedApprove = await approveApproval(repo, submitted.approvalId, 'owner');
    assert.ok(!rejectedApprove.ok && rejectedApprove.code === 'NOT_PENDING');

    // Seller revises the editable draft and resubmits → new pending request.
    const revised = await saveSellerDraft(
      repo,
      sellerB,
      productId,
      {
        ...VALID_INPUT,
        categoryId,
        title: 'مانتو کتان اصلاح‌شده (آزمون)',
        images: [
          { storagePath: PATH1, publicUrl: URL1, thumbnailPath: null, thumbnailUrl: null },
        ],
      },
      MEDIA_ENV,
    );
    assert.ok(revised.ok, JSON.stringify(revised));
    const resubmitted = await submitSellerProduct(repo, sellerB, productId);
    assert.ok(resubmitted.ok);
    assert.notEqual(resubmitted.approvalId, submitted.approvalId);
    const approved = await approveApproval(repo, resubmitted.approvalId, 'owner');
    assert.ok(approved.ok);
    const published = await readSellerProductEditor(repo, sellerB, productId);
    assert.equal(published?.status, 'PUBLISHED');
    assert.equal(published?.title, 'مانتو کتان اصلاح‌شده (آزمون)');
    assert.equal(
      (await repo.listStorefrontProducts()).some((card) => card.id === productId),
      true,
    );
    // Both approval rows exist for the audit trail (one rejected, one approved).
    const rows = await pool.query<{ status: string }>(
      `select status from commerce.product_approvals where product_id = $1 order by created_at`,
      [productId],
    );
    assert.deepEqual(
      rows.rows.map((row) => row.status),
      ['REJECTED', 'APPROVED'],
    );
  });

  it('keeps live price/stock unchanged until approval, applies once, and writes one ledger row per change', async () => {
    const productId = await publish(sellerA);
    const before = await readSellerProductEditor(repo, sellerA, productId);
    assert.ok(before);
    const target = before.variants.find(
      (variant) => variant.colorName === 'مشکی' && variant.size === 'M',
    );
    assert.ok(target);

    // Price request: live price unchanged before approval.
    const priceRequest = await requestSellerPriceChange(repo, sellerA, productId, 2_100_000);
    assert.ok(priceRequest.ok, JSON.stringify(priceRequest));
    assert.equal((await readSellerProductEditor(repo, sellerA, productId))?.basePrice, 1_500_000);
    assert.equal((await repo.getStorefrontProduct(before.slug))?.basePrice, 1_500_000);
    // While pending, details/stock/delete are refused.
    const detailsPending = await saveSellerLiveDetails(
      repo,
      sellerA,
      productId,
      { ...VALID_INPUT, categoryId, title: 'عنوان تازه' },
      MEDIA_ENV,
    );
    assert.ok(!detailsPending.ok && detailsPending.code === 'CONFLICT');

    const priceApproved = await approveApproval(repo, priceRequest.approvalId, 'owner');
    assert.ok(priceApproved.ok);
    assert.equal((await readSellerProductEditor(repo, sellerA, productId))?.basePrice, 2_100_000);
    assert.equal((await repo.getStorefrontProduct(before.slug))?.basePrice, 2_100_000);
    const priceRetry = await approveApproval(repo, priceRequest.approvalId, 'owner');
    assert.ok(priceRetry.ok && priceRetry.already === true);
    assert.equal((await readSellerProductEditor(repo, sellerA, productId))?.basePrice, 2_100_000);

    // Direct details save on the active product works when nothing is pending.
    const savedDetails = await saveSellerLiveDetails(
      repo,
      sellerA,
      productId,
      {
        ...VALID_INPUT,
        categoryId,
        title: 'عنوان تازهٔ محصول فعال',
        descriptionRaw: 'توضیح تازهٔ محصول فعال.',
      },
      MEDIA_ENV,
    );
    assert.ok(savedDetails.ok, JSON.stringify(savedDetails));
    assert.equal(
      (await repo.getStorefrontProduct(before.slug))?.title,
      'عنوان تازهٔ محصول فعال',
    );

    // Stock request: live stock unchanged before approval.
    const stockRequest = await requestSellerStockChange(repo, sellerA, productId, [
      { variantId: target.id, stockQuantity: 9 },
    ]);
    assert.ok(stockRequest.ok, JSON.stringify(stockRequest));
    assert.equal(
      (await readSellerProductEditor(repo, sellerA, productId))?.variants.find(
        (variant) => variant.id === target.id,
      )?.stockQuantity,
      5,
    );
    const stockApproved = await approveApproval(repo, stockRequest.approvalId, 'owner');
    assert.ok(stockApproved.ok);
    assert.equal(
      (await readSellerProductEditor(repo, sellerA, productId))?.variants.find(
        (variant) => variant.id === target.id,
      )?.stockQuantity,
      9,
    );
    const ledger = await pool.query<{ movement_kind: string; quantity_delta: number; resulting_stock: number }>(
      `select movement_kind, quantity_delta, resulting_stock from commerce.stock_movements
        where variant_id = $1`,
      [target.id],
    );
    assert.equal(ledger.rows.length, 1);
    assert.equal(ledger.rows[0]?.movement_kind, 'MANUAL_ADJUST');
    assert.equal(ledger.rows[0]?.quantity_delta, 4);
    assert.equal(ledger.rows[0]?.resulting_stock, 9);

    // Retry: no second stock change and no second ledger row.
    const stockRetry = await approveApproval(repo, stockRequest.approvalId, 'owner');
    assert.ok(stockRetry.ok && stockRetry.already === true);
    const ledgerAfter = await pool.query<{ count: number }>(
      `select count(*)::int as count from commerce.stock_movements where variant_id = $1`,
      [target.id],
    );
    assert.equal(ledgerAfter.rows[0]?.count, 1);
    assert.equal(
      (await readSellerProductEditor(repo, sellerA, productId))?.variants.find(
        (variant) => variant.id === target.id,
      )?.stockQuantity,
      9,
    );
  });

  it('refuses an approved stock request that names a variant of another product (nothing applied)', async () => {
    const productOne = await publish(sellerA, { title: 'محصول یک (آزمون)' });
    const productTwo = await publish(sellerA, { title: 'محصول دو (آزمون)' });
    const editorTwo = await readSellerProductEditor(repo, sellerA, productTwo);
    assert.ok(editorTwo);
    const foreignVariant = editorTwo.variants[0];
    assert.ok(foreignVariant);
    const beforeOne = await readSellerProductEditor(repo, sellerA, productOne);
    assert.ok(beforeOne);

    const approval = await repo.createProductApproval({
      productId: productOne,
      action: 'EDIT_STOCK',
      payload: { items: [{ variantId: foreignVariant.id, stockQuantity: 77 }] },
    });
    assert.ok(approval);
    const outcome = await approveApproval(repo, approval.id, 'owner');
    assert.ok(!outcome.ok);
    assert.equal(outcome.code, 'INVALID_PAYLOAD');
    // Nothing was applied: both products' stock and the approval stay unchanged.
    assert.deepEqual(
      (await readSellerProductEditor(repo, sellerA, productOne))?.variants,
      beforeOne.variants,
    );
    assert.equal(
      (await readSellerProductEditor(repo, sellerA, productTwo))?.variants.find(
        (variant) => variant.id === foreignVariant.id,
      )?.stockQuantity,
      foreignVariant.stockQuantity,
    );
    assert.equal((await repo.getProductApproval(approval.id))?.status, 'PENDING');
  });

  it('archives an active product only after an approved DELETE request; draft delete is direct', async () => {
    const draft = await createDraft(sellerA);
    assert.ok((await deleteSellerDraft(repo, sellerA, draft)).ok);
    assert.equal(await readSellerProductEditor(repo, sellerA, draft), null);

    const productId = await publish(sellerA, { title: 'محصول حذفی (آزمون)' });
    const editor = await readSellerProductEditor(repo, sellerA, productId);
    assert.ok(editor);
    const direct = await deleteSellerDraft(repo, sellerA, productId);
    assert.ok(!direct.ok && direct.code === 'ILLEGAL_STATE');

    const requested = await requestSellerProductDeletion(repo, sellerA, productId);
    assert.ok(requested.ok, JSON.stringify(requested));
    assert.equal((await readSellerProductEditor(repo, sellerA, productId))?.status, 'PUBLISHED');
    assert.ok(await repo.getStorefrontProduct(editor.slug));

    const approved = await approveApproval(repo, requested.approvalId, 'owner');
    assert.ok(approved.ok);
    assert.equal((await readSellerProductEditor(repo, sellerA, productId))?.status, 'ARCHIVED');
    assert.equal(await repo.getStorefrontProduct(editor.slug), null);
    const listed = await listSellerProducts(repo, sellerA);
    assert.ok(listed.ok);
    assert.equal(listed.rows.some((row) => row.id === productId), false);
    const retry = await approveApproval(repo, requested.approvalId, 'owner');
    assert.ok(retry.ok && retry.already === true);
  });

  it('keeps Seller B out of Seller A products and refuses approvals on a store-owned product', async () => {
    const productA = await publish(sellerA, { title: 'محصول الف برای جداسازی' });
    assert.equal(await readSellerProductEditor(repo, sellerB, productA), null);
    assert.ok(!(await saveSellerDraft(repo, sellerB, productA, { ...VALID_INPUT, categoryId }, MEDIA_ENV)).ok);
    assert.ok(!(await submitSellerProduct(repo, sellerB, productA)).ok);
    assert.ok(!(await requestSellerPriceChange(repo, sellerB, productA, 9_000_000)).ok);
    assert.ok(!(await requestSellerProductDeletion(repo, sellerB, productA)).ok);
    assert.ok(!(await deleteSellerDraft(repo, sellerB, productA)).ok);
    // A's product is still untouched and published.
    assert.equal((await readSellerProductEditor(repo, sellerA, productA))?.status, 'PUBLISHED');

    // A store-owned product (`seller_id IS NULL`) belongs to no seller, and an
    // approval on it is refused by the owner decision path.
    const store = await repo.createProductGraph({
      product: {
        categoryId,
        title: 'محصول فروشگاه (آزمون)',
        slug: 'd205p2-store-owned',
        basePrice: 1_200_000,
        discountPrice: null,
        descriptionRaw: 'توضیح محصول فروشگاه.',
        descriptionHtml: '<p>توضیح محصول فروشگاه.</p>',
        fabricType: 'کتان',
        season: 'تابستان',
        careInstructions: null,
        status: 'PUBLISHED',
        sellerId: null,
      },
      variants: [
        {
          sku: 'D205P2-STORE',
          colorName: 'مشکی',
          colorHex: '#111111',
          size: 'M',
          stockQuantity: 4,
          priceOverride: null,
        },
      ],
      images: [],
    });
    assert.equal(await readSellerProductEditor(repo, sellerA, store.productId), null);
    const approval = await repo.createProductApproval({
      productId: store.productId,
      action: 'CREATE',
      payload: null,
    });
    assert.ok(approval);
    const approveStore = await approveApproval(repo, approval.id, 'owner');
    assert.ok(!approveStore.ok && approveStore.code === 'NOT_SELLER_PRODUCT');
    const rejectStore = await rejectApproval(repo, approval.id, 'owner', 'دلیل');
    assert.ok(!rejectStore.ok && rejectStore.code === 'NOT_SELLER_PRODUCT');
  });

  it('hides a suspended seller published product from the storefront and checkout', async () => {
    const suspended = await publish(sellerSuspended, { title: 'محصول فروشگاه معلق' });
    const editor = await readSellerProductEditor(repo, sellerSuspended, suspended);
    assert.ok(editor);
    const variant = editor.variants[0];
    assert.ok(variant);

    const ids = (await repo.listStorefrontProducts()).map((card) => card.id);
    assert.equal(ids.includes(suspended), false);
    assert.equal(await repo.getStorefrontProduct(editor.slug), null);
    const categories = await repo.listStorefrontCategories();
    const manto = categories.find((category) => category.slug === 'd205p2-cat');
    assert.ok(manto);
    // The store-owned product is visible; the suspended seller's is not.
    assert.ok(
      (await repo.listStorefrontProducts()).some((card) => card.slug === 'd205p2-store-owned'),
    );
    assert.equal(manto.productCount >= 1, true);

    const availability = await repo.listVariantAvailability([
      { variantId: variant.id, quantity: 1 },
    ]);
    assert.equal(availability[0]?.available, false);

    const placed = await repo.placeOrder({
      customer: {
        fullName: 'زهرا محمدی',
        phoneNumber: '09121113001',
        address: 'تهران، خیابان ولیعصر، پلاک ۱۲',
        postalCode: '1999999999',
      },
      shippingAddress: 'تهران، خیابان ولیعصر، پلاک ۱۲',
      shippingMethodId: DEFAULT_SHIPPING_METHOD_ID,
      items: [{ variantId: variant.id, quantity: 1 }],
      couponCode: null,
      paymentRefId: null,
      source: 'STOREFRONT',
    });
    assert.equal(placed.ok, false);
    if (!placed.ok) {
      assert.equal(placed.code, 'VARIANT_UNAVAILABLE');
    }

    // Reactivating the seller restores its product to the storefront.
    await pool.query(`update commerce.sellers set status = 'ACTIVE' where id = $1`, [sellerSuspended]);
    assert.ok(await repo.getStorefrontProduct(editor.slug));
  });
});
