import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { resolveAiDraftDescriptor } from '@/server/services/ai-drafts';
import {
  approveAiDraft,
  createAiDraft,
  getAiDraftById,
  listAiDraftsByProduct,
  rejectAiDraft,
} from '@/server/services/ai-drafts';
import { createMemoryRepository } from '@/server/repository-memory';
import type { CommerceRepository, NewProductGraph } from '@/server/repository';

const NOW = new Date('2026-12-31T10:00:00.000Z');
const LATER = new Date('2026-12-31T10:05:00.000Z');

const BASE_GRAPH = (
  overrides: Partial<NewProductGraph['product']> & { variants?: NewProductGraph['variants'] } = {},
): NewProductGraph => ({
  product: {
    categoryId: 'cat-1',
    title: 'کتانی رانینگ مدل ایرفلکس',
    slug: 'running-shoes',
    basePrice: 2_450_000,
    discountPrice: null,
    descriptionRaw: 'گزینه‌ای سبک برای پیاده‌روی‌های طولانی و استفادهٔ روزمره.',
    descriptionHtml: '<p>گزینه‌ای سبک برای پیاده‌روی‌های طولانی و استفادهٔ روزمره.</p>',
    fabricType: 'پارچه',
    season: 'چهارفصل',
    careInstructions: null,
    status: 'PUBLISHED',
    ...overrides,
  },
  variants: overrides.variants ?? [
    {
      sku: 'SKU-1042',
      colorName: 'مشکی',
      colorHex: '#111111',
      size: '42',
      stockQuantity: 7,
      priceOverride: null,
    },
  ],
  images: [],
});

async function seededRepository(): Promise<{ repository: CommerceRepository; productId: string }> {
  const repository = createMemoryRepository();
  const created = await repository.createProductGraph(BASE_GRAPH());
  return { repository, productId: created.productId };
}

function responseWith(content: string, status = 200): Response {
  return new Response(
    JSON.stringify({ message: { content } }),
    { status, headers: { 'content-type': 'application/json' } },
  );
}

const FLAG_OFF_ENV = { AI_LIVE_ENABLED: 'false' };
const FLAG_ON_ENV = { AI_LIVE_ENABLED: 'true', AI_OFFLINE_MODEL: 'llama3.2-b5b-test' };

function assertFactsOnce(text: string, facts: { productName: string; priceText: string; stockText: string; sku: string }): void {
  for (const [key, fact] of Object.entries(facts)) {
    assert.equal(text.split(fact).length - 1, 1, `fact ${key} must appear exactly once`);
  }
  assert.equal(/[{}]/.test(text), false, 'no brace residue');
}

describe('createAiDraft — facts, deterministic composition, provenance', () => {
  it('flag off: deterministic text, mode deterministic, model empty, zero fetch', async () => {
    const { repository, productId } = await seededRepository();
    let fetchCalls = 0;
    const result = await createAiDraft(
      repository,
      {
        productId,
        // Browser-supplied extras must be ignored by the service.
        text: 'HACKED TEXT',
        mode: 'ai',
        model: 'fake-model',
        status: 'APPROVED',
        createdBy: 'attacker',
        facts: { productName: 'HACK', priceText: '1', stockText: '1', sku: 'X' },
      },
      'admin',
      FLAG_OFF_ENV,
      {
        now: NOW,
        fetch: (async () => {
          fetchCalls += 1;
          throw new Error('fetch must not be called when AI_LIVE_ENABLED is off');
        }) as typeof fetch,
      },
    );
    assert.equal(result.ok, true);
    if (!result.ok) return;
    assert.equal(result.draft.mode, 'deterministic');
    assert.equal(result.draft.model, '');
    assert.equal(result.draft.status, 'DRAFT');
    assert.equal(result.draft.createdBy, 'admin');
    assert.equal(fetchCalls, 0);
    assert.deepEqual(result.draft.facts, {
      productName: 'کتانی رانینگ مدل ایرفلکس',
      priceText: '۲٬۴۵۰٬۰۰۰',
      stockText: '۷',
      sku: 'SKU-1042',
    });
    assert.equal(
      result.draft.text,
      'کتانی رانینگ مدل ایرفلکس — قیمت ۲٬۴۵۰٬۰۰۰ تومان — موجودی ۷ عدد — کد کالا SKU-1042 — گزینه‌ای سبک برای پیاده‌روی‌های طولانی و استفادهٔ روزمره.',
    );
    assertFactsOnce(result.draft.text, result.draft.facts);
  });

  it('uses discountPrice when present and trims the empty descriptor defensively', async () => {
    const repository = createMemoryRepository();
    const created = await repository.createProductGraph(
      BASE_GRAPH({ basePrice: 1_000_000, discountPrice: 900_000, descriptionRaw: '' }),
    );
    const result = await createAiDraft(repository, { productId: created.productId }, 'admin', FLAG_OFF_ENV, {
      now: NOW,
    });
    assert.equal(result.ok, true);
    if (!result.ok) return;
    assert.equal(result.draft.facts.priceText, '۹۰۰٬۰۰۰');
    assert.equal(
      result.draft.text,
      'کتانی رانینگ مدل ایرفلکس — قیمت ۹۰۰٬۰۰۰ تومان — موجودی ۷ عدد — کد کالا SKU-1042',
    );
  });

  it('drops an unsafe descriptor that repeats a fact and uses an empty descriptor', () => {
    const facts = {
      productName: 'کتانی رانینگ',
      priceText: '۲٬۴۵۰٬۰۰۰',
      stockText: '۷',
      sku: 'SKU-1042',
    };
    assert.equal(resolveAiDraftDescriptor('کتانی رانینگ برای پیاده‌روی', facts), '');
    assert.equal(resolveAiDraftDescriptor('توضیح {placeholder}', facts), '');
    assert.equal(resolveAiDraftDescriptor('توضیح سالم برای محصول.', facts), 'توضیح سالم برای محصول.');
  });

  it('mocked AI success: mode ai, facts verbatim once, facts never sent to the model', async () => {
    const { repository, productId } = await seededRepository();
    const calls: Array<{ url: string; body: Record<string, unknown> }> = [];
    const fetchMock = (async (url: string | URL | Request, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>;
      calls.push({ url: String(url), body });
      return responseWith(
        JSON.stringify({
          paraphrase:
            '{{PRODUCT_NAME}} — قیمت {{PRICE}} تومان — موجودی {{STOCK}} عدد — کد کالا {{SKU}} — انتخابی آرام برای روزهای تابستان.',
        }),
      );
    }) as typeof fetch;
    const result = await createAiDraft(repository, { productId }, 'admin', FLAG_ON_ENV, {
      now: NOW,
      fetch: fetchMock,
    });
    assert.equal(result.ok, true);
    if (!result.ok) return;
    assert.equal(result.draft.mode, 'ai');
    assert.equal(result.draft.model, 'llama3.2-b5b-test');
    assert.equal(calls.length, 1);
    const userMessage = (
      (calls[0]?.body.messages as Array<{ role: string; content: string }>) ?? []
    ).find((message) => message.role === 'user')?.content;
    assert.ok(userMessage);
    assert.match(userMessage, /<untrusted_prose>/);
    assert.match(userMessage, /\{\{PRODUCT_NAME\}\}/);
    assert.match(userMessage, /\{\{PRICE\}\}/);
    assert.match(userMessage, /\{\{STOCK\}\}/);
    assert.match(userMessage, /\{\{SKU\}\}/);
    assert.equal(userMessage.includes('کتانی رانینگ مدل ایرفلکس'), false);
    assert.equal(userMessage.includes('۲٬۴۵۰٬۰۰۰'), false);
    assert.equal(userMessage.includes('SKU-1042'), false);
    assert.equal(result.draft.text.includes('انتخابی آرام برای روزهای تابستان.'), true);
    assertFactsOnce(result.draft.text, result.draft.facts);
    assert.equal(result.draft.text.includes('{{'), false);
  });

  it('mocked digit injection: falls back with real facts and no fake digit', async () => {
    const { repository, productId } = await seededRepository();
    const result = await createAiDraft(repository, { productId }, 'admin', FLAG_ON_ENV, {
      now: NOW,
      fetch: (async () =>
        responseWith(
          JSON.stringify({
            paraphrase:
              '{{PRODUCT_NAME}} — قیمت 100 تومان — موجودی {{STOCK}} عدد — کد کالا {{SKU}} — گزینه‌ای سبک برای روزهای طولانی.',
          }),
        )) as typeof fetch,
    });
    assert.equal(result.ok, true);
    if (!result.ok) return;
    assert.equal(result.draft.mode, 'fallback');
    assert.equal(result.draft.model, 'llama3.2-b5b-test');
    assert.equal(result.draft.text.includes('100'), false);
    assert.equal(result.draft.text.includes('۲٬۴۵۰٬۰۰۰'), true);
    assertFactsOnce(result.draft.text, result.draft.facts);
  });

  for (const [label, fetchImpl] of [
    [
      'invalid JSON',
      (async () => responseWith('not-json')) as typeof fetch,
    ],
    [
      'network error',
      (async () => {
        throw new Error('network down');
      }) as typeof fetch,
    ],
    [
      'timeout',
      (async () => {
        const error = new Error('aborted');
        error.name = 'TimeoutError';
        throw error;
      }) as typeof fetch,
    ],
    [
      'non-2xx',
      (async () => responseWith('{}', 503)) as typeof fetch,
    ],
  ] as const) {
    it(`mocked ${label}: fallback draft with deterministic facts and honest model`, async () => {
      const { repository, productId } = await seededRepository();
      const result = await createAiDraft(
        repository,
        { productId },
        'admin',
        { AI_LIVE_ENABLED: 'true' },
        { now: NOW, fetch: fetchImpl },
      );
      assert.equal(result.ok, true);
      if (!result.ok) return;
      assert.equal(result.draft.mode, 'fallback');
      assert.equal(result.draft.model, 'llama3.2');
      assert.equal(result.draft.text.includes('کتانی رانینگ مدل ایرفلکس'), true);
      assertFactsOnce(result.draft.text, result.draft.facts);
    });
  }

  it('missing product => typed NOT_FOUND and no draft row', async () => {
    const repository = createMemoryRepository();
    const result = await createAiDraft(
      repository,
      { productId: '00000000-0000-4000-8000-000000000000' },
      'admin',
      FLAG_OFF_ENV,
    );
    assert.equal(result.ok, false);
    if (result.ok) return;
    assert.equal(result.code, 'NOT_FOUND');
    const list = await listAiDraftsByProduct(repository, '00000000-0000-4000-8000-000000000000');
    assert.equal(list.ok, true);
    if (list.ok) assert.equal(list.drafts.length, 0);
  });

  it('missing SKU/stock => typed error and no draft row', async () => {
    const repository = createMemoryRepository();
    const created = await repository.createProductGraph(BASE_GRAPH({ variants: [] }));
    const result = await createAiDraft(repository, { productId: created.productId }, 'admin', FLAG_OFF_ENV);
    assert.equal(result.ok, false);
    if (result.ok) return;
    assert.equal(result.code, 'VALIDATION_ERROR');
    assert.match(result.message, /کد کالا|موجودی/);
    const list = await listAiDraftsByProduct(repository, created.productId);
    assert.equal(list.ok, true);
    if (list.ok) assert.equal(list.drafts.length, 0);

    const { repository: repo2, productId } = await seededRepository();
    const noStock = new Proxy(repo2, {
      get(target, prop, receiver) {
        if (prop === 'listProductStockTotals') return async () => ({});
        return Reflect.get(target, prop, receiver);
      },
    });
    const stockResult = await createAiDraft(noStock, { productId }, 'admin', FLAG_OFF_ENV);
    assert.equal(stockResult.ok, false);
    if (stockResult.ok) return;
    assert.equal(stockResult.code, 'VALIDATION_ERROR');
    assert.match(stockResult.message, /موجودی/);
  });

  it('empty actor is refused without writing a draft', async () => {
    const { repository, productId } = await seededRepository();
    const result = await createAiDraft(repository, { productId }, '   ', FLAG_OFF_ENV);
    assert.equal(result.ok, false);
    if (result.ok) return;
    assert.equal(result.code, 'VALIDATION_ERROR');
  });

  it('facts snapshot never changes after the product is edited', async () => {
    const { repository, productId } = await seededRepository();
    const created = await createAiDraft(repository, { productId }, 'admin', FLAG_OFF_ENV, {
      now: NOW,
    });
    assert.equal(created.ok, true);
    if (!created.ok) return;
    const originalFacts = { ...created.draft.facts };
    const originalText = created.draft.text;

    const updated = await repository.updateProductDetails(productId, {
      categoryId: 'cat-1',
      title: 'نام تازهٔ محصول',
      slug: 'running-shoes',
      basePrice: 9_999_000,
      discountPrice: null,
      descriptionRaw: 'توضیح تازه',
      descriptionHtml: '<p>توضیح تازه</p>',
      metaDescription: null,
      fabricType: 'پارچه',
      season: 'چهارفصل',
      careInstructions: null,
      status: 'PUBLISHED',
    });
    assert.equal(updated.ok, true);
    const approved = await approveAiDraft(repository, created.draft.id, 'admin', LATER);
    assert.equal(approved.ok, true);
    if (!approved.ok) return;
    assert.deepEqual(approved.draft.facts, originalFacts);
    assert.equal(approved.draft.text, originalText);
    // The outbox row must carry the draft's snapshot facts, not the edited product row.
    const posts = await repository.listSocialPosts(productId);
    assert.equal(posts.length, 1);
    assert.equal(posts[0]?.content, originalText);
    assert.deepEqual((posts[0]?.payload as { facts?: unknown }).facts, originalFacts);
  });
});

describe('approveAiDraft / rejectAiDraft — terminal, idempotent, outbox enqueue', () => {
  async function createOne(): Promise<{
    repository: CommerceRepository;
    productId: string;
    draftId: string;
  }> {
    const { repository, productId } = await seededRepository();
    const created = await createAiDraft(repository, { productId }, 'creator', FLAG_OFF_ENV, {
      now: NOW,
    });
    assert.equal(created.ok, true);
    if (!created.ok) throw new Error('draft not created');
    return { repository, productId, draftId: created.draft.id };
  }

  it('approve DRAFT -> APPROVED with audit fields; retry is idempotent', async () => {
    const { repository, draftId } = await createOne();
    const first = await approveAiDraft(repository, draftId, 'admin-a', LATER);
    assert.equal(first.ok, true);
    if (!first.ok) return;
    assert.equal(first.applied, true);
    assert.equal(first.already, false);
    assert.equal(first.draft.status, 'APPROVED');
    assert.equal(first.draft.approvedBy, 'admin-a');
    assert.equal(first.draft.approvedAt, LATER.toISOString());
    assert.equal(first.draft.createdBy, 'creator');
    assert.equal(first.draft.rejectedBy, null);

    const retry = await approveAiDraft(
      repository,
      draftId,
      'admin-b',
      new Date(LATER.getTime() + 60_000),
    );
    assert.equal(retry.ok, true);
    if (!retry.ok) return;
    assert.equal(retry.applied, false);
    assert.equal(retry.already, true);
    assert.equal(retry.draft.approvedBy, 'admin-a');
    assert.equal(retry.draft.approvedAt, LATER.toISOString());

    const opposite = await rejectAiDraft(repository, draftId, 'admin-b', 'دلیل');
    assert.equal(opposite.ok, false);
    if (opposite.ok) return;
    assert.equal(opposite.code, 'ILLEGAL_STATE');
  });

  it('reject requires a trimmed 1..500 reason; retry preserves the first decision', async () => {
    const { repository, draftId } = await createOne();
    const empty = await rejectAiDraft(repository, draftId, 'admin-a', '   ');
    assert.equal(empty.ok, false);
    if (!empty.ok) assert.equal(empty.code, 'VALIDATION_ERROR');
    const tooLong = await rejectAiDraft(repository, draftId, 'admin-a', 'x'.repeat(501));
    assert.equal(tooLong.ok, false);
    if (!tooLong.ok) assert.equal(tooLong.code, 'VALIDATION_ERROR');
    const stillDraft = await getAiDraftById(repository, draftId);
    assert.equal(stillDraft.ok, true);
    if (stillDraft.ok) assert.equal(stillDraft.draft.status, 'DRAFT');

    const rejected = await rejectAiDraft(repository, draftId, 'admin-a', '  نیاز به بازبینی  ', LATER);
    assert.equal(rejected.ok, true);
    if (!rejected.ok) return;
    assert.equal(rejected.applied, true);
    assert.equal(rejected.draft.status, 'REJECTED');
    assert.equal(rejected.draft.rejectedBy, 'admin-a');
    assert.equal(rejected.draft.rejectedAt, LATER.toISOString());
    assert.equal(rejected.draft.rejectionReason, 'نیاز به بازبینی');

    const retry = await rejectAiDraft(
      repository,
      draftId,
      'admin-b',
      'دلیل دوم',
      new Date(LATER.getTime() + 60_000),
    );
    assert.equal(retry.ok, true);
    if (!retry.ok) return;
    assert.equal(retry.already, true);
    assert.equal(retry.applied, false);
    assert.equal(retry.draft.rejectedBy, 'admin-a');
    assert.equal(retry.draft.rejectedAt, LATER.toISOString());
    assert.equal(retry.draft.rejectionReason, 'نیاز به بازبینی');

    const approveAfterReject = await approveAiDraft(repository, draftId, 'admin-b', LATER);
    assert.equal(approveAfterReject.ok, false);
    if (approveAfterReject.ok) return;
    assert.equal(approveAfterReject.code, 'ILLEGAL_STATE');
  });

  it('approve enqueues exactly one queued TELEGRAM outbox row; retry keeps one row', async () => {
    const { repository, productId } = await seededRepository();
    const called: string[] = [];
    const tracked = new Proxy(repository, {
      get(target, prop, receiver) {
        const value = Reflect.get(target, prop, receiver);
        if (typeof value !== 'function') return value;
        return (...args: unknown[]) => {
          called.push(String(prop));
          return (value as (...a: unknown[]) => unknown).apply(target, args);
        };
      },
    });
    const created = await createAiDraft(tracked, { productId }, 'admin', FLAG_OFF_ENV, { now: NOW });
    assert.equal(created.ok, true);
    if (!created.ok) return;
    const approved = await approveAiDraft(tracked, created.draft.id, 'admin', LATER);
    assert.equal(approved.ok, true);
    if (!approved.ok) return;
    assert.equal(approved.draft.status, 'APPROVED');

    const posts = await repository.listSocialPosts(productId);
    assert.equal(posts.length, 1);
    const row = posts[0];
    assert.ok(row);
    assert.equal(row.channel, 'TELEGRAM');
    assert.equal(row.status, 'QUEUED');
    assert.equal(row.content, created.draft.text);
    assert.equal(row.sentAt, null);
    assert.equal(row.payload.source, 'ai_draft');
    assert.equal(row.payload.channel, 'TELEGRAM');
    assert.equal(row.payload.aiDraftId, created.draft.id);
    assert.equal(row.payload.idempotencyKey, `ai-draft:${created.draft.id}:TELEGRAM`);
    assert.equal(row.payload.mode, 'deterministic');
    assert.equal(row.payload.model, '');
    assert.deepEqual(row.payload.facts, created.draft.facts);

    const retry = await approveAiDraft(
      tracked,
      created.draft.id,
      'admin-b',
      new Date(LATER.getTime() + 60_000),
    );
    assert.equal(retry.ok, true);
    if (!retry.ok) return;
    assert.equal(retry.already, true);
    const after = await repository.listSocialPosts(productId);
    assert.equal(after.length, 1);
    assert.equal(after[0]?.id, row.id);
    assert.equal(after[0]?.content, row.content);
    assert.deepEqual(after[0]?.payload, row.payload);
    assert.deepEqual(await repository.listSocialPublishJobs(productId, 100), []);
    const forbidden = called.filter((name) =>
      /queueSocialPosts|createSocialPublishJob|Notification|dispatch|send|schedule/i.test(name),
    );
    assert.deepEqual(forbidden, []);
  });

  it('reject enqueues no outbox row', async () => {
    const { repository, productId, draftId } = await createOne();
    const rejected = await rejectAiDraft(repository, draftId, 'admin', 'رد', LATER);
    assert.equal(rejected.ok, true);
    assert.deepEqual(await repository.listSocialPosts(productId), []);
    assert.deepEqual(await repository.listSocialPublishJobs(productId, 100), []);
  });
});
