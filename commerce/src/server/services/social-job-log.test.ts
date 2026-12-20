import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import type { ProductCreatePayload } from '@/contracts/catalog';
import { parsePageRequest } from '@/lib/pagination';
import { createMemoryRepository } from '@/server/repository-memory';
import type { CommerceRepository } from '@/server/repository';
import { createProduct } from '@/server/services/products';
import { listSocialJobLogPage } from '@/server/services/social-job-log';

/**
 * D-198 Milestone 3 — the job log reads the FILTERED set.
 *
 * The view's one real correctness risk is a page that reports the whole shop
 * while showing a filtered slice: "1 to 2 of 9" under a table of failures. These
 * cases pin the rows and the total to the same filter, and pin the ordering to
 * the same "newest first" rule the product's own queue uses.
 */

function productPayload(slug: string): ProductCreatePayload {
  return {
    categoryId: 'cat-1',
    title: `محصول ${slug}`,
    slug,
    basePrice: 1_000_000,
    discountPrice: null,
    descriptionRaw: 'توضیح محصول برای گزارش کارها.',
    descriptionHtml: '<p>توضیح</p>',
    fabricType: 'کتان',
    season: 'تابستان',
    status: 'PUBLISHED',
    variants: [
      { sku: `${slug}-S`, colorName: 'مشکی', colorHex: '#111111', size: 'S', stockQuantity: 4 },
    ],
    images: [],
  };
}

async function seeded(): Promise<{ repository: CommerceRepository; productId: string }> {
  const repository = createMemoryRepository();
  const created = await createProduct(repository, productPayload('manto-job-log'));
  assert.equal(created.ok, true);
  if (!created.ok) {
    throw new Error('fixture product was refused');
  }
  return { repository, productId: created.productId };
}

/** A job row plus the failure columns the log reads. */
async function addJob(
  repository: CommerceRepository,
  productId: string,
  id: string,
  overrides: {
    channel?: 'TELEGRAM' | 'INSTAGRAM' | 'BALE' | 'EITAA';
    status?: 'PENDING' | 'RUNNING' | 'COMPLETED' | 'FAILED' | 'DEAD_LETTER';
    createdAt?: Date;
    lastError?: string | null;
    lastErrorStack?: string | null;
    attempts?: number;
  } = {},
): Promise<void> {
  const created = await repository.createSocialPublishJob({
    id,
    productId,
    channel: overrides.channel ?? 'TELEGRAM',
    scheduledAt: overrides.createdAt ?? new Date('2026-12-20T09:00:00Z'),
    repeatCount: 1,
    intervalHours: null,
    idempotencyKey: `key-${id}`,
  });
  assert.equal(created.status, 'PENDING');
  // The log reads the row as stored; the memory double keeps one mutable record,
  // so the test writes the columns the worker would have written.
  const row = await repository.getSocialPublishJob(id);
  assert.ok(row);
  row.status = overrides.status ?? 'PENDING';
  row.attempts = overrides.attempts ?? 0;
  row.lastError = overrides.lastError ?? null;
  row.lastErrorStack = overrides.lastErrorStack ?? null;
  if (overrides.createdAt !== undefined) {
    row.createdAt = overrides.createdAt;
  }
}

describe('listSocialJobLogPage — the shop-wide log', () => {
  it('pages the rows and reports the same total the filter matches', async () => {
    const { repository, productId } = await seeded();
    for (const [index, id] of ['job-1', 'job-2', 'job-3'].entries()) {
      await addJob(repository, productId, id, {
        createdAt: new Date(Date.UTC(2026, 11, 20, 8 + index)),
        status: index === 0 ? 'FAILED' : 'PENDING',
        ...(index === 0 ? { lastError: 'send failed', attempts: 3 } : {}),
      });
    }

    const page = await listSocialJobLogPage(repository, parsePageRequest({ page: '1' }), {});
    assert.equal(page.total, 3);
    assert.equal(page.rows.length, 3);
    // Newest created first, the same order the product queue uses.
    assert.deepEqual(
      page.rows.map((row) => row.id),
      ['job-3', 'job-2', 'job-1'],
    );
    assert.equal(page.from, 1);
    assert.equal(page.to, 3);
  });

  it('counts the filtered set, not the whole table', async () => {
    const { repository, productId } = await seeded();
    await addJob(repository, productId, 'ok-1', { status: 'COMPLETED' });
    await addJob(repository, productId, 'bad-1', {
      status: 'FAILED',
      lastError: 'HTTP 500',
      lastErrorStack: 'Error: HTTP 500\n    at send (worker.ts:42:7)',
      attempts: 2,
    });
    await addJob(repository, productId, 'bad-2', {
      status: 'DEAD_LETTER',
      channel: 'INSTAGRAM',
      lastError: 'after 3 attempts',
      attempts: 3,
    });

    const failed = await listSocialJobLogPage(repository, parsePageRequest({}), {
      status: 'FAILED',
    });
    assert.equal(failed.total, 1);
    assert.deepEqual(
      failed.rows.map((row) => row.id),
      ['bad-1'],
    );
    assert.equal(failed.rows[0]?.attempts, 2);
    assert.match(failed.rows[0]?.lastErrorStack ?? '', /worker\.ts:42/);

    const instagram = await listSocialJobLogPage(repository, parsePageRequest({}), {
      channel: 'INSTAGRAM',
    });
    assert.deepEqual(
      instagram.rows.map((row) => row.id),
      ['bad-2'],
    );
  });

  it('joins the product title, because an operator reads titles and not uuids', async () => {
    const { repository, productId } = await seeded();
    await addJob(repository, productId, 'job-title');
    const page = await listSocialJobLogPage(repository, parsePageRequest({}), {});
    assert.equal(page.rows[0]?.productTitle, 'محصول manto-job-log');
    assert.equal(page.rows[0]?.productId, productId);
  });

  it('honours the page size and offset without dropping the total', async () => {
    const { repository, productId } = await seeded();
    for (let index = 0; index < 5; index += 1) {
      await addJob(repository, productId, `job-${index}`, {
        createdAt: new Date(Date.UTC(2026, 11, 20, 8 + index)),
      });
    }
    const first = await listSocialJobLogPage(repository, parsePageRequest({ pageSize: '10' }), {});
    assert.equal(first.total, 5);
    assert.equal(first.rows.length, 5);
    assert.equal(first.pageCount, 1);

    // The smallest offered page size is 10, so the offset is exercised by asking
    // for a page past the end: no rows, but the total must survive.
    const beyond = await listSocialJobLogPage(
      repository,
      parsePageRequest({ pageSize: '10', page: '2' }),
      {},
    );
    assert.deepEqual(beyond.rows, []);
    assert.equal(beyond.total, 5);
    assert.equal(beyond.pageCount, 1);
    assert.equal(beyond.page, 1, 'a page past the end is clamped for the pager');
  });

  it('shows an honest empty log', async () => {
    const { repository } = await seeded();
    const page = await listSocialJobLogPage(repository, parsePageRequest({}), {});
    assert.equal(page.total, 0);
    assert.deepEqual(page.rows, []);
    assert.equal(page.from, 0);
  });
});
