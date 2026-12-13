/**
 * D-195 — the Commerce half of the local mock publishing handoff.
 *
 * Checked here:
 *  - the stage request carries the EXACT text the D-194 formatter produced;
 *  - media identity comes from the stored content hash and a contained stat;
 *  - a refusal document is read as a refusal, not as success;
 *  - the bridge refuses when unauthorized and never invents output.
 */

import assert from 'node:assert/strict';
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { after, describe, it } from 'node:test';

import type { CopyPreviewSuccess } from '@/components/admin/copy-preview-model';
import { buildSocialPosts } from '@/lib/social-copy';
import {
  parseSocialPublishOutput,
  runSocialPublish,
  type SocialRequest,
} from '@/server/social-publish';
import {
  PURCHASE_BUTTON_LABEL,
  absolutePublicUrl,
  buildStageRequest,
  currentInputs,
  enhancedTelegramText,
  formatToman,
  mediaByteLength,
  mediaHashFromStoragePath,
} from '@/server/social-publish-snapshot';

const HASH = '7413eef2d153c6cb6cd10a1def7adadb49a91c1abc70e3aa79c672f7bc16bdce';
const STORAGE_PATH = `products/sha256/74/${HASH}.jpg`;

const PREVIEW: CopyPreviewSuccess = {
  ok: true,
  mode: 'dry-run',
  persisted: false,
  brief: {
    productId: '02c012ec-117c-4ac0-9b5c-0cb9fd89344a',
    title: 'شومیز ابریشمی یقه گرد',
    fabricType: 'ابریشم',
    season: 'چهارفصل',
    notes: '',
    tone: 'promo',
  },
  verification: {
    provider: 'mock',
    model: 'mock-1',
    routingPolicy: 'mock-only',
    network: 'sealed',
    database: 'not-connected',
    writes: 'none',
  },
  channels: {
    instagram_caption: {
      taskType: 'generate_caption',
      schemaId: 'caption_proposal.v1',
      templateId: 'caption@v1',
      schemaValid: true,
      provider: 'mock',
      model: 'mock-1',
      draft: { caption_fa: 'کپشن آزمایشی', hashtags: ['#پاییز', '#پوشاک'], alt_text: '' },
    },
    telegram_announcement: {
      taskType: 'generate_announcement',
      schemaId: 'telegram_announcement.v1',
      templateId: 'telegram@v1',
      schemaValid: true,
      provider: 'mock',
      model: 'mock-1',
      draft: { announcement_fa: 'اطلاعیهٔ آزمایشی', cta_fa: '', hashtags: ['#پاییز'] },
      renderedText: 'اطلاعیهٔ آزمایشی\n\n#پاییز',
    },
    seo_copy: {
      taskType: 'generate_seo_copy',
      schemaId: 'seo_copy.v1',
      templateId: 'seo@v1',
      schemaValid: true,
      provider: 'mock',
      model: 'mock-1',
      draft: {
        meta_description_fa: 'شومیز ابریشمی یقه گرد برای چهارفصل؛ مشخصات کامل را ببینید.',
        seo_keywords: ['شومیز', 'ابریشم'],
      },
    },
  },
};

const MEDIA = [
  {
    id: '1b7d9c1e-3d6a-4f6e-9f0a-2c3d4e5f6a7b',
    storagePath: STORAGE_PATH,
    publicUrl: `/media/${STORAGE_PATH}`,
    mediaHash: HASH,
    byteLength: 155496,
  },
];

const PRODUCT = {
  id: '02c012ec-117c-4ac0-9b5c-0cb9fd89344a',
  title: 'شومیز ابریشمی یقه گرد',
  descriptionRaw: 'شومیز ابریشمی یقه گرد مناسب چهارفصل',
  metaDescription: '«شومیز ابریشمی یقه گرد» برای چهارفصل؛ مشخصات کامل و جزئیات این محصول را در صفحهٔ محصول ببینید.',
};

const SLOT = '2030-01-01T09:00:00Z';

describe('D-195 stage request — exact approved text', () => {
  it('uses the D-194 formatter output verbatim for both channels', () => {
    const result = buildStageRequest({
      actor: 'admin',
      product: PRODUCT,
      preview: PREVIEW,
      media: MEDIA,
      chatId: '@shop_demo',
      slot: SLOT,
      aspectRatio: '4:5',
    });
    assert.equal(result.ok, true);
    if (!result.ok) {
      return;
    }
    const posts = buildSocialPosts({
      instagram_caption: PREVIEW.channels.instagram_caption,
      telegram_announcement: PREVIEW.channels.telegram_announcement,
    });
    const channels = result.request.channels as Record<string, Record<string, unknown>>;
    assert.equal(channels.instagram?.caption, posts[0]?.content);
    assert.equal(channels.telegram?.text, posts[1]?.content);
    assert.equal(channels.instagram?.caption, 'کپشن آزمایشی\n\n#پاییز #پوشاک');
    assert.equal(channels.telegram?.text, 'اطلاعیهٔ آزمایشی\n\n#پاییز');
    assert.equal(channels.telegram?.chat_id, '@shop_demo');
    assert.equal(channels.instagram?.scheduled_slot, SLOT);
  });

  it('carries the media content hash and byte length, not a URL hash', () => {
    const result = buildStageRequest({
      actor: 'admin',
      product: PRODUCT,
      preview: PREVIEW,
      media: MEDIA,
      chatId: '@shop_demo',
      slot: SLOT,
      aspectRatio: '4:5',
    });
    assert.equal(result.ok, true);
    if (!result.ok) {
      return;
    }
    const media = result.request.media as Array<Record<string, unknown>>;
    assert.equal(media[0]?.media_hash, HASH);
    assert.equal(media[0]?.file_size_bytes, 155496);
    assert.equal(media[0]?.media_ref, `/media/${STORAGE_PATH}`);
  });

  it('refuses without media or without a channel id', () => {
    const noMedia = buildStageRequest({
      actor: 'admin',
      product: PRODUCT,
      preview: PREVIEW,
      media: [],
      chatId: '@shop_demo',
      slot: SLOT,
      aspectRatio: '4:5',
    });
    assert.equal(noMedia.ok, false);

    const noChat = buildStageRequest({
      actor: 'admin',
      product: PRODUCT,
      preview: PREVIEW,
      media: MEDIA,
      chatId: '  ',
      slot: SLOT,
      aspectRatio: '4:5',
    });
    assert.equal(noChat.ok, false);
  });

  it('commits to the product fields the preview was built from', () => {
    const before = currentInputs(PRODUCT, MEDIA);
    const after = currentInputs({ ...PRODUCT, descriptionRaw: 'متن دیگر' }, MEDIA);
    assert.notDeepEqual(before, after);
  });
});

describe('D-195 media identity', () => {
  it('reads the content hash from the stored object key only', () => {
    assert.equal(mediaHashFromStoragePath(STORAGE_PATH), HASH);
    assert.equal(mediaHashFromStoragePath('products/sha256/74/notahash.jpg'), null);
    assert.equal(mediaHashFromStoragePath(`/etc/${HASH}.jpg`), null);
  });

  it('stats the object inside the media directory and refuses the rest', async () => {
    const directory = await mkdtemp(path.join(tmpdir(), 'd195-media-'));
    try {
      await mkdir(path.join(directory, 'products/sha256/74'), { recursive: true });
      await writeFile(path.join(directory, STORAGE_PATH), Buffer.alloc(2048));
      assert.equal(mediaByteLength(STORAGE_PATH, directory), 2048);
      assert.equal(mediaByteLength(`products/sha256/74/${'0'.repeat(64)}.jpg`, directory), null);
      assert.equal(mediaByteLength('../outside.jpg', directory), null);
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  });
});

describe('D-195 bridge — refusals are real refusals', () => {
  it('reads a refusal document without pretending success', () => {
    const result = parseSocialPublishOutput(
      JSON.stringify({ ok: false, code: 'SNAPSHOT_DRIFT', message: 'drift' }),
    );
    assert.equal(result.ok, false);
    if (!result.ok) {
      assert.equal(result.code, 'SNAPSHOT_DRIFT');
      assert.match(result.message, /تغییر کرده/);
    }
  });

  it('rejects a document that is not JSON or has no status', () => {
    assert.equal(parseSocialPublishOutput('nope').ok, false);
    assert.equal(parseSocialPublishOutput('{"hello":1}').ok, false);
  });

  it('refuses when unauthorized without running the tool', async () => {
    let called = false;
    const result = await runSocialPublish({ action: 'status' }, {
      authorized: false,
      runner: async () => {
        called = true;
        return { code: 0, stdout: '{}', stderr: '', timedOut: false, overflowed: false };
      },
    });
    assert.equal(result.ok, false);
    assert.equal(called, false);
  });

  it('passes a stage request through the runner and returns its document', async () => {
    const seen: SocialRequest[] = [];
    const result = await runSocialPublish({ action: 'stage', actor: 'admin' }, {
      authorized: true,
      runner: async (request) => {
        seen.push(request);
        return {
          code: 0,
          stdout: JSON.stringify({ ok: true, bundle_id: 'social-bundle|abc', bundle_key: 'a'.repeat(32) }),
          stderr: '',
          timedOut: false,
          overflowed: false,
        };
      },
    });
    assert.equal(result.ok, true);
    assert.equal(seen[0]?.action, 'stage');
  });
});

describe('D-196 Telegram format and buy button', () => {
  const ENHANCED = {
    ...PRODUCT,
    priceToman: 1_250_000,
    purchaseUrl: 'https://shop.example.com/products/silk-shirt',
    features: ['جنس: ابریشم', 'فصل: چهارفصل'],
  };

  it('groups Tomans and accepts only public absolute URLs', () => {
    assert.equal(formatToman(1_250_000), '1,250,000');
    assert.equal(formatToman(0), '');
    assert.equal(formatToman(null), '');
    assert.equal(absolutePublicUrl('https://shop.example.com/products/x'),
      'https://shop.example.com/products/x');
    assert.equal(absolutePublicUrl('http://127.0.0.1:3001/products/x'), null);
    assert.equal(absolutePublicUrl('/products/x'), null);
    assert.equal(absolutePublicUrl('ftp://shop.example.com/x'), null);
  });

  it('lays out title, price, highlights and hashtags', () => {
    const text = enhancedTelegramText({
      title: 'شومیز ابریشمی یقه گرد',
      baseText: 'اطلاعیهٔ آزمایشی\n\n#پاییز',
      priceToman: 1_250_000,
      features: ['جنس: ابریشم', 'فصل: چهارفصل'],
    });
    assert.equal(text, [
      '✨ شومیز ابریشمی یقه گرد',
      'اطلاعیهٔ آزمایشی\n\n#پاییز',
      '💰 قیمت: 1,250,000 تومان',
      '• جنس: ابریشم\n• فصل: چهارفصل',
    ].join('\n\n'));
  });

  it('stages the enhanced caption with a URL-only inline keyboard', () => {
    const result = buildStageRequest({
      actor: 'admin',
      product: ENHANCED,
      preview: PREVIEW,
      media: MEDIA,
      chatId: '@shop_demo',
      slot: SLOT,
      aspectRatio: '4:5',
    });
    assert.equal(result.ok, true);
    if (!result.ok) {
      return;
    }
    const telegram = (result.request.channels as Record<string, Record<string, unknown>>).telegram;
    assert.equal(telegram?.text,
      '✨ شومیز ابریشمی یقه گرد\n\nاطلاعیهٔ آزمایشی\n\n#پاییز\n\n' +
      '💰 قیمت: 1,250,000 تومان\n\n• جنس: ابریشم\n• فصل: چهارفصل');
    assert.deepEqual(telegram?.inline_keyboard, [[{
      text: PURCHASE_BUTTON_LABEL,
      url: ENHANCED.purchaseUrl,
    }]]);
    assert.equal(result.request.purchase_url, ENHANCED.purchaseUrl);
  });

  it('keeps the approved text when there is no pricing or URL', () => {
    const result = buildStageRequest({
      actor: 'admin',
      product: PRODUCT,
      preview: PREVIEW,
      media: MEDIA,
      chatId: '@shop_demo',
      slot: SLOT,
      aspectRatio: '4:5',
    });
    assert.equal(result.ok, true);
    if (!result.ok) {
      return;
    }
    const telegram = (result.request.channels as Record<string, Record<string, unknown>>).telegram;
    assert.equal(telegram?.text, 'اطلاعیهٔ آزمایشی\n\n#پاییز');
    assert.equal(telegram?.inline_keyboard, undefined);
    assert.equal(result.request.purchase_url, undefined);
  });
});

after(() => {
  // no shared state to clear
});
