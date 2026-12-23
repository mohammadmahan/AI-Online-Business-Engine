'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';

import {
  SellerImagePicker,
  type SellerImageValue,
} from '@/components/seller/seller-image-picker';
import { Banner, Field, buttonClass, inputClass } from '@/components/ui/primitives';
import { formatCountFa, formatToman } from '@/lib/format';
import {
  requestPriceChangeAction,
  requestProductDeletionAction,
  requestStockChangeAction,
  saveSellerLiveDetailsAction,
} from '@/server/actions/seller-products';

/**
 * D-205 Phase 2 — the seller's edit surface for an ACTIVE (published) product.
 *
 * Three separate writes, each with its own rule:
 *  1. DETAILS (title, description, category, fabric, season, images) are saved
 *     directly — they are not live money/stock;
 *  2. PRICE and STOCK changes create `EDIT_PRICE` / `EDIT_STOCK` approval
 *     requests and the live product is NOT changed until the owner approves;
 *  3. DELETION creates a `DELETE` request (approval archives the product).
 *
 * While a request is PENDING, every control is disabled: the owner reviews
 * exactly what the seller submitted, and the database's one-pending-request
 * index refuses a second request anyway.
 */

export interface SellerActiveVariant {
  id: string;
  sku: string;
  colorName: string;
  size: string;
  stockQuantity: number;
}

export interface SellerActiveProductFormProps {
  productId: string;
  initial: {
    title: string;
    descriptionRaw: string;
    categoryId: string;
    fabricType: string;
    season: string;
    basePrice: number;
    images: SellerImageValue[];
    variants: SellerActiveVariant[];
  };
  categories: Array<{ id: string; name: string }>;
  uploadAllowed: boolean;
  /** True while a request is PENDING (all writes are disabled). */
  pending: boolean;
  /** The PENDING request's human summary, when pending is true. */
  pendingNote?: string | null;
  /** The owner's reason when the LATEST request was rejected (product still live). */
  lastRejectionReason?: string | null;
}

export function SellerActiveProductForm({
  productId,
  initial,
  categories,
  uploadAllowed,
  pending,
  pendingNote = null,
  lastRejectionReason = null,
}: SellerActiveProductFormProps) {
  const router = useRouter();
  const [title, setTitle] = useState(initial.title);
  const [descriptionRaw, setDescriptionRaw] = useState(initial.descriptionRaw);
  const [categoryId, setCategoryId] = useState(initial.categoryId);
  const [fabricType, setFabricType] = useState(initial.fabricType);
  const [season, setSeason] = useState(initial.season);
  const [images, setImages] = useState<SellerImageValue[]>(initial.images);
  const [price, setPrice] = useState(String(initial.basePrice));
  const [stocks, setStocks] = useState<Record<string, string>>(() =>
    Object.fromEntries(initial.variants.map((variant) => [variant.id, String(variant.stockQuantity)])),
  );

  const [busy, setBusy] = useState(false);
  const [detailsError, setDetailsError] = useState<string | null>(null);
  const [detailsSuccess, setDetailsSuccess] = useState<string | null>(null);
  const [detailsIssues, setDetailsIssues] = useState<Record<string, string>>({});
  const [priceError, setPriceError] = useState<string | null>(null);
  const [priceSuccess, setPriceSuccess] = useState<string | null>(null);
  const [stockError, setStockError] = useState<string | null>(null);
  const [stockSuccess, setStockSuccess] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [deleteSuccess, setDeleteSuccess] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const disabled = pending || busy;

  async function saveDetails() {
    if (disabled) {
      return;
    }
    setBusy(true);
    setDetailsError(null);
    setDetailsSuccess(null);
    setDetailsIssues({});
    try {
      const result = await saveSellerLiveDetailsAction({
        productId,
        details: {
          title,
          descriptionRaw,
          categoryId,
          fabricType,
          season,
          images: images.map((image) => ({
            storagePath: image.storagePath,
            publicUrl: image.publicUrl,
            thumbnailPath: image.thumbnailPath ?? null,
            thumbnailUrl: image.thumbnailUrl ?? null,
          })),
        },
      });
      if (!result.ok) {
        setDetailsError(result.message);
        const next: Record<string, string> = {};
        for (const issue of result.issues ?? []) {
          if (!(issue.field in next)) {
            next[issue.field] = issue.message;
          }
        }
        setDetailsIssues(next);
        return;
      }
      setDetailsSuccess('اطلاعات محصول ذخیره شد.');
      router.refresh();
    } catch {
      setDetailsError('ذخیرهٔ اطلاعات محصول انجام نشد؛ دوباره تلاش کنید.');
    } finally {
      setBusy(false);
    }
  }

  async function requestPrice() {
    if (disabled) {
      return;
    }
    setBusy(true);
    setPriceError(null);
    setPriceSuccess(null);
    try {
      const result = await requestPriceChangeAction({
        productId,
        basePrice: price.trim() === '' ? null : Number(price),
      });
      if (!result.ok) {
        setPriceError(result.message);
        return;
      }
      setPriceSuccess(
        'درخواست تغییر قیمت برای تأیید مالک ارسال شد؛ قیمت فعلی تا تأیید مالک تغییری نمی‌کند.',
      );
      router.refresh();
    } catch {
      setPriceError('ارسال درخواست تغییر قیمت انجام نشد؛ دوباره تلاش کنید.');
    } finally {
      setBusy(false);
    }
  }

  async function requestStock() {
    if (disabled) {
      return;
    }
    setBusy(true);
    setStockError(null);
    setStockSuccess(null);
    try {
      const result = await requestStockChangeAction({
        productId,
        items: initial.variants.map((variant) => {
          const raw = stocks[variant.id] ?? '';
          return {
            variantId: variant.id,
            stockQuantity: raw.trim() === '' ? null : Number(raw),
          };
        }),
      });
      if (!result.ok) {
        setStockError(result.message);
        return;
      }
      setStockSuccess(
        'درخواست تغییر موجودی برای تأیید مالک ارسال شد؛ موجودی فعلی تا تأیید مالک تغییری نمی‌کند.',
      );
      router.refresh();
    } catch {
      setStockError('ارسال درخواست تغییر موجودی انجام نشد؛ دوباره تلاش کنید.');
    } finally {
      setBusy(false);
    }
  }

  async function requestDelete() {
    if (disabled) {
      return;
    }
    setBusy(true);
    setDeleteError(null);
    setDeleteSuccess(null);
    try {
      const result = await requestProductDeletionAction({ productId });
      if (!result.ok) {
        setDeleteError(result.message);
        return;
      }
      setDeleteSuccess(
        'درخواست حذف محصول برای تأیید مالک ارسال شد؛ تا تأیید، محصول در فروشگاه می‌ماند.',
      );
      setConfirmDelete(false);
      router.refresh();
    } catch {
      setDeleteError('ارسال درخواست حذف انجام نشد؛ دوباره تلاش کنید.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-6">
      {pending ? (
        <Banner tone="warning" title="در انتظار تأیید مالک">
          {pendingNote ?? 'یک درخواست این محصول در صف بررسی مالک است.'} تا تعیین تکلیف آن،
          امکان تغییر نیست.
        </Banner>
      ) : null}
      {lastRejectionReason !== null && lastRejectionReason !== '' ? (
        <Banner tone="warning" title="آخرین درخواست شما رد شد">
          دلیل مالک: {lastRejectionReason}
        </Banner>
      ) : null}

      <section className="flex flex-col gap-4">
        <h2 className="text-cp-heading font-bold text-ink">اطلاعات محصول</h2>
        {detailsError === null ? null : (
          <Banner tone="danger" title="ذخیره انجام نشد">
            {detailsError}
          </Banner>
        )}
        {detailsSuccess === null ? null : (
          <Banner tone="success" title="ذخیره شد">
            {detailsSuccess}
          </Banner>
        )}

        <Field label="عنوان محصول" htmlFor="seller-live-title" required error={detailsIssues.title}>
          <input
            id="seller-live-title"
            className={`${inputClass} min-h-12 seller-target`}
            disabled={disabled}
            value={title}
            onChange={(event) => setTitle(event.target.value)}
          />
        </Field>

        <Field label="دسته" htmlFor="seller-live-category" required error={detailsIssues.categoryId}>
          <select
            id="seller-live-category"
            className={`${inputClass} min-h-12 seller-target`}
            disabled={disabled}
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

        <Field label="نوع پارچه" htmlFor="seller-live-fabric" required error={detailsIssues.fabricType}>
          <input
            id="seller-live-fabric"
            className={`${inputClass} min-h-12 seller-target`}
            disabled={disabled}
            value={fabricType}
            onChange={(event) => setFabricType(event.target.value)}
          />
        </Field>

        <Field label="فصل" htmlFor="seller-live-season" required error={detailsIssues.season}>
          <input
            id="seller-live-season"
            className={`${inputClass} min-h-12 seller-target`}
            disabled={disabled}
            value={season}
            onChange={(event) => setSeason(event.target.value)}
          />
        </Field>

        <Field
          label="توضیحات محصول"
          htmlFor="seller-live-description"
          required
          error={detailsIssues.descriptionRaw}
        >
          <textarea
            id="seller-live-description"
            rows={5}
            className={`${inputClass} min-h-12 seller-target`}
            disabled={disabled}
            value={descriptionRaw}
            onChange={(event) => setDescriptionRaw(event.target.value)}
          />
        </Field>

        <div className="flex flex-col gap-2">
          <h3 className="text-cp-label font-semibold text-ink">تصویرها</h3>
          {detailsIssues.images ? (
            <p role="alert" className="text-cp-caption font-medium text-danger">
              {detailsIssues.images}
            </p>
          ) : null}
          <SellerImagePicker
            images={images}
            imagesChange={setImages}
            uploadAllowed={uploadAllowed}
            disabled={disabled}
          />
        </div>

        <button
          type="button"
          className={`${buttonClass.primary} min-h-12 seller-target w-full`}
          disabled={disabled}
          onClick={() => void saveDetails()}
        >
          {busy ? 'در حال ذخیره…' : 'ذخیرهٔ اطلاعات محصول'}
        </button>
      </section>

      <section className="flex flex-col gap-4 rounded-cp border border-edge bg-surface p-4">
        <h2 className="text-cp-heading font-bold text-ink">تغییر قیمت</h2>
        <p className="text-cp-caption leading-5 text-ink-muted">
          قیمت فعلی: {formatToman(initial.basePrice)}. قیمت تازه پس از تأیید مالک در فروشگاه
          اعمال می‌شود.
        </p>
        {priceError === null ? null : (
          <Banner tone="danger" title="درخواست ثبت نشد">
            {priceError}
          </Banner>
        )}
        {priceSuccess === null ? null : (
          <Banner tone="success" title="درخواست ثبت شد">
            {priceSuccess}
          </Banner>
        )}
        <Field label="قیمت پیشنهادی (تومان)" htmlFor="seller-live-price">
          <input
            id="seller-live-price"
            type="number"
            min={1}
            inputMode="numeric"
            dir="ltr"
            className={`${inputClass} min-h-12 seller-target`}
            disabled={disabled}
            value={price}
            onChange={(event) => setPrice(event.target.value)}
          />
        </Field>
        <button
          type="button"
          className={`${buttonClass.secondary} min-h-12 seller-target w-full`}
          disabled={disabled}
          onClick={() => void requestPrice()}
        >
          ارسال درخواست تغییر قیمت
        </button>
      </section>

      <section className="flex flex-col gap-4 rounded-cp border border-edge bg-surface p-4">
        <h2 className="text-cp-heading font-bold text-ink">تغییر موجودی</h2>
        <p className="text-cp-caption leading-5 text-ink-muted">
          موجودی تازه فقط برای سطرهایی که تغییر کردهاند ثبت میشود و پس از تأیید مالک اعمال
          میشود.
        </p>
        {stockError === null ? null : (
          <Banner tone="danger" title="درخواست ثبت نشد">
            {stockError}
          </Banner>
        )}
        {stockSuccess === null ? null : (
          <Banner tone="success" title="درخواست ثبت شد">
            {stockSuccess}
          </Banner>
        )}
        <ul className="flex flex-col gap-3">
          {initial.variants.map((variant, index) => (
            <li
              key={variant.id}
              className="flex flex-col gap-2 rounded-cp border border-edge bg-canvas p-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-cp-label font-medium text-ink">
                  {variant.colorName} — {variant.size}
                </span>
                <span className="text-cp-caption text-ink-muted">
                  موجودی فعلی: {formatCountFa(variant.stockQuantity)}
                </span>
              </div>
              <Field
                label="موجودی پیشنهادی"
                htmlFor={`seller-live-stock-${index}`}
                required
              >
                <input
                  id={`seller-live-stock-${index}`}
                  type="number"
                  min={0}
                  inputMode="numeric"
                  dir="ltr"
                  className={`${inputClass} min-h-12 seller-target`}
                  disabled={disabled}
                  value={stocks[variant.id] ?? ''}
                  onChange={(event) =>
                    setStocks((current) => ({ ...current, [variant.id]: event.target.value }))
                  }
                />
              </Field>
            </li>
          ))}
        </ul>
        <button
          type="button"
          className={`${buttonClass.secondary} min-h-12 seller-target w-full`}
          disabled={disabled}
          onClick={() => void requestStock()}
        >
          ارسال درخواست تغییر موجودی
        </button>
      </section>

      <section className="flex flex-col gap-3 rounded-cp border border-danger/40 bg-danger/5 p-4">
        <h2 className="text-cp-heading font-bold text-ink">حذف محصول</h2>
        <p className="text-cp-caption leading-5 text-ink-muted">
          با تأیید مالک، محصول از فروشگاه عمومی برداشته میشود (بایگانی)؛ تاریخچهٔ سفارشها
          حفظ میشود. تا تأیید، محصول در فروشگاه میماند.
        </p>
        {deleteError === null ? null : (
          <Banner tone="danger" title="درخواست ثبت نشد">
            {deleteError}
          </Banner>
        )}
        {deleteSuccess === null ? null : (
          <Banner tone="success" title="درخواست ثبت شد">
            {deleteSuccess}
          </Banner>
        )}
        {confirmDelete ? (
          <div className="flex flex-col gap-2">
            <p className="text-cp-label font-medium text-ink">
              درخواست حذف این محصول برای مالک فرستاده شود؟
            </p>
            <button
              type="button"
              className={`${buttonClass.destructive} min-h-12 seller-target w-full`}
              disabled={disabled}
              onClick={() => void requestDelete()}
            >
              تأیید و ارسال درخواست حذف
            </button>
            <button
              type="button"
              className={`${buttonClass.neutral} min-h-12 seller-target w-full`}
              disabled={disabled}
              onClick={() => setConfirmDelete(false)}
            >
              انصراف
            </button>
          </div>
        ) : (
          <button
            type="button"
            className={`${buttonClass.ghostDanger} min-h-12 seller-target w-full`}
            disabled={disabled}
            onClick={() => setConfirmDelete(true)}
          >
            درخواست حذف محصول
          </button>
        )}
      </section>
    </div>
  );
}
