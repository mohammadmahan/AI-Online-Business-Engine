'use client';

import { Rotate3d, Upload } from 'lucide-react';
import { useRef, useState } from 'react';

import { formatCountFa } from '@/lib/format';
import {
  MAX_SPIN_FRAME_BYTES,
  SPIN_FRAME_HEIGHT,
  SPIN_FRAME_WIDTH,
  SPIN_UPLOAD_MAX_FRAMES,
  SPIN_UPLOAD_MIN_FRAMES,
  orderSpinFiles,
  sanitizeSpinSlug,
  validateSpinAspect,
  validateSpinFrameCount,
} from '@/lib/spin-upload';
import { cn } from '@/lib/utils';
import { Banner, Badge, buttonClass } from '@/components/ui/primitives';

/**
 * Merchant 360° spin sequence uploader.
 *
 * Client half of the browser validation; the server repeats every rule before
 * a byte is written. On selection the files are:
 *   1. ordered by filename (numeric-aware, so frame-2 sorts before frame-10);
 *   2. checked for count (12–36), JPEG/WebP magic bytes, size and decodability;
 *   3. checked for the editorial 4:5 aspect ratio.
 * A refusal names the offending file and writes nothing.
 *
 * Used by both product forms:
 *   - edit: `productId` — the upload edge stores the frames and replaces the
 *     product's `spin_frames` array immediately;
 *   - create: `slug` — frames are stored under that slug and returned in the
 *     create payload's `spinFrames`.
 */

async function isJpegOrWebp(file: File): Promise<boolean> {
  const header = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  const jpeg = header.length >= 3 && header[0] === 0xff && header[1] === 0xd8 && header[2] === 0xff;
  const webp =
    header.length >= 12 &&
    header[0] === 0x52 &&
    header[1] === 0x49 &&
    header[2] === 0x46 &&
    header[3] === 0x46 &&
    header[8] === 0x57 &&
    header[9] === 0x45 &&
    header[10] === 0x42 &&
    header[11] === 0x50;
  return jpeg || webp;
}

async function imageSize(file: File): Promise<{ width: number; height: number }> {
  if (typeof createImageBitmap === 'function') {
    const bitmap = await createImageBitmap(file);
    try {
      return { width: bitmap.width, height: bitmap.height };
    } finally {
      bitmap.close();
    }
  }
  const url = URL.createObjectURL(file);
  try {
    return await new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve({ width: img.naturalWidth, height: img.naturalHeight });
      img.onerror = () => reject(new Error('decode failed'));
      img.src = url;
    });
  } finally {
    URL.revokeObjectURL(url);
  }
}

function baseName(url: string): string {
  const part = url.split('/').pop() ?? url;
  return part;
}

export function SpinUploader({
  productId,
  slug,
  initialFrames = [],
  uploadBlocked = false,
  showBlockedBanner = true,
  onFramesChange,
}: {
  productId?: string;
  slug?: string;
  initialFrames?: readonly string[];
  uploadBlocked?: boolean;
  /** F-22 — the create form already shows one upload warning above. */
  showBlockedBanner?: boolean;
  onFramesChange?: (frames: string[]) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [frames, setFrames] = useState<string[]>([...initialFrames]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  // In the create form the parent keys this component by the slug and clears
  // its frame state when the slug changes, so frames always match the folder
  // they were stored under.

  async function handleFiles(fileList: FileList | null) {
    if (!fileList || fileList.length === 0) {
      return;
    }
    setBusy(true);
    setError(null);
    setSuccess(null);

    try {
      const ordered = orderSpinFiles(Array.from(fileList));
      const count = validateSpinFrameCount(ordered.length);
      if (!count.ok) {
        setError(count.message);
        return;
      }

      for (const file of ordered) {
        if (file.size === 0) {
          setError(`«${file.name}» خالی است (empty image file).`);
          return;
        }
        if (file.size > MAX_SPIN_FRAME_BYTES) {
          setError(`حجم «${file.name}» بیش از ۵ مگابایت است (frame ${file.name} exceeds 5 MB).`);
          return;
        }
        if (!(await isJpegOrWebp(file))) {
          setError(
            `«${file.name}» باید JPEG یا WebP باشد (${file.name}: only JPEG and WebP frames are accepted).`,
          );
          return;
        }
        let dimensions: { width: number; height: number };
        try {
          dimensions = await imageSize(file);
        } catch {
          setError(
            `«${file.name}» تصویر سالمی نیست یا خوانده نشد (corrupt or unreadable image: ${file.name}).`,
          );
          return;
        }
        const aspect = validateSpinAspect(dimensions.width, dimensions.height, file.name);
        if (!aspect.ok) {
          setError(aspect.message);
          return;
        }
      }

      const body = new FormData();
      if (productId !== undefined) {
        body.set('productId', productId);
      } else {
        const safeSlug = slug ? sanitizeSpinSlug(slug) : null;
        if (safeSlug === null) {
          setError('ابتدا نشانی محصول (slug) را به شکل معتبر وارد کنید (valid product slug required).');
          return;
        }
        body.set('slug', safeSlug);
      }
      for (const file of ordered) {
        body.append('files', file, file.name);
      }

      let response: Response;
      try {
        response = await fetch('/api/admin/media?kind=spin', { method: 'POST', body });
      } catch {
        setError('ارتباط با ذخیره‌سازی محلی رسانه برقرار نشد (upload request failed).');
        return;
      }

      const payload: unknown = await response.json().catch(() => null);
      const record =
        typeof payload === 'object' && payload !== null
          ? (payload as Record<string, unknown>)
          : null;
      const nextFrames = record?.spinFrames;
      if (
        !response.ok ||
        record?.ok !== true ||
        !Array.isArray(nextFrames) ||
        !nextFrames.every((frame): frame is string => typeof frame === 'string')
      ) {
        const message = typeof record?.message === 'string' ? record.message : null;
        setError(message ?? `بارگذاری تصویرهای چرخش انجام نشد (upload failed: HTTP ${response.status}).`);
        return;
      }

      setFrames(nextFrames);
      onFramesChange?.(nextFrames);
      const directory = typeof record?.storageDirectory === 'string' ? record.storageDirectory : '';
      setSuccess(
        `${formatCountFa(nextFrames.length)} تصویر چرخش ذخیره و به ${SPIN_FRAME_WIDTH}×${SPIN_FRAME_HEIGHT} پیکسل یکسان‌سازی شد${directory ? ` (${directory})` : ''}.`,
      );
    } finally {
      setBusy(false);
      if (inputRef.current) {
        inputRef.current.value = '';
      }
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <p className="text-cp-label text-ink-muted">
        دنبالهٔ مرتب ۱۲ تا ۳۶ تصویر JPEG یا WebP با نسبت ۴:۵ (مثلاً ۱۲۰۰×۱۵۰۰). ترتیب بر اساس نام
        پرونده (عددی) تعیین می‌شود؛ هر تصویر به {SPIN_FRAME_WIDTH}×{SPIN_FRAME_HEIGHT} برش داده
        می‌شود{uploadBlocked ? '.' : (
          <>
            {' '}و در <span className="cp-code">seed-media/spin/&lt;slug&gt;/</span> ذخیره می‌گردد.
          </>
        )}
      </p>

      {uploadBlocked && showBlockedBanner ? (
        <Banner tone="warning" title="بارگذاری فایل تصویر در این نصب فعال نیست">
          ذخیره‌سازی محلی رسانه پیکربندی نشده است یا این یک بیلد تولیدی است. بارگذاری تصویرهای چرخش
          ممکن نیست.
        </Banner>
      ) : null}

      <div className="flex flex-wrap items-center gap-3">
        <label className={cn(buttonClass.neutral, uploadBlocked && 'opacity-50')}>
          <Upload aria-hidden="true" size={16} /> انتخاب دستهٔ تصویرهای چرخش
          <input
            ref={inputRef}
            type="file"
            accept="image/jpeg,image/webp"
            multiple
            className="sr-only"
            disabled={busy || uploadBlocked}
            onChange={(event) => void handleFiles(event.target.files)}
          />
        </label>
        <span className="text-cp-caption text-ink-muted">
          {busy
            ? 'در حال بررسی و بارگذاری…'
            : `${SPIN_UPLOAD_MIN_FRAMES} تا ${SPIN_UPLOAD_MAX_FRAMES} تصویر، JPEG/WebP، نسبت ۴:۵، حداکثر ۵ مگابایت برای هر تصویر.`}
        </span>
      </div>

      {error ? (
        <p className="text-cp-label font-medium text-danger" role="alert">
          {error}
        </p>
      ) : null}

      {success ? (
        <Banner tone="success" title="تصویرهای چرخش ۳۶۰ ذخیره شد">
          {success}
        </Banner>
      ) : null}

      <section>
        <h3 className="flex items-center gap-2 text-cp-label font-semibold text-ink">
          <Rotate3d aria-hidden="true" size={16} />
          چرخش فعلی ({formatCountFa(frames.length)} تصویر)
        </h3>
        {frames.length === 0 ? (
          <p className="mt-2 rounded-cp border border-dashed border-edge-strong bg-surface-muted p-3 text-cp-label text-ink-muted">
            هنوز دنبالهٔ چرخشی ثبت نشده است؛ نمای ۳۶۰ درجه در فروشگاه نمایش داده نمی‌شود.
          </p>
        ) : (
          <ul className="mt-2 grid grid-cols-3 gap-2 sm:grid-cols-6 lg:grid-cols-8">
            {frames.map((url, index) => (
              <li
                key={`${url}-${index}`}
                className="flex flex-col gap-1 rounded-cp border border-edge p-1.5"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={url}
                  alt={`تصویر چرخش ${formatCountFa(index + 1)}`}
                  className="aspect-[4/5] w-full rounded-cp object-cover"
                />
                <span className="flex items-center justify-between gap-1 text-cp-caption text-ink-muted">
                  <Badge tone="neutral">{formatCountFa(index + 1)}</Badge>
                  <span className="truncate cp-code" dir="ltr">
                    {baseName(url)}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
