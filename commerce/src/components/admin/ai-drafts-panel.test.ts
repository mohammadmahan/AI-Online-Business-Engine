import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, it } from 'node:test';

import { AiDraftProductPicker } from '@/components/admin/ai-draft-product-picker';
import { AiDraftsPanel } from '@/components/admin/ai-drafts-panel';
import type { AiDraftView } from '@/lib/ai-draft';

const BASE = {
  productId: '11111111-1111-4111-8111-111111111111',
  createdBy: 'owner',
  createdAt: '2026-12-31T10:00:00.000Z',
  updatedAt: '2026-12-31T10:00:00.000Z',
};

function draft(overrides: Partial<AiDraftView>): AiDraftView {
  return {
    ...BASE,
    id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    productTitle: 'کتانی رانینگ مدل ایرفلکس',
    text: 'کتانی رانینگ مدل ایرفلکس — قیمت ۲٬۴۵۰٬۰۰۰ تومان — موجودی ۷ عدد — کد کالا SKU-1042',
    mode: 'deterministic',
    facts: {
      productName: 'کتانی رانینگ مدل ایرفلکس',
      priceText: '۲٬۴۵۰٬۰۰۰',
      stockText: '۷',
      sku: 'SKU-1042',
    },
    model: '',
    status: 'DRAFT',
    approvedBy: null,
    approvedAt: null,
    rejectedBy: null,
    rejectedAt: null,
    rejectionReason: null,
    ...overrides,
  };
}

const DETERMINISTIC = draft({});
const AI = draft({
  id: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
  productTitle: 'مانتو کتان جیب‌دار',
  text: 'مانتو کتان جیب‌دار — قیمت ۱٬۸۹۰٬۰۰۰ تومان — موجودی ۱۲ عدد — کد کالا SKU-2087',
  mode: 'ai',
  model: 'llama3.2-b5b-test',
  status: 'APPROVED',
  approvedBy: 'approver-a',
  approvedAt: '2026-12-31T10:05:00.000Z',
  facts: {
    productName: 'مانتو کتان جیب‌دار',
    priceText: '۱٬۸۹۰٬۰۰۰',
    stockText: '۱۲',
    sku: 'SKU-2087',
  },
});

const FALLBACK = draft({
  id: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
  productTitle: 'شال پشمی نرم',
  text: 'شال پشمی نرم — قیمت ۹۸۰٬۰۰۰ تومان — موجودی ۵ عدد — کد کالا SKU-3150',
  mode: 'fallback',
  model: 'llama3.2-b5b-test',
  status: 'REJECTED',
  rejectedBy: 'reviewer-b',
  rejectedAt: '2026-12-31T10:06:00.000Z',
  rejectionReason: 'نیاز به بازبینی دوباره',
  facts: {
    productName: 'شال پشمی نرم',
    priceText: '۹۸۰٬۰۰۰',
    stockText: '۵',
    sku: 'SKU-3150',
  },
});

function renderPanel(initialDrafts: AiDraftView[] = [DETERMINISTIC, AI, FALLBACK]): string {
  return renderToStaticMarkup(
    createElement(AiDraftsPanel, {
      productId: BASE.productId,
      productTitle: 'کتانی رانینگ مدل ایرفلکس',
      initialDrafts,
    }),
  );
}

describe('AiDraftsPanel — honest badges, snapshot facts, inert controls', () => {
  it('shows honest mode badges for all three modes and model only when recorded', () => {
    const html = renderPanel();
    assert.match(html, /data-mode-badge="deterministic"[\s\S]*?Deterministic/);
    assert.match(html, /data-mode-badge="ai"[\s\S]*?Ai/);
    assert.match(html, /data-mode-badge="fallback"[\s\S]*?Fallback/);
    // Model is rendered for ai/fallback, not for deterministic.
    assert.equal((html.match(/data-ai-draft-model/g) ?? []).length, 2);
    assert.equal(html.includes('llama3.2-b5b-test'), true);
  });

  it('shows the stored snapshot facts and explicit status codes', () => {
    const html = renderPanel();
    for (const value of ['کتانی رانینگ مدل ایرفلکس', '۲٬۴۵۰٬۰۰۰', 'SKU-1042', 'SKU-2087', 'SKU-3150']) {
      assert.equal(html.includes(value), true, `missing ${value}`);
    }
    assert.match(html, /data-ai-draft-fact="productName"/);
    assert.match(html, /data-ai-draft-fact="priceText"/);
    assert.match(html, /data-ai-draft-fact="stockText"/);
    assert.match(html, /data-ai-draft-fact="sku"/);
    assert.match(html, /data-status-badge="DRAFT"[\s\S]*?DRAFT/);
    assert.match(html, /data-status-badge="APPROVED"[\s\S]*?APPROVED/);
    assert.match(html, /data-status-badge="REJECTED"[\s\S]*?REJECTED/);
  });

  it('offers approve/reject controls only for DRAFT and shows terminal audit fields', () => {
    const html = renderPanel();
    assert.equal((html.match(new RegExp(`data-ai-draft-approve="${DETERMINISTIC.id}"`, 'g')) ?? []).length, 1);
    assert.equal(html.includes(`data-ai-draft-approve="${AI.id}"`), false);
    assert.equal(html.includes(`data-ai-draft-approve="${FALLBACK.id}"`), false);
    assert.equal(html.includes(`data-ai-draft-reject-form="${DETERMINISTIC.id}"`), true);
    assert.equal(html.includes(`data-ai-draft-reject-form="${AI.id}"`), false);
    assert.match(html, /data-ai-draft-approved-audit[\s\S]*?approver-a/);
    assert.match(html, /data-ai-draft-rejected-audit[\s\S]*?reviewer-b/);
    assert.match(html, /نیاز به بازبینی دوباره/);
  });

  it('uses native keyboard-operable controls with labels and descriptions', () => {
    const html = renderPanel([DETERMINISTIC]);
    assert.match(html, /<button[^>]*type="button"[^>]*data-ai-draft-approve=/);
    assert.match(html, /<form[^>]*data-ai-draft-reject-form=/);
    assert.match(html, /<button[^>]*type="submit"[^>]*data-ai-draft-reject=/);
    assert.match(html, /aria-describedby="ai-draft-aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa-heading"/);
    assert.match(html, /<label[^>]*for="ai-draft-aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa-reason"/);
    assert.match(html, /<input[^>]*id="ai-draft-aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa-reason"/);
    assert.match(html, /min-w-0/);
    assert.match(html, /break-words/);
  });

  it('has no publish, schedule, send or channel control wording', () => {
    const html = renderPanel();
    assert.equal(/زمان‌بندی|ارسال|انتشار|کانال/.test(html), false);
  });

  it('has an explicit empty state when the product has no drafts', () => {
    const html = renderPanel([]);
    assert.match(html, /data-ai-drafts-empty/);
    assert.match(html, /هنوز پیش‌نویسی برای این محصول نیست/);
  });
});

describe('AiDraftProductPicker — GET selector only', () => {
  it('renders an accessible labelled select and submit button', () => {
    const html = renderToStaticMarkup(
      createElement(AiDraftProductPicker, {
        products: [{ id: BASE.productId, title: 'کتانی رانینگ مدل ایرفلکس', slug: 'running' }],
        selectedProductId: null,
      }),
    );
    assert.match(html, /<form[^>]*action="\/admin\/ai-drafts"[^>]*method="get"/);
    assert.match(html, /<label[^>]*for="ai-draft-product-select"/);
    assert.match(html, /<select[^>]*id="ai-draft-product-select"/);
    assert.match(html, /کتانی رانینگ مدل ایرفلکس/);
    assert.match(html, /<button[^>]*type="submit"/);
    assert.match(html, /cp-target/);
  });
});
