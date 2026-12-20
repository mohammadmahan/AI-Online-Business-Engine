'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';

import type { ProductUpdatePayload } from '@/contracts/catalog';
import {
  MAX_META_DESCRIPTION_CHARS,
  normalizeMetaDescription,
  sanitizeCopyText,
} from '@/lib/copy-text';
import { firstInvalidFieldId, focusFieldById } from '@/lib/form-focus';
import {
  PRODUCT_STATUSES,
  PRODUCT_STATUS_LABELS,
  type MerchantProductStatus,
} from '@/lib/product-status';
import { updateProductAction } from '@/server/actions/products';
import { CopyPreviewPanel } from '@/components/admin/copy-preview-panel';
import { SpinUploader } from '@/components/admin/spin-uploader';
import { Banner, Card, CardHeader, Field, buttonClass, inputClass } from '@/components/ui/primitives';

/**
 * D-172 §2.1 — the ADMIN EDIT form for an existing product.
 *
 * One product row, one server action. It deliberately omits variants, SKUs,
 * stock and photos: those have their own workflows (`/admin/inventory`,
 * `/admin/products/[id]/images`) and this page links to them instead of
 * duplicating them. Variants, inventory, media and orders are therefore preserved
 * by construction rather than by remembering not to touch them.
 *
 * On a refusal the submitted values stay in place (state is never reset) and the
 * server's Persian field messages are rendered next to their inputs with
 * `aria-invalid` / `aria-describedby`.
 */

export interface ProductEditInitialValues {
  id: string;
  categoryId: string;
  title: string;
  slug: string;
  basePrice: number;
  discountPrice: number | null;
  descriptionRaw: string;
  /** D-192 — stored SEO meta description; `null` when the storefront derives it. */
  metaDescription: string | null;
  fabricType: string;
  season: string;
  careInstructions: string | null;
  status: MerchantProductStatus;
  /** Ordered 360° frame URLs already stored for this product. */
  spinFrames?: readonly string[];
}

export interface ProductEditCategoryOption {
  id: string;
  name: string;
}

type Issue = { field: string; message: string };

/**
 * D-198 Milestone 3 (E-07) — the server's field names → the ids this form
 * renders. A refusal names a contract field, and only a table like this can turn
 * it into the input that has to receive focus after the errors are committed.
 */
export const EDIT_FIELD_IDS: Readonly<Record<string, string>> = {
  title: 'edit-title',
  slug: 'edit-slug',
  categoryId: 'edit-category',
  status: 'edit-status',
  basePrice: 'edit-base-price',
  discountPrice: 'edit-discount-price',
  fabricType: 'edit-fabric',
  season: 'edit-season',
  descriptionRaw: 'edit-raw',
  metaDescription: 'edit-meta-description',
  careInstructions: 'edit-care',
};

type Result =
  | { kind: 'idle' }
  | { kind: 'busy' }
  | { kind: 'ok' }
  | { kind: 'error'; message: string; issues: Issue[] };

export function ProductEditForm({
  product,
  categories,
  mediaUploadBlocked = false,
}: {
  product: ProductEditInitialValues;
  categories: ProductEditCategoryOption[];
  mediaUploadBlocked?: boolean;
}) {
  const [title, setTitle] = useState(product.title);
  const [slug, setSlug] = useState(product.slug);
  const [categoryId, setCategoryId] = useState(product.categoryId);
  const [basePrice, setBasePrice] = useState<number | ''>(product.basePrice);
  const [discountPrice, setDiscountPrice] = useState<number | ''>(product.discountPrice ?? '');
  const [descriptionRaw, setDescriptionRaw] = useState(product.descriptionRaw);
  const [metaDescription, setMetaDescription] = useState(product.metaDescription ?? '');
  /**
   * D-193 — the two copy values as they are in the database. The B7 apply
   * compares the current form text with this baseline and asks before it
   * overwrites an unsaved edit. It moves only on a successful save or apply.
   */
  const [savedCopy, setSavedCopy] = useState({
    descriptionRaw: product.descriptionRaw,
    metaDescription: product.metaDescription ?? '',
  });
  const [fabricType, setFabricType] = useState(product.fabricType);
  const [season, setSeason] = useState(product.season);
  const [careInstructions, setCareInstructions] = useState(product.careInstructions ?? '');
  const [status, setStatus] = useState<MerchantProductStatus>(product.status);
  const [result, setResult] = useState<Result>({ kind: 'idle' });

  const busy = result.kind === 'busy';
  const issues = result.kind === 'error' ? result.issues : [];
  const issueFor = (field: string): string | undefined =>
    issues.find((entry) => entry.field === field)?.message;

  /**
   * E-07 — set when a refusal arrives, consumed once the errors are in the DOM.
   * Without it focus stayed on `<body>` and a keyboard user had to tab from the
   * top of the form to reach the field the server named first.
   */
  const pendingFocus = useRef<string | null>(null);
  useEffect(() => {
    if (result.kind !== 'error') {
      return;
    }
    const target = pendingFocus.current;
    pendingFocus.current = null;
    focusFieldById(target);
  }, [result]);

  /** Any edit clears the previous refusal so a fixed field stops shouting. */
  function resetOnEdit() {
    if (result.kind === 'error') {
      setResult({ kind: 'idle' });
    }
  }

  async function submit() {
    if (busy) {
      return;
    }
    setResult({ kind: 'busy' });

    const payload: ProductUpdatePayload = {
      categoryId,
      title,
      slug,
      basePrice: basePrice === '' ? 0 : basePrice,
      discountPrice: discountPrice === '' ? null : discountPrice,
      descriptionRaw,
      // D-192: sent as typed; the server normalises it and turns a blank value
      // into null, the same way the copy-apply path does.
      metaDescription,
      fabricType,
      season,
      careInstructions: careInstructions.trim() === '' ? null : careInstructions,
      status,
    };

    let response;
    try {
      response = await updateProductAction({ productId: product.id, product: payload });
    } catch {
      setResult({
        kind: 'error',
        message: 'ذخیرهٔ تغییرات انجام نشد؛ ارتباط با سرور برقرار نشد. دوباره تلاش کنید.',
        issues: [],
      });
      return;
    }

    if (response.ok) {
      // The server stores the normalised text, so that is the new baseline.
      setSavedCopy({
        descriptionRaw: sanitizeCopyText(descriptionRaw) ?? '',
        metaDescription: normalizeMetaDescription(metaDescription) ?? '',
      });
      setResult({ kind: 'ok' });
      return;
    }
    const nextIssues =
      response.issues ?? (response.field ? [{ field: response.field, message: response.message }] : []);
    // E-07 — focus the first refused field once React has committed its error.
    pendingFocus.current = firstInvalidFieldId(nextIssues, EDIT_FIELD_IDS);
    setResult({
      kind: 'error',
      message: response.message,
      issues: nextIssues,
    });
  }

  return (
    <div className="flex flex-col gap-4">
      <Card>
        <CardHeader
          title="هویت و قیمت"
          description="فیلدهای ستاره‌دار الزامی‌اند. قیمت‌ها به تومان و عدد صحیح ذخیره می‌شوند. ویرایش این فرم، تنوع‌ها، موجودی و تصویرها را تغییر نمی‌دهد."
        />

        {issues.length > 0 || result.kind === 'error' ? (
          <div className="mb-4">
            <Banner tone="danger" title="تغییرات ذخیره نشد">
              {result.kind === 'error' ? result.message : null}
            </Banner>
          </div>
        ) : null}
        {result.kind === 'ok' ? (
          <div className="mb-4">
            <Banner tone="success" title="تغییرات ذخیره شد">
              مقادیر جدید همین حالا در فهرست محصولات اعمال شده‌اند.
            </Banner>
          </div>
        ) : null}

        <form
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            void submit();
          }}
        >
          <fieldset disabled={busy} className="grid gap-4 md:grid-cols-2">
            <Field label="عنوان محصول" htmlFor="edit-title" required error={issueFor('title')} errorId="edit-title-error">
              <input
                id="edit-title"
                className={inputClass}
                value={title}
                aria-invalid={issueFor('title') ? true : undefined}
                aria-describedby={issueFor('title') ? 'edit-title-error' : undefined}
                onChange={(event) => {
                  setTitle(event.target.value);
                  resetOnEdit();
                }}
              />
            </Field>

            <Field
              label="نشانی محصول (slug)"
              htmlFor="edit-slug"
              required
              hint="حروف کوچک لاتین، عدد و خط تیره"
              error={issueFor('slug')}
              errorId="edit-slug-error"
            >
              <input
                id="edit-slug"
                className={inputClass}
                dir="ltr"
                value={slug}
                aria-invalid={issueFor('slug') ? true : undefined}
                aria-describedby={issueFor('slug') ? 'edit-slug-error' : undefined}
                onChange={(event) => {
                  setSlug(event.target.value);
                  resetOnEdit();
                }}
              />
            </Field>

            <Field
              label="دسته"
              htmlFor="edit-category"
              required
              error={issueFor('categoryId')}
              errorId="edit-category-error"
            >
              <select
                id="edit-category"
                className={inputClass}
                value={categoryId}
                aria-invalid={issueFor('categoryId') ? true : undefined}
                aria-describedby={issueFor('categoryId') ? 'edit-category-error' : undefined}
                onChange={(event) => {
                  setCategoryId(event.target.value);
                  resetOnEdit();
                }}
              >
                {categories.length === 0 ? <option value="">دسته‌ای ثبت نشده است</option> : null}
                {categories.map((category) => (
                  <option key={category.id} value={category.id}>
                    {category.name}
                  </option>
                ))}
              </select>
            </Field>

            <Field
              label="وضعیت انتشار"
              htmlFor="edit-status"
              required
              error={issueFor('status')}
              errorId="edit-status-error"
            >
              <select
                id="edit-status"
                className={inputClass}
                value={status}
                aria-invalid={issueFor('status') ? true : undefined}
                aria-describedby={issueFor('status') ? 'edit-status-error' : undefined}
                onChange={(event) => {
                  if (PRODUCT_STATUSES.includes(event.target.value as MerchantProductStatus)) {
                    setStatus(event.target.value as MerchantProductStatus);
                    resetOnEdit();
                  }
                }}
              >
                {PRODUCT_STATUSES.map((value) => (
                  <option key={value} value={value}>
                    {PRODUCT_STATUS_LABELS[value]} ({value})
                  </option>
                ))}
              </select>
            </Field>

            <Field
              label="قیمت پایه (تومان)"
              htmlFor="edit-base-price"
              required
              error={issueFor('basePrice')}
              errorId="edit-base-price-error"
            >
              <input
                id="edit-base-price"
                type="number"
                min={0}
                step={1}
                className={inputClass}
                value={basePrice}
                aria-invalid={issueFor('basePrice') ? true : undefined}
                aria-describedby={issueFor('basePrice') ? 'edit-base-price-error' : undefined}
                onChange={(event) => {
                  setBasePrice(event.target.value === '' ? '' : Number(event.target.value));
                  resetOnEdit();
                }}
              />
            </Field>

            <Field
              label="قیمت تخفیف‌دار (تومان)"
              htmlFor="edit-discount-price"
              hint="اختیاری؛ نمی‌تواند از قیمت پایه بیشتر باشد"
              error={issueFor('discountPrice')}
              errorId="edit-discount-price-error"
            >
              <input
                id="edit-discount-price"
                type="number"
                min={0}
                step={1}
                className={inputClass}
                value={discountPrice}
                aria-invalid={issueFor('discountPrice') ? true : undefined}
                aria-describedby={issueFor('discountPrice') ? 'edit-discount-price-error' : undefined}
                onChange={(event) => {
                  setDiscountPrice(event.target.value === '' ? '' : Number(event.target.value));
                  resetOnEdit();
                }}
              />
            </Field>

          </fieldset>

          <fieldset disabled={busy} className="mt-6 grid gap-4 border-t border-edge pt-6 md:grid-cols-2">
            <div className="md:col-span-2">
              <h3 className="text-cp-label font-semibold text-ink">پارچه و متن</h3>
              <p className="mt-1 text-cp-caption text-ink-muted">
                توضیح خام ورودی موتور کپی است؛ تغییر آن، بدنهٔ HTML توضیح را از نو می‌سازد.
              </p>
            </div>
            <Field
              label="نوع پارچه"
              htmlFor="edit-fabric"
              required
              error={issueFor('fabricType')}
              errorId="edit-fabric-error"
            >
              <input
                id="edit-fabric"
                className={inputClass}
                value={fabricType}
                aria-invalid={issueFor('fabricType') ? true : undefined}
                aria-describedby={issueFor('fabricType') ? 'edit-fabric-error' : undefined}
                onChange={(event) => {
                  setFabricType(event.target.value);
                  resetOnEdit();
                }}
              />
            </Field>

            <Field
              label="فصل"
              htmlFor="edit-season"
              required
              error={issueFor('season')}
              errorId="edit-season-error"
            >
              <input
                id="edit-season"
                className={inputClass}
                value={season}
                aria-invalid={issueFor('season') ? true : undefined}
                aria-describedby={issueFor('season') ? 'edit-season-error' : undefined}
                onChange={(event) => {
                  setSeason(event.target.value);
                  resetOnEdit();
                }}
              />
            </Field>

            <Field
              label="توضیح خام (ورودی موتور هوش مصنوعی)"
              htmlFor="edit-raw"
              required
              hint="اگر این متن تغییر کند، بدنهٔ HTML توضیح از نو ساخته می‌شود."
              error={issueFor('descriptionRaw')}
              errorId="edit-raw-error"
            >
              <textarea
                id="edit-raw"
                rows={4}
                className={inputClass}
                value={descriptionRaw}
                aria-invalid={issueFor('descriptionRaw') ? true : undefined}
                aria-describedby={issueFor('descriptionRaw') ? 'edit-raw-error' : undefined}
                onChange={(event) => {
                  setDescriptionRaw(event.target.value);
                  resetOnEdit();
                }}
              />
            </Field>

            <Field
              label="توضیح متا (SEO)"
              htmlFor="edit-meta-description"
              hint="اختیاری؛ اگر خالی باشد، فروشگاه ۱۶۰ نویسهٔ اول توضیح محصول را به عنوان توضیح متا نمایش می‌دهد."
              error={issueFor('metaDescription')}
              errorId="edit-meta-description-error"
            >
              <textarea
                id="edit-meta-description"
                rows={3}
                className={inputClass}
                value={metaDescription}
                aria-invalid={issueFor('metaDescription') ? true : undefined}
                aria-describedby={
                  issueFor('metaDescription')
                    ? 'edit-meta-description-error edit-meta-description-count'
                    : 'edit-meta-description-count'
                }
                onChange={(event) => {
                  setMetaDescription(event.target.value);
                  resetOnEdit();
                }}
              />
              <p
                id="edit-meta-description-count"
                className={
                  metaDescription.length > MAX_META_DESCRIPTION_CHARS
                    ? 'text-cp-caption font-medium text-danger'
                    : 'text-cp-caption text-ink-muted'
                }
                data-meta-counter
              >
                {metaDescription.length} / {MAX_META_DESCRIPTION_CHARS}
              </p>
            </Field>

            <Field
              label="راهنمای نگهداری"
              htmlFor="edit-care"
              hint="اختیاری"
              error={issueFor('careInstructions')}
              errorId="edit-care-error"
            >
              <input
                id="edit-care"
                className={inputClass}
                value={careInstructions}
                aria-invalid={issueFor('careInstructions') ? true : undefined}
                aria-describedby={issueFor('careInstructions') ? 'edit-care-error' : undefined}
                onChange={(event) => {
                  setCareInstructions(event.target.value);
                  resetOnEdit();
                }}
              />
            </Field>
          </fieldset>

          {/*
            Sticky actions bar: the form is tall, and the save button must never be
            a scroll away. Inside the <form>, so Enter still submits.
          */}
          <div
            className="sticky bottom-0 z-20 mt-4 -mx-1 flex flex-wrap items-center justify-between gap-2 rounded-cp border border-edge bg-surface/95 px-3 py-2 shadow-sm backdrop-blur-sm"
            data-form-actions
          >
            <div className="flex flex-wrap items-center gap-2">
              <button type="submit" className={buttonClass.primary} disabled={busy}>
                {busy ? 'در حال ذخیره…' : 'ذخیرهٔ تغییرات'}
              </button>
              <Link className={buttonClass.neutral} href="/admin/products">
                بازگشت به فهرست
              </Link>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Link className={buttonClass.neutral} href={`/admin/products/${product.id}/images`}>
                تصویرهای محصول
              </Link>
              <Link className={buttonClass.neutral} href="/admin/inventory">
                موجودی و قیمت تنوع‌ها
              </Link>
            </div>
          </div>
        </form>
      </Card>

      <Card>
        <CardHeader
          title="چرخش ۳۶۰ درجه"
          description="دنبالهٔ مرتب ۱۲ تا ۳۶ تصویر ۴:۵؛ بارگذاری مستقیم روی همین محصول ذخیره می‌شود و تنظیمات دیگر فرم را تغییر نمی‌دهد."
        />
        <SpinUploader
          productId={product.id}
          initialFrames={product.spinFrames ?? []}
          uploadBlocked={mediaUploadBlocked}
        />
      </Card>

      {/*
        B7 Step 3 — preview content is written into THIS form's state only when
        the merchant clicks «استفاده در فرم محصول». The panel sits outside the
        <form>, so its buttons cannot submit or save anything.
      */}
      <CopyPreviewPanel
        productId={product.id}
        productTitle={product.title}
        onUseDescription={(text) => {
          setDescriptionRaw(text);
          resetOnEdit();
          const field = typeof document === 'undefined' ? null : document.getElementById('edit-raw');
          if (field instanceof HTMLTextAreaElement) {
            field.focus();
          }
        }}
        savedCopy={savedCopy}
        draftCopy={{ descriptionRaw, metaDescription }}
        onCopyApplied={(applied) => {
          // D-193 — only the two applied fields and their baseline move; every
          // other unsaved edit in this form is left as it is.
          setDescriptionRaw(applied.descriptionRaw);
          setMetaDescription(applied.metaDescription);
          setSavedCopy(applied);
          resetOnEdit();
        }}
      />
    </div>
  );
}
