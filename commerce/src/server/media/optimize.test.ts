import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import sharp from 'sharp';

import {
  OPTIMIZED_MAX_EDGE,
  THUMBNAIL_EDGE,
  generateImageVariants,
} from '@/server/media/optimize';

/**
 * D-198 A7 — the image pipeline, offline.
 *
 * The source images are built here with `sharp` itself, so no fixture file is
 * needed and nothing leaves the machine. The assertions are about the contract
 * the storefront relies on: a square 400 px thumbnail, an optimized frame that
 * is never UPSCALED, WebP output, and the original bytes left untouched.
 */

async function sourceImage(width: number, height: number): Promise<Uint8Array> {
  const buffer = await sharp({
    create: {
      width,
      height,
      channels: 3,
      background: { r: 180, g: 40, b: 60 },
    },
  })
    .png()
    .toBuffer();
  return new Uint8Array(buffer);
}

async function sizeOf(bytes: Uint8Array) {
  const meta = await sharp(Buffer.from(bytes)).metadata();
  return { width: meta.width ?? 0, height: meta.height ?? 0, format: meta.format };
}

describe('D-198 A7 — generateImageVariants', () => {
  it('builds a square WebP thumbnail and a fitted WebP optimized frame', async () => {
    const original = await sourceImage(1200, 900);
    const before = Buffer.from(original);

    const variants = await generateImageVariants(original);

    assert.deepEqual(
      { width: variants.thumbnail.width, height: variants.thumbnail.height },
      { width: THUMBNAIL_EDGE, height: THUMBNAIL_EDGE },
    );
    assert.deepEqual(await sizeOf(variants.thumbnail.bytes), {
      width: THUMBNAIL_EDGE,
      height: THUMBNAIL_EDGE,
      format: 'webp',
    });
    assert.deepEqual(await sizeOf(variants.optimized.bytes), {
      width: 1200,
      height: 900,
      format: 'webp',
    });
    assert.equal(variants.thumbnail.contentType, 'image/webp');
    assert.equal(variants.optimized.extension, 'webp');

    // The variants are smaller than the source, and the source is unchanged.
    assert.ok(variants.thumbnail.bytes.byteLength < original.byteLength);
    assert.deepEqual(Buffer.from(original), before);
  });

  it('never upscales a small source and clamps a large one', async () => {
    const small = await generateImageVariants(await sourceImage(200, 150));
    assert.deepEqual(
      { width: small.optimized.width, height: small.optimized.height },
      { width: 200, height: 150 },
    );

    const large = await generateImageVariants(await sourceImage(2400, 3200));
    assert.deepEqual(
      { width: large.optimized.width, height: large.optimized.height },
      { width: 1200, height: OPTIMIZED_MAX_EDGE },
    );
    assert.equal(large.thumbnail.width, THUMBNAIL_EDGE);
    assert.equal(large.thumbnail.height, THUMBNAIL_EDGE);
  });

  it('refuses bytes that are not a decodable image', async () => {
    const notAnImage = Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46]);
    await assert.rejects(generateImageVariants(notAnImage));
  });
});
