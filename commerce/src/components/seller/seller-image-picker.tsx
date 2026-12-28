'use client';

import { Trash2, Upload } from 'lucide-react';
import { useRef, useState } from 'react';

import { Banner, buttonClass } from '@/components/ui/primitives';
import { compressImage } from '@/lib/image';
import { SELLER_PRODUCT_MAX_IMAGES } from '@/lib/seller-products';

/**
 * D-205 Phase 2 — the seller product image picker (mobile first).
 *
 * Photos are chosen from the phone camera or gallery
 * (`input[type=file][accept=image/*]`), compressed in the browser with the
 * existing `compressImage` helper (longest edge capped at 1,600px, aspect ratio
 * locked), uploaded to the SELLER-GUARDED `POST /api/seller/media` (the same
 * local media pipeline the shop profile uses), and only the stored
 * `storagePath` / `publicUrl` pair is kept. The first image is the primary.
 *
 * The server re-validates every reference with `validateStoredImageReference`
 * before writing, so a forged URL never reaches `product_images`.
 */

export interface SellerImageValue {
  storagePath: string;
  publicUrl: string;
  thumbnailPath?: string | null;
  thumbnailUrl?: string | null;
}

export function SellerImagePicker({
  images,
  imagesChange,
  uploadAllowed,
  disabled = false,
}: {
  images: SellerImageValue[];
  imagesChange: (images: SellerImageValue[]) => void;
  uploadAllowed: boolean;
  disabled?: boolean;
}) {
  const fileInput = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  async function handleFiles(fileList: FileList | null) {
    if (!fileList || fileList.length === 0) {
      return;
    }
    setBusy(true);
    setNotice(null);
    const merged = [...images];
    try {
      for (const file of Array.from(fileList)) {
        if (merged.length >= SELLER_PRODUCT_MAX_IMAGES) {
          setNotice(`حداکثر ${SELLER_PRODUCT_MAX_IMAGES} تصویر برای محصول انتخاب میشود.`);
          break;
        }
        if (!file.type.startsWith('image/')) {
          setNotice(`پروندهٔ «${file.name}» تصویر نیست و نادیده گرفته شد.`);
          continue;
        }
        if (!uploadAllowed) {
          setNotice('بارگذاری تصویر در این نصب فعال نیست؛ تصویر ذخیره نشد.');
          break;
        }
        const compressed = await compressImage(file);
        const blob = await (await fetch(compressed.dataUrl)).blob();
        const body = new FormData();
        body.set(
          'file',
          new File([blob], `${file.name.replace(/\.[^.]+$/, '')}.jpg`, {
            type: blob.type || 'image/jpeg',
          }),
        );
        let response: Response;
        try {
          response = await fetch('/api/seller/media', { method: 'POST', body });
        } catch {
          setNotice('ارتباط با ذخیره‌سازی محلی رسانه برقرار نشد.');
          break;
        }
        const data: unknown = await response.json().catch(() => null);
        const record =
          typeof data === 'object' && data !== null ? (data as Record<string, unknown>) : null;
        const storagePath = record?.storagePath;
        const publicUrl = record?.publicUrl;
        if (
          !response.ok ||
          record?.ok !== true ||
          typeof storagePath !== 'string' ||
          typeof publicUrl !== 'string'
        ) {
          setNotice(
            typeof record?.message === 'string'
              ? record.message
              : `بارگذاری «${file.name}» انجام نشد.`,
          );
          break;
        }
        const variants =
          typeof record.variants === 'object' && record.variants !== null
            ? (record.variants as Record<string, unknown>)
            : null;
        const thumbnail =
          typeof variants?.thumbnail === 'object' && variants.thumbnail !== null
            ? (variants.thumbnail as Record<string, unknown>)
            : null;
        const thumbnailPath = thumbnail?.storagePath;
        const thumbnailUrl = thumbnail?.publicUrl;
        merged.push({
          storagePath,
          publicUrl,
          ...(typeof thumbnailPath === 'string' && typeof thumbnailUrl === 'string'
            ? { thumbnailPath, thumbnailUrl }
            : {}),
        });
        imagesChange([...merged]);
      }
    } catch {
      setNotice('فشرده‌سازی یا بارگذاری تصویر در این مرورگر انجام نشد.');
    } finally {
      setBusy(false);
      if (fileInput.current) {
        fileInput.current.value = '';
      }
    }
  }

  return (
    <div className="flex flex-col gap-2">
      {notice === null ? null : (
        <Banner tone="warning" title="تصویر اضافه نشد">
          {notice}
        </Banner>
      )}

      {images.length === 0 ? (
        <p className="rounded-cp border border-dashed border-edge-strong bg-surface-muted p-3 text-cp-caption text-ink-muted">
          تصویری برای محصول انتخاب نشده است؛ تصویر اختیاری است.
        </p>
      ) : (
        <ul className="flex flex-col gap-2">
          {images.map((image, index) => (
            <li
              key={`${image.storagePath}-${index}`}
              className="flex items-center gap-3 rounded-cp border border-edge bg-surface p-2"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={image.thumbnailUrl ?? image.publicUrl}
                alt={`تصویر ${index + 1} محصول`}
                className="h-16 w-16 shrink-0 rounded-cp border border-edge object-cover"
              />
              <span className="min-w-0 flex-1 text-cp-caption leading-6 text-ink-muted">
                {index === 0 ? 'تصویر اصلی' : `تصویر ${index + 1}`}
              </span>
              <button
                type="button"
                className={`${buttonClass.neutral} min-h-12 seller-target`}
                disabled={disabled || busy}
                aria-label={`حذف تصویر ${index + 1}`}
                onClick={() => imagesChange(images.filter((_, position) => position !== index))}
              >
                <Trash2 aria-hidden="true" size={16} />
              </button>
            </li>
          ))}
        </ul>
      )}

      <label
        htmlFor="seller-product-images-input"
        className={`${buttonClass.secondary} min-h-12 seller-target w-full ${disabled || busy || !uploadAllowed ? 'pointer-events-none opacity-55' : ''}`}
      >
        <Upload aria-hidden="true" size={16} />
        {busy ? 'در حال آماده‌سازی و بارگذاری…' : 'افزودن تصویر از دوربین یا گالری'}
      </label>
      <input
        ref={fileInput}
        id="seller-product-images-input"
        type="file"
        accept="image/*"
        multiple
        className="sr-only"
        disabled={disabled || busy || !uploadAllowed}
        onChange={(event) => void handleFiles(event.target.files)}
      />
      {uploadAllowed ? (
        <p className="text-cp-caption leading-6 text-ink-muted">
          تصویر در همین مرورگر فشرده (بلندترین ضلع حداکثر ۱٬۶۰۰ پیکسل) و سپس در انبار محلی
          رسانه ذخیره می‌شود. حداکثر ۸ تصویر؛ تصویر اول تصویر اصلی است.
        </p>
      ) : (
        <Banner tone="warning" title="بارگذاری تصویر در این نصب فعال نیست">
          ذخیره‌سازی محلی رسانه تنظیم نشده یا این یک بیلد تولیدی است؛ محصول بدون تصویر
          ذخیره می‌شود.
        </Banner>
      )}
    </div>
  );
}
