import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { after, before, describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { Pool } from 'pg';

import { createCommerceDb, type CommerceDb } from '@/db';
import { hashSellerPassword } from '@/server/auth/seller-auth';
import type { CommerceRepository } from '@/server/repository';
import { createPostgresRepository } from '@/server/repository';
import { createSocialDraft, type SocialDraftSeeder } from '@/server/services/social-drafts';
import {
  approveSellerSocialRequest,
  createSellerSocialRequest,
  listPendingSellerSocialRequests,
  listSellerSocialRequests,
  rejectSellerSocialRequest,
} from '@/server/services/social-requests';

/**
 * D-205 Phase 4 Step 2 — the seller social-publish request foundation against
 * REAL PostgreSQL.
 *
 * Proves what only the database can: migration 0025 (the closed status enum,
 * the Telegram-only channel check, the review-consistency and rejection-reason
 * checks, and the partial unique index on PENDING), the SQL ownership and
 * status guards, the conditional decisions (a decided row is never overwritten;
 * a retry keeps the first outcome and the first reason), approval creating or
 * reusing ONLY the existing TELEGRAM draft, and the complete ABSENCE of
 * `social_publish_jobs` rows created by requests or approvals.
 *
 * ISOLATION: this suite DROPS AND RE-MIGRATES its target schema, so it REFUSES
 * the shared harness database `/commerce_smoke` to preserve its fixtures —
 * point COMMERCE_DATABASE_URL at an isolated disposable database on the same
 * loopback instance (e.g. `commerce_seller_phase4_test`). Never port 55433.
 */

const TARGET_URL = process.env.COMMERCE_DATABASE_URL?.trim();
const LOOPBACK_HOSTS = new Set(['127.0.0.1', 'localhost', '::1', '[::1]']);

function skipReason(): string | undefined {
  if (!TARGET_URL) {
    return 'COMMERCE_DATABASE_URL not set — live D-205 Phase 4 suite skipped (fail-closed)';
  }
  try {
    const target = new URL(TARGET_URL);
    if (!LOOPBACK_HOSTS.has(target.hostname)) {
      return `COMMERCE_DATABASE_URL host "${target.hostname}" is not loopback — refusing a non-local instance`;
    }
    if (target.pathname === '/commerce_smoke') {
      return 'this suite resets its target schema — refusing the shared harness DB `/commerce_smoke`; point COMMERCE_DATABASE_URL at an isolated database (e.g. `/commerce_seller_phase4_test`)';
    }
  } catch {
    return 'COMMERCE_DATABASE_URL is not a parseable URL — skipped';
  }
  return undefined;
}

const MIGRATIONS_FOLDER = fileURLToPath(new URL('../../../drizzle', import.meta.url));
const PASSWORD = 'live-phase4-password';
const IMG_HASH = `ab${'c'.repeat(62)}`;
const IMG_PATH = `products/sha256/ab/${IMG_HASH}.jpg`;
const IMG_URL = `/media/${IMG_PATH}`;

const SEEDER: SocialDraftSeeder = async () => ({
  ok: true,
  seed: {
    caption: 'کپشن آزمایشی محصول',
    telegramText: 'متن تلگرام آزمایشی محصول',
    hashtags: ['مانتو'],
    metaDescription: 'توضیح متای آزمایشی برای محصول کتان با طول کافی برای آزمون.',
    seoKeywords: ['مانتو'],
  },
});

describe(
  'D-205 Phase 4 — seller social publish requests (live PostgreSQL)',
  { skip: skipReason() },
  () => {
    let pool!: Pool;
    let db!: CommerceDb;
    let repo!: CommerceRepository;
    let categoryId = '';
    let sellerA = '';
    let sellerB = '';
    let sellerSuspended = '';

    async function createProduct(
      sellerId: string | null,
      key: string,
      options: { status?: 'DRAFT' | 'PUBLISHED' | 'ARCHIVED'; image?: boolean } = {},
    ): Promise<string> {
      const created = await repo.createProductGraph({
        product: {
          categoryId,
          title: `محصول ${key}`,
          slug: `d205p4-${key}`,
          basePrice: 1_500_000,
          discountPrice: null,
          descriptionRaw: 'توضیح آزمون D-205 Phase 4.',
          descriptionHtml: '<p>توضیح آزمون D-205 Phase 4.</p>',
          fabricType: 'کتان',
          season: 'تابستان',
          careInstructions: null,
          status: options.status ?? 'PUBLISHED',
          sellerId,
        },
        variants: [
          {
            sku: `D205P4-${key}`,
            colorName: 'مشکی',
            colorHex: '#111111',
            size: 'M',
            stockQuantity: 5,
            priceOverride: null,
          },
        ],
        images:
          options.image === false
            ? []
            : [
                {
                  variantIndex: null,
                  storagePath: IMG_PATH,
                  publicUrl: IMG_URL,
                  thumbnailPath: null,
                  thumbnailUrl: null,
                  displayOrder: 0,
                  isPrimary: true,
                },
              ],
      });
      return created.productId;
    }

    async function jobCount(productId?: string): Promise<number> {
      const { rows } = await pool.query<{ n: number }>(
        productId === undefined
          ? `select count(*)::int as n from commerce.social_publish_jobs`
          : `select count(*)::int as n from commerce.social_publish_jobs where product_id = $1`,
        productId === undefined ? [] : [productId],
      );
      return rows[0]?.n ?? -1;
    }

    async function requestRow(id: string): Promise<{
      status: string;
      reviewed_by: string | null;
      reviewed_at: Date | null;
      reason: string | null;
      channel: string;
    }> {
      const { rows } = await pool.query<{
        status: string;
        reviewed_by: string | null;
        reviewed_at: Date | null;
        reason: string | null;
        channel: string;
      }>(
        `select status::text as status, reviewed_by, reviewed_at, reason, channel::text as channel
           from commerce.seller_social_requests where id = $1`,
        [id],
      );
      assert.equal(rows.length, 1, `request ${id}`);
      return rows[0] as never;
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
         values ('مانتو', 'd205p4-cat', 'دستهٔ آزمون D-205 Phase 4') returning id`,
      );
      categoryId = rows[0]?.id as string;
      assert.ok(categoryId);

      const a = await repo.createSellerAccount({
        phone: '09120006001',
        passwordHash: hashSellerPassword(PASSWORD),
        shopName: 'فروشگاه الف',
        slug: 'd205p4-shop-a',
      });
      const b = await repo.createSellerAccount({
        phone: '09120006002',
        passwordHash: hashSellerPassword(PASSWORD),
        shopName: 'فروشگاه ب',
        slug: 'd205p4-shop-b',
      });
      const s = await repo.createSellerAccount({
        phone: '09120006003',
        passwordHash: hashSellerPassword(PASSWORD),
        shopName: 'فروشگاه معلق',
        slug: 'd205p4-shop-s',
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

    it('applies migration 0025: enum, table, Telegram channel, review/reason checks, one-pending index', async () => {
      const enumRows = await pool.query<{ labels: string }>(
        `select enum_range(null::commerce.seller_social_request_status)::text as labels`,
      );
      assert.equal(enumRows.rows[0]?.labels, '{PENDING,APPROVED,REJECTED}');

      const columns = await pool.query<{ column_name: string }>(
        `select column_name from information_schema.columns
          where table_schema = 'commerce' and table_name = 'seller_social_requests'
          order by ordinal_position`,
      );
      assert.deepEqual(
        columns.rows.map((row) => row.column_name),
        [
          'id',
          'seller_id',
          'product_id',
          'channel',
          'status',
          'reviewed_by',
          'reviewed_at',
          'reason',
          'created_at',
          'updated_at',
        ],
      );

      const index = await pool.query<{ indexdef: string }>(
        `select indexdef from pg_indexes
          where schemaname = 'commerce' and indexname = 'seller_social_requests_one_pending'`,
      );
      assert.equal(index.rows.length, 1);
      assert.match(index.rows[0]?.indexdef ?? '', /UNIQUE/);
      assert.match(index.rows[0]?.indexdef ?? '', /status.*PENDING/);

      // A dedicated probe product for the storage-level refusals.
      const probe = await createProduct(sellerA, 'probe');
      const insert = (columnsSql: string, valuesSql: string, params: unknown[]) =>
        pool.query(
          `insert into commerce.seller_social_requests (${columnsSql}) values (${valuesSql}) returning id`,
          params,
        );
      const base = `seller_id, product_id, channel, status`;
      const baseValues = `$1, $2, 'TELEGRAM', $3`;

      // An Instagram request is refused by the Phase 4 channel check.
      await assert.rejects(
        pool.query(
          `insert into commerce.seller_social_requests (seller_id, product_id, channel, status)
           values ($1, $2, 'INSTAGRAM', 'PENDING')`,
          [sellerA, probe],
        ),
        (error: { code?: string }) => error.code === '23514',
      );
      // A decided row without reviewer/time is refused (review consistency).
      await assert.rejects(
        insert(base, baseValues, [sellerA, probe, 'APPROVED']),
        (error: { code?: string }) => error.code === '23514',
      );
      // A PENDING row with a reviewer is refused too.
      await assert.rejects(
        pool.query(
          `insert into commerce.seller_social_requests (seller_id, product_id, status, reviewed_by, reviewed_at)
           values ($1, $2, 'PENDING', 'owner', now())`,
          [sellerA, probe],
        ),
        (error: { code?: string }) => error.code === '23514',
      );
      // A rejection without a reason, with a blank reason, or over 1000 chars is refused.
      for (const reason of [null, '   ', 'x'.repeat(1001)]) {
        await assert.rejects(
          pool.query(
            `insert into commerce.seller_social_requests
               (seller_id, product_id, status, reviewed_by, reviewed_at, reason)
             values ($1, $2, 'REJECTED', 'owner', now(), $3)`,
            [sellerA, probe, reason],
          ),
          (error: { code?: string }) => error.code === '23514',
        );
      }

      // The partial unique index: ONE pending request per seller+product+channel.
      const first = await insert(base, baseValues, [sellerA, probe, 'PENDING']);
      await assert.rejects(
        insert(base, baseValues, [sellerA, probe, 'PENDING']),
        (error: { code?: string }) => error.code === '23505',
      );
      // Once decided, the row no longer occupies the pending slot.
      await pool.query(
        `update commerce.seller_social_requests
            set status = 'APPROVED', reviewed_by = 'owner', reviewed_at = now()
          where id = $1`,
        [first.rows[0]?.id],
      );
      await insert(base, baseValues, [sellerA, probe, 'PENDING']);

      // Clean the probe rows so the queue assertions below see only real requests.
      await pool.query(`delete from commerce.seller_social_requests where product_id = $1`, [probe]);
      await pool.query(`delete from commerce.products where id = $1`, [probe]);
    });

    it('enforces the creation guards against SQL (ownership, status, image, seller, duplicate)', async () => {
      const productA = await createProduct(sellerA, 'guard-a');
      const productB = await createProduct(sellerB, 'guard-b');
      const productStore = await createProduct(null, 'guard-store');
      const productDraft = await createProduct(sellerA, 'guard-draft', { status: 'DRAFT' });
      const productArchived = await createProduct(sellerA, 'guard-arch', { status: 'ARCHIVED' });
      const productNoImage = await createProduct(sellerA, 'guard-noimg', { image: false });
      const productSuspended = await createProduct(sellerSuspended, 'guard-suspended');

      const ok = await createSellerSocialRequest(repo, sellerA, { productId: productA });
      assert.ok(ok.ok);
      if (!ok.ok) return;
      const row = await requestRow(ok.request.id);
      assert.equal(row.status, 'PENDING');
      assert.equal(row.channel, 'TELEGRAM');
      assert.equal(row.reviewed_by, null);
      assert.equal(row.reviewed_at, null);
      assert.equal(row.reason, null);

      // Foreign, store-owned and unknown products read as NOT_FOUND.
      for (const productId of [
        productB,
        productStore,
        '00000000-0000-4000-8000-000000000099',
      ]) {
        const refused = await createSellerSocialRequest(repo, sellerA, { productId });
        assert.equal(refused.ok, false, productId);
        if (!refused.ok) assert.equal(refused.code, 'NOT_FOUND', productId);
      }
      // DRAFT (pending/rejected CREATE included) and ARCHIVED are refused.
      for (const productId of [productDraft, productArchived]) {
        const refused = await createSellerSocialRequest(repo, sellerA, { productId });
        assert.equal(refused.ok, false, productId);
        if (!refused.ok) assert.equal(refused.code, 'ILLEGAL_STATE', productId);
      }
      // A PUBLISHED product with no image is refused.
      const noImage = await createSellerSocialRequest(repo, sellerA, { productId: productNoImage });
      assert.equal(noImage.ok, false);
      if (!noImage.ok) assert.equal(noImage.code, 'VALIDATION_ERROR');
      // A suspended seller cannot request.
      const suspended = await createSellerSocialRequest(repo, sellerSuspended, {
        productId: productSuspended,
      });
      assert.equal(suspended.ok, false);
      if (!suspended.ok) assert.equal(suspended.code, 'ILLEGAL_STATE');

      // The duplicate PENDING is refused by the service AND by the index in SQL.
      const duplicate = await createSellerSocialRequest(repo, sellerA, { productId: productA });
      assert.equal(duplicate.ok, false);
      if (!duplicate.ok) assert.equal(duplicate.code, 'CONFLICT');
      const { rows } = await pool.query<{ n: number }>(
        `select count(*)::int as n from commerce.seller_social_requests
          where seller_id = $1 and product_id = $2 and status = 'PENDING'`,
        [sellerA, productA],
      );
      assert.equal(rows[0]?.n, 1);
      assert.equal(
        await repo.createSellerSocialRequest({
          id: '00000000-0000-4000-8000-0000000000ee',
          sellerId: sellerA,
          productId: productA,
          channel: 'TELEGRAM',
          createdAt: new Date(),
        }),
        null,
      );
      // Requests and their refusals wrote NO publish job.
      assert.equal(await jobCount(productA), 0);
    });

    it('approval creates or reuses ONLY the TELEGRAM draft, never a job; retry is idempotent', async () => {
      const product = await createProduct(sellerA, 'approve');
      const created = await createSellerSocialRequest(repo, sellerA, { productId: product });
      assert.ok(created.ok);
      if (!created.ok) return;

      let seedCalls = 0;
      const seeder: SocialDraftSeeder = async (productRecord) => {
        seedCalls += 1;
        return SEEDER(productRecord);
      };
      const approved = await approveSellerSocialRequest(repo, {
        requestId: created.request.id,
        reviewer: 'owner',
        now: new Date('2026-12-23T10:05:00.000Z'),
        seeder,
      });
      assert.ok(approved.ok);
      if (!approved.ok) return;
      assert.equal(approved.applied, true);
      assert.equal(approved.draftCreated, true);
      assert.equal(seedCalls, 1);

      const row = await requestRow(created.request.id);
      assert.equal(row.status, 'APPROVED');
      assert.equal(row.reviewed_by, 'owner');
      assert.equal(row.reviewed_at?.toISOString(), '2026-12-23T10:05:00.000Z');

      // Exactly the one existing TELEGRAM draft, seeded, not staged/approved…
      const drafts = await pool.query<{
        id: string;
        channel: string;
        created_by: string;
        staged_bundle_id: string | null;
        approved_revision: number | null;
      }>(
        `select id, channel::text as channel, created_by, staged_bundle_id, approved_revision
           from commerce.social_drafts where product_id = $1`,
        [product],
      );
      assert.equal(drafts.rows.length, 1);
      assert.equal(drafts.rows[0]?.channel, 'TELEGRAM');
      assert.equal(drafts.rows[0]?.created_by, 'owner');
      assert.equal(drafts.rows[0]?.staged_bundle_id, null);
      assert.equal(drafts.rows[0]?.approved_revision, null);
      assert.equal(drafts.rows[0]?.id, approved.draftId);

      // …and NO publish job was created (no staging/scheduling/dispatch).
      assert.equal(await jobCount(product), 0);

      // Retry: idempotent, nothing changes, the first reviewer stands, no re-seed.
      const retry = await approveSellerSocialRequest(repo, {
        requestId: created.request.id,
        reviewer: 'owner2',
        now: new Date('2026-12-23T11:00:00.000Z'),
        seeder,
      });
      assert.ok(retry.ok);
      if (!retry.ok) return;
      assert.equal(retry.applied, false);
      assert.equal(retry.already, true);
      assert.equal(retry.draftCreated, false);
      assert.equal(retry.draftId, approved.draftId);
      assert.equal(seedCalls, 1);
      const afterRetry = await requestRow(created.request.id);
      assert.equal(afterRetry.reviewed_by, 'owner');
      assert.equal(afterRetry.reviewed_at?.toISOString(), '2026-12-23T10:05:00.000Z');
      assert.equal(
        (await pool.query(`select id from commerce.social_drafts where product_id = $1`, [product]))
          .rows.length,
        1,
      );
      assert.equal(await jobCount(product), 0);

      // A pre-existing TELEGRAM draft is REUSED: the seeder is not called again.
      const product2 = await createProduct(sellerA, 'reuse');
      const existing = await createSocialDraft(
        repo,
        { productId: product2, channel: 'TELEGRAM' },
        { actor: 'owner', seeder: SEEDER },
      );
      assert.ok(existing.ok);
      if (!existing.ok) return;
      const req2 = await createSellerSocialRequest(repo, sellerA, { productId: product2 });
      assert.ok(req2.ok);
      if (!req2.ok) return;
      let reuseSeedCalls = 0;
      const reuseSeeder: SocialDraftSeeder = async (productRecord) => {
        reuseSeedCalls += 1;
        return SEEDER(productRecord);
      };
      const approved2 = await approveSellerSocialRequest(repo, {
        requestId: req2.request.id,
        reviewer: 'owner',
        now: new Date('2026-12-23T10:06:00.000Z'),
        seeder: reuseSeeder,
      });
      assert.ok(approved2.ok);
      if (!approved2.ok) return;
      assert.equal(approved2.draftCreated, false);
      assert.equal(approved2.draftId, existing.draft.id);
      assert.equal(reuseSeedCalls, 0);
      assert.equal(
        (await pool.query(`select id from commerce.social_drafts where product_id = $1`, [product2]))
          .rows.length,
        1,
      );
      assert.equal(await jobCount(product2), 0);
    });

    it('leaves the request PENDING when approval fails (seeder, guard); conditional decision is atomic', async () => {
      const product = await createProduct(sellerA, 'fail-approve');
      const created = await createSellerSocialRequest(repo, sellerA, { productId: product });
      assert.ok(created.ok);
      if (!created.ok) return;

      const failed = await approveSellerSocialRequest(repo, {
        requestId: created.request.id,
        reviewer: 'owner',
        seeder: async () => ({ ok: false, message: 'موتور کپی در دسترس نیست.' }),
      });
      assert.equal(failed.ok, false);
      if (!failed.ok) assert.equal(failed.code, 'PREVIEW_UNAVAILABLE');
      let row = await requestRow(created.request.id);
      assert.equal(row.status, 'PENDING');
      assert.equal(row.reviewed_by, null);
      assert.equal(
        (await pool.query(`select id from commerce.social_drafts where product_id = $1`, [product]))
          .rows.length,
        0,
      );
      assert.equal(await jobCount(product), 0);

      // The product is unpublished (set to DRAFT in SQL) → approval is refused,
      // the request stays PENDING and no draft is created.
      await pool.query(`update commerce.products set status = 'DRAFT' where id = $1`, [product]);
      const unpublished = await approveSellerSocialRequest(repo, {
        requestId: created.request.id,
        reviewer: 'owner',
        seeder: SEEDER,
      });
      assert.equal(unpublished.ok, false);
      if (!unpublished.ok) assert.equal(unpublished.code, 'ILLEGAL_STATE');
      row = await requestRow(created.request.id);
      assert.equal(row.status, 'PENDING');
      assert.equal(
        (await pool.query(`select id from commerce.social_drafts where product_id = $1`, [product]))
          .rows.length,
        0,
      );

      // Store-level conditional decision: approve a PENDING row once, then the
      // same call is `already`; approving a REJECTED row answers NOT_PENDING.
      const other = await createProduct(sellerA, 'conditional');
      const req = await createSellerSocialRequest(repo, sellerA, { productId: other });
      assert.ok(req.ok);
      if (!req.ok) return;
      assert.deepEqual(
        await repo.approveSellerSocialRequest(req.request.id, 'owner', new Date('2026-12-23T10:07:00.000Z')),
        { ok: true, applied: true, already: false, requestId: req.request.id },
      );
      assert.deepEqual(await repo.approveSellerSocialRequest(req.request.id, 'owner2'), {
        ok: true,
        applied: false,
        already: true,
        requestId: req.request.id,
      });
      assert.deepEqual(await repo.rejectSellerSocialRequest(req.request.id, 'owner2', 'دیر شد'), {
        ok: false,
        reason: 'NOT_PENDING',
      });
      assert.deepEqual(await repo.approveSellerSocialRequest('00000000-0000-4000-8000-0000000000ff', 'owner'), {
        ok: false,
        reason: 'NOT_FOUND',
      });
      // The first decision and its reviewer were never overwritten.
      row = await requestRow(req.request.id);
      assert.equal(row.status, 'APPROVED');
      assert.equal(row.reviewed_by, 'owner');
      // The repository decision itself wrote no draft and no job.
      assert.equal(await jobCount(other), 0);
    });

    it('rejection validates the 1–1000 character reason, leaves drafts untouched and keeps the first reason', async () => {
      const product = await createProduct(sellerA, 'reject');
      const existing = await createSocialDraft(
        repo,
        { productId: product, channel: 'TELEGRAM' },
        { actor: 'owner', seeder: SEEDER },
      );
      assert.ok(existing.ok);
      if (!existing.ok) return;
      const draftBefore = await pool.query(
        `select caption, telegram_text, hashtags, image_ids, revision, updated_at
           from commerce.social_drafts where id = $1`,
        [existing.draft.id],
      );

      const created = await createSellerSocialRequest(repo, sellerA, { productId: product });
      assert.ok(created.ok);
      if (!created.ok) return;

      for (const reason of ['', '   ', null, 'x'.repeat(1001)]) {
        const invalid = await rejectSellerSocialRequest(repo, {
          requestId: created.request.id,
          reason,
          reviewer: 'owner',
        });
        assert.equal(invalid.ok, false, String(reason).slice(0, 10));
        if (!invalid.ok) assert.equal(invalid.code, 'VALIDATION_ERROR');
      }
      assert.equal((await requestRow(created.request.id)).status, 'PENDING');

      const rejected = await rejectSellerSocialRequest(repo, {
        requestId: created.request.id,
        reason: '  دلیل نخست  ',
        reviewer: 'owner',
        now: new Date('2026-12-23T10:08:00.000Z'),
      });
      assert.ok(rejected.ok);
      if (!rejected.ok) return;
      assert.equal(rejected.applied, true);
      const row = await requestRow(created.request.id);
      assert.equal(row.status, 'REJECTED');
      assert.equal(row.reason, 'دلیل نخست');
      assert.equal(row.reviewed_by, 'owner');
      assert.equal(row.reviewed_at?.toISOString(), '2026-12-23T10:08:00.000Z');

      // The existing draft is untouched and no job was written.
      const draftAfter = await pool.query(
        `select caption, telegram_text, hashtags, image_ids, revision, updated_at
           from commerce.social_drafts where id = $1`,
        [existing.draft.id],
      );
      assert.deepEqual(draftAfter.rows, draftBefore.rows);
      assert.equal(await jobCount(product), 0);

      // Repeated rejections are idempotent: the FIRST reason and reviewer stand.
      const again = await rejectSellerSocialRequest(repo, {
        requestId: created.request.id,
        reason: 'دلیل دوم',
        reviewer: 'owner2',
        now: new Date('2026-12-23T11:00:00.000Z'),
      });
      assert.ok(again.ok);
      if (!again.ok) return;
      assert.equal(again.applied, false);
      assert.equal(again.already, true);
      const afterRetry = await requestRow(created.request.id);
      assert.equal(afterRetry.reason, 'دلیل نخست');
      assert.equal(afterRetry.reviewed_by, 'owner');
      assert.equal(afterRetry.reviewed_at?.toISOString(), '2026-12-23T10:08:00.000Z');
      assert.deepEqual(await repo.rejectSellerSocialRequest(created.request.id, 'owner3', 'reason3'), {
        ok: true,
        applied: false,
        already: true,
        requestId: created.request.id,
      });
      // Approving a REJECTED request is refused and leaves it REJECTED.
      const approveRejected = await approveSellerSocialRequest(repo, {
        requestId: created.request.id,
        reviewer: 'owner',
        seeder: SEEDER,
      });
      assert.equal(approveRejected.ok, false);
      if (!approveRejected.ok) assert.equal(approveRejected.code, 'ILLEGAL_STATE');
      assert.equal((await requestRow(created.request.id)).status, 'REJECTED');

      // A new request after the rejection is allowed (the decided row frees the slot).
      const second = await createSellerSocialRequest(repo, sellerA, { productId: product });
      assert.ok(second.ok);
      if (!second.ok) return;
      assert.notEqual(second.request.id, created.request.id);
      const rows = await pool.query<{ status: string }>(
        `select status::text as status from commerce.seller_social_requests
          where product_id = $1 order by created_at`,
        [product],
      );
      assert.deepEqual(
        rows.rows.map((entry) => entry.status),
        ['REJECTED', 'PENDING'],
      );
    });

    it('blocks a new request while the approved request is in progress, and read state is derived', async () => {
      const product = await createProduct(sellerA, 'in-progress');
      const created = await createSellerSocialRequest(repo, sellerA, { productId: product });
      assert.ok(created.ok);
      if (!created.ok) return;
      const approved = await approveSellerSocialRequest(repo, {
        requestId: created.request.id,
        reviewer: 'owner',
        now: new Date('2026-12-23T10:10:00.000Z'),
        seeder: SEEDER,
      });
      assert.ok(approved.ok);
      if (!approved.ok) return;
      const draftId = approved.draftId as string;

      // PREPARING (draft exists, not approved for its revision) → blocked.
      const preparing = await createSellerSocialRequest(repo, sellerA, { productId: product });
      assert.equal(preparing.ok, false);
      if (!preparing.ok) assert.equal(preparing.code, 'CONFLICT');

      // READY (draft approved for the current revision) → blocked.
      assert.ok(
        await repo.recordSocialDraftStaged(draftId, {
          revision: 1,
          bundleId: 'bundle-live-1',
          slot: new Date('2026-12-24T10:00:00.000Z'),
        }),
      );
      assert.ok(
        await repo.recordSocialDraftApproved(draftId, {
          revision: 1,
          at: new Date('2026-12-23T10:11:00.000Z'),
          by: 'owner',
        }),
      );
      const ready = await createSellerSocialRequest(repo, sellerA, { productId: product });
      assert.equal(ready.ok, false);
      if (!ready.ok) assert.equal(ready.code, 'CONFLICT');

      // SCHEDULED (a PENDING job created after approval) → blocked.
      const jobId = '00000000-0000-4000-8000-000000000001';
      await repo.createSocialPublishJob({
        id: jobId,
        productId: product,
        bundleId: 'bundle-live-1',
        channel: 'TELEGRAM',
        scheduledAt: new Date(Date.now() - 60_000),
        repeatCount: 1,
        currentIteration: 1,
        intervalHours: null,
        idempotencyKey: 'live-phase4-job-1',
      });
      const scheduled = await createSellerSocialRequest(repo, sellerA, { productId: product });
      assert.equal(scheduled.ok, false);
      if (!scheduled.ok) assert.equal(scheduled.code, 'CONFLICT');

      // Seller read: derived SCHEDULED with the existing job label.
      const listed = await listSellerSocialRequests(repo, sellerA);
      assert.ok(listed.ok);
      const view = listed.rows.find((row) => row.id === created.request.id);
      assert.equal(view?.derived.state, 'SCHEDULED');
      assert.equal(view?.derived.label, 'در انتظار');

      // COMPLETED (mock) is terminal → the POST-approval job marks the state and
      // a new request is allowed.
      const claimed = await repo.claimDueSocialPublishJobs(10, new Date());
      assert.equal(claimed.some((row) => row.id === jobId), true);
      assert.equal(
        await repo.finishSocialPublishJob(jobId, { status: 'COMPLETED', deliveryMode: 'mock' }),
        true,
      );
      const afterJob = await listSellerSocialRequests(repo, sellerA);
      assert.ok(afterJob.ok);
      const published = afterJob.rows.find((row) => row.id === created.request.id);
      assert.equal(published?.derived.state, 'PUBLISHED');
      assert.equal(published?.derived.deliveryMode, 'mock');
      assert.equal(published?.derived.label, 'ثبت آزمایشی');

      const second = await createSellerSocialRequest(repo, sellerA, { productId: product });
      assert.ok(second.ok);
      if (!second.ok) return;

      // The first APPROVED request remains as audit next to the new PENDING one.
      const statuses = await pool.query<{ status: string }>(
        `select status::text as status from commerce.seller_social_requests
          where product_id = $1 order by created_at`,
        [product],
      );
      assert.deepEqual(
        statuses.rows.map((row) => row.status),
        ['APPROVED', 'PENDING'],
      );
    });

    it('scopes seller reads by seller_id and returns only PENDING rows to the owner queue', async () => {
      const productB = await createProduct(sellerB, 'queue-b');
      const requestB = await createSellerSocialRequest(repo, sellerB, { productId: productB });
      assert.ok(requestB.ok);
      if (!requestB.ok) return;

      const forA = await repo.listSellerSocialRequests(sellerA);
      const forB = await repo.listSellerSocialRequests(sellerB);
      assert.ok(forA.length > 0);
      assert.equal(
        forA.some((row) => row.request.sellerId !== sellerA),
        false,
      );
      assert.deepEqual(
        forB.map((row) => row.request.productId),
        [productB],
      );
      assert.equal(
        forA.some((row) => row.request.productId === productB),
        false,
      );

      const queue = await repo.listPendingSellerSocialRequests();
      assert.ok(queue.length > 0);
      assert.equal(
        queue.some((item) => item.request.status !== 'PENDING'),
        false,
      );
      assert.equal(
        queue.some((item) => item.request.id === requestB.request.id),
        true,
      );
      for (const item of queue) {
        assert.ok(item.product.title.length > 0);
        assert.ok(item.seller !== null && item.seller.shopName.length > 0);
      }
      // The service queue mirrors the repository queue.
      const serviceQueue = await listPendingSellerSocialRequests(repo);
      assert.ok(serviceQueue.ok);
      assert.equal(serviceQueue.items.length, queue.length);

      // The only jobs in the database are the one this suite created explicitly.
      const { rows } = await pool.query<{ n: number }>(
        `select count(*)::int as n from commerce.social_publish_jobs`,
      );
      assert.equal(rows[0]?.n, 1);
    });
  },
);
