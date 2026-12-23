import { randomBytes } from 'node:crypto';

import { DEFAULT_GARMENT_COLOR, garmentColorFor } from '@/lib/color-palette';
import {
  normalizeSellerImages,
  sellerPriceIssues,
  sellerProductState,
  validateRejectionReason,
  validateSellerProduct,
  validateSellerProductDetails,
  type SellerIssue,
  type SellerProductState,
  type SellerProductVariantValue,
} from '@/lib/seller-products';
import { toDescriptionHtml } from '@/lib/variant-matrix';
import { isUuid, normalizeSku } from '@/lib/validation';

import type { MediaEnvironment } from '../media';
import { validateImageReferences } from '../media/image-references';
import type {
  CommerceRepository,
  NewProductGraph,
  ProductApprovalDecisionResult,
  ProductApprovalQueueItem,
  SellerDraftWrite,
  SellerLiveDetailsWrite,
  SellerProductEditor,
  SellerProductImageWrite,
  SellerProductSummaryRow,
} from '../repository';

/**
 * D-205 Phase 2 — seller products with admin approval (server half).
 *
 * The rules, in one place:
 *  - the seller id is ALWAYS an argument supplied by the caller from the
 *    verified session (`withSellerRepository`); nothing here reads a seller id,
 *    product status, approval/review field or SKU from a browser payload;
 *  - creating or editing a DRAFT is direct (a draft is not public); submitting
 *    it opens ONE PENDING `CREATE` request; the owner's approval publishes it;
 *  - for an ACTIVE (PUBLISHED) product, price changes, stock changes and
 *    deletion create `EDIT_PRICE` / `EDIT_STOCK` / `DELETE` requests and the
 *    live product/variant rows are NOT written until the owner approves;
 *  - the slug and SKUs are generated server-side and are unique; images must
 *    be stored references this media store wrote (the same gate the product
 *    gallery uses);
 *  - one PENDING request per product at a time (the database's partial unique
 *    index enforces it): while a request is pending, edits are refused so the
 *    owner reviews exactly the content the seller submitted.
 */

export type SellerProductFailure = {
  ok: false;
  code: 'VALIDATION_ERROR' | 'NOT_FOUND' | 'CONFLICT' | 'ILLEGAL_STATE' | 'MEDIA_NOT_CONFIGURED';
  message: string;
  issues?: SellerIssue[];
};

function validationFailure(issues: SellerIssue[]): SellerProductFailure {
  return {
    ok: false,
    code: 'VALIDATION_ERROR',
    message: issues[0]?.message ?? 'اطلاعات محصول معتبر نیست.',
    issues,
  };
}

/** A short unique slug for a seller-created product (`p-<10 hex>`). */
function generateProductSlug(): string {
  return `p-${randomBytes(5).toString('hex')}`;
}

function sizeToken(size: string, index: number): string {
  const cleaned = size
    .trim()
    .replace(/[^A-Za-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .toUpperCase();
  return cleaned.length > 0 ? cleaned : `S${index + 1}`;
}

/**
 * Builds the server-generated variant rows: SKU `<CODE>-<SIZE>-<row>` and the
 * approved colour's own hex swatch. The client never sends a SKU or a hex.
 */
function buildVariants(
  slug: string,
  variants: readonly SellerProductVariantValue[],
): Array<{
  sku: string;
  colorName: string;
  colorHex: string;
  size: string;
  stockQuantity: number;
  priceOverride: number | null;
  isActive: boolean;
}> {
  const code = slug.replace(/^p-/, '').toUpperCase().replace(/[^A-Z0-9]/g, '') || 'SELLER';
  return variants.map((variant, index) => {
    const color = garmentColorFor(variant.colorName);
    return {
      sku: normalizeSku(`${code}-${sizeToken(variant.size, index)}-${index + 1}`),
      colorName: variant.colorName,
      colorHex: color?.hex ?? DEFAULT_GARMENT_COLOR.hex,
      size: variant.size,
      stockQuantity: variant.stockQuantity,
      priceOverride: null,
      isActive: true,
    };
  });
}

function buildImageWrites(
  images: ReadonlyArray<{
    storagePath: string;
    publicUrl: string;
    thumbnailPath: string | null;
    thumbnailUrl: string | null;
  }>,
): SellerProductImageWrite[] {
  return images.map((image, index) => ({
    storagePath: image.storagePath,
    publicUrl: image.publicUrl,
    thumbnailPath: image.thumbnailPath,
    thumbnailUrl: image.thumbnailUrl,
    displayOrder: index,
    isPrimary: index === 0,
  }));
}

function duplicateIssue(error: unknown): SellerIssue | null {
  let current: unknown = error;
  const seen = new Set<unknown>();
  for (let depth = 0; depth < 4 && typeof current === 'object' && current !== null; depth += 1) {
    if (seen.has(current)) {
      return null;
    }
    seen.add(current);
    const { code, constraint, cause } = current as {
      code?: unknown;
      constraint?: unknown;
      cause?: unknown;
    };
    if (code === '23505' && typeof constraint === 'string') {
      if (constraint === 'products_slug_unique') {
        return {
          field: 'slug',
          message: 'نشانی محصول تکراری شد؛ دوباره تلاش کنید.',
        };
      }
      if (
        constraint === 'product_variants_sku_unique' ||
        constraint === 'product_variants_matrix_unique'
      ) {
        return {
          field: 'variants',
          message: 'کد کالای یکی از سطرها تکراری شد؛ دوباره تلاش کنید.',
        };
      }
    }
    current = cause;
  }
  return null;
}

/** Validates the image list through the SAME stored-media gate products use. */
function imageGateIssues(
  images: ReadonlyArray<{
    storagePath: string;
    publicUrl: string;
    thumbnailPath: string | null;
    thumbnailUrl: string | null;
  }>,
  env: MediaEnvironment,
): SellerIssue[] {
  if (images.length === 0) {
    return [];
  }
  const verdict = validateImageReferences(
    images.map((image, index) => ({ ...image, displayOrder: index })),
    env,
  );
  if (verdict.ok) {
    return [];
  }
  if (verdict.code === 'MEDIA_NOT_CONFIGURED') {
    return [{ field: 'images', message: verdict.issues[0]?.message ?? 'ذخیره‌سازی رسانه فعال نیست.' }];
  }
  return verdict.issues.map((issue) => ({ field: 'images', message: issue.message }));
}

async function categoryIssue(
  repo: CommerceRepository,
  categoryId: string,
): Promise<SellerIssue[]> {
  const categories = await repo.listCategories();
  if (!categories.some((category) => category.id === categoryId)) {
    return [{ field: 'categoryId', message: 'دستهٔ انتخاب‌شده وجود ندارد؛ یک دستهٔ معتبر انتخاب کنید.' }];
  }
  return [];
}

/* -------------------------------------------------------------- create */

export type CreateSellerProductResult =
  | { ok: true; productId: string; variantIds: string[] }
  | SellerProductFailure;

export async function createSellerProduct(
  repo: CommerceRepository,
  sellerId: string,
  input: {
    title?: unknown;
    descriptionRaw?: unknown;
    categoryId?: unknown;
    fabricType?: unknown;
    season?: unknown;
    basePrice?: unknown;
    variants?: unknown;
    images?: unknown;
  },
  env: MediaEnvironment = process.env,
): Promise<CreateSellerProductResult> {
  const validation = validateSellerProduct(input);
  if (!validation.ok) {
    return validationFailure(validation.issues);
  }
  const imageShape = normalizeSellerImages(input.images);
  if (!imageShape.ok) {
    return validationFailure(imageShape.issues);
  }
  const mediaIssues = imageGateIssues(imageShape.images, env);
  if (mediaIssues.length > 0) {
    return validationFailure(mediaIssues);
  }
  const categoryIssues = await categoryIssue(repo, validation.value.categoryId);
  if (categoryIssues.length > 0) {
    return validationFailure(categoryIssues);
  }

  const slug = generateProductSlug();
  const variants = buildVariants(slug, validation.value.variants);
  const graph: NewProductGraph = {
    product: {
      sellerId,
      categoryId: validation.value.categoryId,
      title: validation.value.title,
      slug,
      basePrice: validation.value.basePrice,
      discountPrice: null,
      descriptionRaw: validation.value.descriptionRaw,
      descriptionHtml: toDescriptionHtml(validation.value.descriptionRaw),
      fabricType: validation.value.fabricType,
      season: validation.value.season,
      careInstructions: null,
      status: 'DRAFT',
      spinFrames: null,
    },
    variants,
    images: imageShape.images.map((image, index) => ({
      variantIndex: null,
      storagePath: image.storagePath,
      publicUrl: image.publicUrl,
      thumbnailPath: image.thumbnailPath,
      thumbnailUrl: image.thumbnailUrl,
      displayOrder: index,
      isPrimary: index === 0,
    })),
  };

  try {
    const created = await repo.createProductGraph(graph);
    return { ok: true, productId: created.productId, variantIds: created.variantIds };
  } catch (error) {
    const duplicate = duplicateIssue(error);
    if (duplicate !== null) {
      return validationFailure([duplicate]);
    }
    throw error;
  }
}

/* --------------------------------------------------------------- list */

export interface SellerProductListRow extends SellerProductSummaryRow {
  state: SellerProductState;
  /** The owner's reason when the latest decision was a rejection. */
  rejectionReason: string | null;
}

export type ListSellerProductsResult =
  | { ok: true; rows: SellerProductListRow[] }
  | { ok: false; message: string };

export const SELLER_PRODUCTS_READ_FAILED_MESSAGE =
  'خواندن محصولات فروشگاه ممکن نشد؛ دوباره تلاش کنید.';

export async function listSellerProducts(
  repo: CommerceRepository,
  sellerId: string,
): Promise<ListSellerProductsResult> {
  try {
    const rows = await repo.listSellerProductSummaries(sellerId);
    return {
      ok: true,
      rows: rows.map((row) => {
        const state = sellerProductState({
          status: row.status,
          pendingApproval: row.pendingApproval !== null,
          latestApprovalStatus: row.latestApproval?.status ?? null,
        });
        return {
          ...row,
          state,
          rejectionReason:
            state === 'REJECTED' ? (row.latestApproval?.reason ?? null) : null,
        };
      }),
    };
  } catch {
    return { ok: false, message: SELLER_PRODUCTS_READ_FAILED_MESSAGE };
  }
}

export async function readSellerProductEditor(
  repo: CommerceRepository,
  sellerId: string,
  productId: string,
): Promise<SellerProductEditor | null> {
  if (!isUuid(productId)) {
    return null;
  }
  return repo.getSellerProductEditor(sellerId, productId);
}

/* ----------------------------------------------------- draft save */

export type SaveSellerDraftResult =
  | { ok: true; variantIds: string[] }
  | SellerProductFailure;

function mapDraftReason(reason: string): SellerProductFailure {
  switch (reason) {
    case 'NOT_FOUND':
      return { ok: false, code: 'NOT_FOUND', message: 'محصول مورد نظر پیدا نشد.' };
    case 'NOT_DRAFT':
      return {
        ok: false,
        code: 'ILLEGAL_STATE',
        message: 'این محصول منتشر شده است؛ تغییر قیمت، موجودی یا حذف آن از فرم محصول فعال انجام می‌شود.',
      };
    case 'PENDING_APPROVAL':
      return {
        ok: false,
        code: 'CONFLICT',
        message: 'یک درخواست این محصول در انتظار بررسی مالک است؛ تا بررسی آن تغییری ذخیره نمی‌شود.',
      };
    case 'CATEGORY_NOT_FOUND':
      return validationFailure([
        { field: 'categoryId', message: 'دستهٔ انتخاب‌شده وجود ندارد؛ یک دستهٔ معتبر انتخاب کنید.' },
      ]);
    case 'DUPLICATE_SKU':
      return validationFailure([
        { field: 'variants', message: 'کد کالای یکی از سطرها تکراری شد؛ دوباره تلاش کنید.' },
      ]);
    case 'DUPLICATE_SLUG':
      return {
        ok: false,
        code: 'CONFLICT',
        message: 'نشانی این محصول با محصول دیگری تداخل پیدا کرد؛ دوباره تلاش کنید.',
      };
    case 'HAS_ORDERS':
      return {
        ok: false,
        code: 'ILLEGAL_STATE',
        message: 'برای این محصول سفارش ثبت شده است؛ گونه‌های پیش‌نویس تغییر نمی‌کنند.',
      };
    default:
      return { ok: false, code: 'CONFLICT', message: 'ذخیرهٔ محصول انجام نشد؛ دوباره تلاش کنید.' };
  }
}

export async function saveSellerDraft(
  repo: CommerceRepository,
  sellerId: string,
  productId: string,
  input: {
    title?: unknown;
    descriptionRaw?: unknown;
    categoryId?: unknown;
    fabricType?: unknown;
    season?: unknown;
    basePrice?: unknown;
    variants?: unknown;
    images?: unknown;
  },
  env: MediaEnvironment = process.env,
): Promise<SaveSellerDraftResult> {
  if (!isUuid(productId)) {
    return { ok: false, code: 'NOT_FOUND', message: 'محصول مورد نظر پیدا نشد.' };
  }
  const editor = await repo.getSellerProductEditor(sellerId, productId);
  if (editor === null) {
    return { ok: false, code: 'NOT_FOUND', message: 'محصول مورد نظر پیدا نشد.' };
  }
  if (editor.status !== 'DRAFT') {
    return mapDraftReason('NOT_DRAFT');
  }
  if (editor.pendingApproval !== null) {
    return mapDraftReason('PENDING_APPROVAL');
  }

  const validation = validateSellerProduct(input);
  if (!validation.ok) {
    return validationFailure(validation.issues);
  }
  const imageShape = normalizeSellerImages(input.images);
  if (!imageShape.ok) {
    return validationFailure(imageShape.issues);
  }
  const mediaIssues = imageGateIssues(imageShape.images, env);
  if (mediaIssues.length > 0) {
    return validationFailure(mediaIssues);
  }
  const categoryIssues = await categoryIssue(repo, validation.value.categoryId);
  if (categoryIssues.length > 0) {
    return validationFailure(categoryIssues);
  }

  const write: SellerDraftWrite = {
    categoryId: validation.value.categoryId,
    title: validation.value.title,
    basePrice: validation.value.basePrice,
    descriptionRaw: validation.value.descriptionRaw,
    descriptionHtml: toDescriptionHtml(validation.value.descriptionRaw),
    fabricType: validation.value.fabricType,
    season: validation.value.season,
    variants: buildVariants(editor.slug, validation.value.variants),
    images: buildImageWrites(imageShape.images),
  };
  const result = await repo.updateSellerDraftProduct(sellerId, productId, write);
  if (!result.ok) {
    return mapDraftReason(result.reason);
  }
  return { ok: true, variantIds: result.variantIds };
}

/* ------------------------------------------------------- submit / delete */

export type SubmitSellerProductResult =
  | { ok: true; approvalId: string }
  | SellerProductFailure;

export async function submitSellerProduct(
  repo: CommerceRepository,
  sellerId: string,
  productId: string,
): Promise<SubmitSellerProductResult> {
  if (!isUuid(productId)) {
    return { ok: false, code: 'NOT_FOUND', message: 'محصول مورد نظر پیدا نشد.' };
  }
  const editor = await repo.getSellerProductEditor(sellerId, productId);
  if (editor === null) {
    return { ok: false, code: 'NOT_FOUND', message: 'محصول مورد نظر پیدا نشد.' };
  }
  if (editor.status === 'PUBLISHED') {
    return {
      ok: false,
      code: 'ILLEGAL_STATE',
      message: 'این محصول هماکنون فعال است.',
    };
  }
  if (editor.status !== 'DRAFT') {
    return {
      ok: false,
      code: 'ILLEGAL_STATE',
      message: 'این محصول بایگانی شده است و برای تأیید فرستاده نمی‌شود.',
    };
  }
  if (editor.pendingApproval !== null) {
    return {
      ok: false,
      code: 'CONFLICT',
      message: 'این محصول همین حالا در صف بررسی مالک است.',
    };
  }
  const approval = await repo.createProductApproval({
    productId,
    action: 'CREATE',
    payload: null,
  });
  if (approval === null) {
    return {
      ok: false,
      code: 'CONFLICT',
      message: 'این محصول همین حالا در صف بررسی مالک است.',
    };
  }
  return { ok: true, approvalId: approval.id };
}

export async function deleteSellerDraft(
  repo: CommerceRepository,
  sellerId: string,
  productId: string,
): Promise<{ ok: true } | SellerProductFailure> {
  if (!isUuid(productId)) {
    return { ok: false, code: 'NOT_FOUND', message: 'محصول مورد نظر پیدا نشد.' };
  }
  const editor = await repo.getSellerProductEditor(sellerId, productId);
  if (editor === null) {
    return { ok: false, code: 'NOT_FOUND', message: 'محصول مورد نظر پیدا نشد.' };
  }
  if (editor.status !== 'DRAFT') {
    return {
      ok: false,
      code: 'ILLEGAL_STATE',
      message: 'فقط پیش‌نویس حذف می‌شود؛ برای حذف محصول فعال «درخواست حذف» بفرستید.',
    };
  }
  if (editor.pendingApproval !== null) {
    return {
      ok: false,
      code: 'CONFLICT',
      message: 'درخواست این محصول در انتظار بررسی است؛ تا تعیین تکلیف آن حذف نمی‌شود.',
    };
  }
  const deleted = await repo.deleteSellerDraftProduct(sellerId, productId);
  if (!deleted) {
    return {
      ok: false,
      code: 'ILLEGAL_STATE',
      message: 'این پیش‌نویس حذف نشد؛ ممکن است سفارش یا درخواست فعالی داشته باشد.',
    };
  }
  return { ok: true };
}

/* ------------------------------------------------- active-product edits */

export type SaveSellerLiveDetailsResult = { ok: true } | SellerProductFailure;

export async function saveSellerLiveDetails(
  repo: CommerceRepository,
  sellerId: string,
  productId: string,
  input: {
    title?: unknown;
    descriptionRaw?: unknown;
    categoryId?: unknown;
    fabricType?: unknown;
    season?: unknown;
    images?: unknown;
  },
  env: MediaEnvironment = process.env,
): Promise<SaveSellerLiveDetailsResult> {
  if (!isUuid(productId)) {
    return { ok: false, code: 'NOT_FOUND', message: 'محصول مورد نظر پیدا نشد.' };
  }
  const editor = await repo.getSellerProductEditor(sellerId, productId);
  if (editor === null) {
    return { ok: false, code: 'NOT_FOUND', message: 'محصول مورد نظر پیدا نشد.' };
  }
  if (editor.status !== 'PUBLISHED') {
    return {
      ok: false,
      code: 'ILLEGAL_STATE',
      message: 'این محصول فعال نیست؛ اطلاعات آن در فرم پیش‌نویس ویرایش می‌شود.',
    };
  }
  if (editor.pendingApproval !== null) {
    return mapDraftReason('PENDING_APPROVAL');
  }
  const validation = validateSellerProductDetails(input);
  if (!validation.ok) {
    return validationFailure(validation.issues);
  }
  const imageShape = normalizeSellerImages(input.images);
  if (!imageShape.ok) {
    return validationFailure(imageShape.issues);
  }
  const mediaIssues = imageGateIssues(imageShape.images, env);
  if (mediaIssues.length > 0) {
    return validationFailure(mediaIssues);
  }
  const categoryIssues = await categoryIssue(repo, validation.value.categoryId);
  if (categoryIssues.length > 0) {
    return validationFailure(categoryIssues);
  }
  const write: SellerLiveDetailsWrite = {
    categoryId: validation.value.categoryId,
    title: validation.value.title,
    descriptionRaw: validation.value.descriptionRaw,
    descriptionHtml: toDescriptionHtml(validation.value.descriptionRaw),
    fabricType: validation.value.fabricType,
    season: validation.value.season,
    images: buildImageWrites(imageShape.images),
  };
  const result = await repo.updateSellerLiveDetails(sellerId, productId, write);
  if (!result.ok) {
    return mapDraftReason(result.reason);
  }
  return { ok: true };
}

/* -------------------------------------------------------- change requests */

export type RequestChangeResult =
  | { ok: true; approvalId: string }
  | SellerProductFailure;

async function requireLiveProduct(
  repo: CommerceRepository,
  sellerId: string,
  productId: string,
): Promise<{ ok: true; editor: SellerProductEditor } | { ok: false; failure: SellerProductFailure }> {
  if (!isUuid(productId)) {
    return {
      ok: false,
      failure: { ok: false, code: 'NOT_FOUND', message: 'محصول مورد نظر پیدا نشد.' },
    };
  }
  const editor = await repo.getSellerProductEditor(sellerId, productId);
  if (editor === null) {
    return {
      ok: false,
      failure: { ok: false, code: 'NOT_FOUND', message: 'محصول مورد نظر پیدا نشد.' },
    };
  }
  if (editor.status !== 'PUBLISHED') {
    return {
      ok: false,
      failure: {
        ok: false,
        code: 'ILLEGAL_STATE',
        message: 'این محصول هنوز فعال نیست؛ تغییر قیمت و موجودی آن در پیش‌نویس مستقیم ذخیره می‌شود.',
      },
    };
  }
  if (editor.pendingApproval !== null) {
    return { ok: false, failure: mapDraftReason('PENDING_APPROVAL') };
  }
  return { ok: true, editor };
}

/** A price change for an ACTIVE product → one PENDING EDIT_PRICE request. */
export async function requestSellerPriceChange(
  repo: CommerceRepository,
  sellerId: string,
  productId: string,
  basePrice: unknown,
): Promise<RequestChangeResult> {
  const product = await requireLiveProduct(repo, sellerId, productId);
  if (!product.ok) {
    return product.failure;
  }
  const issues = sellerPriceIssues(basePrice);
  if (issues.length > 0) {
    return validationFailure(issues);
  }
  if (basePrice === product.editor.basePrice) {
    return validationFailure([
      { field: 'basePrice', message: 'قیمت تازه با قیمت فعلی برابر است؛ عدد دیگری وارد کنید.' },
    ]);
  }
  const approval = await repo.createProductApproval({
    productId,
    action: 'EDIT_PRICE',
    payload: { basePrice: basePrice as number },
  });
  if (approval === null) {
    return {
      ok: false,
      code: 'CONFLICT',
      message: 'یک درخواست این محصول در انتظار بررسی مالک است؛ تا بررسی آن درخواست تازه ثبت نمی‌شود.',
    };
  }
  return { ok: true, approvalId: approval.id };
}

/**
 * Stock changes for an ACTIVE product → one PENDING EDIT_STOCK request.
 * Only rows whose submitted quantity differs from the live stock are included;
 * a variant id that does not belong to THIS product is refused; the live
 * variant rows are not written until the owner approves.
 */
export async function requestSellerStockChange(
  repo: CommerceRepository,
  sellerId: string,
  productId: string,
  rawItems: unknown,
): Promise<RequestChangeResult> {
  const product = await requireLiveProduct(repo, sellerId, productId);
  if (!product.ok) {
    return product.failure;
  }
  if (!Array.isArray(rawItems)) {
    return validationFailure([{ field: 'variants', message: 'سطرهای موجودی معتبر نیستند.' }]);
  }
  const byId = new Map(product.editor.variants.map((variant) => [variant.id, variant]));
  const seen = new Set<string>();
  const items: Array<{ variantId: string; stockQuantity: number }> = [];
  const issues: SellerIssue[] = [];
  rawItems.forEach((raw, index) => {
    if (typeof raw !== 'object' || raw === null) {
      issues.push({ field: 'variants', message: 'سطرهای موجودی معتبر نیستند.' });
      return;
    }
    const entry = raw as { variantId?: unknown; stockQuantity?: unknown };
    const variantId = typeof entry.variantId === 'string' ? entry.variantId : '';
    const current = byId.get(variantId);
    if (current === undefined) {
      issues.push({
        field: 'variants',
        message: 'یکی از گونه‌های انتخاب‌شده به این محصول تعلق ندارد.',
      });
      return;
    }
    if (seen.has(variantId)) {
      issues.push({ field: 'variants', message: 'هر گونه فقط یک بار در درخواست می‌آید.' });
      return;
    }
    seen.add(variantId);
    const stockQuantity = entry.stockQuantity;
    if (
      typeof stockQuantity !== 'number' ||
      !Number.isInteger(stockQuantity) ||
      stockQuantity < 0 ||
      stockQuantity > 1_000_000
    ) {
      issues.push({
        field: `variants.${index}.stockQuantity`,
        message: 'موجودی باید عدد صحیح و نامنفی باشد.',
      });
      return;
    }
    if (stockQuantity !== current.stockQuantity) {
      items.push({ variantId, stockQuantity });
    }
  });
  if (issues.length > 0) {
    return validationFailure(issues);
  }
  if (items.length === 0) {
    return validationFailure([
      { field: 'variants', message: 'موجودی تازه‌ای وارد نشده است؛ ابتدا عدد جدید را وارد کنید.' },
    ]);
  }
  const approval = await repo.createProductApproval({
    productId,
    action: 'EDIT_STOCK',
    payload: { items },
  });
  if (approval === null) {
    return {
      ok: false,
      code: 'CONFLICT',
      message: 'یک درخواست این محصول در انتظار بررسی مالک است؛ تا بررسی آن درخواست تازه ثبت نمی‌شود.',
    };
  }
  return { ok: true, approvalId: approval.id };
}

/** Deletion of an ACTIVE product → one PENDING DELETE request (archives on approval). */
export async function requestSellerProductDeletion(
  repo: CommerceRepository,
  sellerId: string,
  productId: string,
): Promise<RequestChangeResult> {
  const product = await requireLiveProduct(repo, sellerId, productId);
  if (!product.ok) {
    return product.failure;
  }
  const approval = await repo.createProductApproval({
    productId,
    action: 'DELETE',
    payload: null,
  });
  if (approval === null) {
    return {
      ok: false,
      code: 'CONFLICT',
      message: 'یک درخواست این محصول در انتظار بررسی مالک است؛ تا آن درخواست تعیین تکلیف نشود درخواست حذف ثبت نمی‌شود.',
    };
  }
  return { ok: true, approvalId: approval.id };
}

/* ---------------------------------------------------- admin-side review */

export async function listPendingApprovals(
  repo: CommerceRepository,
): Promise<ProductApprovalQueueItem[]> {
  return repo.listPendingProductApprovals();
}

const DECISION_MESSAGES: Record<string, string> = {
  NOT_FOUND: 'درخواست مورد نظر پیدا نشد.',
  NOT_PENDING: 'این درخواست دیگر در انتظار بررسی نیست.',
  NOT_SELLER_PRODUCT: 'این درخواست به محصول یک فروشنده تعلق ندارد.',
  PRODUCT_MISSING: 'محصول این درخواست پیدا نشد.',
  INVALID_PAYLOAD: 'دادهٔ این درخواست معتبر نیست؛ تغییری اعمال نشد.',
  INVALID_REASON: 'دلیل رد را وارد کنید.',
  NOT_APPLICABLE: 'این تغییر روی وضعیت فعلی محصول قابل اعمال نیست.',
};

export type ApprovalDecisionOutcome =
  | { ok: true; applied: boolean; already: boolean; message: string }
  | { ok: false; code: string; message: string };

function mapDecision(result: ProductApprovalDecisionResult, action: 'approve' | 'reject'): ApprovalDecisionOutcome {
  if (result.ok) {
    if (result.already) {
      return {
        ok: true,
        applied: false,
        already: true,
        message:
          action === 'approve'
            ? 'این درخواست قبلاً تأیید شده بود؛ تغییری دوباره اعمال نشد.'
            : 'این درخواست قبلاً رد شده بود؛ دلیلی که اول ثبت شده باقی است.',
      };
    }
    return {
      ok: true,
      applied: true,
      already: false,
      message: action === 'approve' ? 'درخواست تأیید شد.' : 'درخواست رد شد.',
    };
  }
  return {
    ok: false,
    code: result.reason,
    message: DECISION_MESSAGES[result.reason] ?? 'بررسی درخواست انجام نشد.',
  };
}

/** Approves ONE pending request as the admin (`reviewedBy` = admin username). */
export async function approveApproval(
  repo: CommerceRepository,
  approvalId: string,
  reviewedBy: string,
): Promise<ApprovalDecisionOutcome> {
  if (!isUuid(approvalId)) {
    return { ok: false, code: 'NOT_FOUND', message: DECISION_MESSAGES.NOT_FOUND as string };
  }
  const result = await repo.approveProductApproval(approvalId, reviewedBy);
  return mapDecision(result, 'approve');
}

/** Rejects ONE pending request with the owner's reason (`reviewedBy` = admin). */
export async function rejectApproval(
  repo: CommerceRepository,
  approvalId: string,
  reviewedBy: string,
  rawReason: unknown,
): Promise<ApprovalDecisionOutcome> {
  if (!isUuid(approvalId)) {
    return { ok: false, code: 'NOT_FOUND', message: DECISION_MESSAGES.NOT_FOUND as string };
  }
  const reason = validateRejectionReason(rawReason);
  if (!reason.ok) {
    return { ok: false, code: 'INVALID_REASON', message: reason.message };
  }
  const result = await repo.rejectProductApproval(approvalId, reviewedBy, reason.value);
  return mapDecision(result, 'reject');
}
