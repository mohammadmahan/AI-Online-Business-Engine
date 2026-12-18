/**
 * Merchant 360° spin upload contract (shared by the admin browser UI and the
 * server pipeline).
 *
 * A spin sequence is an ORDERED batch of 12–36 JPEG/WebP frames, all in the
 * editorial 4:5 format. The server crops and resizes each accepted frame to
 * 1200×1500 and stores it at `seed-media/spin/<product-slug>/frame-NN.webp`;
 * the product row keeps the public URLs in that exact order.
 *
 * Everything here is pure (no I/O, no Node-only imports) so the same rules run
 * in the browser pre-check and on the server before any byte is written.
 */

export const SPIN_UPLOAD_MIN_FRAMES = 12;
export const SPIN_UPLOAD_MAX_FRAMES = 36;
export const SPIN_FRAME_WIDTH = 1200;
export const SPIN_FRAME_HEIGHT = 1500;
export const SPIN_FRAME_ASPECT = 4 / 5;
/** Allowed relative drift from 4:5 before a frame is refused (2%). */
export const SPIN_ASPECT_TOLERANCE = 0.02;
export const MAX_SPIN_FRAME_BYTES = 5 * 1024 * 1024;
export const SPIN_MEDIA_RELATIVE_DIR = 'seed-media/spin';
export const SPIN_PUBLIC_BASE = '/media/spin';

export const SPIN_ALLOWED_MIMES = ['image/jpeg', 'image/webp'] as const;
export type SpinUploadMime = (typeof SPIN_ALLOWED_MIMES)[number];

export type SpinUploadErrorCode =
  | 'INVALID_REQUEST'
  | 'OUT_OF_RANGE'
  | 'UNSUPPORTED_FORMAT'
  | 'CORRUPT_IMAGE'
  | 'ASPECT_RATIO'
  | 'FRAME_TOO_LARGE'
  | 'STORAGE_UNAVAILABLE';

export class SpinUploadError extends Error {
  readonly code: SpinUploadErrorCode;
  readonly status: number;

  constructor(code: SpinUploadErrorCode, message: string, status: number) {
    super(message);
    this.name = 'SpinUploadError';
    this.code = code;
    this.status = status;
  }
}

const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** A product slug as the storage folder name; `null` when it is unsafe. */
export function sanitizeSpinSlug(slug: string): string | null {
  const value = slug.trim();
  if (value.length === 0 || value.length > 96 || !SLUG_RE.test(value)) {
    return null;
  }
  return value;
}

/**
 * Deterministic frame order: filenames sorted ascending with numeric awareness,
 * so `frame-2.webp` comes before `frame-10.webp`. Ties fall back to the raw
 * name and keep the incoming (upload) order stable.
 */
export function compareSpinFileNames(left: string, right: string): number {
  const normalizedLeft = left.normalize('NFC').toLowerCase();
  const normalizedRight = right.normalize('NFC').toLowerCase();
  const primary = normalizedLeft.localeCompare(normalizedRight, 'en', {
    numeric: true,
    sensitivity: 'base',
  });
  return primary !== 0 ? primary : left.localeCompare(right, 'en');
}

export function orderSpinFiles<T extends { name: string }>(files: readonly T[]): T[] {
  return [...files].sort((left, right) => compareSpinFileNames(left.name, right.name));
}

export function validateSpinFrameCount(count: number): { ok: true } | { ok: false; message: string } {
  if (!Number.isInteger(count) || count < SPIN_UPLOAD_MIN_FRAMES || count > SPIN_UPLOAD_MAX_FRAMES) {
    return {
      ok: false,
      message: `تعداد تصویرهای چرخش ۳۶۰ باید بین ۱۲ تا ۳۶ باشد (Spin sequence must contain ${SPIN_UPLOAD_MIN_FRAMES} to ${SPIN_UPLOAD_MAX_FRAMES} frames; got ${count}).`,
    };
  }
  return { ok: true };
}

export function validateSpinAspect(
  width: number,
  height: number,
  fileName?: string,
): { ok: true } | { ok: false; message: string } {
  const label = fileName ? `«${fileName}»` : 'تصویر';
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
    return {
      ok: false,
      message: `${label} ابعاد معتبری ندارد (invalid image dimensions).`,
    };
  }
  const ratio = width / height;
  const drift = Math.abs(ratio - SPIN_FRAME_ASPECT) / SPIN_FRAME_ASPECT;
  if (drift > SPIN_ASPECT_TOLERANCE) {
    return {
      ok: false,
      message: `${label} باید نسبت ۴:۵ داشته باشد (${width}×${height}); only 4:5 editorial frames are accepted.`,
    };
  }
  return { ok: true };
}

export function validateSpinMime(mime: string): mime is SpinUploadMime {
  return (SPIN_ALLOWED_MIMES as readonly string[]).includes(mime);
}

export function spinFrameFileName(index: number): string {
  return `frame-${String(index + 1).padStart(2, '0')}.webp`;
}

/** Storage path relative to the commerce app root, e.g. `seed-media/spin/slug/frame-01.webp`. */
export function spinFrameStoragePath(slug: string, index: number): string {
  return `${SPIN_MEDIA_RELATIVE_DIR}/${slug}/${spinFrameFileName(index)}`;
}

/** Public storefront URL, served by `GET /media/spin/…`. */
export function spinFramePublicUrl(slug: string, index: number): string {
  return `${SPIN_PUBLIC_BASE}/${slug}/${spinFrameFileName(index)}`;
}

/**
 * Validates a stored spin sequence submitted for product creation: every URL
 * must be exactly the frame URL this pipeline would produce for that slug, in
 * contiguous order from frame 1. Empty/absent means "no spin view".
 */
export function validateSpinFrameReferences(
  slug: string,
  frames: readonly string[] | undefined,
): { ok: true } | { ok: false; message: string } {
  if (frames === undefined || frames.length === 0) {
    return { ok: true };
  }
  const safeSlug = sanitizeSpinSlug(slug);
  if (safeSlug === null) {
    return { ok: false, message: 'نشانی محصول برای پوشهٔ تصویرهای چرخش معتبر نیست (invalid product slug).' };
  }
  const count = validateSpinFrameCount(frames.length);
  if (!count.ok) {
    return count;
  }
  for (let index = 0; index < frames.length; index += 1) {
    const expected = spinFramePublicUrl(safeSlug, index);
    if (frames[index] !== expected) {
      return {
        ok: false,
        message: `ترتیب یا مسیر تصویرهای چرخش معتبر نیست؛ قاب ${index + 1} باید ${expected} باشد (unexpected spin frame path or order).`,
      };
    }
  }
  return { ok: true };
}
