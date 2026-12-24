import type { ProductStatus, SellerStatus } from '@/db/schema';
import {
  SELLER_PRODUCT_STATE_LABELS,
  type SellerProductState,
} from '@/lib/seller-products';
import {
  blocksSellerSocialRequest,
  sellerSocialRequestRefusal,
  type SellerSocialDerivedState,
  type SellerSocialState,
} from '@/lib/seller-social';
import {
  SOCIAL_JOB_DELIVERY_LABELS,
  type SocialJobDeliveryMode,
} from '@/lib/social-schedule';

/**
 * D-205 Phase 4 (Step 3) — the seller-facing Telegram social wording and the
 * read-only UI eligibility rules, PURE.
 *
 * OD-P4-1 fixes the exact Persian labels used on `/seller/social`; they live
 * here once so the page, the cards and the tests read the same strings. The
 * publication-phase label keeps the existing merchant wording
 * (`SOCIAL_JOB_DELIVERY_LABELS`): a mock receipt reads «ثبت آزمایشی», never
 * «منتشر شد».
 *
 * The seller has no publish, schedule, dispatch or withdrawal control here:
 * the request is read-only after submission and the owner runs the existing
 * `/admin/social` flow.
 */

export const SELLER_SOCIAL_PAGE_TITLE = 'انتشار در تلگرام';
export const SELLER_SOCIAL_SUBMIT_LABEL = 'ثبت درخواست انتشار';
export const SELLER_SOCIAL_BLOCKED_LABEL = 'درخواست در حال بررسی است';
export const SELLER_SOCIAL_REJECTION_REASON_HEADING = 'دلیل رد شدن';

/** OD-P4-1 — the exact state labels for the seller's derived state. */
export const SELLER_SOCIAL_STATE_LABELS: Record<SellerSocialState, string> = {
  PENDING_REVIEW: 'در انتظار بررسی',
  APPROVED: 'تأیید شده',
  PREPARING: 'در حال آماده‌سازی',
  READY: 'آماده انتشار',
  SCHEDULED: 'زمان‌بندی شده',
  PUBLISHED: 'منتشر شد',
  FAILED: 'ناموفق',
  CANCELLED: 'لغو شده',
  SKIPPED_OUT_OF_STOCK: 'ناموجود شده و منتشر نشد',
  REJECTED: 'رد شده',
};

/**
 * The label the seller sees for one derived state.
 *
 * A COMPLETED job carries a delivery mode: a mock receipt reads
 * «ثبت آزمایشی» and a real send reads «منتشر شد» — the existing
 * `SOCIAL_JOB_DELIVERY_LABELS` wording, never a false published claim. A
 * COMPLETED job whose delivery was not recorded keeps the existing honest
 * `socialJobStatusLabel` text («ثبت‌شده (نامشخص)»). Every other state uses its
 * OD-P4-1 label.
 */
export function sellerSocialStateLabel(derived: SellerSocialDerivedState): string {
  if (derived.state === 'PUBLISHED') {
    const delivery: SocialJobDeliveryMode | null = derived.deliveryMode;
    if (delivery === 'mock') {
      return SOCIAL_JOB_DELIVERY_LABELS.mock;
    }
    if (delivery === 'live') {
      return SOCIAL_JOB_DELIVERY_LABELS.live;
    }
    return derived.label ?? SOCIAL_JOB_DELIVERY_LABELS.unknown;
  }
  return SELLER_SOCIAL_STATE_LABELS[derived.state];
}

export type SellerSocialStateTone = 'neutral' | 'primary' | 'success' | 'warning' | 'danger';

export function sellerSocialStateTone(state: SellerSocialState): SellerSocialStateTone {
  switch (state) {
    case 'PENDING_REVIEW':
    case 'PREPARING':
    case 'SKIPPED_OUT_OF_STOCK':
      return 'warning';
    case 'APPROVED':
    case 'SCHEDULED':
      return 'primary';
    case 'READY':
    case 'PUBLISHED':
      return 'success';
    case 'FAILED':
    case 'REJECTED':
      return 'danger';
    case 'CANCELLED':
      return 'neutral';
  }
}

/* --------------------------------------------------- eligible products UI */

export interface SellerSocialProductSource {
  id: string;
  title: string;
  status: ProductStatus;
  primaryImageUrl: string | null;
  /** The existing seller-facing product state (for its label only). */
  state: SellerProductState;
}

export interface SellerSocialRequestSource {
  productId: string;
  derived: SellerSocialDerivedState;
}

export interface SellerSocialEligibleProduct {
  id: string;
  title: string;
  imageUrl: string;
  productStateLabel: string;
  /** The derived state of the earlier request still in progress, or null. */
  blockingState: SellerSocialState | null;
}

/**
 * The derived state of an earlier Telegram request for this product that
 * still blocks a new one (OD-P4-3: PENDING_REVIEW, PREPARING, READY,
 * SCHEDULED), or `null`. Another product's request never blocks.
 */
export function sellerSocialBlockingState(
  productId: string,
  requests: readonly SellerSocialRequestSource[],
): SellerSocialState | null {
  for (const request of requests) {
    if (request.productId !== productId) {
      continue;
    }
    if (blocksSellerSocialRequest(request.derived.state)) {
      return request.derived.state;
    }
  }
  return null;
}

/**
 * The eligible-products section for `/seller/social`.
 *
 * The rows arrive already scoped to the verified seller (`listSellerProducts`
 * carries `seller_id` in SQL); THIS function keeps only a PUBLISHED product
 * with at least one image and attaches the blocking state from the seller's
 * own requests. The server re-checks every guard on submit regardless.
 */
export function selectEligibleSellerSocialProducts(
  products: readonly SellerSocialProductSource[],
  requests: readonly SellerSocialRequestSource[],
): SellerSocialEligibleProduct[] {
  const eligible: SellerSocialEligibleProduct[] = [];
  for (const product of products) {
    if (product.status !== 'PUBLISHED' || product.primaryImageUrl === null) {
      continue;
    }
    eligible.push({
      id: product.id,
      title: product.title,
      imageUrl: product.primaryImageUrl,
      productStateLabel: SELLER_PRODUCT_STATE_LABELS[product.state],
      blockingState: sellerSocialBlockingState(product.id, requests),
    });
  }
  return eligible;
}

/* ------------------------------------------------------ entry eligibility */

export interface SellerProductSocialEntryInput {
  sellerStatus: SellerStatus | null;
  /** The verified session's seller id. */
  sellerId: string;
  /** The product's owner (`products.seller_id`; null = store-owned). */
  productSellerId: string | null;
  productStatus: ProductStatus;
  imageCount: number;
}

/**
 * True when the product-detail entry to `/seller/social` may show. It reuses
 * the Step 2 pure refusal rule (with no earlier request): only an ACTIVE
 * seller's own PUBLISHED product with at least one image qualifies, so a
 * store-owned, foreign, draft, archived, rejected or image-less product and a
 * suspended seller expose no request path.
 */
export function sellerProductSocialEntryVisible(input: SellerProductSocialEntryInput): boolean {
  return (
    sellerSocialRequestRefusal({
      sellerStatus: input.sellerStatus,
      sellerId: input.sellerId,
      productSellerId: input.productSellerId,
      productStatus: input.productStatus,
      imageCount: input.imageCount,
      earlierStates: [],
    }) === null
  );
}
