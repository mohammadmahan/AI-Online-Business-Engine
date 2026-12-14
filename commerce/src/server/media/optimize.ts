import sharp from 'sharp';

/**
 * D-198 A7 — the server-side image pipeline.
 *
 * A boutique uploads a 4–5 MiB phone photo; the storefront grid needs a small
 * square and the social feeds need a large frame. Compressing in the browser is
 * not a guarantee (a different client, an API caller or a future importer can
 * post the raw bytes), so the SAME pipeline runs on the server, headlessly, on
 * every accepted upload:
 *
 *  - `thumbnail` — 400×400 `cover` crop, WebP. The grid, the gallery rail and
 *    the admin preview all read this instead of the original;
 *  - `optimized` — the original scaled to fit 1600 px, WebP. The PDP and the
 *    social feeds use it; it is never upscaled, so a small source stays small.
 *
 * The ORIGINAL bytes are still stored unchanged: variants are additive, and a
 * reference that predates this pipeline keeps working. Nothing here reads the
 * network, a credential or the database — the caller stores the buffers through
 * the same content-addressed adapter as the original.
 *
 * `rotate()` is first in both chains because phone photos carry EXIF
 * orientation; without it a portrait photo comes out sideways once the metadata
 * is dropped by re-encoding.
 */

export const THUMBNAIL_EDGE = 400;
export const OPTIMIZED_MAX_EDGE = 1600;
export const VARIANT_WEBP_QUALITY = 80;

export type ImageVariantKind = 'thumbnail' | 'optimized';

export interface ImageVariant {
  kind: ImageVariantKind;
  bytes: Uint8Array;
  width: number;
  height: number;
  contentType: 'image/webp';
  extension: 'webp';
}

export interface ImageVariants {
  thumbnail: ImageVariant;
  optimized: ImageVariant;
}

export interface ImageVariantOptions {
  thumbnailEdge?: number;
  maxEdge?: number;
  quality?: number;
}

function bufferOf(bytes: Uint8Array): Buffer {
  // `sharp` reads a Buffer; a copied view keeps the caller's array untouched.
  return Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength);
}

/**
 * Builds both variants. A source that `sharp` cannot decode throws, and the
 * caller decides: the upload edge keeps the original and reports no variants
 * rather than refusing a file the byte gate already accepted.
 */
export async function generateImageVariants(
  bytes: Uint8Array,
  options: ImageVariantOptions = {},
): Promise<ImageVariants> {
  const thumbnailEdge = options.thumbnailEdge ?? THUMBNAIL_EDGE;
  const maxEdge = options.maxEdge ?? OPTIMIZED_MAX_EDGE;
  const quality = options.quality ?? VARIANT_WEBP_QUALITY;
  const source = bufferOf(bytes);

  const thumbnail = await sharp(source, { failOn: 'error' })
    .rotate()
    .resize({ width: thumbnailEdge, height: thumbnailEdge, fit: 'cover', position: 'centre' })
    .webp({ quality })
    .toBuffer({ resolveWithObject: true });

  const optimized = await sharp(source, { failOn: 'error' })
    .rotate()
    .resize({ width: maxEdge, height: maxEdge, fit: 'inside', withoutEnlargement: true })
    .webp({ quality })
    .toBuffer({ resolveWithObject: true });

  return {
    thumbnail: {
      kind: 'thumbnail',
      bytes: new Uint8Array(thumbnail.data),
      width: thumbnail.info.width,
      height: thumbnail.info.height,
      contentType: 'image/webp',
      extension: 'webp',
    },
    optimized: {
      kind: 'optimized',
      bytes: new Uint8Array(optimized.data),
      width: optimized.info.width,
      height: optimized.info.height,
      contentType: 'image/webp',
      extension: 'webp',
    },
  };
}
