import { sanitizeCopyText, MAX_DESCRIPTION_CHARS, MAX_META_DESCRIPTION_CHARS } from '@/lib/copy-text';
import { toDescriptionHtml } from '@/lib/variant-matrix';
import { isUuid } from '@/lib/validation';

import type { CommerceRepository } from '../repository';

/**
 * D-191 — "Apply to Product": the ONE write path from the B7 copy preview into
 * the catalog.
 *
 * It is deliberately narrower than the product edit service:
 *  - it writes `description_raw`, `description_html` and `meta_description`, and
 *    nothing else — price, discount, status, title, category, variants, stock
 *    and media are not in the payload at all;
 *  - the HTML body is re-derived from the plain text with the same escaping the
 *    create path uses, so generated copy can never inject markup;
 *  - control characters are removed and both fields are length-capped, so a
 *    crafted action body cannot park a 10 MB string in a catalog row;
 *  - a malformed or unknown product id is a refusal, not a database cast error.
 *
 * The authority checks (admin session) live in the server action that calls
 * this; the service stays a pure function of an injected repository so the
 * rules are unit-testable without a database.
 */

// The rules live in `@/lib/copy-text` so D-192's edit form counts and
// normalises text exactly the way this write path does.
export { sanitizeCopyText, MAX_DESCRIPTION_CHARS, MAX_META_DESCRIPTION_CHARS };

export interface ProductCopyInput {
  /** The generated `seo_copy.web_copy_fa` text, as plain text. */
  descriptionRaw: string;
  /** The generated `seo_copy.meta_description_fa`; empty means "clear it". */
  metaDescription: string;
}

export type ProductCopyResult =
  | { ok: true; productId: string }
  | {
      ok: false;
      code: 'NOT_FOUND' | 'VALIDATION_ERROR';
      message: string;
      field?: 'productId' | 'descriptionRaw' | 'metaDescription';
    };

export async function applyProductCopy(
  repo: CommerceRepository,
  productId: unknown,
  input: unknown,
): Promise<ProductCopyResult> {
  if (!isUuid(productId)) {
    return { ok: false, code: 'NOT_FOUND', message: 'محصول مورد نظر پیدا نشد.' };
  }
  if (typeof input !== 'object' || input === null) {
    return {
      ok: false,
      code: 'VALIDATION_ERROR',
      message: 'متن ارسالی معتبر نیست.',
      field: 'descriptionRaw',
    };
  }

  const { descriptionRaw, metaDescription } = input as Record<string, unknown>;
  const description = sanitizeCopyText(descriptionRaw);
  if (description === null || description === '') {
    return {
      ok: false,
      code: 'VALIDATION_ERROR',
      message: 'متن توضیح محصول خالی است؛ متنی برای اعمال وجود ندارد.',
      field: 'descriptionRaw',
    };
  }
  if (description.length > MAX_DESCRIPTION_CHARS) {
    return {
      ok: false,
      code: 'VALIDATION_ERROR',
      message: 'متن توضیح محصول بیش از حد مجاز بزرگ است.',
      field: 'descriptionRaw',
    };
  }

  const meta = sanitizeCopyText(metaDescription ?? '');
  if (meta === null) {
    return {
      ok: false,
      code: 'VALIDATION_ERROR',
      message: 'توضیح متا معتبر نیست.',
      field: 'metaDescription',
    };
  }
  if (meta.length > MAX_META_DESCRIPTION_CHARS) {
    return {
      ok: false,
      code: 'VALIDATION_ERROR',
      message: 'توضیح متا بیش از حد مجاز بزرگ است.',
      field: 'metaDescription',
    };
  }

  // Existence is checked before the write so an unknown id answers the same
  // refusal in both repository implementations.
  const existing = await repo.getProductForEdit(productId);
  if (existing === null) {
    return { ok: false, code: 'NOT_FOUND', message: 'محصول مورد نظر پیدا نشد.' };
  }

  const written = await repo.updateProductCopy(productId, {
    descriptionRaw: description,
    descriptionHtml: toDescriptionHtml(description),
    metaDescription: meta === '' ? null : meta,
  });
  if (!written) {
    return { ok: false, code: 'NOT_FOUND', message: 'محصول مورد نظر پیدا نشد.' };
  }
  return { ok: true, productId };
}
