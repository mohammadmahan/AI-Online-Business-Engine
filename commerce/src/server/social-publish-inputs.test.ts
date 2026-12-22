import assert from 'node:assert/strict';
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { after, describe, it } from 'node:test';

import type { CommerceRepository, ProductEditRecord } from './repository';
import type { SocialPublication } from './social-publish';
import {
  loadCurrentInputsForPublication,
  loadSocialPublishInputs,
  publishProductInput,
} from './social-publish-inputs';

/**
 * D-197 Phase 1 — current-input loading for the scheduled path.
 *
 * The repository is a fake and the media object is a temporary local file;
 * nothing opens a socket or reads a credential. The assertions pin that the
 * scheduled dispatcher receives the same product/media identity the immediate
 * publish path sends, including a real local path for live Telegram media.
 */

const PRODUCT_ID = '02c012ec-117c-4ac0-9b5c-0cb9fd89344a';
const IMAGE_ID = '1b7d9c1e-3d6a-4f6e-9f0a-2c3d4e5f6a7b';
const HASH = '7'.repeat(64);
const STORAGE_PATH = `products/sha256/77/${HASH}.jpg`;

const PRODUCT: ProductEditRecord = {
  id: PRODUCT_ID,
  categoryId: '00000000-0000-4000-8000-000000000001',
  title: 'شومیز ابریشمی یقه گرد',
  slug: 'silk-shirt',
  basePrice: 1_250_000,
  discountPrice: null,
  descriptionRaw: 'شومیز ابریشمی یقه گرد مناسب چهارفصل',
  descriptionHtml: '<p>شومیز ابریشمی یقه گرد مناسب چهارفصل</p>',
  metaDescription: '«شومیز ابریشمی یقه گرد» برای چهارفصل؛ مشخصات کامل را ببینید.',
  fabricType: 'ابریشم',
  season: 'چهارفصل',
  careInstructions: 'شستشوی ملایم',
  status: 'PUBLISHED',
  spinFrames: null,
};

const PUBLICATION = {
  snapshot: {
    instagram: { media_hash: HASH },
    telegram: { media: [HASH] },
  },
} as unknown as SocialPublication;

function reader(): Pick<
  CommerceRepository,
  'getProductForEdit' | 'getProductImageEditor'
> {
  return {
    getProductForEdit: async () => PRODUCT,
    getProductImageEditor: async () => ({
      productId: PRODUCT_ID,
      title: PRODUCT.title,
      slug: PRODUCT.slug,
      status: PRODUCT.status,
      images: [
        {
          id: IMAGE_ID,
          storagePath: STORAGE_PATH,
          publicUrl: `/media/${STORAGE_PATH}`,
          displayOrder: 0,
          isPrimary: true,
        },
      ],
    }),
  } as unknown as Pick<
    CommerceRepository,
    'getProductForEdit' | 'getProductImageEditor'
  >;
}

const directories: string[] = [];

after(async () => {
  for (const directory of directories) {
    await rm(directory, { recursive: true, force: true });
  }
});

async function mediaDirectory(): Promise<string> {
  const directory = await mkdtemp(path.join(tmpdir(), 'd197-inputs-'));
  directories.push(directory);
  await mkdir(path.join(directory, 'products/sha256/77'), { recursive: true });
  await writeFile(path.join(directory, STORAGE_PATH), Buffer.alloc(2048));
  return directory;
}

describe('loadCurrentInputsForPublication', () => {
  it('rebuilds the exact product/media inputs with a local media path', async () => {
    const dir = await mediaDirectory();
    const loaded = await loadCurrentInputsForPublication(
      reader(),
      PRODUCT_ID,
      PUBLICATION,
      { MEDIA_LOCAL_DIR: dir, SOCIAL_STORE_BASE_URL: '' },
    );

    assert.equal(loaded.ok, true);
    if (!loaded.ok) return;
    assert.equal(loaded.data.currentInputs.id, PRODUCT_ID);
    assert.equal(loaded.data.currentInputs.title, PRODUCT.title);
    assert.equal(loaded.data.currentInputs.descriptionRaw, PRODUCT.descriptionRaw);
    assert.deepEqual(loaded.data.currentInputs.media, [
      {
        media_hash: HASH,
        storage_path: path.resolve(dir, STORAGE_PATH),
      },
    ]);
  });

  it('fails closed when an approved image is no longer in the product', async () => {
    const dir = await mediaDirectory();
    const changed = {
      snapshot: {
        instagram: { media_hash: '8'.repeat(64) },
        telegram: { media: ['8'.repeat(64)] },
      },
    } as unknown as SocialPublication;
    const loaded = await loadCurrentInputsForPublication(
      reader(),
      PRODUCT_ID,
      changed,
      { MEDIA_LOCAL_DIR: dir, SOCIAL_STORE_BASE_URL: '' },
    );

    assert.equal(loaded.ok, false);
    if (loaded.ok) return;
    assert.equal(loaded.code, 'SNAPSHOT_DRIFT');
  });

  it('fails closed when the local media file is missing', async () => {
    const dir = await mediaDirectory();
    await rm(path.join(dir, STORAGE_PATH));
    const loaded = await loadCurrentInputsForPublication(
      reader(),
      PRODUCT_ID,
      PUBLICATION,
      { MEDIA_LOCAL_DIR: dir, SOCIAL_STORE_BASE_URL: '' },
    );

    assert.equal(loaded.ok, false);
    if (loaded.ok) return;
    assert.equal(loaded.code, 'MEDIA_MISSING');
  });

  it('fails closed when no media directory is configured', async () => {
    const loaded = await loadCurrentInputsForPublication(
      reader(),
      PRODUCT_ID,
      PUBLICATION,
      { MEDIA_LOCAL_DIR: '', SOCIAL_STORE_BASE_URL: '' },
    );

    assert.equal(loaded.ok, false);
    if (loaded.ok) return;
    assert.equal(loaded.code, 'MEDIA_NOT_CONFIGURED');
  });
});

describe('D-203 publishProductInput product URL', () => {
  it('builds the exact /products/<slug> route from PUBLIC_SITE_URL', () => {
    const input = publishProductInput(PRODUCT, {
      PUBLIC_SITE_URL: 'https://shop.example.com/',
    });
    assert.equal(input.purchaseUrl, 'https://shop.example.com/products/silk-shirt');
    assert.equal(input.metaDescription, PRODUCT.metaDescription);
    assert.equal(input.priceToman, PRODUCT.basePrice);
  });

  it('uses the legacy base only when PUBLIC_SITE_URL is empty, by the same rule', () => {
    const fallback = publishProductInput(PRODUCT, {
      PUBLIC_SITE_URL: '',
      SOCIAL_STORE_BASE_URL: 'https://legacy.example.com/',
    });
    assert.equal(fallback.purchaseUrl, 'https://legacy.example.com/products/silk-shirt');

    const preferred = publishProductInput(PRODUCT, {
      PUBLIC_SITE_URL: 'https://public.example.com',
      SOCIAL_STORE_BASE_URL: 'http://localhost:3000',
    });
    assert.equal(preferred.purchaseUrl, 'https://public.example.com/products/silk-shirt');
  });

  it('omits purchaseUrl for missing, localhost, HTTP or private-IP bases', () => {
    for (const environment of [
      {},
      { PUBLIC_SITE_URL: '' },
      { PUBLIC_SITE_URL: 'http://shop.example.com' },
      { PUBLIC_SITE_URL: 'https://localhost:3000' },
      { PUBLIC_SITE_URL: 'https://127.0.0.1' },
      { PUBLIC_SITE_URL: 'https://[::1]' },
      { PUBLIC_SITE_URL: 'https://192.168.1.8' },
      { SOCIAL_STORE_BASE_URL: 'http://localhost:3000' },
    ]) {
      assert.equal(publishProductInput(PRODUCT, environment).purchaseUrl, '');
    }
  });
});

describe('loadSocialPublishInputs', () => {
  it('resolves the selected gallery image for the immediate path', async () => {
    const dir = await mediaDirectory();
    const loaded = await loadSocialPublishInputs(
      reader() as unknown as CommerceRepository,
      { productId: PRODUCT_ID, imageIds: [IMAGE_ID], aspectRatio: '4:5' },
      { MEDIA_LOCAL_DIR: dir, SOCIAL_STORE_BASE_URL: '' },
    );

    assert.equal(loaded.ok, true);
    if (!loaded.ok) return;
    assert.equal(loaded.data.media[0]?.mediaHash, HASH);
    assert.equal(loaded.data.media[0]?.localPath, path.resolve(dir, STORAGE_PATH));
    assert.equal(loaded.data.product.title, PRODUCT.title);
  });
});
