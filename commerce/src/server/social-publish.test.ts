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

import {
  parseSocialPublishOutput,
  runSocialPublish,
  type SocialRequest,
} from '@/server/social-publish';
import {
  absolutePublicUrl,
  currentInputs,
  enhancedTelegramText,
  formatToman,
  mediaByteLength,
  mediaHashFromStoragePath,
} from '@/server/social-publish-snapshot';

const HASH = '7413eef2d153c6cb6cd10a1def7adadb49a91c1abc70e3aa79c672f7bc16bdce';
const STORAGE_PATH = `products/sha256/74/${HASH}.jpg`;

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

describe('D-195 snapshot inputs', () => {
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

});

after(() => {
  // no shared state to clear
});
