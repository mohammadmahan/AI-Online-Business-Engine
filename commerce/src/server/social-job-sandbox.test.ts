import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { describe, it } from 'node:test';

import { captionForIteration } from '@/lib/caption-variants';
import { buildIdempotencyKey, type SocialPublishJobRecord } from '@/lib/social-schedule';
import { validProductPayload } from '@/lib/validation.fixtures';
import { createMemoryRepository } from '@/server/repository-memory';
import type { CommerceRepository } from '@/server/repository';
import { createProduct } from '@/server/services/products';
import { runDueSocialJobs } from '@/server/services/social-job-worker';
import { LIVE_SEND_NOT_ENABLED, sendSandboxChannel } from '@/server/social-channel-sandbox';
import {
  SANDBOX_CHANNEL_NEEDS_REPOSITORY,
  SANDBOX_PRODUCT_NOT_FOUND,
  SANDBOX_PRODUCT_NOT_PUBLISHED,
  createLedgerSocialJobDispatcher,
  type SandboxProductReader,
} from '@/server/social-job-dispatch';

/**
 * D-198 A6/C7 — Bale and Eitaa through the queue, headlessly.
 *
 * Two things are proven here that the payload tests cannot show:
 *  1. the dispatcher BUILDS the caption from the product and the job's
 *     iteration, so a chain posts a different angle each cycle;
 *  2. the worker itself completes a Bale job against the real in-memory queue
 *     with the sandbox receipt, so the queue integration is not assumed.
 *
 * No socket is opened: the sandbox is either the real executor (which returns a
 * deterministic mock) or an injected recorder.
 */

const NOW = new Date('2026-12-14T09:00:00.000Z');
const DUE = new Date('2026-12-14T08:00:00.000Z');

interface ProductRowLike {
  id: string;
  title: string;
  slug: string;
  status: string;
  basePrice: number;
  discountPrice: number | null;
  fabricType: string;
  season: string;
  careInstructions: string | null;
}

const PRODUCT: ProductRowLike = {
  id: '0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d',
  title: 'مانتو کتان',
  slug: 'manto-katan',
  status: 'PUBLISHED',
  basePrice: 1_250_000,
  discountPrice: null,
  fabricType: 'کتان درجه یک',
  season: 'بهار و پاییز',
  careInstructions: 'شستشوی ملایم',
};

function reader(overrides: { product?: ProductRowLike | null } = {}): SandboxProductReader {
  return {
    getProductForEdit: async () => (overrides.product === null ? null : (overrides.product ?? PRODUCT)),
    getProductImageEditor: async () => ({
      images: [
        {
          id: 'img-1',
          productId: PRODUCT.id,
          publicUrl: 'https://cdn.example/manto.jpg',
          storagePath: 'media/aa/manto.jpg',
          isPrimary: true,
        },
      ],
    }),
    // The cast is one-way: the dispatcher reads two methods, and this fake
    // implements exactly those.
  } as unknown as SandboxProductReader;
}

function job(channel: SocialPublishJobRecord['channel'], iteration: number, repeat = 3) {
  const id = randomUUID();
  return {
    id,
    parentJobId: null,
    productId: PRODUCT.id,
    bundleId: null,
    channel,
    scheduledAt: DUE,
    status: 'RUNNING' as const,
    repeatCount: repeat,
    currentIteration: iteration,
    intervalHours: 1,
    idempotencyKey: buildIdempotencyKey(id, iteration, DUE),
    lastError: null,
    lastErrorStack: null,
    attempts: 0,
    createdAt: DUE,
    updatedAt: DUE,
  };
}

interface Recorded {
  channel: string;
  method: string;
  text: string;
  keyboard: unknown;
  fields: Record<string, string>;
}

function recordingDispatcher(env: Record<string, string> = {}) {
  const requests: Recorded[] = [];
  const dispatch = createLedgerSocialJobDispatcher({
    repository: reader(),
    env: { SOCIAL_STORE_BASE_URL: 'https://shop.example', ...env },
    sandbox: (request, options) => {
      requests.push({
        channel: request.channel,
        method: request.method,
        text: request.fields.caption ?? request.fields.text ?? '',
        keyboard: request.inlineKeyboard,
        fields: request.fields,
      });
      return sendSandboxChannel(request, options);
    },
  });
  return { dispatch, requests };
}

describe('D-198 A6 — Bale and Eitaa dispatch', () => {
  it('sends a Bale photo post with the caption and the buy button', async () => {
    const { dispatch, requests } = recordingDispatcher({ SOCIAL_BALE_CHAT_ID: 'bale-42' });
    const result = await dispatch(job('BALE', 1));

    assert.deepEqual(result, { status: 'PUBLISHED', delivery: 'mock' });
    assert.equal(requests.length, 1);
    const [request] = requests;
    assert.equal(request?.channel, 'BALE');
    assert.equal(request?.method, 'sendPhoto');
    assert.equal(request?.fields.chat_id, 'bale-42');
    assert.equal(request?.fields.photo, 'https://cdn.example/manto.jpg');
    assert.match(request?.text ?? '', /مانتو کتان/);
    assert.deepEqual(request?.keyboard, [
      [{ text: 'مشاهده و خرید', url: 'https://shop.example/products/manto-katan' }],
    ]);
  });

  it('sends an Eitaa post with a body token and a link line, not a keyboard', async () => {
    const { dispatch, requests } = recordingDispatcher();
    const result = await dispatch(job('EITAA', 1));

    assert.deepEqual(result, { status: 'PUBLISHED', delivery: 'mock' });
    const [request] = requests;
    assert.equal(request?.channel, 'EITAA');
    assert.equal(request?.keyboard, null);
    assert.equal(request?.fields.token, '{token}');
    assert.match(request?.text ?? '', /مشاهده و خرید: https:\/\/shop\.example/);
  });

  it('rotates the caption across iterations, so a chain is never one repeated post', async () => {
    const { dispatch, requests } = recordingDispatcher();
    for (const iteration of [1, 2, 3]) {
      assert.deepEqual(await dispatch(job('BALE', iteration)), { status: 'PUBLISHED', delivery: 'mock' });
    }

    const texts = requests.map((request) => request.text);
    assert.equal(new Set(texts).size, 3, 'three iterations must produce three texts');
    assert.match(texts[0] ?? '', /کتان درجه یک/);
    assert.match(texts[1] ?? '', /بهار و پاییز/);
    assert.match(texts[2] ?? '', /موجودی محدود/);
    // The same iteration is the same post, so a retry cannot reword it.
    assert.equal(texts[0], captionForIteration({
      title: PRODUCT.title,
      fabricType: PRODUCT.fabricType,
      season: PRODUCT.season,
      careInstructions: PRODUCT.careInstructions,
      priceToman: PRODUCT.basePrice,
      inStock: true,
      purchaseUrl: 'https://shop.example/products/manto-katan',
      hashtags: ['#فروشگاه_پوشاک', '#خرید_آنلاین'],
    }, 1).text);
  });

  it('returns the same mock receipt for the same post', async () => {
    const { dispatch } = recordingDispatcher();
    const first = await dispatch(job('BALE', 1));
    const second = await dispatch(job('BALE', 1));
    assert.deepEqual(first, second);
  });

  it('fails closed instead of sending live without an approved credential path', async () => {
    const { dispatch } = recordingDispatcher({ BALE_LIVE_ENABLED: 'true' });
    const result = await dispatch(job('BALE', 1));
    assert.equal(result.status, 'FAILED');
    assert.equal(result.error, LIVE_SEND_NOT_ENABLED);
  });

  it('refuses a sandbox channel with no product reader, or a missing product', async () => {
    const noReader = createLedgerSocialJobDispatcher({});
    assert.deepEqual(await noReader(job('BALE', 1)), {
      status: 'FAILED',
      error: SANDBOX_CHANNEL_NEEDS_REPOSITORY,
    });

    const missing = createLedgerSocialJobDispatcher({ repository: reader({ product: null }) });
    assert.deepEqual(await missing(job('EITAA', 1)), {
      status: 'FAILED',
      error: SANDBOX_PRODUCT_NOT_FOUND,
    });

    const draft = createLedgerSocialJobDispatcher({
      repository: reader({ product: { ...PRODUCT, status: 'DRAFT' } }),
    });
    assert.deepEqual(await draft(job('BALE', 1)), {
      status: 'FAILED',
      error: SANDBOX_PRODUCT_NOT_PUBLISHED,
    });
  });
});

describe('D-198 A6 — the worker completes a Bale job', () => {
  it('claims, dispatches through the sandbox and completes the row', async () => {
    const repository: CommerceRepository = createMemoryRepository();
    const slug = `social-bale-${randomUUID().slice(0, 8)}`;
    const created = await createProduct(
      repository,
      validProductPayload({
        slug,
        // A Bale post is only allowed for a published product.
        status: 'PUBLISHED',
        variants: validProductPayload().variants.map((variant, index) => ({
          ...variant,
          sku: `${slug}-${index}`,
        })),
      }),
      {
        NODE_ENV: 'development',
        MEDIA_PROVIDER: 'local',
        MEDIA_LOCAL_DIR: '/tmp/commerce-social-sandbox-test',
      },
    );
    assert.equal(created.ok, true);
    if (!created.ok) {
      return;
    }

    const id = randomUUID();
    const row = await repository.createSocialPublishJob({
      id,
      productId: created.productId,
      channel: 'BALE',
      scheduledAt: DUE,
      repeatCount: 1,
      currentIteration: 1,
      intervalHours: null,
      idempotencyKey: buildIdempotencyKey(id, 1, DUE),
    });

    const seen: string[] = [];
    const report = await runDueSocialJobs(repository, {
      now: NOW,
      dispatch: createLedgerSocialJobDispatcher({
        repository,
        env: { SOCIAL_STORE_BASE_URL: 'https://shop.example' },
        sandbox: (request) => {
          seen.push(request.channel);
          return sendSandboxChannel(request);
        },
      }),
    });

    assert.equal(report.claimed, 1);
    assert.equal(report.completed, 1);
    assert.equal(report.failed, 0);
    assert.deepEqual(seen, ['BALE']);
    assert.equal((await repository.getSocialPublishJob(row.id))?.status, 'COMPLETED');
    assert.equal((await repository.getSocialPublishJob(row.id))?.lastError, null);
  });
});
