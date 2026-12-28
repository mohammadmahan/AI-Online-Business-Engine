'use client';

import { Trash2 } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useRef, useState } from 'react';

import { Banner, Field, buttonClass, inputClass } from '@/components/ui/primitives';
import { compressImage } from '@/lib/image';
import { saveSellerProfileAction } from '@/server/actions/seller-profile';

/**
 * D-205 Phase 1 — the seller's OWN shop-profile form (mobile first).
 *
 * One column, label above field, full-width primary button at the bottom, and
 * every control at least 48px high (`min-h-12 seller-target`). The shop name, address,
 * description and optional image are the ONLY fields submitted; slug, phone,
 * status and commission are not in the payload and the server action derives
 * the seller id from the verified session — no seller/user id is ever sent by
 * this component.
 *
 * The image is chosen from the phone's camera or gallery
 * (`input[type=file][accept=image/*]`), compressed in the browser with the
 * existing `compressImage` helper (longest edge capped at 1,600px, aspect
 * ratio locked), uploaded to the seller-guarded `/api/seller/media` route
 * (the existing local media pipeline), and only the stored `storagePath` /
 * `publicUrl` pair is submitted. The server re-validates that reference with
 * the same stored-media gate the product gallery uses; a forged URL is refused.
 */

export interface SellerProfileInitial {
  shopName: string;
  address: string;
  description: string;
  imagePath: string | null;
  imageUrl: string | null;
}

export function SellerProfileForm({
  initial,
  uploadAllowed,
}: {
  initial: SellerProfileInitial;
  uploadAllowed: boolean;
}) {
  const router = useRouter();
  const fileInput = useRef<HTMLInputElement>(null);
  const [shopName, setShopName] = useState(initial.shopName);
  const [address, setAddress] = useState(initial.address);
  const [description, setDescription] = useState(initial.description);
  const [imagePath, setImagePath] = useState<string | null>(initial.imagePath);
  const [imageUrl, setImageUrl] = useState<string | null>(initial.imageUrl);
  const [previewDataUrl, setPreviewDataUrl] = useState<string | null>(null);
  const [issues, setIssues] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);

  async function handleImage(fileList: FileList | null) {
    const file = fileList?.[0];
    if (!file) {
      return;
    }
    setError(null);
    setSuccess(null);
    if (!file.type.startsWith('image/')) {
      setError('پروندهٔ انتخاب‌شده تصویر نیست.');
      return;
    }
    setUploading(true);
    try {
      const compressed = await compressImage(file);
      setPreviewDataUrl(compressed.dataUrl);
      if (!uploadAllowed) {
        setPreviewDataUrl(null);
        setError('بارگذاری تصویر در این نصب فعال نیست؛ تصویر ذخیره نشد.');
        return;
      }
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
        setPreviewDataUrl(null);
        setError('ارتباط با ذخیره‌سازی محلی رسانه برقرار نشد.');
        return;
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
        setPreviewDataUrl(null);
        setError(
          typeof record?.message === 'string' ? record.message : 'بارگذاری تصویر انجام نشد.',
        );
        return;
      }
      setImagePath(storagePath);
      setImageUrl(publicUrl);
      setPreviewDataUrl(null);
    } catch {
      setPreviewDataUrl(null);
      setError('فشرده‌سازی تصویر در این مرورگر انجام نشد؛ تصویر ذخیره نشد.');
    } finally {
      setUploading(false);
      if (fileInput.current) {
        fileInput.current.value = '';
      }
    }
  }

  function removeImage() {
    setPreviewDataUrl(null);
    setImagePath(null);
    setImageUrl(null);
    setError(null);
    setSuccess(null);
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || uploading) {
      return;
    }
    setBusy(true);
    setError(null);
    setSuccess(null);
    setIssues({});
    try {
      const formData = new FormData();
      formData.set('shopName', shopName);
      formData.set('address', address);
      formData.set('description', description);
      formData.set('imagePath', imagePath ?? '');
      formData.set('imageUrl', imageUrl ?? '');
      const result = await saveSellerProfileAction(formData);
      if (!result.ok) {
        setError(result.message);
        const next: Record<string, string> = {};
        for (const issue of result.issues ?? []) {
          if (!(issue.field in next)) {
            next[issue.field] = issue.message;
          }
        }
        setIssues(next);
        return;
      }
      setSuccess(result.message);
      router.refresh();
    } catch {
      setError('ذخیرهٔ پروفایل فروشگاه انجام نشد؛ دوباره تلاش کنید.');
    } finally {
      setBusy(false);
    }
  }

  const shownImageUrl = previewDataUrl ?? imageUrl;

  return (
    <form
      method="post"
      noValidate
      className="flex flex-col gap-4"
      onSubmit={(event) => void submit(event)}
    >
      {error === null ? null : (
        <Banner tone="danger" title="ذخیره انجام نشد">
          {error}
        </Banner>
      )}
      {success === null ? null : (
        <Banner tone="success" title="ذخیره شد">
          {success}
        </Banner>
      )}

      <Field label="نام فروشگاه" htmlFor="seller-shop-name" required error={issues.shopName}>
        <input
          id="seller-shop-name"
          name="shopName"
          className={`${inputClass} min-h-12 seller-target`}
          autoComplete="organization"
          value={shopName}
          onChange={(event) => setShopName(event.target.value)}
        />
      </Field>

      <Field
        label="نشانی فروشگاه"
        htmlFor="seller-shop-address"
        error={issues.address}
        hint="اختیاری — در پروفایل عمومی فروشگاه نمایش داده می‌شود."
      >
        <textarea
          id="seller-shop-address"
          name="address"
          rows={3}
          className={`${inputClass} min-h-12 seller-target`}
          value={address}
          onChange={(event) => setAddress(event.target.value)}
        />
      </Field>

      <Field
        label="توضیحات فروشگاه"
        htmlFor="seller-shop-description"
        error={issues.description}
        hint="اختیاری — معرفی کوتاه فروشگاه شما."
      >
        <textarea
          id="seller-shop-description"
          name="description"
          rows={4}
          className={`${inputClass} min-h-12 seller-target`}
          value={description}
          onChange={(event) => setDescription(event.target.value)}
        />
      </Field>

      <div className="flex flex-col gap-2">
        <p className="text-cp-label font-semibold leading-5 text-ink">
          تصویر فروشگاه{' '}
          <span className="text-cp-caption font-normal text-ink-muted">(اختیاری)</span>
        </p>

        {shownImageUrl === null ? (
          <p className="rounded-cp border border-dashed border-edge-strong bg-surface-muted p-3 text-cp-caption text-ink-muted">
            تصویری برای فروشگاه ثبت نشده است.
          </p>
        ) : (
          // A stored media URL (or the local preview of the chosen file);
          // the image is content-addressed on this origin, never a foreign URL.
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={shownImageUrl}
            alt="تصویر فروشگاه"
            className="h-36 w-full rounded-cp border border-edge object-cover"
          />
        )}

        {issues.imageUrl ? (
          <p className="text-cp-caption font-medium text-danger" role="alert">
            {issues.imageUrl}
          </p>
        ) : null}

        {uploadAllowed ? (
          <>
            <label
              htmlFor="seller-shop-image"
              className={`${buttonClass.secondary} min-h-12 seller-target w-full`}
            >
              {uploading ? 'در حال بارگذاری…' : 'انتخاب تصویر از دوربین یا گالری'}
            </label>
            <input
              ref={fileInput}
              id="seller-shop-image"
              type="file"
              accept="image/*"
              className="sr-only"
              disabled={uploading}
              onChange={(event) => void handleImage(event.target.files)}
            />
            <p className="text-cp-caption leading-6 text-ink-muted">
              تصویر در همین مرورگر فشرده (بلندترین ضلع حداکثر ۱٬۶۰۰ پیکسل) و سپس در انبار
              محلی رسانه ذخیره می‌شود.
            </p>
          </>
        ) : (
          <Banner tone="warning" title="بارگذاری تصویر در این نصب فعال نیست">
            ذخیره‌سازی محلی رسانه تنظیم نشده یا این یک بیلد تولیدی است؛ پروفایل بدون تصویر
            ذخیره می‌شود.
          </Banner>
        )}

        {shownImageUrl === null ? null : (
          <button
            type="button"
            className={`${buttonClass.secondary} min-h-12 seller-target w-full`}
            onClick={removeImage}
            disabled={uploading}
          >
            <Trash2 aria-hidden="true" size={16} /> حذف تصویر
          </button>
        )}
      </div>

      <button
        type="submit"
        className={`${buttonClass.primary} min-h-12 seller-target w-full`}
        disabled={busy || uploading}
      >
        {busy ? 'در حال ذخیره…' : 'ذخیرهٔ پروفایل فروشگاه'}
      </button>
    </form>
  );
}
