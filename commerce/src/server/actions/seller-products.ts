'use server';

import { revalidatePath } from 'next/cache';

import { withSellerRepository } from '../auth/with-seller';
import type { CommerceActionResult } from '../db-context';
import {
  createSellerProduct,
  deleteSellerDraft,
  requestSellerPriceChange,
  requestSellerProductDeletion,
  requestSellerStockChange,
  saveSellerDraft,
  saveSellerLiveDetails,
  submitSellerProduct,
} from '../services/seller-products';

/**
 * D-205 Phase 2 — the seller product Server Actions.
 *
 * Every action runs inside `withSellerRepository`, so the seller id ALWAYS
 * comes from the verified seller session — never from an argument the browser
 * sent. The service owns the rules (status, ownership, approval, media gate);
 * an action only checks its argument SHAPE and maps a refusal to the
 * serializable result the form renders.
 *
 * The seller never sets the product status, approval/review fields or SKUs:
 * those are server-generated or the admin's.
 */

export interface SellerProductFormPayload {
  title?: unknown;
  descriptionRaw?: unknown;
  categoryId?: unknown;
  fabricType?: unknown;
  season?: unknown;
  basePrice?: unknown;
  variants?: unknown;
  images?: unknown;
}

function revalidateSellerProducts(productId?: string): void {
  revalidatePath('/seller');
  revalidatePath('/seller/products');
  if (productId !== undefined) {
    revalidatePath(`/seller/products/${productId}`);
  }
  revalidatePath('/admin/approvals');
  revalidatePath('/admin/products');
  revalidatePath('/catalog');
  revalidatePath('/products/[slug]', 'page');
}

/** Creates a DRAFT product; with `submit: true` also opens the CREATE request. */
export async function createSellerProductAction(input: {
  product: SellerProductFormPayload;
  submit: boolean;
}): Promise<
  CommerceActionResult<{ productId: string; submitted: boolean; message?: string }>
> {
  const result = await withSellerRepository<{
    productId: string;
    submitted: boolean;
    message?: string;
  }>(async (repo, session) => {
    const product =
      typeof input?.product === 'object' && input.product !== null ? input.product : {};
    const created = await createSellerProduct(repo, session.sellerId, product);
    if (!created.ok) {
      return {
        ok: false as const,
        code: created.code,
        message: created.message,
        field: created.issues?.[0]?.field,
        issues: created.issues,
      };
    }
    if (input.submit === true) {
      const submitted = await submitSellerProduct(repo, session.sellerId, created.productId);
      if (!submitted.ok) {
        return {
          ok: true as const,
          data: { productId: created.productId, submitted: false, message: submitted.message },
        };
      }
      return { ok: true as const, data: { productId: created.productId, submitted: true } };
    }
    return { ok: true as const, data: { productId: created.productId, submitted: false } };
  });
  if (result.ok) {
    revalidateSellerProducts(result.data.productId);
  }
  return result;
}

/** Saves a DRAFT (or REJECTED) product; with `submit: true` also resubmits it. */
export async function updateSellerProductAction(input: {
  productId: string;
  product: SellerProductFormPayload;
  submit: boolean;
}): Promise<
  CommerceActionResult<{ productId: string; submitted: boolean; message?: string }>
> {
  const result = await withSellerRepository<{
    productId: string;
    submitted: boolean;
    message?: string;
  }>(async (repo, session) => {
    if (typeof input?.productId !== 'string') {
      return { ok: false as const, code: 'VALIDATION_ERROR' as const, message: 'شناسهٔ محصول معتبر نیست.' };
    }
    const product =
      typeof input?.product === 'object' && input.product !== null ? input.product : {};
    const saved = await saveSellerDraft(repo, session.sellerId, input.productId, product);
    if (!saved.ok) {
      return {
        ok: false as const,
        code: saved.code,
        message: saved.message,
        field: saved.issues?.[0]?.field,
        issues: saved.issues,
      };
    }
    if (input.submit === true) {
      const submitted = await submitSellerProduct(repo, session.sellerId, input.productId);
      if (!submitted.ok) {
        return {
          ok: true as const,
          data: { productId: input.productId, submitted: false, message: submitted.message },
        };
      }
      return { ok: true as const, data: { productId: input.productId, submitted: true } };
    }
    return { ok: true as const, data: { productId: input.productId, submitted: false } };
  });
  if (result.ok) {
    revalidateSellerProducts(input.productId);
  }
  return result;
}

/** Submits a DRAFT (or REJECTED) product for owner approval (CREATE request). */
export async function submitSellerProductAction(input: {
  productId: string;
}): Promise<CommerceActionResult<{ approvalId: string }>> {
  const result = await withSellerRepository<{ approvalId: string }>(async (repo, session) => {
    if (typeof input?.productId !== 'string') {
      return { ok: false as const, code: 'VALIDATION_ERROR' as const, message: 'شناسهٔ محصول معتبر نیست.' };
    }
    const submitted = await submitSellerProduct(repo, session.sellerId, input.productId);
    if (!submitted.ok) {
      return {
        ok: false as const,
        code: submitted.code,
        message: submitted.message,
      };
    }
    return { ok: true as const, data: { approvalId: submitted.approvalId } };
  });
  if (result.ok) {
    revalidateSellerProducts(input.productId);
  }
  return result;
}

/** Deletes a seller's own DRAFT product directly (no approval needed). */
export async function deleteSellerDraftAction(input: {
  productId: string;
}): Promise<CommerceActionResult<{ productId: string }>> {
  const result = await withSellerRepository<{ productId: string }>(async (repo, session) => {
    if (typeof input?.productId !== 'string') {
      return { ok: false as const, code: 'VALIDATION_ERROR' as const, message: 'شناسهٔ محصول معتبر نیست.' };
    }
    const deleted = await deleteSellerDraft(repo, session.sellerId, input.productId);
    if (!deleted.ok) {
      return { ok: false as const, code: deleted.code, message: deleted.message };
    }
    return { ok: true as const, data: { productId: input.productId } };
  });
  if (result.ok) {
    revalidateSellerProducts();
  }
  return result;
}

/** Updates ONLY the details/gallery of a seller's own ACTIVE product. */
export async function saveSellerLiveDetailsAction(input: {
  productId: string;
  details: {
    title?: unknown;
    descriptionRaw?: unknown;
    categoryId?: unknown;
    fabricType?: unknown;
    season?: unknown;
    images?: unknown;
  };
}): Promise<CommerceActionResult<{ productId: string }>> {
  const result = await withSellerRepository<{ productId: string }>(async (repo, session) => {
    if (typeof input?.productId !== 'string') {
      return { ok: false as const, code: 'VALIDATION_ERROR' as const, message: 'شناسهٔ محصول معتبر نیست.' };
    }
    const details =
      typeof input?.details === 'object' && input.details !== null ? input.details : {};
    const saved = await saveSellerLiveDetails(repo, session.sellerId, input.productId, details);
    if (!saved.ok) {
      return {
        ok: false as const,
        code: saved.code,
        message: saved.message,
        field: saved.issues?.[0]?.field,
        issues: saved.issues,
      };
    }
    return { ok: true as const, data: { productId: input.productId } };
  });
  if (result.ok) {
    revalidateSellerProducts(input.productId);
  }
  return result;
}

/** Opens one PENDING EDIT_PRICE request for an ACTIVE product. */
export async function requestPriceChangeAction(input: {
  productId: string;
  basePrice: unknown;
}): Promise<CommerceActionResult<{ approvalId: string }>> {
  const result = await withSellerRepository<{ approvalId: string }>(async (repo, session) => {
    if (typeof input?.productId !== 'string') {
      return { ok: false as const, code: 'VALIDATION_ERROR' as const, message: 'شناسهٔ محصول معتبر نیست.' };
    }
    const requested = await requestSellerPriceChange(
      repo,
      session.sellerId,
      input.productId,
      input.basePrice,
    );
    if (!requested.ok) {
      return {
        ok: false as const,
        code: requested.code,
        message: requested.message,
        field: requested.issues?.[0]?.field,
        issues: requested.issues,
      };
    }
    return { ok: true as const, data: { approvalId: requested.approvalId } };
  });
  if (result.ok) {
    revalidateSellerProducts(input.productId);
  }
  return result;
}

/** Opens one PENDING EDIT_STOCK request for an ACTIVE product's variants. */
export async function requestStockChangeAction(input: {
  productId: string;
  items: unknown;
}): Promise<CommerceActionResult<{ approvalId: string }>> {
  const result = await withSellerRepository<{ approvalId: string }>(async (repo, session) => {
    if (typeof input?.productId !== 'string') {
      return { ok: false as const, code: 'VALIDATION_ERROR' as const, message: 'شناسهٔ محصول معتبر نیست.' };
    }
    const requested = await requestSellerStockChange(
      repo,
      session.sellerId,
      input.productId,
      input.items,
    );
    if (!requested.ok) {
      return {
        ok: false as const,
        code: requested.code,
        message: requested.message,
        field: requested.issues?.[0]?.field,
        issues: requested.issues,
      };
    }
    return { ok: true as const, data: { approvalId: requested.approvalId } };
  });
  if (result.ok) {
    revalidateSellerProducts(input.productId);
  }
  return result;
}

/** Opens one PENDING DELETE request for an ACTIVE product (archives on approval). */
export async function requestProductDeletionAction(input: {
  productId: string;
}): Promise<CommerceActionResult<{ approvalId: string }>> {
  const result = await withSellerRepository<{ approvalId: string }>(async (repo, session) => {
    if (typeof input?.productId !== 'string') {
      return { ok: false as const, code: 'VALIDATION_ERROR' as const, message: 'شناسهٔ محصول معتبر نیست.' };
    }
    const requested = await requestSellerProductDeletion(repo, session.sellerId, input.productId);
    if (!requested.ok) {
      return {
        ok: false as const,
        code: requested.code,
        message: requested.message,
      };
    }
    return { ok: true as const, data: { approvalId: requested.approvalId } };
  });
  if (result.ok) {
    revalidateSellerProducts(input.productId);
  }
  return result;
}
