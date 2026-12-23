import type {
  ProductApprovalAction,
  ProductApprovalStatus,
  ProductStatus,
} from '@/db/schema';

export type { ProductApprovalAction, ProductApprovalStatus };
import {
  APPROVED_COLOR_MESSAGE,
  APPROVED_SIZE_MESSAGE,
  isApprovedColorName,
  isApprovedSize,
} from '@/lib/fashion-registry';

/**
 * D-205 Phase 2 — the seller product rules, as a PURE module.
 *
 * One place states:
 *  - the seller-facing product STATE, derived from the product row and its
 *    approval records (the product row itself only ever holds
 *    DRAFT/PUBLISHED/ARCHIVED; "pending approval" and "rejected" are the
 *    approval table's facts, so a pending/rejected product stays DRAFT and is
 *    never public in the storefront);
 *  - the approval action/status labels and the rejection-reason rule;
 *  - the proposed-change payloads for EDIT_PRICE / EDIT_STOCK (stored as JSONB
 *    on the request; live data is untouched until the owner approves);
 *  - the seller product-form validation (title, description, category, fabric,
 *    season, price, variant rows) — the seller two-axis matrix uses the same
 *    owner-approved colour names and sizes the admin matrix uses.
 *
 * A seller never sets product status, seller id, approval/review fields or
 * SKU: the service generates them server-side.
 */

export const SELLER_PRODUCT_MAX_VARIANTS = 240;
export const SELLER_PRODUCT_MAX_IMAGES = 8;
export const SELLER_PRODUCT_MAX_STOCK = 1_000_000;
export const SELLER_PRODUCT_DESCRIPTION_MAX = 20_000;
export const SELLER_PRODUCT_TITLE_MAX = 500;
export const REJECTION_REASON_MAX = 1_000;

const MAX_MONEY_TOMAN = 1_000_000_000_000;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/* ----------------------------------------------------------- seller states */

export type SellerProductState = 'DRAFT' | 'PENDING_APPROVAL' | 'ACTIVE' | 'REJECTED';

export const SELLER_PRODUCT_STATE_LABELS: Record<SellerProductState, string> = {
  DRAFT: 'پیش‌نویس',
  PENDING_APPROVAL: 'در انتظار تأیید',
  ACTIVE: 'فعال',
  REJECTED: 'ردشده',
};

/**
 * The seller-facing state, from the product row + its approvals:
 *  - a PENDING request → «در انتظار تأیید» (whatever the row says);
 *  - PUBLISHED → «فعال» (an active product whose change was rejected stays
 *    active — rejection never touches live data);
 *  - DRAFT whose LATEST approval is REJECTED → «ردشده» (editable draft with
 *    the owner's reason visible);
 *  - otherwise DRAFT → «پیش‌نویس».
 * ARCHIVED products are hidden from the seller list (the seller deleted them):
 * the caller filters them out.
 */
export function sellerProductState(input: {
  status: ProductStatus;
  pendingApproval: boolean;
  latestApprovalStatus: ProductApprovalStatus | null;
}): SellerProductState {
  if (input.pendingApproval) {
    return 'PENDING_APPROVAL';
  }
  if (input.status === 'PUBLISHED') {
    return 'ACTIVE';
  }
  if (input.status === 'DRAFT' && input.latestApprovalStatus === 'REJECTED') {
    return 'REJECTED';
  }
  return 'DRAFT';
}

/* --------------------------------------------------------- approval labels */

export const PRODUCT_APPROVAL_ACTION_LABELS: Record<ProductApprovalAction, string> = {
  CREATE: 'ثبت محصول تازه',
  EDIT_PRICE: 'تغییر قیمت',
  EDIT_STOCK: 'تغییر موجودی',
  DELETE: 'حذف محصول',
};

export const PRODUCT_APPROVAL_STATUS_LABELS: Record<ProductApprovalStatus, string> = {
  PENDING: 'در انتظار بررسی',
  APPROVED: 'تأییدشده',
  REJECTED: 'ردشده',
};

/* ------------------------------------------------------------ change payloads */

export interface PriceChangePayload {
  basePrice: number;
}

export interface StockChangeItem {
  variantId: string;
  stockQuantity: number;
}

export interface StockChangePayload {
  items: StockChangeItem[];
}

/** What an EDIT_PRICE / EDIT_STOCK request stores as its proposed change. */
export type ProductApprovalPayload = PriceChangePayload | StockChangePayload;

function isMoneyValue(value: unknown): value is number {
  return (
    typeof value === 'number' &&
    Number.isInteger(value) &&
    value > 0 &&
    value <= MAX_MONEY_TOMAN
  );
}

/** Parses `{ basePrice }`; anything else answers `null` (never a guess). */
export function parsePriceChangePayload(raw: unknown): PriceChangePayload | null {
  if (typeof raw !== 'object' || raw === null) {
    return null;
  }
  const basePrice = (raw as { basePrice?: unknown }).basePrice;
  return isMoneyValue(basePrice) ? { basePrice } : null;
}

/**
 * Parses `{ items: [{ variantId, stockQuantity }] }`. Every item needs a UUID
 * variant id and an integer stock 0..1,000,000; no duplicate variant id; an
 * empty list is refused (an empty stock request proposes nothing).
 */
export function parseStockChangePayload(raw: unknown): StockChangePayload | null {
  if (typeof raw !== 'object' || raw === null) {
    return null;
  }
  const items = (raw as { items?: unknown }).items;
  if (!Array.isArray(items) || items.length === 0) {
    return null;
  }
  const seen = new Set<string>();
  const parsed: StockChangeItem[] = [];
  for (const item of items) {
    if (typeof item !== 'object' || item === null) {
      return null;
    }
    const variantId = (item as { variantId?: unknown }).variantId;
    const stockQuantity = (item as { stockQuantity?: unknown }).stockQuantity;
    if (
      typeof variantId !== 'string' ||
      !UUID_RE.test(variantId) ||
      typeof stockQuantity !== 'number' ||
      !Number.isInteger(stockQuantity) ||
      stockQuantity < 0 ||
      stockQuantity > SELLER_PRODUCT_MAX_STOCK ||
      seen.has(variantId)
    ) {
      return null;
    }
    seen.add(variantId);
    parsed.push({ variantId, stockQuantity });
  }
  return { items: parsed };
}

/* ------------------------------------------------------------ form validation */

export interface SellerProductVariantValue {
  colorName: string;
  size: string;
  stockQuantity: number;
}

export interface SellerProductValues {
  title: string;
  descriptionRaw: string;
  categoryId: string;
  fabricType: string;
  season: string;
  basePrice: number;
  variants: SellerProductVariantValue[];
}

export interface SellerProductDetailsValues {
  title: string;
  descriptionRaw: string;
  categoryId: string;
  fabricType: string;
  season: string;
}

export interface SellerIssue {
  field: string;
  message: string;
}

function readTrimmed(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function titleIssues(title: string): SellerIssue[] {
  if (title === '') {
    return [{ field: 'title', message: 'عنوان محصول الزامی است.' }];
  }
  if (title.length > SELLER_PRODUCT_TITLE_MAX) {
    return [{ field: 'title', message: 'عنوان محصول بیش از ۵۰۰ نویسه است.' }];
  }
  return [];
}

function descriptionIssues(description: string): SellerIssue[] {
  if (description === '') {
    return [{ field: 'descriptionRaw', message: 'توضیحات محصول الزامی است.' }];
  }
  if (description.length > SELLER_PRODUCT_DESCRIPTION_MAX) {
    return [
      { field: 'descriptionRaw', message: 'توضیحات محصول بیش از ۲۰۰۰۰ نویسه است.' },
    ];
  }
  return [];
}

function commonDetailsIssues(input: {
  categoryId?: unknown;
  fabricType?: unknown;
  season?: unknown;
}): SellerIssue[] {
  const issues: SellerIssue[] = [];
  if (readTrimmed(input.categoryId) === '') {
    issues.push({ field: 'categoryId', message: 'دستهٔ محصول را انتخاب کنید.' });
  }
  if (readTrimmed(input.fabricType) === '') {
    issues.push({ field: 'fabricType', message: 'نوع پارچه الزامی است.' });
  }
  if (readTrimmed(input.season) === '') {
    issues.push({ field: 'season', message: 'فصل الزامی است.' });
  }
  return issues;
}

/** Validates the price the seller enters (integer Toman, positive, bounded). */
export function sellerPriceIssues(value: unknown): SellerIssue[] {
  if (!isMoneyValue(value)) {
    return [
      { field: 'basePrice', message: 'قیمت باید عدد صحیح و بزرگ‌تر از صفر به تومان باشد.' },
    ];
  }
  return [];
}

/** Validates title, description, category, fabric and season (active edit). */
export function validateSellerProductDetails(
  input: {
    title?: unknown;
    descriptionRaw?: unknown;
    categoryId?: unknown;
    fabricType?: unknown;
    season?: unknown;
  },
): { ok: true; value: SellerProductDetailsValues } | { ok: false; issues: SellerIssue[] } {
  const title = readTrimmed(input.title);
  const descriptionRaw = readTrimmed(input.descriptionRaw);
  const issues: SellerIssue[] = [
    ...titleIssues(title),
    ...descriptionIssues(descriptionRaw),
    ...commonDetailsIssues(input),
  ];
  if (issues.length > 0) {
    return { ok: false, issues };
  }
  return {
    ok: true,
    value: {
      title,
      descriptionRaw,
      categoryId: readTrimmed(input.categoryId),
      fabricType: readTrimmed(input.fabricType),
      season: readTrimmed(input.season),
    },
  };
}

function variantIssue(field: string, message: string): SellerIssue {
  return { field, message };
}

/**
 * Validates a whole seller product form: the product fields, the price and the
 * variant rows (1..240 rows, each an owner-approved colour + size + a stock
 * 0..1,000,000; no duplicate colour × size combination).
 */
export function validateSellerProduct(
  input: {
    title?: unknown;
    descriptionRaw?: unknown;
    categoryId?: unknown;
    fabricType?: unknown;
    season?: unknown;
    basePrice?: unknown;
    variants?: unknown;
  },
): { ok: true; value: SellerProductValues } | { ok: false; issues: SellerIssue[] } {
  const title = readTrimmed(input.title);
  const descriptionRaw = readTrimmed(input.descriptionRaw);
  const issues: SellerIssue[] = [
    ...titleIssues(title),
    ...descriptionIssues(descriptionRaw),
    ...commonDetailsIssues(input),
    ...sellerPriceIssues(input.basePrice),
  ];

  const rawVariants = input.variants;
  const variants: SellerProductVariantValue[] = [];
  if (!Array.isArray(rawVariants) || rawVariants.length === 0) {
    issues.push(variantIssue('variants', 'حداقل یک ترکیب رنگ و سایز لازم است.'));
  } else if (rawVariants.length > SELLER_PRODUCT_MAX_VARIANTS) {
    issues.push(
      variantIssue(
        'variants',
        `تعداد سطرهای رنگ و سایز بیش از حد مجاز (${SELLER_PRODUCT_MAX_VARIANTS}) است.`,
      ),
    );
  } else {
    const seen = new Set<string>();
    rawVariants.forEach((raw, index) => {
      const at = `variants.${index}`;
      if (typeof raw !== 'object' || raw === null) {
        issues.push(variantIssue('variants', 'سطر رنگ و سایز معتبر نیست.'));
        return;
      }
      const entry = raw as { colorName?: unknown; size?: unknown; stockQuantity?: unknown };
      if (!isApprovedColorName(entry.colorName)) {
        issues.push(variantIssue(`${at}.colorName`, APPROVED_COLOR_MESSAGE));
      }
      if (!isApprovedSize(entry.size)) {
        issues.push(variantIssue(`${at}.size`, APPROVED_SIZE_MESSAGE));
      }
      const stock = entry.stockQuantity;
      if (
        typeof stock !== 'number' ||
        !Number.isInteger(stock) ||
        stock < 0 ||
        stock > SELLER_PRODUCT_MAX_STOCK
      ) {
        issues.push(variantIssue(`${at}.stockQuantity`, 'موجودی باید عدد صحیح و نامنفی باشد.'));
      }
      if (isApprovedColorName(entry.colorName) && isApprovedSize(entry.size)) {
        const cell = `${entry.colorName}::${String(entry.size).trim().toUpperCase()}`;
        if (seen.has(cell)) {
          issues.push(
            variantIssue('variants', 'ترکیب رنگ و سایز تکراری است؛ هر ترکیب فقط یک سطر دارد.'),
          );
        }
        seen.add(cell);
      }
    });
    if (issues.length === 0) {
      for (const raw of rawVariants as Array<{
        colorName: string;
        size: string;
        stockQuantity: number;
      }>) {
        variants.push({
          colorName: raw.colorName.trim(),
          size: raw.size.trim(),
          stockQuantity: raw.stockQuantity,
        });
      }
    }
  }

  if (issues.length > 0) {
    return { ok: false, issues };
  }
  return {
    ok: true,
    value: {
      title,
      descriptionRaw,
      categoryId: readTrimmed(input.categoryId),
      fabricType: readTrimmed(input.fabricType),
      season: readTrimmed(input.season),
      basePrice: input.basePrice as number,
      variants,
    },
  };
}

/* ------------------------------------------------------------- images shape */

export interface SellerImageInput {
  storagePath: string;
  publicUrl: string;
  thumbnailPath: string | null;
  thumbnailUrl: string | null;
}

/**
 * Normalizes the submitted image list's SHAPE (path/url pairs, max 8). The
 * media-reference gate (`validateStoredImageReference`) runs in the service:
 * a submitted reference must be exactly what the configured media provider
 * publishes. Extra client fields (e.g. a forged id) are dropped here.
 */
export function normalizeSellerImages(
  raw: unknown,
): { ok: true; images: SellerImageInput[] } | { ok: false; issues: SellerIssue[] } {
  if (raw === undefined || raw === null) {
    return { ok: true, images: [] };
  }
  if (!Array.isArray(raw)) {
    return { ok: false, issues: [{ field: 'images', message: 'فهرست تصویرها معتبر نیست.' }] };
  }
  if (raw.length > SELLER_PRODUCT_MAX_IMAGES) {
    return {
      ok: false,
      issues: [
        {
          field: 'images',
          message: `حداکثر ${SELLER_PRODUCT_MAX_IMAGES} تصویر برای محصول انتخاب کنید.`,
        },
      ],
    };
  }
  const images: SellerImageInput[] = [];
  for (const item of raw) {
    if (typeof item !== 'object' || item === null) {
      return {
        ok: false,
        issues: [{ field: 'images', message: 'فهرست تصویرها معتبر نیست.' }],
      };
    }
    const entry = item as Record<string, unknown>;
    const storagePath = readTrimmed(entry.storagePath);
    const publicUrl = readTrimmed(entry.publicUrl);
    if (storagePath === '' || publicUrl === '') {
      return {
        ok: false,
        issues: [
          { field: 'images', message: 'مسیر ذخیره‌سازی و نشانی تصویر الزامی است.' },
        ],
      };
    }
    const thumbnailPath = readTrimmed(entry.thumbnailPath);
    const thumbnailUrl = readTrimmed(entry.thumbnailUrl);
    images.push({
      storagePath,
      publicUrl,
      thumbnailPath: thumbnailPath === '' ? null : thumbnailPath,
      thumbnailUrl: thumbnailUrl === '' ? null : thumbnailUrl,
    });
  }
  return { ok: true, images };
}

/* -------------------------------------------------------- rejection reason */

export function validateRejectionReason(
  raw: unknown,
): { ok: true; value: string } | { ok: false; message: string } {
  const reason = readTrimmed(raw);
  if (reason === '') {
    return { ok: false, message: 'دلیل رد را وارد کنید.' };
  }
  if (reason.length > REJECTION_REASON_MAX) {
    return { ok: false, message: 'دلیل رد بیش از ۱۰۰۰ نویسه است.' };
  }
  return { ok: true, value: reason };
}
