import type { ProductStatus, SellerSocialRequestStatus } from '@/db/schema';

/**
 * D-205 Phase 4 (Step 4) — the admin `/admin/social` seller-request queue view,
 * PURE.
 *
 * The queue row is built from the Step 2 read (`listPendingSellerSocialRequests`)
 * plus two lookups the page already has:
 *  - the product's primary image URL (read through the same stored-media rows
 *    the seller approval queue previews);
 *  - the product's existing TELEGRAM draft id, if any — approval will reuse it
 *    rather than creating a second draft.
 *
 * Only PENDING seller requests enter the decision queue; the channel is the
 * fixed TELEGRAM value the database enforces. No server import, no I/O: the
 * page maps the rows and the queue component renders them.
 */

export interface AdminSellerSocialRequestSource {
  request: {
    id: string;
    channel: 'TELEGRAM';
    status: SellerSocialRequestStatus;
    createdAt: Date;
  };
  product: {
    id: string;
    title: string;
    slug: string;
    status: ProductStatus;
  };
  seller: { sellerId: string; shopName: string; phone: string } | null;
}

export interface AdminSellerSocialRequestRow {
  id: string;
  productId: string;
  productTitle: string;
  productSlug: string;
  productStatus: ProductStatus;
  productImageUrl: string | null;
  channel: 'TELEGRAM';
  createdAt: Date;
  sellerShopName: string | null;
  sellerPhone: string | null;
  existingDraftId: string | null;
}

export interface AdminSellerSocialRequestLookups {
  /** Primary stored-media URL per product id. */
  imageByProduct: ReadonlyMap<string, string>;
  /** Existing TELEGRAM draft id per product id. */
  telegramDraftByProduct: ReadonlyMap<string, string>;
}

export function buildAdminSellerSocialRequestRows(
  items: readonly AdminSellerSocialRequestSource[],
  lookups: AdminSellerSocialRequestLookups,
): AdminSellerSocialRequestRow[] {
  const rows: AdminSellerSocialRequestRow[] = [];
  for (const item of items) {
    if (item.request.status !== 'PENDING' || item.request.channel !== 'TELEGRAM') {
      continue;
    }
    rows.push({
      id: item.request.id,
      productId: item.product.id,
      productTitle: item.product.title,
      productSlug: item.product.slug,
      productStatus: item.product.status,
      productImageUrl: lookups.imageByProduct.get(item.product.id) ?? null,
      channel: item.request.channel,
      createdAt: item.request.createdAt,
      sellerShopName: item.seller?.shopName ?? null,
      sellerPhone: item.seller?.phone ?? null,
      existingDraftId: lookups.telegramDraftByProduct.get(item.product.id) ?? null,
    });
  }
  return rows;
}
