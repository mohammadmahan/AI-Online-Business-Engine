import { randomUUID } from 'node:crypto';
import { mkdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';

import sharp from 'sharp';

import {
  MAX_SPIN_FRAME_BYTES,
  SPIN_FRAME_HEIGHT,
  SPIN_FRAME_WIDTH,
  SPIN_MEDIA_RELATIVE_DIR,
  SPIN_UPLOAD_MAX_FRAMES,
  SpinUploadError,
  sanitizeSpinSlug,
  spinFramePublicUrl,
  spinFrameStoragePath,
  validateSpinAspect,
  validateSpinFrameCount,
  validateSpinMime,
  type SpinUploadMime,
} from '@/lib/spin-upload';

import type { MediaEnvironment } from '../media';
import { detectImageFormat } from './formats';
import { contentTypeForMediaPath, resolveMediaFilePath, type ServedMedia } from './serve';

/**
 * 360° spin media pipeline.
 *
 * Accepted frames are decoded and cropped/resized to a uniform 1200×1500 WebP
 * (4:5 editorial format) and written to:
 *
 *   <project>/seed-media/spin/<product-slug>/frame-01.webp …
 *
 * Files live under `seed-media/spin/` as the merchant contract requires; the
 * public read edge (`GET /media/spin/<slug>/<file>`) maps that folder. Nothing
 * here touches the network.
 */

export function resolveSpinMediaRoot(env: MediaEnvironment = process.env): string | null {
  const raw = env.SPIN_MEDIA_DIR?.trim() || SPIN_MEDIA_RELATIVE_DIR;
  const resolved = path.resolve(raw);
  if (resolved === path.parse(resolved).root) {
    return null;
  }
  return resolved;
}

export interface SpinFrameBytes {
  fileName: string;
  bytes: Uint8Array;
}

export interface RenderedSpinFrame {
  fileName: string;
  bytes: Uint8Array;
  width: number;
  height: number;
}

export interface StoredSpinSequence {
  slug: string;
  storageDirectory: string;
  frames: Array<{
    index: number;
    fileName: string;
    storagePath: string;
    publicUrl: string;
  }>;
}

function toBuffer(bytes: Uint8Array): Buffer {
  return Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength);
}

/** Magic-byte + metadata gate: JPEG/WebP only, 4:5 format, decodable. */
export async function inspectSpinFrame(
  bytes: Uint8Array,
  fileName: string,
): Promise<{ mime: SpinUploadMime; width: number; height: number }> {
  if (bytes.byteLength === 0) {
    throw new SpinUploadError('CORRUPT_IMAGE', `«${fileName}» خالی است (empty image file).`, 400);
  }
  if (bytes.byteLength > MAX_SPIN_FRAME_BYTES) {
    throw new SpinUploadError(
      'FRAME_TOO_LARGE',
      `حجم «${fileName}» بیش از ۵ مگابایت است (frame ${fileName} exceeds 5 MB).`,
      413,
    );
  }

  const format = detectImageFormat(bytes);
  if (format === null || !validateSpinMime(format.mime)) {
    throw new SpinUploadError(
      'UNSUPPORTED_FORMAT',
      `«${fileName}» باید JPEG یا WebP باشد (${fileName}: only JPEG and WebP frames are accepted).`,
      415,
    );
  }

  let width = 0;
  let height = 0;
  try {
    const meta = await sharp(toBuffer(bytes), { failOn: 'error' }).rotate().metadata();
    width = meta.width ?? 0;
    height = meta.height ?? 0;
  } catch {
    throw new SpinUploadError(
      'CORRUPT_IMAGE',
      `«${fileName}» تصویر سالمی نیست یا خوانده نشد (corrupt or unreadable image: ${fileName}).`,
      400,
    );
  }
  if (width <= 0 || height <= 0) {
    throw new SpinUploadError(
      'CORRUPT_IMAGE',
      `«${fileName}» ابعاد معتبری ندارد (unreadable image dimensions: ${fileName}).`,
      400,
    );
  }

  const aspect = validateSpinAspect(width, height, fileName);
  if (!aspect.ok) {
    throw new SpinUploadError('ASPECT_RATIO', aspect.message, 400);
  }

  return { mime: format.mime as SpinUploadMime, width, height };
}

/** Crops/resizes one validated frame into the uniform 1200×1500 WebP frame. */
export async function renderSpinFrame(bytes: Uint8Array, fileName: string): Promise<RenderedSpinFrame> {
  try {
    const result = await sharp(toBuffer(bytes), { failOn: 'error' })
      .rotate()
      .resize(SPIN_FRAME_WIDTH, SPIN_FRAME_HEIGHT, { fit: 'cover', position: 'centre' })
      .webp({ quality: 88 })
      .toBuffer({ resolveWithObject: true });
    return {
      fileName,
      bytes: new Uint8Array(result.data),
      width: result.info.width,
      height: result.info.height,
    };
  } catch {
    throw new SpinUploadError(
      'CORRUPT_IMAGE',
      `«${fileName}» تصویر سالمی نیست یا خوانده نشد (corrupt or unreadable image: ${fileName}).`,
      400,
    );
  }
}

/**
 * Writes a fully validated, ordered sequence. All frames are inspected and
 * rendered in memory BEFORE the first write, so a refused batch leaves the
 * previous folder untouched. The frames are staged in a sibling temporary
 * folder and swapped into place only after every write succeeded; any failure
 * restores the previous valid sequence.
 */
export async function storeSpinSequence(input: {
  slug: string;
  frames: readonly SpinFrameBytes[];
  root?: string;
}): Promise<StoredSpinSequence> {
  const safeSlug = sanitizeSpinSlug(input.slug);
  if (safeSlug === null) {
    throw new SpinUploadError('INVALID_REQUEST', 'نشانی محصول معتبر نیست (invalid product slug).', 400);
  }
  const count = validateSpinFrameCount(input.frames.length);
  if (!count.ok) {
    throw new SpinUploadError('OUT_OF_RANGE', count.message, 400);
  }
  const root = input.root ?? resolveSpinMediaRoot();
  if (root === null) {
    throw new SpinUploadError('STORAGE_UNAVAILABLE', 'پوشهٔ ذخیره‌سازی چرخش تنظیم نشده است.', 503);
  }

  const rendered: RenderedSpinFrame[] = [];
  for (const frame of input.frames) {
    await inspectSpinFrame(frame.bytes, frame.fileName);
    rendered.push(await renderSpinFrame(frame.bytes, frame.fileName));
  }

  const directory = path.join(root, safeSlug);
  const token = `${String(process.pid)}-${Date.now()}-${randomUUID().slice(0, 8)}`;
  const staging = path.join(root, `.${safeSlug}.staging-${token}`);
  const backup = path.join(root, `.${safeSlug}.backup-${token}`);
  let movedPrevious = false;
  try {
    await mkdir(staging, { recursive: true });
    for (let index = 0; index < rendered.length; index += 1) {
      const name = `frame-${String(index + 1).padStart(2, '0')}.webp`;
      await writeFile(path.join(staging, name), rendered[index]!.bytes, { flag: 'wx' });
    }
    let hasPrevious = false;
    try {
      await stat(directory);
      hasPrevious = true;
    } catch {
      hasPrevious = false;
    }
    if (hasPrevious) {
      await rename(directory, backup);
      movedPrevious = true;
    }
    await rename(staging, directory);
  } catch {
    if (movedPrevious) {
      await rename(backup, directory).catch(() => undefined);
    }
    await rm(staging, { recursive: true, force: true }).catch(() => undefined);
    throw new SpinUploadError(
      'STORAGE_UNAVAILABLE',
      'ذخیره‌سازی تصویرهای چرخش انجام نشد (could not write spin frames to disk).',
      503,
    );
  }
  await rm(backup, { recursive: true, force: true }).catch(() => undefined);

  return {
    slug: safeSlug,
    storageDirectory: `${SPIN_MEDIA_RELATIVE_DIR}/${safeSlug}`,
    frames: rendered.map((frame, index) => ({
      index,
      fileName: frame.fileName,
      storagePath: spinFrameStoragePath(safeSlug, index),
      publicUrl: spinFramePublicUrl(safeSlug, index),
    })),
  };
}

/**
 * Reads one stored spin frame for the public `/media/spin/…` edge. Request
 * segments exclude the leading `spin` marker, e.g. `[slug, 'frame-01.webp']`.
 */
const SPIN_FRAME_FILE_RE = /^frame-(0[1-9]|[12][0-9]|3[0-6])\.webp$/;

export async function readLocalSpinMediaFile(
  spinRoot: string,
  segments: readonly string[],
): Promise<ServedMedia | null> {
  if (segments.length !== 2) {
    return null;
  }
  const [slug, fileName] = segments;
  if (sanitizeSpinSlug(slug ?? '') === null || !SPIN_FRAME_FILE_RE.test(fileName ?? '')) {
    return null;
  }
  const filePath = resolveMediaFilePath(spinRoot, [slug!, fileName!]);
  if (filePath === null) {
    return null;
  }
  const contentType = contentTypeForMediaPath(filePath);
  if (contentType === null) {
    return null;
  }
  try {
    const bytes = await readFile(filePath);
    return { bytes, contentType, byteLength: bytes.byteLength };
  } catch {
    return null;
  }
}

/** Small re-export for tests that need the exact ceiling. */
export const SPIN_MAX_REQUEST_FRAMES = SPIN_UPLOAD_MAX_FRAMES;
