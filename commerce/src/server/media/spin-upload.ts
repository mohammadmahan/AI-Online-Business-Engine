import { isUuid } from '@/lib/validation';
import {
  MAX_SPIN_FRAME_BYTES,
  SPIN_UPLOAD_MAX_FRAMES,
  SpinUploadError,
  orderSpinFiles,
  sanitizeSpinSlug,
  validateSpinFrameCount,
} from '@/lib/spin-upload';

import {
  isProductionEnvironment,
  type MediaEnvironment,
} from '../media';
import type { CommerceRepository } from '../repository';
import { resolveSpinMediaRoot, storeSpinSequence } from './spin';

/**
 * `POST /api/admin/media?kind=spin` — the LOCAL 360° spin batch upload edge.
 *
 * Contract:
 *  - multipart/form-data with 12–36 `files` entries (JPEG or WebP, 4:5);
 *  - frames are ordered by filename (numeric-aware) before processing;
 *  - every frame is validated (format, decodability, aspect ratio) and
 *    cropped/resized in memory BEFORE the first file is written, so a refused
 *    batch leaves the stored sequence and the database unchanged;
 *  - files are stored at `seed-media/spin/<product-slug>/frame-NN.webp`;
 *  - when `productId` is supplied, the product must exist and its
 *    `spin_frames` JSON array is replaced with the new ordered public URLs;
 *  - when only `slug` is supplied (create form before the product row exists),
 *    the frames are stored under that slug and returned for the create payload.
 *
 * Same local-only gate as the ordinary media edge: disabled in production and
 * unless `MEDIA_LOCAL_UPLOAD_ENABLED=true`.
 */

const MAX_REQUEST_BYTES = SPIN_UPLOAD_MAX_FRAMES * MAX_SPIN_FRAME_BYTES + 1024 * 1024;

export interface SpinUploadDeps {
  /** Injected in tests; the route passes the live repository. */
  repository?: Pick<
    CommerceRepository,
    'findProductIdBySlug' | 'getProductForEdit' | 'updateProductSpinFrames'
  > | null;
  env?: MediaEnvironment;
  /** Overrides the storage root (`seed-media/spin` by default); tests use a temp dir. */
  spinRoot?: string | null;
}

function json(status: number, body: Record<string, unknown>): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
      'x-content-type-options': 'nosniff',
    },
  });
}

function failure(status: number, code: string, message: string, field?: string): Response {
  return json(status, { ok: false, code, message, ...(field ? { field } : {}) });
}

function isFileLike(value: unknown): value is File {
  return (
    typeof value === 'object' &&
    value !== null &&
    'arrayBuffer' in value &&
    'size' in value &&
    'type' in value &&
    'name' in value
  );
}

export async function handleSpinUploadRequest(
  request: Request,
  deps: SpinUploadDeps = {},
): Promise<Response> {
  const env = deps.env ?? process.env;

  if (request.method !== 'POST') {
    return failure(405, 'METHOD_NOT_ALLOWED', 'فقط POST پذیرفته می‌شود.');
  }

  if (isProductionEnvironment(env) || env.MEDIA_LOCAL_UPLOAD_ENABLED !== 'true') {
    return failure(404, 'NOT_FOUND', 'نشانی پیدا نشد.');
  }

  const declaredLength = Number(request.headers.get('content-length') ?? '');
  if (Number.isFinite(declaredLength) && declaredLength > MAX_REQUEST_BYTES) {
    return failure(413, 'FRAME_TOO_LARGE', 'حجم درخواست بیش از حد مجاز است.');
  }

  const contentType = request.headers.get('content-type') ?? '';
  if (!contentType.toLowerCase().startsWith('multipart/form-data')) {
    return failure(400, 'INVALID_REQUEST', 'بدنهٔ درخواست باید multipart/form-data باشد.');
  }

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return failure(400, 'INVALID_REQUEST', 'بدنهٔ درخواست خوانده نشد.');
  }

  const rawProductId = form.get('productId');
  const rawSlug = form.get('slug');
  const productId =
    typeof rawProductId === 'string' && rawProductId.trim() !== '' ? rawProductId.trim() : null;

  let slug: string;
  let persistProductId: string | null = null;
  if (productId !== null) {
    if (!isUuid(productId)) {
      return failure(400, 'INVALID_REQUEST', 'شناسهٔ محصول معتبر نیست (invalid product id).', 'productId');
    }
    const repository = deps.repository ?? null;
    if (repository === null) {
      return failure(503, 'STORAGE_UNAVAILABLE', 'اتصال به پایگاهِ دادهٔ مرجع تنظیم نشده است.');
    }
    const product = await repository.getProductForEdit(productId);
    if (product === null) {
      return failure(404, 'NOT_FOUND', 'این محصول پیدا نشد (product not found).', 'productId');
    }
    const safe = sanitizeSpinSlug(product.slug);
    if (safe === null) {
      return failure(400, 'INVALID_REQUEST', 'نشانی محصول برای پوشهٔ تصویرهای چرخش معتبر نیست.');
    }
    slug = safe;
    persistProductId = product.id;
  } else {
    const candidate = typeof rawSlug === 'string' ? sanitizeSpinSlug(rawSlug) : null;
    if (candidate === null) {
      return failure(
        400,
        'INVALID_REQUEST',
        'نشانی محصول (slug) برای پوشهٔ تصویرهای چرخش لازم و باید معتبر باشد.',
        'slug',
      );
    }
    const repository = deps.repository ?? null;
    if (repository === null) {
      return failure(503, 'STORAGE_UNAVAILABLE', 'اتصال به پایگاهِ دادهٔ مرجع تنظیم نشده است.');
    }
    // A create-mode upload writes into the slug's folder before the product row
    // exists. If the slug already belongs to a product, accepting the batch
    // would overwrite that product's stored frames without touching its row.
    const existingId = await repository.findProductIdBySlug(candidate);
    if (existingId !== null) {
      return failure(
        409,
        'SLUG_TAKEN',
        'این نشانی محصول قبلاً ثبت شده است؛ برای تغییر چرخش از صفحهٔ ویرایش همان محصول استفاده کنید (product slug already exists).',
        'slug',
      );
    }
    slug = candidate;
  }

  const rawFiles = form.getAll('files');
  if (rawFiles.length === 0 || !rawFiles.every(isFileLike)) {
    return failure(400, 'INVALID_REQUEST', 'فایل‌های تصویر با نام files لازم است.', 'files');
  }

  const count = validateSpinFrameCount(rawFiles.length);
  if (!count.ok) {
    return failure(400, 'OUT_OF_RANGE', count.message, 'files');
  }

  const ordered = orderSpinFiles(rawFiles);

  let spinRoot: string | null;
  try {
    spinRoot = deps.spinRoot === undefined ? resolveSpinMediaRoot(env) : deps.spinRoot;
  } catch {
    spinRoot = null;
  }
  if (spinRoot === null) {
    return failure(503, 'STORAGE_UNAVAILABLE', 'پوشهٔ ذخیره‌سازی چرخش تنظیم نشده است.');
  }

  const frames: Array<{ fileName: string; bytes: Uint8Array }> = [];
  try {
    for (const file of ordered) {
      if (file.size === 0) {
        throw new SpinUploadError(
          'CORRUPT_IMAGE',
          `«${file.name}» خالی است (empty image file).`,
          400,
        );
      }
      if (file.size > MAX_SPIN_FRAME_BYTES) {
        throw new SpinUploadError(
          'FRAME_TOO_LARGE',
          `حجم «${file.name}» بیش از ۵ مگابایت است (frame ${file.name} exceeds 5 MB).`,
          413,
        );
      }
      let bytes: Uint8Array;
      try {
        bytes = new Uint8Array(await file.arrayBuffer());
      } catch {
        throw new SpinUploadError(
          'CORRUPT_IMAGE',
          `محتوای «${file.name}» خوانده نشد (unreadable upload: ${file.name}).`,
          400,
        );
      }
      frames.push({ fileName: file.name, bytes });
    }

    const stored = await storeSpinSequence({ slug, frames, root: spinRoot });
    const urls = stored.frames.map((frame) => frame.publicUrl);

    if (persistProductId !== null) {
      const repository = deps.repository ?? null;
      if (repository === null) {
        return failure(503, 'STORAGE_UNAVAILABLE', 'اتصال به پایگاهِ دادهٔ مرجع تنظیم نشده است.');
      }
      const updated = await repository.updateProductSpinFrames(persistProductId, urls);
      if (!updated) {
        return failure(404, 'NOT_FOUND', 'این محصول پیدا نشد (product not found).', 'productId');
      }
    }

    return json(200, {
      ok: true,
      slug,
      frameCount: stored.frames.length,
      storageDirectory: stored.storageDirectory,
      frames: stored.frames,
      spinFrames: urls,
    });
  } catch (error) {
    if (error instanceof SpinUploadError) {
      return failure(error.status, error.code, error.message);
    }
    return failure(
      503,
      'STORAGE_UNAVAILABLE',
      'ذخیره‌سازی تصویرهای چرخش انجام نشد (could not store spin frames).',
    );
  }
}
