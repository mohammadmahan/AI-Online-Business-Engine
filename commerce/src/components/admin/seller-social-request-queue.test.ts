import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, it } from 'node:test';

import {
  SELLER_REQUEST_APPROVE_LABEL,
  SELLER_REQUEST_REJECT_LABEL,
  SellerSocialRequestQueue,
  sellerRequestApproveMessage,
  sellerRequestRejectMessage,
} from '@/components/admin/seller-social-request-queue';
import type { AdminSellerSocialRequestRow } from '@/lib/admin-seller-requests';
import { formatDateTimeFa } from '@/lib/format';
import { PRODUCT_STATUS_LABELS } from '@/lib/product-status';

/**
 * D-205 Phase 4 (Step 4) — the admin pending seller-request queue markup.
 *
 * The owner sees the seller/shop, product title and slug, channel (Telegram
 * only), submission time, product status, an optional safe preview and whether
 * a Telegram draft already exists. The only controls are approve, reject and
 * the rejection-reason textarea; nothing on this card edits, stages, schedules,
 * dispatches or publishes anything.
 */

const AT = new Date('2026-12-23T10:00:00.000Z');
const REQUEST_ID = '11111111-1111-4111-8111-111111111111';
const PRODUCT_ID = '22222222-2222-4222-8222-222222222222';
const DRAFT_ID = '44444444-4444-4444-8444-444444444444';

function row(overrides: Partial<AdminSellerSocialRequestRow> = {}): AdminSellerSocialRequestRow {
  return {
    id: REQUEST_ID,
    productId: PRODUCT_ID,
    productTitle: 'مانتو کتان',
    productSlug: 'manto-katan',
    productStatus: 'PUBLISHED',
    productImageUrl: '/media/p.jpg',
    channel: 'TELEGRAM',
    createdAt: AT,
    sellerShopName: 'فروشگاه الف',
    sellerPhone: '09120000001',
    existingDraftId: null,
    ...overrides,
  };
}

function markup(items: AdminSellerSocialRequestRow[]): string {
  return renderToStaticMarkup(createElement(SellerSocialRequestQueue, { items }));
}

describe('SellerSocialRequestQueue — pending seller requests', () => {
  it('shows seller/shop, product title and slug, channel تلگرام, time and product status', () => {
    const html = markup([row()]);
    assert.equal(html.includes('فروشگاه الف'), true);
    assert.equal(html.includes('09120000001'), true);
    assert.equal(html.includes('مانتو کتان'), true);
    assert.equal(html.includes('manto-katan'), true);
    assert.match(html, /data-seller-request-channel="TELEGRAM"/);
    assert.equal(html.includes('تلگرام'), true);
    assert.equal(html.includes(formatDateTimeFa(AT)), true);
    assert.equal(html.includes(PRODUCT_STATUS_LABELS.PUBLISHED), true);
    assert.match(html, /data-seller-request-id="11111111-1111-4111-8111-111111111111"/);
    assert.match(html, /src="\/media\/p\.jpg"/);
    assert.match(html, /alt="تصویر مانتو کتان"/);
    assert.equal(html.includes('اینستاگرام'), false);
  });

  it('indicates an existing Telegram draft (reused) vs a missing one (created)', () => {
    const existing = markup([row({ existingDraftId: DRAFT_ID })]);
    assert.equal(existing.includes('از قبل وجود دارد'), true);
    assert.match(existing, /data-seller-request-draft-info="existing"/);
    assert.match(existing, new RegExp(`data-seller-request-existing-draft="${DRAFT_ID}"`));

    const missing = markup([row({ existingDraftId: null })]);
    assert.equal(missing.includes('هنوز وجود ندارد'), true);
    assert.match(missing, /data-seller-request-draft-info="missing"/);
    assert.match(missing, /data-seller-request-existing-draft="none"/);
  });

  it('shows a no-image placeholder when no preview exists', () => {
    const html = markup([row({ productImageUrl: null })]);
    assert.equal(html.includes('بی‌تصویر'), true);
    assert.equal(html.includes('<img'), false);
  });

  it('offers only approve, reject and the rejection-reason field, all usable full width', () => {
    const html = markup([row()]);
    const buttonLabels = [...html.matchAll(/<button\b[^>]*>([\s\S]*?)<\/button>/g)].map((match) =>
      match[1]!.replace(/<[^>]+>/g, '').trim(),
    );
    assert.deepEqual(buttonLabels, [SELLER_REQUEST_APPROVE_LABEL, SELLER_REQUEST_REJECT_LABEL]);
    assert.match(html, /data-seller-request-approve="11111111-1111-4111-8111-111111111111"/);
    assert.match(html, /data-seller-request-reject="11111111-1111-4111-8111-111111111111"/);
    assert.match(html, /<textarea\b/);
    assert.match(html, /seller-social-request-reason-11111111-1111-4111-8111-111111111111/);
    assert.equal(html.includes('دلیل رد (برای رد کردن الزامی است)'), true);
    assert.equal(html.includes('min-h-12'), true);
    assert.equal(html.includes('seller-target'), true);
    assert.equal(html.includes('w-full'), true);
    assert.equal(/<button\b[^>]*\sdisabled=""/.test(html), false);
    assert.equal(html.includes('<select'), false);
    for (const forbidden of ['زمان‌بندی', 'انتشار فوری', 'ارسال به تلگرام', 'حذف پیش‌نویس']) {
      assert.equal(html.includes(forbidden), false, forbidden);
    }
  });

  it('shows the empty state when no request is pending', () => {
    const html = markup([]);
    assert.equal(html.includes('درخواستی در صف نیست'), true);
    assert.equal(html.includes('<button'), false);
    assert.match(html, /data-seller-requests-empty/);
  });
});

describe('admin decision outcome wording', () => {
  it('names the approval hand-off honestly (no scheduling/publishing)', () => {
    assert.match(
      sellerRequestApproveMessage({ already: false, draftCreated: true }),
      /پیش‌نویس تلگرام ساخته شد/,
    );
    assert.match(
      sellerRequestApproveMessage({ already: false, draftCreated: false }),
      /پیش‌نویس تلگرام موجود استفاده شد/,
    );
    assert.match(sellerRequestApproveMessage({ already: true, draftCreated: false }), /قبلاً تأیید/);
    for (const created of [true, false]) {
      const message = sellerRequestApproveMessage({ already: false, draftCreated: created });
      assert.match(message, /زمان‌بندی یا منتشر نشده/);
    }
  });

  it('names the rejection outcome honestly (draft untouched, no new job)', () => {
    assert.match(sellerRequestRejectMessage({ already: false }), /دست‌نخورده ماند/);
    assert.match(sellerRequestRejectMessage({ already: false }), /انتشار تازه‌ای ساخته نشد/);
    assert.match(sellerRequestRejectMessage({ already: true }), /قبلاً رد شده/);
  });
});
