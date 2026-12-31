'use client';

import { useEffect, useRef, useState } from 'react';

import type { ProductCreatePayload, ProductImagePayload, VariantPayload } from '@/contracts/catalog';
import { fieldA11y } from '@/lib/field-a11y';
import { firstInvalidFieldId, focusFieldById } from '@/lib/form-focus';
import { formatCountFa } from '@/lib/format';
import { createProductAction } from '@/server/actions/products';
import { Banner, Card, CardHeader, Field, buttonClass, inputClass } from '@/components/ui/primitives';
import type { CompressedPreview } from '@/components/admin/image-uploader';
import { ImageUploader } from '@/components/admin/image-uploader';
import { SpinUploader } from '@/components/admin/spin-uploader';
import { VariantMatrixGenerator } from '@/components/admin/variant-matrix-generator';

/**
 * D-172 §2.1 — smart product ingestion.
 *
 * One form, three inputs the roadmap asks for: the merchant's own fields, the
 * colour × size matrix, and the media. It submits through ONE server action, and
 * it renders the server's refusal verbatim — including the fail-closed case
 * where the canonical database is not configured and the case where image bytes
 * cannot be stored yet (G-5). No optimistic success, no fabricated product id.
 */

export interface CategoryOption {
  id: string;
  name: string;
}

/**
 * D-198 Milestone 3 (E-05) — the server's field names → the ids this form
 * renders. `variants` and `images` have no single input: their refusals are
 * announced in the card that owns them, which is why they are absent here.
 */
export const CREATE_FIELD_IDS: Readonly<Record<string, string>> = {
  title: 'title',
  slug: 'slug',
  categoryId: 'category',
  status: 'status',
  basePrice: 'base-price',
  discountPrice: 'discount-price',
  fabricType: 'fabric',
  season: 'season',
  descriptionRaw: 'raw',
  careInstructions: 'care',
};

export function ProductIngestionForm({
  categories,
  mediaUploadBlocked,
}: {
  categories: CategoryOption[];
  mediaUploadBlocked: boolean;
}) {
  const [title, setTitle] = useState('');
  const [slug, setSlug] = useState('');
  const [categoryId, setCategoryId] = useState(categories[0]?.id ?? '');
  const [basePrice, setBasePrice] = useState<number | ''>('');
  const [discountPrice, setDiscountPrice] = useState<number | ''>('');
  const [fabricType, setFabricType] = useState('');
  const [season, setSeason] = useState('');
  const [careInstructions, setCareInstructions] = useState('');
  const [descriptionRaw, setDescriptionRaw] = useState('');
  const [status, setStatus] = useState<'DRAFT' | 'PUBLISHED'>('DRAFT');
  const [rows, setRows] = useState<VariantPayload[]>([]);
  // The generator owns its palette/size selection; the form owns the generated
  // rows. After a successful create the rows are cleared, so the selection must
  // be reset too — otherwise the page shows a stale "matrix no longer matches"
  // warning about a selection the merchant already submitted.
  const [matrixSession, setMatrixSession] = useState(0);
  const [images, setImages] = useState<ProductImagePayload[]>([]);
  const [pending, setPending] = useState<CompressedPreview[]>([]);
  const [spinFrames, setSpinFrames] = useState<string[]>([]);
  const [result, setResult] = useState<
    | { kind: 'idle' }
    | { kind: 'busy' }
    | { kind: 'ok'; productId: string; variants: number }
    | { kind: 'error'; message: string; field?: string; issues: Array<{ field: string; message: string }> }
  >({ kind: 'idle' });

  const issues = result.kind === 'error' ? result.issues : [];
  const issueFor = (field: string): string | undefined =>
    issues.find((entry) => entry.field === field)?.message;
  const a11yFor = (field: string) => fieldA11y(issueFor(field), `${field}-error`);

  /**
   * E-05 — set when a refusal arrives, consumed once the errors are in the DOM.
   * Before this, focus stayed on `<body>` and the whole form's refusal was one
   * summary line with a raw machine field name in it.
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

  function suggestSlug() {
    const candidate = title
      .trim()
      .toLowerCase()
      .replace(/\s+/g, '-')
      .replace(/[^a-z0-9-]/g, '')
      .replace(/-+/g, '-')
      .replace(/^-|-$/g, '');
    if (candidate.length === 0) {
      const message = 'برای عنوان فارسی، نشانی را دستی وارد کنید (حروف کوچک لاتین، عدد و خط تیره).';
      pendingFocus.current = 'slug';
      setResult({
        kind: 'error',
        message,
        field: 'slug',
        issues: [{ field: 'slug', message }],
      });
      return;
    }
    setSlug(candidate);
    setSpinFrames([]);
    setResult({ kind: 'idle' });
  }

  /**
   * Sends the compressed previews to the LOCAL upload edge, in the order the
   * merchant arranged them. Returns the existing gallery plus the stored
   * entries, or a message — it never invents a path for bytes that were not
   * accepted. A failure stops the submission BEFORE any product row is written.
   */
  async function uploadPendingImages(): Promise<
    { ok: true; images: ProductImagePayload[] } | { ok: false; message: string }
  > {
    const merged = [...images];
    for (const preview of pending) {
      let blob: Blob;
      try {
        blob = await (await fetch(preview.dataUrl)).blob();
      } catch {
        return { ok: false, message: `پیش‌نمایش «${preview.fileName}» خوانده نشد.` };
      }

      const body = new FormData();
      body.set('file', new File([blob], preview.fileName, { type: blob.type || 'image/jpeg' }));

      let response: Response;
      try {
        response = await fetch('/api/admin/media', { method: 'POST', body });
      } catch {
        return { ok: false, message: 'ارتباط با ذخیره‌سازی محلی رسانه برقرار نشد.' };
      }

      const data: unknown = await response.json().catch(() => null);
      const record = typeof data === 'object' && data !== null ? (data as Record<string, unknown>) : null;
      const storagePath = record?.storagePath;
      const publicUrl = record?.publicUrl;
      if (
        !response.ok ||
        record?.ok !== true ||
        typeof storagePath !== 'string' ||
        typeof publicUrl !== 'string'
      ) {
        const message = typeof record?.message === 'string' ? record.message : null;
        return {
          ok: false,
          message: message ?? `بارگذاری «${preview.fileName}» انجام نشد.`,
        };
      }

      // D-198 A7 — the edge also stores a 400 px WebP variant. It is optional:
      // a response without variants keeps the row on its full-size URL.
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
        displayOrder: merged.length,
        isPrimary: merged.length === 0,
      });
    }
    return { ok: true, images: merged };
  }

  async function submit() {
    setResult({ kind: 'busy' });

    // The local edge may be unconfigured even though the page rendered; in that
    // case the server action must still see the pending bytes and refuse, rather
    // than creating a product whose chosen images were silently dropped.
    let finalImages = images;
    let pendingUploads = pending.length;
    if (pending.length > 0 && !mediaUploadBlocked) {
      const uploaded = await uploadPendingImages();
      if (!uploaded.ok) {
        setResult({
          kind: 'error',
          message: uploaded.message,
          field: 'images',
          issues: [{ field: 'images', message: uploaded.message }],
        });
        return;
      }
      finalImages = uploaded.images;
      pendingUploads = 0;
    }

    const payload: ProductCreatePayload = {
      categoryId,
      title,
      slug,
      basePrice: basePrice === '' ? Number.NaN : Number(basePrice),
      discountPrice: discountPrice === '' ? null : Number(discountPrice),
      descriptionRaw,
      // The rich text is generated server-side from the raw text until the AI
      // copy engine (Phase 4) provides a merchant-approved version.
      descriptionHtml: '',
      fabricType,
      season,
      careInstructions: careInstructions === '' ? null : careInstructions,
      status,
      variants: rows,
      images: finalImages,
      ...(spinFrames.length > 0 ? { spinFrames } : {}),
    };

    const response = await createProductAction({ product: payload, pendingUploads });
    if (response.ok) {
      setResult({
        kind: 'ok',
        productId: response.data.productId,
        variants: response.data.variantIds.length,
      });
      setRows([]);
      setImages([]);
      setPending([]);
      setSpinFrames([]);
      setMatrixSession((session) => session + 1);
      return;
    }
    const nextIssues =
      response.issues ?? (response.field ? [{ field: response.field, message: response.message }] : []);
    pendingFocus.current = firstInvalidFieldId(nextIssues, CREATE_FIELD_IDS);
    setResult({ kind: 'error', message: response.message, field: response.field, issues: nextIssues });
  }

  const skuPrefix = (slug || 'SKU').toUpperCase().replace(/[^A-Z0-9]+/g, '-');

  return (
    /*
      E-05 — a real <form>: Enter in any field submits, and every refused field is
      marked where it is. The machine field name is kept in the summary only when
      the refusal names something with no input of its own (`variants`, `images`,
      `spinFrames`), which the owning card announces itself.
    */
    <form
      className="flex flex-col gap-4"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      {result.kind === 'ok' ? (
        <Banner tone="success" title="محصول ثبت شد">
          شناسهٔ محصول: <span className="cp-code">{result.productId}</span> —{' '}
          {formatCountFa(result.variants)} ترکیب رنگ و سایز ساخته شد و در فهرست موجودی قابل ویرایش
          است.
        </Banner>
      ) : null}
      {result.kind === 'error' ? (
        <Banner tone="danger" title="ثبت محصول انجام نشد">
          {result.message}
          {result.field && CREATE_FIELD_IDS[result.field] === undefined ? (
            <span className="cp-code"> [{result.field}]</span>
          ) : null}
        </Banner>
      ) : null}

      <Card>
        <CardHeader
          title="هویت محصول"
          description="نام، نشانی و دسته. نشانی همان آدرس صفحهٔ محصول در فروشگاه است."
        />
        <div className="grid gap-4 md:grid-cols-2">
          <Field
            label="عنوان محصول"
            htmlFor="title"
            required
            error={issueFor('title')}
            errorId="title-error"
          >
            <input
              id="title"
              className={inputClass}
              value={title}
              {...a11yFor('title').inputProps}
              onChange={(event) => setTitle(event.target.value)}
              placeholder="مثال: مانتو کتی لنین بهاره"
            />
          </Field>
          <Field
            label="نشانی محصول (slug)"
            htmlFor="slug"
            required
            hint="حروف کوچک لاتین، عدد و خط تیره"
            error={issueFor('slug')}
            errorId="slug-error"
          >
            <span className="flex gap-2">
              <input
                id="slug"
                className={inputClass}
                dir="ltr"
                value={slug}
                {...a11yFor('slug').inputProps}
                onChange={(event) => {
                  setSlug(event.target.value);
                  setSpinFrames([]);
                }}
                placeholder="manto-keti-lenin"
              />
              <button type="button" className={buttonClass.neutral} onClick={suggestSlug}>
                پیشنهاد
              </button>
            </span>
          </Field>
          <Field
            label="دسته"
            htmlFor="category"
            required
            error={issueFor('categoryId')}
            errorId="categoryId-error"
          >
            <select
              id="category"
              className={inputClass}
              value={categoryId}
              {...a11yFor('categoryId').inputProps}
              onChange={(event) => setCategoryId(event.target.value)}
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
            htmlFor="status"
            error={issueFor('status')}
            errorId="status-error"
          >
            <select
              id="status"
              className={inputClass}
              value={status}
              {...a11yFor('status').inputProps}
              onChange={(event) => setStatus(event.target.value === 'PUBLISHED' ? 'PUBLISHED' : 'DRAFT')}
            >
              <option value="DRAFT">پیش‌نویس (DRAFT)</option>
              <option value="PUBLISHED">منتشرشده (PUBLISHED)</option>
            </select>
          </Field>
        </div>
      </Card>

      <Card>
        <CardHeader
          title="قیمت و مشخصات پارچه"
          description="قیمت‌ها به تومان و عدد صحیح ذخیره می‌شوند؛ قیمت تخفیف‌دار نمی‌تواند از قیمت پایه بیشتر باشد."
        />
        <div className="grid gap-4 md:grid-cols-2">
          <Field
            label="قیمت پایه (تومان)"
            htmlFor="base-price"
            required
            error={issueFor('basePrice')}
            errorId="basePrice-error"
          >
            <input
              id="base-price"
              type="number"
              min={0}
              className={inputClass}
              value={basePrice}
              {...a11yFor('basePrice').inputProps}
              onChange={(event) => setBasePrice(event.target.value === '' ? '' : Number(event.target.value))}
            />
          </Field>
          <Field
            label="قیمت تخفیف‌دار (تومان)"
            htmlFor="discount-price"
            hint="اختیاری"
            error={issueFor('discountPrice')}
            errorId="discountPrice-error"
          >
            <input
              id="discount-price"
              type="number"
              min={0}
              className={inputClass}
              value={discountPrice}
              {...a11yFor('discountPrice').inputProps}
              onChange={(event) =>
                setDiscountPrice(event.target.value === '' ? '' : Number(event.target.value))
              }
            />
          </Field>
          <Field
            label="نوع پارچه"
            htmlFor="fabric"
            required
            error={issueFor('fabricType')}
            errorId="fabricType-error"
          >
            <input
              id="fabric"
              className={inputClass}
              value={fabricType}
              {...a11yFor('fabricType').inputProps}
              onChange={(event) => setFabricType(event.target.value)}
              placeholder="مثال: لنین، کرپ، مازراتی"
            />
          </Field>
          <Field
            label="فصل"
            htmlFor="season"
            required
            error={issueFor('season')}
            errorId="season-error"
          >
            <input
              id="season"
              className={inputClass}
              value={season}
              {...a11yFor('season').inputProps}
              onChange={(event) => setSeason(event.target.value)}
              placeholder="مثال: بهاره، تابستانه"
            />
          </Field>
        </div>
      </Card>

      <Card>
        <CardHeader
          title="متن و توضیح"
          description="متن خام ورودی موتور کپی است؛ توضیح HTML و توضیح متا از همین متن ساخته می‌شود."
        />
        <div className="grid gap-4 md:grid-cols-2">
          <div className="md:col-span-2">
          <Field
            label="توضیح خام (ورودی موتور هوش مصنوعی)"
            htmlFor="raw"
            required
            error={issueFor('descriptionRaw')}
            errorId="descriptionRaw-error"
          >
            <textarea
              id="raw"
              rows={4}
              className={inputClass}
              value={descriptionRaw}
              {...a11yFor('descriptionRaw').inputProps}
              onChange={(event) => setDescriptionRaw(event.target.value)}
              placeholder="توضیح خودتان را بنویسید یا متن یادداشت صوتی را اینجا بگذارید."
            />
          </Field>
          <Field
            label="راهنمای نگهداری"
            htmlFor="care"
            hint="اختیاری"
            error={issueFor('careInstructions')}
            errorId="careInstructions-error"
          >
            <input
              id="care"
              className={inputClass}
              value={careInstructions}
              {...a11yFor('careInstructions').inputProps}
              onChange={(event) => setCareInstructions(event.target.value)}
            />
          </Field>
          </div>
        </div>
      </Card>

      <Card>
        <CardHeader
          title="ماتریس رنگ و سایز"
          description="رنگ‌ها و سایزها را انتخاب کنید؛ سطرها ساخته و قابل ویرایش می‌شوند."
        />
        <VariantMatrixGenerator
          key={matrixSession}
          skuPrefix={skuPrefix}
          rows={rows}
          onRowsChange={setRows}
        />
        {issueFor('variants') ? (
          <p id="variants-error" role="alert" className="text-cp-caption font-medium text-danger">
            {issueFor('variants')}
          </p>
        ) : null}
      </Card>

      <Card>
        <CardHeader title="تصویرهای محصول" description="ترتیب و تصویر اصلی قابل تعیین است." />
        <ImageUploader
          uploadBlocked={mediaUploadBlocked}
          images={images}
          imagesChange={setImages}
          pending={pending}
          pendingChange={setPending}
        />
        {issueFor('images') ? (
          <p id="images-error" role="alert" className="text-cp-caption font-medium text-danger">
            {issueFor('images')}
          </p>
        ) : null}
      </Card>

      <Card>
        <CardHeader
          title="چرخش ۳۶۰ درجه"
          description="دنبالهٔ مرتب ۱۲ تا ۳۶ تصویر ۴:۵؛ فایل‌ها زیر پوشهٔ نشانی محصول ذخیره می‌شوند."
        />
        <SpinUploader
          key={slug}
          slug={slug}
          initialFrames={spinFrames}
          uploadBlocked={mediaUploadBlocked}
          showBlockedBanner={false}
          onFramesChange={setSpinFrames}
        />
        {issueFor('spinFrames') ? (
          <p id="spinFrames-error" role="alert" className="text-cp-caption font-medium text-danger">
            {issueFor('spinFrames')}
          </p>
        ) : null}
      </Card>

      {/*
        The actions bar sticks to the bottom of the viewport on a long form: this
        page is six cards tall, and a submit button only at the end means a
        merchant scrolls past the whole form to save. It stays inside the <form>,
        so Enter still submits.
      */}
      <div
        className="sticky bottom-0 z-20 flex flex-wrap items-center justify-between gap-3 rounded-cp border border-edge bg-surface/95 px-4 py-3 shadow-elevation-3 backdrop-blur-sm"
        data-form-actions
      >
        <button type="submit" className={buttonClass.primary} disabled={result.kind === 'busy'}>
          {result.kind === 'busy' ? 'در حال ثبت…' : 'ثبت محصول'}
        </button>
        <span className="hidden text-cp-caption text-ink-muted sm:inline">
          {formatCountFa(rows.length)} ترکیب آمادهٔ ثبت · {formatCountFa(images.length)} تصویر پیوست
        </span>
      </div>
    </form>
  );
}
