import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import type { SocialCopyInput } from '@/lib/social-copy';
import { buildSocialPosts } from '@/lib/social-copy';
import { validProductPayload } from '@/lib/validation.fixtures';
import { createMemoryRepository } from '@/server/repository-memory';
import type { CommerceRepository } from '@/server/repository';
import {
  markSocialPostSentMock,
  queueSocialPosts,
} from '@/server/services/social-outbox';
import type { CopyPreviewBrief } from '@/server/ai/copy-preview';
import { runCopyPreview } from '@/server/ai/copy-preview';
import { createProduct } from '@/server/services/products';

/**
 * B7 social publishing — the outbox boundary, end to end on the local stack.
 *
 * The queue is proven with the REAL product write path and the REAL copy
 * formatters: a catalog product is created, approved copy is turned into the two
 * channel texts, and the rows are read back. No provider, credential or network
 * client exists anywhere on this path — `SENT_MOCK` is the only "delivery".
 */

const COPY: SocialCopyInput = {
  instagram_caption: {
    schemaId: 'caption_proposal.v1',
    templateId: 'instagram/promo',
    draft: {
      caption_fa: 'شومیز ابریشمی با یقهٔ گرد؛ مناسب مهمانی‌های عصرانه.',
      alt_text: 'شومیز ابریشمی کرم',
      hashtags: ['#پاییز', '#شومیزابریشمی'],
    },
  },
  telegram_announcement: {
    schemaId: 'telegram_announcement.v1',
    templateId: 'telegram/promo',
    draft: {
      announcement_fa: 'شومیز ابریشمی تازه رسید.',
      cta_fa: 'برای خرید به فروشگاه بروید.',
      hashtags: ['#پاییز'],
    },
    renderedText: 'شومیز ابریشمی تازه رسید.\n\nبرای خرید به فروشگاه بروید.\n\n#پاییز',
  },
};

let fixtureSequence = 0;

async function seedProduct(repository: CommerceRepository): Promise<string> {
  fixtureSequence += 1;
  const slug = `social-outbox-${fixtureSequence}`;
  const payload = validProductPayload({
    slug,
    variants: validProductPayload().variants.map((variant, index) => ({
      ...variant,
      sku: `${slug}-${index}`,
    })),
  });
  const created = await createProduct(
    repository,
    payload,
    {
      NODE_ENV: 'development',
      MEDIA_PROVIDER: 'local',
      MEDIA_LOCAL_DIR: '/tmp/commerce-social-outbox-test',
    },
  );
  assert.equal(created.ok, true);
  if (!created.ok) {
    throw new Error('fixture product was refused');
  }
  return created.productId;
}

describe('queueSocialPosts (B7 social outbox)', () => {
  it('queues one QUEUED row per channel and leaves the product unchanged', async () => {
    const repository = createMemoryRepository();
    const productId = await seedProduct(repository);
    const before = await repository.getProductForEdit(productId);

    const result = await queueSocialPosts(repository, productId, COPY);
    assert.equal(result.ok, true);
    if (!result.ok) return;
    assert.equal(result.queued, 2);

    const rows = await repository.listSocialPosts(productId);
    assert.deepEqual(
      rows.map((row) => row.channel),
      ['INSTAGRAM', 'TELEGRAM'],
    );
    for (const row of rows) {
      assert.equal(row.status, 'QUEUED');
      assert.equal(row.sentAt, null);
      assert.ok(row.content.length > 0);
      assert.equal(row.payload.source === 'instagram_caption' ? 'INSTAGRAM' : 'TELEGRAM', row.channel);
      assert.equal(row.payload.delivery, 'mock');
    }

    const expected = buildSocialPosts(COPY);
    assert.deepEqual(
      rows.map((row) => row.content),
      expected.map((post) => post.content),
    );

    // The queue is a copy destination, not a catalog edit.
    assert.deepEqual(await repository.getProductForEdit(productId), before);
  });

  it('updates the same two rows on a second apply instead of growing the queue', async () => {
    const repository = createMemoryRepository();
    const productId = await seedProduct(repository);

    const first = await queueSocialPosts(repository, productId, COPY);
    assert.equal(first.ok, true);
    const firstRows = await repository.listSocialPosts(productId);
    assert.equal(firstRows.length, 2);
    const ids = firstRows.map((row) => row.id).sort();

    const changed = {
      ...COPY,
      instagram_caption: {
        ...COPY.instagram_caption,
        draft: { ...COPY.instagram_caption.draft, caption_fa: 'کپشن تازهٔ همان محصول.' },
      },
    };
    const second = await queueSocialPosts(repository, productId, changed);
    assert.equal(second.ok, true);

    const rows = await repository.listSocialPosts(productId);
    assert.equal(rows.length, 2);
    assert.deepEqual(rows.map((row) => row.id).sort(), ids);
    const instagram = rows.find((row) => row.channel === 'INSTAGRAM');
    assert.equal(instagram?.content, 'کپشن تازهٔ همان محصول.\n\n#پاییز #شومیزابریشمی');
    assert.equal(instagram?.status, 'QUEUED');
  });

  it('a re-queue clears an earlier mock delivery', async () => {
    const repository = createMemoryRepository();
    const productId = await seedProduct(repository);
    await queueSocialPosts(repository, productId, COPY);

    const [first] = await repository.listSocialPosts(productId);
    assert.ok(first);
    assert.equal(await markSocialPostSentMock(repository, first.id), true);
    assert.equal((await repository.listSocialPosts(productId))[0]?.status, 'SENT_MOCK');

    await queueSocialPosts(repository, productId, COPY);
    const requeued = await repository.listSocialPosts(productId);
    assert.equal(requeued[0]?.status, 'QUEUED');
    assert.equal(requeued[0]?.sentAt, null);
  });

  it('marks one post SENT_MOCK and records the instant', async () => {
    const repository = createMemoryRepository();
    const productId = await seedProduct(repository);
    await queueSocialPosts(repository, productId, COPY);
    const [post] = await repository.listSocialPosts(productId);
    assert.ok(post);

    const at = new Date('2026-06-01T10:00:00.000Z');
    assert.equal(await markSocialPostSentMock(repository, post.id, at), true);
    const rows = await repository.listSocialPosts(productId);
    const sent = rows.find((row) => row.id === post.id);
    assert.equal(sent?.status, 'SENT_MOCK');
    assert.equal(sent?.sentAt?.toISOString(), at.toISOString());

    // The other channel was not touched.
    const other = rows.find((row) => row.id !== post.id);
    assert.equal(other?.status, 'QUEUED');
    assert.equal(other?.sentAt, null);
  });

  it('refuses an unknown or malformed post id without writing', async () => {
    const repository = createMemoryRepository();
    const productId = await seedProduct(repository);
    await queueSocialPosts(repository, productId, COPY);
    const before = await repository.listSocialPosts(productId);

    assert.equal(await markSocialPostSentMock(repository, 'not-a-uuid'), false);
    assert.equal(
      await markSocialPostSentMock(repository, '00000000-0000-4000-8000-000000000000'),
      false,
    );
    assert.deepEqual(await repository.listSocialPosts(productId), before);
  });

  it('refuses an unknown product, an empty copy and a non-object body', async () => {
    const repository = createMemoryRepository();
    const productId = await seedProduct(repository);

    const unknown = await queueSocialPosts(
      repository,
      '00000000-0000-4000-8000-000000000000',
      COPY,
    );
    assert.equal(unknown.ok, false);
    if (!unknown.ok) assert.equal(unknown.code, 'NOT_FOUND');

    const malformed = await queueSocialPosts(repository, 'not-a-uuid', COPY);
    assert.equal(malformed.ok, false);
    if (!malformed.ok) assert.equal(malformed.code, 'NOT_FOUND');

    const empty = await queueSocialPosts(repository, productId, {
      instagram_caption: { draft: {} },
      telegram_announcement: { draft: {} },
    });
    assert.equal(empty.ok, false);
    if (!empty.ok) assert.equal(empty.code, 'NO_CONTENT');

    const badBody = await queueSocialPosts(repository, productId, null);
    assert.equal(badBody.ok, false);
    if (!badBody.ok) assert.equal(badBody.code, 'VALIDATION_ERROR');

    assert.deepEqual(await repository.listSocialPosts(productId), []);
  });
});

describe('queueSocialPosts — real local B7 engine output', () => {
  it('queues the engine’s own Instagram and Telegram channels', async () => {
    const brief: CopyPreviewBrief = {
      productId: 'a1b2c3d4-1111-4222-a333-444444444444',
      title: 'شومیز ابریشمی',
      fabricType: 'ابریشم',
      season: 'پاییز',
      notes: '',
      tone: 'promo',
    };
    const preview = await runCopyPreview(brief, { authorized: true });
    assert.equal(preview.ok, true, preview.ok ? '' : `${preview.code}: ${preview.message}`);
    if (!preview.ok) return;

    const repository = createMemoryRepository();
    const productId = await seedProduct(repository);
    const result = await queueSocialPosts(repository, productId, {
      instagram_caption: preview.channels.instagram_caption,
      telegram_announcement: preview.channels.telegram_announcement,
    });
    assert.equal(result.ok, true, result.ok ? '' : result.message);
    if (!result.ok) return;

    const rows = await repository.listSocialPosts(productId);
    assert.equal(rows.length, 2);
    const telegram = rows.find((row) => row.channel === 'TELEGRAM');
    assert.equal(telegram?.content, preview.channels.telegram_announcement.renderedText);
    assert.ok((telegram?.content.length ?? 0) <= 4_096);
    const instagram = rows.find((row) => row.channel === 'INSTAGRAM');
    assert.ok(instagram?.content.startsWith(preview.channels.instagram_caption.draft.caption_fa as string));
    assert.deepEqual(instagram?.payload.hashtags, preview.channels.instagram_caption.draft.hashtags);

    // Nothing left the machine: the only "provider" is the mock marker.
    for (const row of rows) {
      assert.equal(row.payload.delivery, 'mock');
      assert.equal(row.status, 'QUEUED');
    }
  });
});
