'use client';

import { Plus, Trash2 } from 'lucide-react';
import type { Route } from 'next';
import { useRouter } from 'next/navigation';
import { useState } from 'react';

import {
  SellerImagePicker,
  type SellerImageValue,
} from '@/components/seller/seller-image-picker';
import { Banner, Card, CardHeader, Field, buttonClass, inputClass } from '@/components/ui/primitives';
import { formatCountFa } from '@/lib/format';
import { SELLER_PRODUCT_MAX_VARIANTS } from '@/lib/seller-products';
import {
  createSellerProductAction,
  deleteSellerDraftAction,
  updateSellerProductAction,
} from '@/server/actions/seller-products';

/**
 * D-205 Phase 2 — the seller product form for a DRAFT (create or edit).
 *
 * One column, label above field, full-width primary button at the bottom, and
 * every control at least 48px high. The form sends ONLY the seller-editable
 * values (title, description, category, fabric, season, price, colour/size rows,
 * images): the vendor id, product status, approval/review fields and SKUs are
 * NEVER in the payload — the server derives/generates them.
 *
 * Two ways out: «ذخیره پیش‌نویس» keeps the product a draft (no approval), and
 * «ذخیره و ارسال برای تأیید» saves and opens the CREATE request. While a
 * request is pending the edit page renders a read-only view instead of this
 * form, so the owner always reviews what was submitted.
 */

export interface SellerProductFormVariantValue {
  key: string;
  colorName: string;
  size: string;
  stock: string;
}

export interface SellerProductFormInitial {
  title: string;
  descriptionRaw: string;
  categoryId: string;
  fabricType: string;
  season: string;
  basePrice: string;
  variants: SellerProductFormVariantValue[];
  images: SellerImageValue[];
}

function nextKey(): string {
  return `row-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export function SellerProductForm({
  mode,
  productId,
  initial,
  categories,
  colors,
  sizes,
  uploadAllowed,
  rejectReason = null,
}: {
  mode: 'create' | 'edit';
  productId?: string;
  initial: SellerProductFormInitial;
  categories: Array<{ id: string; name: string }>;
  colors: Array<{ name: string }>;
  sizes: string[];
  uploadAllowed: boolean;
  rejectReason?: string | null;
}) {
  const router = useRouter();
  const [title, setTitle] = useState(initial.title);
  const [descriptionRaw, setDescriptionRaw] = useState(initial.descriptionRaw);
  const [categoryId, setCategoryId] = useState(initial.categoryId);
  const [fabricType, setFabricType] = useState(initial.fabricType);
  const [season, setSeason] = useState(initial.season);
  const [basePrice, setBasePrice] = useState(initial.basePrice);
  const [variants, setVariants] = useState<SellerProductFormVariantValue[]>(initial.variants);
  const [images, setImages] = useState<SellerImageValue[]>(initial.images);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [issues, setIssues] = useState<Record<string, string>>({});
  const [confirmDelete, setConfirmDelete] = useState(false);

  function updateVariant(key: string, patch: Partial<SellerProductFormVariantValue>) {
    setVariants((current) => current.map((row) => (row.key === key ? { ...row, ...patch } : row)));
  }

  function addVariant() {
    if (variants.length >= SELLER_PRODUCT_MAX_VARIANTS) {
      return;
    }
    setVariants((current) => [
      ...current,
      { key: nextKey(), colorName: '', size: '', stock: '0' },
    ]);
  }

  function removeVariant(key: string) {
    setVariants((current) => current.filter((row) => row.key !== key));
  }

  function payload() {
    return {
      title,
      descriptionRaw,
      categoryId,
      fabricType,
      season,
      basePrice: basePrice.trim() === '' ? null : Number(basePrice),
      variants: variants.map((row) => ({
        colorName: row.colorName,
        size: row.size,
        stockQuantity: row.stock.trim() === '' ? null : Number(row.stock),
      })),
      images: images.map((image) => ({
        storagePath: image.storagePath,
        publicUrl: image.publicUrl,
        thumbnailPath: image.thumbnailPath ?? null,
        thumbnailUrl: image.thumbnailUrl ?? null,
      })),
    };
  }

  function applyFailure(message: string, rawIssues: Array<{ field: string; message: string }> = []) {
    setError(message);
    setSuccess(null);
    const next: Record<string, string> = {};
    for (const item of rawIssues) {
      if (!(item.field in next)) {
        next[item.field] = item.message;
      }
    }
    setIssues(next);
  }

  async function save(submit: boolean) {
    if (busy) {
      return;
    }
    setBusy(true);
    setError(null);
    setSuccess(null);
    setIssues({});
    try {
      const result =
        mode === 'create'
          ? await createSellerProductAction({ product: payload(), submit })
          : await updateSellerProductAction({ productId: productId as string, product: payload(), submit });
      if (!result.ok) {
        applyFailure(result.message, result.issues ?? []);
        return;
      }
      if (mode === 'create') {
        router.push(`/seller/products/${result.data.productId}` as Route);
        router.refresh();
        return;
      }
      if (result.data.submitted) {
        setSuccess('محصول ذخیره و برای تأیید مالک ارسال شد.');
      } else if (result.data.message) {
        setError(result.data.message);
      } else {
        setSuccess('پیش‌نویس ذخیره شد.');
      }
      router.refresh();
    } catch {
      applyFailure('ذخیرهٔ محصول انجام نشد؛ دوباره تلاش کنید.');
    } finally {
      setBusy(false);
    }
  }

  async function removeDraft() {
    if (busy || mode !== 'edit' || productId === undefined) {
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const result = await deleteSellerDraftAction({ productId });
      if (!result.ok) {
        applyFailure(result.message);
        return;
      }
      router.push('/seller/products' as Route);
      router.refresh();
    } catch {
      applyFailure('حذف پیش‌نویس انجام نشد؛ دوباره تلاش کنید.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <form
      method="post"
      noValidate
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        void save(false);
      }}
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
      {rejectReason !== null && rejectReason !== '' ? (
        <Banner tone="warning" title="درخواست قبلی رد شد">
          دلیل مالک: {rejectReason}
        </Banner>
      ) : null}

      <Field label="عنوان محصول" htmlFor="seller-product-title" required error={issues.title}>
        <input
          id="seller-product-title"
          className={`${inputClass} min-h-12 seller-target`}
          value={title}
          onChange={(event) => setTitle(event.target.value)}
        />
      </Field>

      <Field label="دسته" htmlFor="seller-product-category" required error={issues.categoryId}>
        <select
          id="seller-product-category"
          className={`${inputClass} min-h-12 seller-target`}
          value={categoryId}
          onChange={(event) => setCategoryId(event.target.value)}
        >
          <option value="">انتخاب دسته</option>
          {categories.map((category) => (
            <option key={category.id} value={category.id}>
              {category.name}
            </option>
          ))}
        </select>
      </Field>

      <div className="grid grid-cols-1 gap-4">
        <Field label="نوع پارچه" htmlFor="seller-product-fabric" required error={issues.fabricType}>
          <input
            id="seller-product-fabric"
            className={`${inputClass} min-h-12 seller-target`}
            value={fabricType}
            onChange={(event) => setFabricType(event.target.value)}
          />
        </Field>
        <Field label="فصل" htmlFor="seller-product-season" required error={issues.season}>
          <input
            id="seller-product-season"
            className={`${inputClass} min-h-12 seller-target`}
            value={season}
            onChange={(event) => setSeason(event.target.value)}
          />
        </Field>
      </div>

      <Field
        label="قیمت (تومان)"
        htmlFor="seller-product-price"
        required
        error={issues.basePrice}
        hint="قیمت به تومان؛ اگر این محصول فعال باشد، تغییر قیمت پس از تأیید مالک اعمال می‌شود."
      >
        <input
          id="seller-product-price"
          type="number"
          min={1}
          inputMode="numeric"
          dir="ltr"
          className={`${inputClass} min-h-12 seller-target`}
          value={basePrice}
          onChange={(event) => setBasePrice(event.target.value)}
        />
      </Field>

      <Field
        label="توضیحات محصول"
        htmlFor="seller-product-description"
        required
        error={issues.descriptionRaw}
      >
        <textarea
          id="seller-product-description"
          rows={5}
          className={`${inputClass} min-h-12 seller-target`}
          value={descriptionRaw}
          onChange={(event) => setDescriptionRaw(event.target.value)}
        />
      </Field>

      <Card>
        <CardHeader title="تصویرها" size="section" />
        <div className="flex flex-col gap-cp-md">
        {issues.images ? (
          <p role="alert" className="text-cp-caption font-medium text-danger">
            {issues.images}
          </p>
        ) : null}
        <SellerImagePicker
          images={images}
          imagesChange={setImages}
          uploadAllowed={uploadAllowed}
          disabled={busy}
        />
        </div>
      </Card>

      <Card>
        <CardHeader title="رنگ‌ها، سایزها و موجودی" size="section" />
        <div className="flex flex-col gap-cp-md">
        {issues.variants ? (
          <p role="alert" className="text-cp-caption font-medium text-danger">
            {issues.variants}
          </p>
        ) : null}

        {variants.length === 0 ? (
          <p className="rounded-cp border border-dashed border-edge-strong bg-surface-muted p-3 text-cp-caption text-ink-muted">
            حداقل یک ترکیب رنگ و سایز اضافه کنید.
          </p>
        ) : null}

        {variants.map((row, index) => (
          <div
            key={row.key}
            className="flex flex-col gap-cp-xs rounded-cp-sm border border-edge bg-surface-muted p-cp-sm"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-cp-caption text-ink-muted">
                سطر {formatCountFa(index + 1)}
              </span>
              <button
                type="button"
                className={`${buttonClass.neutral} min-h-12 seller-target`}
                disabled={busy}
                onClick={() => removeVariant(row.key)}
              >
                <Trash2 aria-hidden="true" size={16} /> حذف سطر
              </button>
            </div>
            <Field
              label="رنگ"
              htmlFor={`seller-variant-color-${index}`}
              required
              error={issues[`variants.${index}.colorName`]}
            >
              <select
                id={`seller-variant-color-${index}`}
                className={`${inputClass} min-h-12 seller-target`}
                value={row.colorName}
                onChange={(event) => updateVariant(row.key, { colorName: event.target.value })}
              >
                <option value="">انتخاب رنگ</option>
                {colors.map((color) => (
                  <option key={color.name} value={color.name}>
                    {color.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field
              label="سایز"
              htmlFor={`seller-variant-size-${index}`}
              required
              error={issues[`variants.${index}.size`]}
            >
              <select
                id={`seller-variant-size-${index}`}
                className={`${inputClass} min-h-12 seller-target`}
                value={row.size}
                onChange={(event) => updateVariant(row.key, { size: event.target.value })}
              >
                <option value="">انتخاب سایز</option>
                {sizes.map((size) => (
                  <option key={size} value={size}>
                    {size}
                  </option>
                ))}
              </select>
            </Field>
            <Field
              label="موجودی"
              htmlFor={`seller-variant-stock-${index}`}
              required
              error={issues[`variants.${index}.stockQuantity`]}
            >
              <input
                id={`seller-variant-stock-${index}`}
                type="number"
                min={0}
                inputMode="numeric"
                dir="ltr"
                className={`${inputClass} min-h-12 seller-target`}
                value={row.stock}
                onChange={(event) => updateVariant(row.key, { stock: event.target.value })}
              />
            </Field>
          </div>
        ))}

        <button
          type="button"
          className={`${buttonClass.secondary} min-h-12 seller-target w-full`}
          disabled={busy || variants.length >= SELLER_PRODUCT_MAX_VARIANTS}
          onClick={addVariant}
        >
          <Plus aria-hidden="true" size={16} /> افزودن رنگ و سایز
        </button>
        </div>
      </Card>

      <div className="flex flex-col gap-3">
        <button
          type="button"
          className={`${buttonClass.secondary} min-h-12 seller-target w-full`}
          disabled={busy}
          onClick={() => void save(false)}
        >
          {busy ? 'در حال ذخیره…' : 'ذخیره پیش‌نویس'}
        </button>
        <button
          type="button"
          className={`${buttonClass.primary} min-h-12 seller-target w-full`}
          disabled={busy}
          onClick={() => void save(true)}
        >
          {busy ? 'در حال ذخیره…' : 'ذخیره و ارسال برای تأیید'}
        </button>

        {mode === 'edit' ? (
          confirmDelete ? (
            <div className="flex flex-col gap-2 rounded-cp border border-danger/50 bg-danger/5 p-3">
              <p className="text-cp-label font-medium text-ink">
                این پیش‌نویس حذف شود؟ این کار برگشت‌پذیر نیست.
              </p>
              <button
                type="button"
                className={`${buttonClass.destructive} min-h-12 seller-target w-full`}
                disabled={busy}
                onClick={() => void removeDraft()}
              >
                تأیید حذف پیش‌نویس
              </button>
              <button
                type="button"
                className={`${buttonClass.neutral} min-h-12 seller-target w-full`}
                disabled={busy}
                onClick={() => setConfirmDelete(false)}
              >
                انصراف
              </button>
            </div>
          ) : (
            <button
              type="button"
              className={`${buttonClass.ghostDanger} min-h-12 seller-target w-full`}
              disabled={busy}
              onClick={() => setConfirmDelete(true)}
            >
              حذف پیش‌نویس
            </button>
          )
        ) : null}
      </div>
    </form>
  );
}
