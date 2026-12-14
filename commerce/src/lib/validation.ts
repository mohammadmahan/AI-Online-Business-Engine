import type {
  CategoryCreatePayload,
  ProductCreatePayload,
  ProductUpdatePayload,
  VariantPayload,
} from '@/contracts/catalog';
import type { CouponCreatePayload } from '@/contracts/promotions';
import { MAX_META_DESCRIPTION_CHARS, sanitizeCopyText } from '@/lib/copy-text';
import {
  APPROVED_COLOR_MESSAGE,
  APPROVED_SIZE_MESSAGE,
  isApprovedColorName,
  isApprovedSize,
} from '@/lib/fashion-registry';
import { CITY_MESSAGE, PROVINCE_MESSAGE, isApprovedCity, isApprovedProvince } from '@/lib/iran-address';
import { PRODUCT_STATUSES, isProductStatus } from '@/lib/product-status';

/**
 * D-172 Phase 2 — fail-closed validation for every write the merchant panel can
 * make (D-171 §2.2 discipline: invalid or missing input is REFUSED, never
 * normalised into something that looks fine).
 *
 * Pure module: no I/O, no environment, no React — so every rule here is unit
 * tested directly (`src/server/validation.test.ts`).
 *
 * Messages are Persian because they are shown to the boutique owner verbatim;
 * the machine-readable `field` stays in English for the UI to anchor on.
 */

export interface ValidationIssue {
  field: string;
  message: string;
}

export type Validation = { ok: true } | { ok: false; issues: ValidationIssue[] };

/** D-114 money ceiling — the canonical limit, stated once. */
export const MAX_MONEY_TOMAN = 1_000_000_000_000;

const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const HEX_RE = /^#[0-9a-fA-F]{6}$/;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SKU_RE = /^[A-Za-z0-9][A-Za-z0-9._-]{1,63}$/;
const COUPON_RE = /^[A-Z0-9][A-Z0-9._-]{2,31}$/;
const TRACKING_RE = /^[A-Za-z0-9-]{8,24}$/;

export function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

/** Integer Toman, 0 ≤ value ≤ the D-114 ceiling. Rejects floats by design. */
export function isMoney(value: unknown): value is number {
  return (
    typeof value === 'number' &&
    Number.isInteger(value) &&
    value >= 0 &&
    value <= MAX_MONEY_TOMAN
  );
}

export function isPositiveMoney(value: unknown): value is number {
  return isMoney(value) && value > 0;
}

export function isStock(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= 1_000_000;
}

export function isHexColor(value: unknown): value is string {
  return typeof value === 'string' && HEX_RE.test(value);
}

/**
 * A row id in the shape PostgreSQL's `uuid` type accepts.
 *
 * Checked BEFORE a mutation reaches the driver: an arbitrary string would
 * otherwise raise a cast error that the repository boundary reports as
 * `UNEXPECTED`, and "the database broke" is the wrong answer to "the browser
 * sent `variant-does-not-exist`" (D-171 §2.2 — refuse, do not guess).
 */
export function isUuid(value: unknown): value is string {
  return typeof value === 'string' && UUID_RE.test(value.trim());
}

export function normalizeSku(value: string): string {
  return value.trim().toUpperCase();
}

export function normalizeCouponCode(value: string): string {
  return value.trim().toUpperCase();
}

/**
 * Parse an ISO-8601 instant from a form/JSON value.
 *
 * Returns `undefined` for "present but invalid" and `null` for "absent", so the
 * caller can tell the two apart — an empty date field is fine, a typo is not.
 */
export function parseInstant(value: string | null | undefined): Date | null | undefined {
  if (value === null || value === undefined || value === '') {
    return null;
  }
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? undefined : parsed;
}

function issue(field: string, message: string): ValidationIssue {
  return { field, message };
}

function fromIssues(issues: ValidationIssue[]): Validation {
  return issues.length === 0 ? { ok: true } : { ok: false, issues };
}

/* --------------------------------------------------------------- §2.1 input */

export function validateVariant(variant: VariantPayload, index: number): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const at = `variants.${index}`;

  if (!isNonEmptyString(variant.sku)) {
    issues.push(issue(`${at}.sku`, 'کد کالا (SKU) الزامی است.'));
  } else if (!SKU_RE.test(normalizeSku(variant.sku))) {
    issues.push(
      issue(`${at}.sku`, 'کد کالا باید ۲ تا ۶۴ نویسهٔ لاتین، رقم، نقطه، خط تیره یا زیرخط باشد.'),
    );
  }
  if (!isNonEmptyString(variant.colorName)) {
    issues.push(issue(`${at}.colorName`, 'نام رنگ الزامی است.'));
  } else if (!isApprovedColorName(variant.colorName)) {
    // D-198 C5 — the owner-approved vocabulary (D-031), not free text. A row
    // stored before this rule is never re-checked: an edit does not resubmit it.
    issues.push(issue(`${at}.colorName`, APPROVED_COLOR_MESSAGE));
  }
  if (!isHexColor(variant.colorHex)) {
    issues.push(issue(`${at}.colorHex`, 'کد رنگ باید در قالب #RRGGBB باشد.'));
  }
  if (!isNonEmptyString(variant.size)) {
    issues.push(issue(`${at}.size`, 'اندازه (سایز) الزامی است.'));
  } else if (!isApprovedSize(variant.size)) {
    issues.push(issue(`${at}.size`, APPROVED_SIZE_MESSAGE));
  }
  if (variant.stockQuantity !== undefined && !isStock(variant.stockQuantity)) {
    issues.push(issue(`${at}.stockQuantity`, 'موجودی باید عدد صحیح و نامنفی باشد.'));
  }
  if (
    variant.priceOverride !== undefined &&
    variant.priceOverride !== null &&
    !isMoney(variant.priceOverride)
  ) {
    issues.push(issue(`${at}.priceOverride`, 'قیمت اختصاصی باید عدد صحیح و نامنفی به تومان باشد.'));
  }
  return issues;
}

/**
 * Validates a whole product submission (§2.1): product fields, the variant
 * matrix, media flags and the two uniqueness rules the database also enforces —
 * unique SKU, and one row per colour × size. Catching them here turns a
 * constraint violation into a field-level message.
 */
/** The product-level fields both the create and the edit forms submit. */
interface ProductFieldInput {
  title: string;
  slug: string;
  categoryId: string;
  basePrice: number;
  discountPrice?: number | null;
  descriptionRaw: string;
  fabricType: string;
  season: string;
  careInstructions?: unknown;
  /** Optional for creation (defaults to DRAFT); any provided value is checked. */
  status?: unknown;
}

/**
 * The shared field rules (§2.1) — one place decides whether a title, slug,
 * price, discount, description, fabric or season is acceptable, so the create
 * and edit forms cannot drift apart. Status is optional here because creation
 * defaults it; a PROVIDED value must still be one of the schema's statuses.
 */
function productFieldIssues(payload: ProductFieldInput): ValidationIssue[] {
  const issues: ValidationIssue[] = [];

  if (!isNonEmptyString(payload.title)) {
    issues.push(issue('title', 'عنوان محصول الزامی است.'));
  } else if (payload.title.trim().length > 500) {
    issues.push(issue('title', 'عنوان محصول بیش از ۵۰۰ نویسه است.'));
  }
  if (!isNonEmptyString(payload.slug) || !SLUG_RE.test(payload.slug.trim())) {
    issues.push(
      issue('slug', 'نشانی محصول باید با حروف کوچک لاتین، عدد و خط تیره نوشته شود (مثال: manto-keti).'),
    );
  }
  if (!isNonEmptyString(payload.categoryId)) {
    issues.push(issue('categoryId', 'دستهٔ محصول را انتخاب کنید.'));
  }
  if (!isMoney(payload.basePrice) || payload.basePrice <= 0) {
    issues.push(issue('basePrice', 'قیمت پایه باید عدد صحیح و بزرگ‌تر از صفر به تومان باشد.'));
  }
  if (payload.discountPrice !== undefined && payload.discountPrice !== null) {
    if (!isPositiveMoney(payload.discountPrice)) {
      issues.push(issue('discountPrice', 'قیمت تخفیف‌دار باید عدد صحیح و بزرگ‌تر از صفر باشد.'));
    } else if (isMoney(payload.basePrice) && payload.discountPrice > payload.basePrice) {
      issues.push(issue('discountPrice', 'قیمت تخفیف‌دار نمی‌تواند از قیمت پایه بیشتر باشد.'));
    }
  }
  if (!isNonEmptyString(payload.descriptionRaw)) {
    issues.push(issue('descriptionRaw', 'توضیح خام محصول (ورودی موتور هوش مصنوعی) الزامی است.'));
  }
  if (!isNonEmptyString(payload.fabricType)) {
    issues.push(issue('fabricType', 'نوع پارچه الزامی است.'));
  }
  if (!isNonEmptyString(payload.season)) {
    issues.push(issue('season', 'فصل الزامی است.'));
  }
  if (
    payload.careInstructions !== undefined &&
    payload.careInstructions !== null &&
    typeof payload.careInstructions !== 'string'
  ) {
    issues.push(issue('careInstructions', 'راهنمای نگهداری باید متن باشد.'));
  }
  if (payload.status !== undefined && !isProductStatus(payload.status)) {
    issues.push(
      issue('status', `وضعیت محصول باید یکی از ${PRODUCT_STATUSES.join('، ')} باشد.`),
    );
  }
  return issues;
}

/** The edit form submits every product-level field, including the status. */
export function validateProductUpdate(payload: ProductUpdatePayload): Validation {
  const issues = productFieldIssues(payload);
  // D-192 — the SEO meta description. It is OPTIONAL so an older caller that
  // omits it keeps the stored value; `null` and a blank string mean "clear".
  // The length is checked on the normalised text (D-191's rule), so control
  // characters and surrounding whitespace cannot inflate or slip past it.
  if (payload.metaDescription !== undefined && payload.metaDescription !== null) {
    if (typeof payload.metaDescription !== 'string') {
      issues.push(issue('metaDescription', 'توضیح متا باید متن باشد.'));
    } else {
      const normalized = sanitizeCopyText(payload.metaDescription);
      if (normalized !== null && normalized.length > MAX_META_DESCRIPTION_CHARS) {
        issues.push(
          issue(
            'metaDescription',
            `توضیح متا نباید بیش از ${MAX_META_DESCRIPTION_CHARS} نویسه باشد.`,
          ),
        );
      }
    }
  }
  if (!isProductStatus(payload.status)) {
    // Already recorded above for any unknown value; this branch exists so a
    // caller that someday makes `status` optional cannot save without one.
    if (!issues.some((entry) => entry.field === 'status')) {
      issues.push(issue('status', 'وضعیت محصول را انتخاب کنید.'));
    }
  }
  return fromIssues(issues);
}

export function validateProduct(payload: ProductCreatePayload): Validation {
  const issues: ValidationIssue[] = productFieldIssues(payload);

  if (!Array.isArray(payload.variants) || payload.variants.length === 0) {
    issues.push(issue('variants', 'حداقل یک ترکیب رنگ و سایز لازم است.'));
  } else {
    payload.variants.forEach((variant, index) => {
      issues.push(...validateVariant(variant, index));
    });

    const skus = payload.variants.map((variant) => normalizeSku(variant.sku ?? ''));
    if (dupes(skus).length > 0) {
      issues.push(issue('variants', 'کد کالا (SKU) در سطرهای ماتریس تکراری است.'));
    }
    const cells = payload.variants.map(
      (variant) => `${variant.size?.trim()}::${variant.colorName?.trim()}`,
    );
    if (dupes(cells).length > 0) {
      issues.push(issue('variants', 'ترکیب رنگ و سایز تکراری است؛ هر ترکیب فقط یک سطر دارد.'));
    }
  }

  const images = payload.images ?? [];
  const primaries = images.filter((image) => image.isPrimary).length;
  if (primaries > 1) {
    issues.push(issue('images', 'فقط یک تصویر می‌تواند تصویر اصلی باشد.'));
  }
  images.forEach((image, index) => {
    if (!isNonEmptyString(image.storagePath) || !isNonEmptyString(image.publicUrl)) {
      issues.push(issue(`images.${index}`, 'مسیر ذخیره‌سازی و نشانی تصویر الزامی است.'));
    }
    if (
      image.variantId !== undefined &&
      image.variantId !== null &&
      isNonEmptyString(image.variantId)
    ) {
      issues.push(
        issue(
          `images.${index}.variantId`,
          'اتصال تصویر به گونه در فرم ارسال نمی‌شود؛ در این مرحله پیوند با رنگ انجام می‌شود.',
        ),
      );
    }
  });

  return fromIssues(issues);
}

/* --------------------------------------------------------------- §1.1 input */

/**
 * A category submission (D-172 §1.1): the merchant panel's create form.
 *
 * `parentId` belongs to the schema (subcategories) but NOT to this surface yet:
 * accepting it here would offer a hierarchy the panel cannot show or validate, so
 * a non-null value is refused rather than silently dropped.
 */
export function validateCategory(payload: CategoryCreatePayload): Validation {
  const issues: ValidationIssue[] = [];

  if (!isNonEmptyString(payload.name)) {
    issues.push(issue('name', 'نام دسته الزامی است.'));
  } else {
    const name = payload.name.trim();
    if (name.length < 2) {
      issues.push(issue('name', 'نام دسته حداقل ۲ نویسه باشد.'));
    } else if (name.length > 255) {
      issues.push(issue('name', 'نام دسته بیش از ۲۵۵ نویسه است.'));
    }
  }

  if (!isNonEmptyString(payload.slug) || !SLUG_RE.test(payload.slug.trim())) {
    issues.push(
      issue('slug', 'نشانی دسته باید با حروف کوچک لاتین، عدد و خط تیره نوشته شود (مثال: manto-ketani).'),
    );
  } else if (payload.slug.trim().length > 255) {
    issues.push(issue('slug', 'نشانی دسته بیش از ۲۵۵ نویسه است.'));
  }

  if (payload.description !== undefined && payload.description !== null) {
    if (typeof payload.description !== 'string') {
      issues.push(issue('description', 'توضیح دسته باید متن باشد.'));
    } else if (payload.description.trim().length > 2000) {
      issues.push(issue('description', 'توضیح دسته بیش از ۲۰۰۰ نویسه است.'));
    }
  }

  if (payload.parentId !== undefined && payload.parentId !== null && payload.parentId !== '') {
    issues.push(
      issue('parentId', 'دستهٔ والد در این مرحله پشتیبانی نمی‌شود؛ دستهٔ اصلی بسازید.'),
    );
  }

  return fromIssues(issues);
}

/* --------------------------------------------------------------- §2.2 input */

export function validateStockValue(value: unknown): Validation {
  return isStock(value)
    ? { ok: true }
    : { ok: false, issues: [issue('stockQuantity', 'موجودی باید عدد صحیح و نامنفی باشد.')] };
}

export function validatePriceOverride(value: unknown): Validation {
  if (value === null) {
    return { ok: true };
  }
  return isMoney(value)
    ? { ok: true }
    : { ok: false, issues: [issue('priceOverride', 'قیمت اختصاصی باید عدد صحیح و نامنفی به تومان باشد.')] };
}

/* --------------------------------------------------------------- §2.3 input */

export function validateTrackingCode(value: unknown): Validation {
  return typeof value === 'string' && TRACKING_RE.test(value.trim())
    ? { ok: true }
    : {
        ok: false,
        issues: [issue('trackingCode', 'کد رهگیری پستی باید ۸ تا ۲۴ نویسهٔ لاتین، رقم یا خط تیره باشد.')],
      };
}

/* --------------------------------------------------------------- §2.4 input */

export function validateCoupon(payload: CouponCreatePayload, now = new Date()): Validation {
  const issues: ValidationIssue[] = [];
  const code = isNonEmptyString(payload.code) ? normalizeCouponCode(payload.code) : '';

  if (!code || !COUPON_RE.test(code)) {
    issues.push(issue('code', 'کد تخفیف باید ۳ تا ۳۲ نویسهٔ لاتین بزرگ، رقم، نقطه، خط تیره یا زیرخط باشد.'));
  }
  if (payload.discountType !== 'PERCENT' && payload.discountType !== 'FIXED') {
    issues.push(issue('discountType', 'نوع تخفیف باید درصدی یا مبلغ ثابت باشد.'));
  } else if (payload.discountType === 'PERCENT') {
    if (
      typeof payload.discountValue !== 'number' ||
      !Number.isInteger(payload.discountValue) ||
      payload.discountValue < 1 ||
      payload.discountValue > 100
    ) {
      issues.push(issue('discountValue', 'درصد تخفیف باید عدد صحیح بین ۱ تا ۱۰۰ باشد.'));
    }
  } else if (!isPositiveMoney(payload.discountValue)) {
    issues.push(issue('discountValue', 'مبلغ تخفیف ثابت باید عدد صحیح و بزرگ‌تر از صفر به تومان باشد.'));
  }

  if (payload.minSpend !== undefined && !isMoney(payload.minSpend)) {
    issues.push(issue('minSpend', 'حداقل مبلغ خرید باید عدد صحیح و نامنفی به تومان باشد.'));
  }
  if (payload.usageLimit !== undefined && payload.usageLimit !== null) {
    if (
      typeof payload.usageLimit !== 'number' ||
      !Number.isInteger(payload.usageLimit) ||
      payload.usageLimit < 1
    ) {
      issues.push(issue('usageLimit', 'سقف استفاده باید عدد صحیح و بزرگ‌تر از صفر باشد (یا خالی بماند).'));
    }
  }
  const expiresAt = parseInstant(payload.expiresAt);
  if (expiresAt === undefined) {
    issues.push(issue('expiresAt', 'تاریخ انقضا معتبر نیست.'));
  } else if (expiresAt !== null && expiresAt.getTime() <= now.getTime()) {
    issues.push(issue('expiresAt', 'تاریخ انقضا باید در آینده باشد.'));
  }

  return fromIssues(issues);
}

/* --------------------------------------------------------------- §3.4 input */

const PERSIAN_DIGITS_RE = /[\u06F0-\u06F9]/g;
const ARABIC_INDIC_DIGITS_RE = /[\u0660-\u0669]/g;

/**
 * Latin digits from whatever the customer's keyboard produced.
 *
 * Persian and Arabic-Indic numerals are the DEFAULT on many Iranian phones, so
 * a phone number typed as «۰۹۱۲…» must not be rejected as malformed. This
 * normalises the three digit sets — and only those — leaving every other
 * character for the validators below to judge.
 */
export function normalizeDigits(value: string): string {
  return value
    .replace(PERSIAN_DIGITS_RE, (digit) => String(digit.charCodeAt(0) - 0x06f0))
    .replace(ARABIC_INDIC_DIGITS_RE, (digit) => String(digit.charCodeAt(0) - 0x0660));
}

const MOBILE_RE = /^09\d{9}$/;
/**
 * D-198 C1 — an Iranian postal code is ten digits and its first digit is never
 * zero (the 10-digit code is a route code, and every real code starts 1–9).
 * `0000000000` and `0123456789` are therefore refused instead of stored.
 */
const POSTAL_RE = /^[1-9]\d{9}$/;

/** Iranian mobile number (`09xxxxxxxxx`) after digit and separator normalisation. */
export function normalizePhoneNumber(value: string): string {
  return normalizeDigits(value).replace(/[\s\-()]/g, '');
}

export function validatePhoneNumber(value: unknown): Validation {
  if (typeof value !== 'string') {
    return { ok: false, issues: [issue('phoneNumber', 'شمارهٔ موبایل الزامی است.')] };
  }
  const normalized = normalizePhoneNumber(value);
  if (!MOBILE_RE.test(normalized)) {
    return {
      ok: false,
      issues: [issue('phoneNumber', 'شمارهٔ موبایل باید ۱۱ رقم و با ۰۹ شروع شود (مثال: ۰۹۱۲۰۰۰۰۰۰۰).')],
    };
  }
  return { ok: true };
}

/** Iranian postal code: exactly ten digits (IMEI-style separators tolerated). */
export function normalizePostalCode(value: string): string {
  return normalizeDigits(value).replace(/[\s\-]/g, '');
}

export function validatePostalCode(value: unknown): Validation {
  if (typeof value !== 'string') {
    return { ok: false, issues: [issue('postalCode', 'کد پستی الزامی است.')] };
  }
  if (!POSTAL_RE.test(normalizePostalCode(value))) {
    return {
      ok: false,
      issues: [issue('postalCode', 'کد پستی باید ۱۰ رقم باشد و رقم اول آن صفر نباشد.')],
    };
  }
  return { ok: true };
}

/**
 * D-198 C1 — the province half of the structured address.
 *
 * The value must be one of the 31 provinces in `@/lib/iran-address`; a typo or a
 * neighbourhood name is not a province, and it is refused rather than stored.
 */
export function validateProvince(value: unknown): Validation {
  return isApprovedProvince(value)
    ? { ok: true }
    : { ok: false, issues: [issue('province', PROVINCE_MESSAGE)] };
}

/**
 * The city half. A missing or unknown province already reports itself, so this
 * check is skipped in that case instead of blaming the city too.
 */
export function validateCity(province: unknown, city: unknown): Validation {
  if (!isApprovedProvince(province)) {
    return { ok: true };
  }
  return isApprovedCity(province, city)
    ? { ok: true }
    : { ok: false, issues: [issue('city', CITY_MESSAGE)] };
}

function lengthIssue(field: string, label: string, value: unknown, min: number, max: number): ValidationIssue[] {
  if (!isNonEmptyString(value)) {
    return [issue(field, `${label} الزامی است.`)];
  }
  const trimmed = value.trim();
  if (trimmed.length < min) {
    return [issue(field, `${label} حداقل ${min} نویسه باشد.`)];
  }
  if (trimmed.length > max) {
    return [issue(field, `${label} بیش از ${max} نویسه است.`)];
  }
  return [];
}

export function validateCustomerName(value: unknown): Validation {
  return fromIssues(lengthIssue('fullName', 'نام و نام خانوادگی', value, 3, 120));
}

export function validateAddress(value: unknown): Validation {
  return fromIssues(lengthIssue('address', 'نشانی', value, 10, 500));
}

/**
 * One checkout submission (§3.4): the customer block only. Lines, coupon and
 * shipping are validated by `placeOrder`, which also re-resolves them against
 * the SSOT — format validation and stock/pricing authority are separate steps
 * on purpose.
 */
export function validateCheckoutCustomer(input: {
  fullName: unknown;
  phoneNumber: unknown;
  address: unknown;
  postalCode: unknown;
  /**
   * D-198 C1 — the structured address. When EITHER key is present the
   * submission is in structured mode and both are required; when neither key is
   * present the legacy free-text address is accepted unchanged, so a caller
   * written before the selectors existed (and every stored order) keeps working.
   * A key present with an empty value is NOT legacy — it is a refused answer.
   */
  province?: unknown;
  city?: unknown;
}): Validation {
  const results = [
    validateCustomerName(input.fullName),
    validatePhoneNumber(input.phoneNumber),
    validateAddress(input.address),
    validatePostalCode(input.postalCode),
  ];
  if (input.province !== undefined || input.city !== undefined) {
    results.push(validateProvince(input.province), validateCity(input.province, input.city));
  }
  return fromIssues(results.flatMap((result) => (result.ok ? [] : result.issues)));
}

/* ------------------------------------------------------------------ helpers */

export function dupes(values: string[]): string[] {
  const seen = new Set<string>();
  const repeated = new Set<string>();
  for (const value of values) {
    if (seen.has(value)) {
      repeated.add(value);
    }
    seen.add(value);
  }
  return [...repeated];
}

export function issuesToMessage(issues: ValidationIssue[]): string {
  return issues.map((entry) => entry.message).join(' ');
}
