import assert from 'node:assert/strict';
import { chmod, mkdtemp, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';

import sharp from 'sharp';

import type { ProductCreatePayload } from '@/contracts/catalog';
import { SPIN_FRAME_HEIGHT, SPIN_FRAME_WIDTH } from '@/lib/spin-upload';
import { handleSpinUploadRequest } from '@/server/media/spin-upload';
import { readLocalSpinMediaFile } from '@/server/media/spin';
import { createMemoryRepository } from '@/server/repository-memory';
import type { CommerceRepository } from '@/server/repository';
import { createProduct } from '@/server/services/products';

/**
 * Merchant 360° spin upload pipeline — offline end-to-end over real bytes.
 *
 * Frames are generated with `sharp` into a temp directory, uploaded through the
 * HTTP handler (the same entry the route calls), and read back from disk. The
 * suite proves: valid batch storage and DB update, filename ordering, 1200×1500
 * 4:5 output, rejection of out-of-range counts / non-4:5 / PNG / corrupt bytes
 * with nothing written, and the create-mode slug path.
 */

const LOCAL_ENV = {
  NODE_ENV: 'development',
  MEDIA_PROVIDER: 'local',
  MEDIA_LOCAL_DIR: '/tmp/commerce-spin-upload-test-media',
  MEDIA_LOCAL_UPLOAD_ENABLED: 'true',
};

const UUID = '00000000-0000-4000-8000-000000000000';
let root = '';
let jpeg45: Uint8Array;
let webp45: Uint8Array;
let squareJpeg: Uint8Array;
let png45: Uint8Array;

async function image(
  width: number,
  height: number,
  format: 'jpeg' | 'webp' | 'png',
  color: { r: number; g: number; b: number } = { r: 120, g: 80, b: 160 },
): Promise<Uint8Array> {
  const pipeline = sharp({
    create: { width, height, channels: 3, background: color },
  });
  const buffer =
    format === 'jpeg'
      ? await pipeline.jpeg().toBuffer()
      : format === 'webp'
        ? await pipeline.webp().toBuffer()
        : await pipeline.png().toBuffer();
  return new Uint8Array(buffer);
}

function frameFile(bytes: Uint8Array, name: string, type = 'image/jpeg'): File {
  return new File([new Uint8Array(bytes)], name, { type });
}

function uploadRequest(input: {
  files?: File[];
  productId?: string;
  slug?: string;
  url?: string;
}): Request {
  const form = new FormData();
  if (input.productId !== undefined) form.set('productId', input.productId);
  if (input.slug !== undefined) form.set('slug', input.slug);
  for (const file of input.files ?? []) {
    form.append('files', file, file.name);
  }
  return new Request(input.url ?? 'http://127.0.0.1:3000/api/admin/media?kind=spin', {
    method: 'POST',
    body: form,
  });
}

function countFrames(count: number, bytes: Uint8Array = jpeg45, prefix = 'frame'): File[] {
  return Array.from({ length: count }, (_, index) =>
    frameFile(bytes, `${prefix}-${String(index + 1).padStart(2, '0')}.jpg`),
  );
}

async function seedProduct(repository: CommerceRepository, slug = 'spin-upload-product') {
  const payload: ProductCreatePayload = {
    categoryId: 'cat-1',
    title: 'محصول آزمایش چرخش',
    slug,
    basePrice: 1_000_000,
    discountPrice: null,
    descriptionRaw: 'توضیح آزمایشی برای بارگذاری چرخش.',
    descriptionHtml: '',
    fabricType: 'کتان',
    season: 'چهارفصل',
    status: 'PUBLISHED',
    variants: [
      { sku: `SPIN-${slug}`, colorName: 'مشکی', colorHex: '#111111', size: 'M', stockQuantity: 3 },
    ],
  };
  const created = await createProduct(repository, payload, LOCAL_ENV);
  assert.ok(created.ok, JSON.stringify(created));
  return created.productId;
}

before(async () => {
  root = await mkdtemp(path.join(tmpdir(), 'commerce-spin-upload-'));
  jpeg45 = await image(800, 1000, 'jpeg');
  webp45 = await image(800, 1000, 'webp');
  squareJpeg = await image(800, 800, 'jpeg');
  png45 = await image(800, 1000, 'png');
});

after(async () => {
  await rm(root, { recursive: true, force: true });
});

describe('spin upload — valid batch', () => {
  it('stores 12 ordered 4:5 frames as 1200×1500 WebP under seed-media/spin/<slug> and updates spin_frames', async () => {
    const repository = createMemoryRepository();
    const productId = await seedProduct(repository, 'shomiz-abrishami-test');

    const files = [
      ...countFrames(11),
      frameFile(webp45, 'frame-12.webp', 'image/webp'),
    ];
    const response = await handleSpinUploadRequest(
      uploadRequest({ productId, files }),
      { repository, env: LOCAL_ENV, spinRoot: root },
    );
    assert.equal(response.status, 200);
    const body = (await response.json()) as {
      ok: boolean;
      slug: string;
      frameCount: number;
      storageDirectory: string;
      spinFrames: string[];
      frames: Array<{ index: number; fileName: string; storagePath: string; publicUrl: string }>;
    };
    assert.equal(body.ok, true);
    assert.equal(body.slug, 'shomiz-abrishami-test');
    assert.equal(body.frameCount, 12);
    assert.equal(body.storageDirectory, 'seed-media/spin/shomiz-abrishami-test');

    const directory = path.join(root, 'shomiz-abrishami-test');
    const names = (await readdir(directory)).sort();
    assert.deepEqual(
      names,
      Array.from({ length: 12 }, (_, index) => `frame-${String(index + 1).padStart(2, '0')}.webp`),
    );

    for (let index = 0; index < 12; index += 1) {
      assert.equal(body.frames[index]?.storagePath, `seed-media/spin/shomiz-abrishami-test/frame-${String(index + 1).padStart(2, '0')}.webp`);
      assert.equal(body.frames[index]?.publicUrl, `/media/spin/shomiz-abrishami-test/frame-${String(index + 1).padStart(2, '0')}.webp`);
    }

    const meta = await sharp(await readFile(path.join(directory, 'frame-01.webp'))).metadata();
    assert.equal(meta.format, 'webp');
    assert.equal(meta.width, SPIN_FRAME_WIDTH);
    assert.equal(meta.height, SPIN_FRAME_HEIGHT);

    const saved = await repository.getProductForEdit(productId);
    assert.ok(saved);
    assert.deepEqual(saved.spinFrames, body.spinFrames);
    assert.deepEqual(saved.spinFrames, body.frames.map((frame) => frame.publicUrl));
  });

  it('accepts 36 frames and replaces an existing longer sequence with stale files removed', async () => {
    const repository = createMemoryRepository();
    const productId = await seedProduct(repository, 'spin-max-sequence');

    const first = await handleSpinUploadRequest(
      uploadRequest({ productId, files: countFrames(36) }),
      { repository, env: LOCAL_ENV, spinRoot: root },
    );
    assert.equal(first.status, 200);

    const second = await handleSpinUploadRequest(
      uploadRequest({ productId, files: countFrames(12) }),
      { repository, env: LOCAL_ENV, spinRoot: root },
    );
    assert.equal(second.status, 200);
    const names = await readdir(path.join(root, 'spin-max-sequence'));
    assert.equal(names.length, 12);
    assert.equal(names.includes('frame-36.webp'), false);
  });

  it('orders frames by filename (numeric-aware), not by upload order', async () => {
    const repository = createMemoryRepository();
    const productId = await seedProduct(repository, 'spin-order-check');

    const files: File[] = [];
    for (let index = 12; index >= 1; index -= 1) {
      files.push(frameFile(jpeg45, `frame-${index}.jpg`));
    }
    const response = await handleSpinUploadRequest(
      uploadRequest({ productId, files }),
      { repository, env: LOCAL_ENV, spinRoot: root },
    );
    assert.equal(response.status, 200);
    const body = (await response.json()) as { frames: Array<{ fileName: string }> };
    assert.deepEqual(
      body.frames.map((frame) => frame.fileName),
      Array.from({ length: 12 }, (_, index) => `frame-${index + 1}.jpg`),
    );
  });
});

describe('spin upload — rejections write nothing', () => {
  it('keeps the previous valid sequence when a replacement batch is rejected', async () => {
    const repository = createMemoryRepository();
    const productId = await seedProduct(repository, 'spin-replace-guard');

    const first = await handleSpinUploadRequest(
      uploadRequest({ productId, files: countFrames(12) }),
      { repository, env: LOCAL_ENV, spinRoot: root },
    );
    assert.equal(first.status, 200);
    const directory = path.join(root, 'spin-replace-guard');
    const beforeFiles = (await readdir(directory)).sort();
    const beforeBytes = await readFile(path.join(directory, 'frame-01.webp'));
    const beforeFrames = (await repository.getProductForEdit(productId))?.spinFrames;

    const badFiles = countFrames(12);
    badFiles[6] = frameFile(squareJpeg, 'frame-07.jpg');
    const rejected = await handleSpinUploadRequest(
      uploadRequest({ productId, files: badFiles }),
      { repository, env: LOCAL_ENV, spinRoot: root },
    );
    assert.equal(rejected.status, 400);
    assert.equal(((await rejected.json()) as { code: string }).code, 'ASPECT_RATIO');

    assert.deepEqual((await readdir(directory)).sort(), beforeFiles);
    assert.deepEqual(await readFile(path.join(directory, 'frame-01.webp')), beforeBytes);
    assert.deepEqual((await repository.getProductForEdit(productId))?.spinFrames, beforeFrames);
  });

  it('keeps the previous valid sequence when the storage write fails', async (t) => {
    if (typeof process.getuid === 'function' && process.getuid() === 0) {
      t.skip('root ignores directory permission bits');
      return;
    }
    const repository = createMemoryRepository();
    const productId = await seedProduct(repository, 'spin-storage-guard');
    const first = await handleSpinUploadRequest(
      uploadRequest({ productId, files: countFrames(12) }),
      { repository, env: LOCAL_ENV, spinRoot: root },
    );
    assert.equal(first.status, 200);
    const directory = path.join(root, 'spin-storage-guard');
    const beforeFiles = (await readdir(directory)).sort();
    const beforeBytes = await readFile(path.join(directory, 'frame-01.webp'));

    await chmod(root, 0o555);
    try {
      const failed = await handleSpinUploadRequest(
        uploadRequest({ productId, files: countFrames(12) }),
        { repository, env: LOCAL_ENV, spinRoot: root },
      );
      assert.equal(failed.status, 503);
      assert.equal(((await failed.json()) as { code: string }).code, 'STORAGE_UNAVAILABLE');
      assert.deepEqual((await readdir(directory)).sort(), beforeFiles);
      assert.deepEqual(await readFile(path.join(directory, 'frame-01.webp')), beforeBytes);
      const leftovers = (await readdir(root)).filter((name) => name.includes('.staging-') || name.includes('.backup-'));
      assert.deepEqual(leftovers, []);
    } finally {
      await chmod(root, 0o755);
    }
  });

  it('rejects fewer than 12 and more than 36 frames with OUT_OF_RANGE', async () => {
    const repository = createMemoryRepository();
    const productId = await seedProduct(repository, 'spin-count-guard');

    for (const count of [11, 37]) {
      const response = await handleSpinUploadRequest(
        uploadRequest({ productId, files: countFrames(count) }),
        { repository, env: LOCAL_ENV, spinRoot: root },
      );
      assert.equal(response.status, 400, String(count));
      const body = (await response.json()) as { ok: boolean; code: string; message: string };
      assert.equal(body.ok, false);
      assert.equal(body.code, 'OUT_OF_RANGE');
      assert.match(body.message, /12/);
      assert.match(body.message, /36/);
    }
    await assert.rejects(stat(path.join(root, 'spin-count-guard')));
    assert.equal((await repository.getProductForEdit(productId))?.spinFrames, null);
  });

  it('rejects a non-4:5 frame with ASPECT_RATIO and keeps the prior state', async () => {
    const repository = createMemoryRepository();
    const productId = await seedProduct(repository, 'spin-aspect-guard');

    const files = countFrames(12);
    files[4] = frameFile(squareJpeg, 'frame-05.jpg');
    const response = await handleSpinUploadRequest(
      uploadRequest({ productId, files }),
      { repository, env: LOCAL_ENV, spinRoot: root },
    );
    assert.equal(response.status, 400);
    const body = (await response.json()) as { code: string; message: string };
    assert.equal(body.code, 'ASPECT_RATIO');
    assert.match(body.message, /frame-05\.jpg/);
    assert.match(body.message, /4:5/i);

    await assert.rejects(stat(path.join(root, 'spin-aspect-guard')));
    assert.equal((await repository.getProductForEdit(productId))?.spinFrames, null);
  });

  it('rejects PNG frames, corrupt bytes and empty files', async () => {
    const repository = createMemoryRepository();
    const productId = await seedProduct(repository, 'spin-format-guard');

    const pngFiles = countFrames(12);
    pngFiles[0] = frameFile(png45, 'frame-01.png', 'image/png');
    const pngResponse = await handleSpinUploadRequest(
      uploadRequest({ productId, files: pngFiles }),
      { repository, env: LOCAL_ENV, spinRoot: root },
    );
    assert.equal(pngResponse.status, 415);
    assert.equal(((await pngResponse.json()) as { code: string }).code, 'UNSUPPORTED_FORMAT');

    const corruptFiles = countFrames(12);
    corruptFiles[2] = frameFile(
      Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46]),
      'frame-03.jpg',
    );
    const corruptResponse = await handleSpinUploadRequest(
      uploadRequest({ productId, files: corruptFiles }),
      { repository, env: LOCAL_ENV, spinRoot: root },
    );
    assert.equal(corruptResponse.status, 400);
    assert.equal(((await corruptResponse.json()) as { code: string }).code, 'CORRUPT_IMAGE');

    const emptyFiles = countFrames(12);
    emptyFiles[1] = frameFile(new Uint8Array(), 'frame-02.jpg');
    const emptyResponse = await handleSpinUploadRequest(
      uploadRequest({ productId, files: emptyFiles }),
      { repository, env: LOCAL_ENV, spinRoot: root },
    );
    assert.equal(emptyResponse.status, 400);
    assert.equal(((await emptyResponse.json()) as { code: string }).code, 'CORRUPT_IMAGE');

    await assert.rejects(stat(path.join(root, 'spin-format-guard')));
    assert.equal((await repository.getProductForEdit(productId))?.spinFrames, null);
  });

  it('refuses a create-mode upload for a slug that already belongs to a product', async () => {
    const repository = createMemoryRepository();
    const productId = await seedProduct(repository, 'spin-slug-taken');
    const first = await handleSpinUploadRequest(
      uploadRequest({ productId, files: countFrames(12) }),
      { repository, env: LOCAL_ENV, spinRoot: root },
    );
    assert.equal(first.status, 200);
    const directory = path.join(root, 'spin-slug-taken');
    const beforeFiles = (await readdir(directory)).sort();
    const beforeBytes = await readFile(path.join(directory, 'frame-01.webp'));

    const collision = await handleSpinUploadRequest(
      uploadRequest({ slug: 'spin-slug-taken', files: countFrames(12) }),
      { repository, env: LOCAL_ENV, spinRoot: root },
    );
    assert.equal(collision.status, 409);
    const body = (await collision.json()) as { code: string; field: string };
    assert.equal(body.code, 'SLUG_TAKEN');
    assert.equal(body.field, 'slug');
    assert.deepEqual((await readdir(directory)).sort(), beforeFiles);
    assert.deepEqual(await readFile(path.join(directory, 'frame-01.webp')), beforeBytes);
  });

  it('refuses unknown product ids, unsafe slugs, disabled uploads and non-POST', async () => {
    const repository = createMemoryRepository();
    const unknown = await handleSpinUploadRequest(
      uploadRequest({ productId: UUID, files: countFrames(12) }),
      { repository, env: LOCAL_ENV, spinRoot: root },
    );
    assert.equal(unknown.status, 404);
    assert.equal(((await unknown.json()) as { code: string }).code, 'NOT_FOUND');

    const badSlug = await handleSpinUploadRequest(
      uploadRequest({ slug: '../escape', files: countFrames(12) }),
      { repository, env: LOCAL_ENV, spinRoot: root },
    );
    assert.equal(badSlug.status, 400);

    const disabled = await handleSpinUploadRequest(
      uploadRequest({ slug: 'create-mode', files: countFrames(12) }),
      { repository, env: { ...LOCAL_ENV, MEDIA_LOCAL_UPLOAD_ENABLED: 'false' }, spinRoot: root },
    );
    assert.equal(disabled.status, 404);

    const production = await handleSpinUploadRequest(
      uploadRequest({ slug: 'create-mode', files: countFrames(12) }),
      { repository, env: { ...LOCAL_ENV, NODE_ENV: 'production' }, spinRoot: root },
    );
    assert.equal(production.status, 404);

    const get = await handleSpinUploadRequest(
      new Request('http://127.0.0.1:3000/api/admin/media?kind=spin', { method: 'GET' }),
      { repository, env: LOCAL_ENV, spinRoot: root },
    );
    assert.equal(get.status, 405);
  });
});

describe('spin upload — create payload mode and public read edge', () => {
  it('stores by slug without a product row, then createProduct accepts the exact frame URLs', async () => {
    const repository = createMemoryRepository();
    const slug = 'spin-create-mode';

    const response = await handleSpinUploadRequest(
      uploadRequest({ slug, files: countFrames(12) }),
      { repository, env: LOCAL_ENV, spinRoot: root },
    );
    assert.equal(response.status, 200);
    const body = (await response.json()) as { spinFrames: string[] };
    assert.equal(body.spinFrames.length, 12);
    assert.equal(body.spinFrames[0], `/media/spin/${slug}/frame-01.webp`);
    assert.equal(body.spinFrames[11], `/media/spin/${slug}/frame-12.webp`);

    const created = await createProduct(
      repository,
      {
        categoryId: 'cat-1',
        title: 'محصول با چرخش',
        slug,
        basePrice: 900_000,
        discountPrice: null,
        descriptionRaw: 'توضیح محصول با چرخش.',
        descriptionHtml: '',
        fabricType: 'کتان',
        season: 'چهارفصل',
        status: 'PUBLISHED',
        variants: [
          { sku: 'SPIN-CREATE-M', colorName: 'سفید', colorHex: '#FFFFFF', size: 'M', stockQuantity: 2 },
        ],
        spinFrames: body.spinFrames,
      },
      LOCAL_ENV,
    );
    assert.ok(created.ok, JSON.stringify(created));
    const saved = await repository.getProductForEdit(created.productId);
    assert.deepEqual(saved?.spinFrames, body.spinFrames);

    // A forged URL/order in a create payload is refused before any write.
    const forged = await createProduct(
      repository,
      {
        categoryId: 'cat-1',
        title: 'محصول با چرخش جعلی',
        slug: 'spin-create-forged',
        basePrice: 900_000,
        discountPrice: null,
        descriptionRaw: 'توضیح.',
        descriptionHtml: '',
        fabricType: 'کتان',
        season: 'چهارفصل',
        status: 'PUBLISHED',
        variants: [
          { sku: 'SPIN-FORGED-M', colorName: 'سفید', colorHex: '#FFFFFF', size: 'M', stockQuantity: 2 },
        ],
        spinFrames: body.spinFrames.map((url) => url.replace(slug, 'other-slug')),
      },
      LOCAL_ENV,
    );
    assert.equal(forged.ok, false);
    if (!forged.ok) {
      assert.equal(forged.issues[0]?.field, 'spinFrames');
    }
  });

  it('serves only expected frame files through the spin read edge', async () => {
    const repository = createMemoryRepository();
    const slug = 'spin-read-edge';
    const response = await handleSpinUploadRequest(
      uploadRequest({ slug, files: countFrames(12) }),
      { repository, env: LOCAL_ENV, spinRoot: root },
    );
    assert.equal(response.status, 200);

    const served = await readLocalSpinMediaFile(root, [slug, 'frame-01.webp']);
    assert.ok(served);
    assert.equal(served?.contentType, 'image/webp');
    assert.ok((served?.byteLength ?? 0) > 0);

    // Files outside the frame contract are never exposed, even inside the folder.
    const directory = path.join(root, slug);
    await writeFile(path.join(directory, 'secret.webp'), jpeg45);
    await writeFile(path.join(directory, 'frame-37.webp'), jpeg45);
    await writeFile(path.join(directory, 'frame-00.webp'), jpeg45);

    for (const segments of [
      ['..', 'frame-01.webp'],
      [slug, '..', 'frame-01.webp'],
      [slug, 'frame-01.png'],
      [slug, 'frame-01.jpg'],
      [slug, 'frame-13.webp'],
      [slug, 'secret.webp'],
      [slug, 'frame-37.webp'],
      [slug, 'frame-00.webp'],
      ['only-slug'],
    ]) {
      assert.equal(await readLocalSpinMediaFile(root, segments), null, segments.join('/'));
    }
  });
});
