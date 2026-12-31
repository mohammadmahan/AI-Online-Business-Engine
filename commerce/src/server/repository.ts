import { and, asc, desc, eq, exists, gt, gte, ilike, inArray, isNotNull, lt, lte, ne, notExists, or, sql } from 'drizzle-orm';

import type {
  CartAvailabilityLine,
  CheckoutTotals,
  ColorSwatch,
  StockLevel,
  StorefrontImageRef,
  StorefrontProductCard,
  StorefrontProductDetail,
  StorefrontVariantView,
} from '@/contracts/storefront';
import type { CommerceDb } from '@/db';
import { sortSizes } from '@/lib/catalog-filters';
import { computeCheckoutTotals, evaluateCoupon } from '@/lib/checkout-rules';
import { stockLevelFor } from '@/lib/inventory-rules';
import {
  STOCK_MOVEMENT_REASONS,
  stockMovementKindForRestock,
  type StockMovementKind,
  type StockMovementSource,
} from '@/lib/stock-ledger';
import { REVENUE_STATUSES, normalizeOrderNumber } from '@/lib/order-rules';
import {
  SELLER_NEW_ORDER_STATUSES,
  SELLER_TODAY_SALES_STATUSES,
} from '@/lib/seller-dashboard';
import type { SellerProfileWrite } from '@/lib/seller-profile';
import {
  SETTLEMENT_ELIGIBLE_ORDER_STATUSES,
  type SellerSettlementCurrency,
} from '@/lib/seller-settlements';
import { maskIranianIban } from '@/lib/seller-payout-requests';
import {
  parsePriceChangePayload,
  parseStockChangePayload,
  type ProductApprovalPayload,
} from '@/lib/seller-products';
import type {
  SocialChannel,
  SocialPostDraft,
  SocialPostRecord,
  SocialPostStatus,
} from '@/lib/social-copy';
import type {
  OperationalAlertKind,
  OperationalAlertSeverity,
  OperationalAlertStatus,
} from '@/lib/operational-alert';
import type {
  NewSocialPublishJob,
  SocialJobDeliveryMode,
  SocialJobFinish,
  SocialJobRetry,
  SocialPublishJobRecord,
  SocialPublishJobStatus,
} from '@/lib/social-schedule';
import { isSocialJobDeliveryMode } from '@/lib/social-schedule';
import type {
  NewSocialDraft,
  SocialDraftChannel,
  SocialDraftContent,
  SocialDraftRecord,
} from '@/lib/social-draft';
import {
  AI_DRAFT_OUTBOX_CHANNEL,
  buildAiDraftOutboxPayload,
  type AiDraftDecisionResult,
  type AiDraftFacts,
  type AiDraftMode,
  type AiDraftRecord,
  type AiDraftStatus,
  type NewAiDraft,
} from '@/lib/ai-draft';
import {
  MAX_SMS_ATTEMPTS,
  NOTIFICATION_LEASE_MS,
  normalizeSmsRecipient,
  orderReference,
  type OrderNotificationChannel,
  type OrderNotificationKind,
} from '@/lib/notification-rules';
import {
  estimateParcel,
  quoteShipping,
  type ShippingConfig,
} from '@/lib/shipping';
import { getShippingConfig } from '@/server/shipping/config';
import { normalizePhoneNumber, normalizePostalCode } from '@/lib/validation';
import {
  categories,
  coupons,
  customers,
  notificationOutbox,
  operationalAlerts,
  orderItems,
  orderStatusHistory,
  orders,
  productApprovals,
  productImages,
  productVariants,
  products,
  sellers,
  sellerSettlements,
  sellerPayoutRequests,
  users,
  socialDrafts,
  socialPostOutbox,
  socialPublishJobs,
  sellerSocialRequests,
  aiDrafts,
  stockMovements,
} from '@/db/schema';
import type {
  DiscountType,
  NotificationStatus,
  OrderItemSellerStatus,
  OrderPaymentMethod,
  OrderStatus,
  OrderStatusSource,
  ProductApprovalAction,
  ProductApprovalStatus,
  ProductStatus,
  SellerSettlementStatus,
  SellerPayoutRequestStatus,
  SellerSocialRequestStatus,
  SellerStatus,
  UserRole,
} from '@/db/schema';

/**
 * D-172 Phase 2 — the single persistence seam of the merchant admin.
 *
 * Everything above this file (services, server actions, UI) talks to this
 * interface and never to Drizzle directly. Two consequences that matter:
 *
 *  - the service layer is a pure function of an injected repository, so the
 *    business rules are unit-testable with no database at all
 *    (`src/server/repository-memory.ts` is the test double);
 *  - the Postgres implementation is the only place that knows the schema, so a
 *    schema change lands in exactly one file.
 *
 * Read models below are DISPLAY aggregates (a product with its counts, an order
 * with its lines). They are deliberately not in `src/contracts/` — that module
 * is the persisted entity contract, this one is the admin's view of it.
 */

export interface ProductListItem {
  id: string;
  title: string;
  slug: string;
  status: ProductStatus;
  basePrice: number;
  discountPrice: number | null;
  variantCount: number;
  imageCount: number;
}

/**
 * The catalog list's filters, applied in SQL so a page is a page of the FILTERED
 * set. `search` matches the title or the slug, case-insensitively.
 */
export interface ProductListFilter {
  search?: string;
  status?: ProductStatus;
  /**
   * D-205 Phase 0 — when set, only the products this seller owns. Omitted (or
   * `null` is never passed) means the admin list: every product, store-owned
   * (`seller_id IS NULL`) included.
   */
  sellerId?: string;
}

/** D-205 Phase 0 — creating one seller login account + its shop. */
export interface NewSellerAccountInput {
  /** Normalised Iranian mobile (`09…`); the login identity. */
  phone: string;
  /** `scrypt:N:r:p:saltHex:keyHex` (see `hashSellerPassword`). */
  passwordHash: string;
  shopName: string;
  /** Latin lowercase slug, unique across shops. */
  slug: string;
  /** Whole percent 0..100; omitted = no individual override (NULL → global default applies). */
  commissionPercent?: number;
}

/** What creating a seller writes; the shop starts `PENDING`. */
export interface SellerAccountRecord {
  sellerId: string;
  userId: string;
  status: SellerStatus;
}

/** What the seller login check reads (never sent to the browser). */
export interface SellerLoginRecord {
  sellerId: string;
  userId: string;
  shopName: string;
  status: SellerStatus;
  role: UserRole;
  passwordHash: string;
  commissionPercent: number | null;
}

/** What the seller guard re-reads from the database on every request. */
export interface SellerSessionRecord {
  sellerId: string;
  userId: string;
  shopName: string;
  status: SellerStatus;
  role: UserRole;
}

/** D-205 Phase 1 — the seller's own shop profile as onboarding/settings read it. */
export interface SellerProfileRecord {
  sellerId: string;
  shopName: string;
  slug: string;
  phone: string;
  status: SellerStatus;
  commissionPercent: number | null;
  description: string | null;
  address: string | null;
  imagePath: string | null;
  imageUrl: string | null;
}

/**
 * One seller's commission setting for the admin finance area: the individual
 * override (`commissionPercent` NULL = no override, global default applies).
 */
export interface SellerCommissionSettingRow {
  sellerId: string;
  shopName: string;
  commissionPercent: number | null;
}

/** D-205 Phase 1 — the three read-only dashboard figures. */
export interface SellerDashboardStats {
  /** Own lines' gross sales (`quantity * unit_price`) since the day's start. */
  todaySales: number;
  /** Distinct orders holding own lines that are still PENDING or PAID. */
  newOrders: number;
  /** Published own products with no active in-stock variant. */
  outOfStockProducts: number;
}

/* ------------------------------------------- D-205 Phase 2 — approvals */

/** D-205 Phase 2 — one approval request row as read back. */
export interface ProductApprovalRecord {
  id: string;
  productId: string;
  action: ProductApprovalAction;
  status: ProductApprovalStatus;
  reviewedBy: string | null;
  reviewedAt: Date | null;
  /** The owner's rejection reason (required exactly when REJECTED). */
  reason: string | null;
  /** The proposed change for EDIT_PRICE / EDIT_STOCK; null otherwise. */
  payload: ProductApprovalPayload | null;
  createdAt: Date;
}

/** D-205 Phase 2 — one seller product row on `/seller/products`. */
export interface SellerProductSummaryRow {
  id: string;
  title: string;
  slug: string;
  status: ProductStatus;
  basePrice: number;
  discountPrice: number | null;
  variantCount: number;
  stockTotal: number;
  primaryImageUrl: string | null;
  /** The PENDING approval, or null (at most one by the unique index). */
  pendingApproval: ProductApprovalRecord | null;
  /** The most recent approval row (any status), or null. */
  latestApproval: ProductApprovalRecord | null;
}

/** One variant row the seller's edit page reads. */
export interface SellerProductEditorVariant {
  id: string;
  sku: string;
  colorName: string;
  colorHex: string;
  size: string;
  stockQuantity: number;
  priceOverride: number | null;
  isActive: boolean;
}

/** One image row the seller's edit page reads. */
export interface SellerProductEditorImage {
  id: string;
  storagePath: string;
  publicUrl: string;
  thumbnailPath: string | null;
  thumbnailUrl: string | null;
  displayOrder: number;
  isPrimary: boolean;
}

/** D-205 Phase 2 — the seller's own product editor read. */
export interface SellerProductEditor {
  id: string;
  sellerId: string;
  title: string;
  slug: string;
  status: ProductStatus;
  categoryId: string;
  basePrice: number;
  discountPrice: number | null;
  descriptionRaw: string;
  descriptionHtml: string;
  fabricType: string;
  season: string;
  careInstructions: string | null;
  variants: SellerProductEditorVariant[];
  images: SellerProductEditorImage[];
  pendingApproval: ProductApprovalRecord | null;
  latestApproval: ProductApprovalRecord | null;
}

/** A validated image row a seller write stores. */
export interface SellerProductImageWrite {
  storagePath: string;
  publicUrl: string;
  thumbnailPath: string | null;
  thumbnailUrl: string | null;
  displayOrder: number;
  isPrimary: boolean;
}

/** One variant row a seller draft write replaces the matrix with. */
export interface SellerDraftVariantWrite {
  sku: string;
  colorName: string;
  colorHex: string;
  size: string;
  stockQuantity: number;
  priceOverride: number | null;
  isActive: boolean;
}

/** D-205 Phase 2 — the whole draft write (details + variants + images). */
export interface SellerDraftWrite {
  categoryId: string;
  title: string;
  basePrice: number;
  descriptionRaw: string;
  descriptionHtml: string;
  fabricType: string;
  season: string;
  variants: SellerDraftVariantWrite[];
  images: SellerProductImageWrite[];
}

export type SellerDraftWriteResult =
  | { ok: true; variantIds: string[] }
  | {
      ok: false;
      reason:
        | 'NOT_FOUND'
        | 'NOT_DRAFT'
        | 'PENDING_APPROVAL'
        | 'DUPLICATE_SKU'
        | 'DUPLICATE_SLUG'
        | 'CATEGORY_NOT_FOUND'
        | 'HAS_ORDERS';
    };

/**
 * D-205 Phase 2 — an ACTIVE product's details edit (title, description,
 * category, fabric, season, images). Price, stock, status, slug and discount
 * are NOT in this payload: price/stock changes go through approval requests
 * (`EDIT_PRICE` / `EDIT_STOCK`), so this write can never move money or stock.
 */
export interface SellerLiveDetailsWrite {
  categoryId: string;
  title: string;
  descriptionRaw: string;
  descriptionHtml: string;
  fabricType: string;
  season: string;
  images: SellerProductImageWrite[];
}

export type SellerLiveDetailsWriteResult =
  | { ok: true }
  | {
      ok: false;
      reason:
        | 'NOT_FOUND'
        | 'NOT_LIVE'
        | 'PENDING_APPROVAL'
        | 'DUPLICATE_SLUG'
        | 'CATEGORY_NOT_FOUND';
    };

/** D-205 Phase 2 — one PENDING approval with the context the owner reviews. */
export interface ProductApprovalQueueItem {
  approval: ProductApprovalRecord;
  product: {
    id: string;
    title: string;
    slug: string;
    status: ProductStatus;
    basePrice: number;
    discountPrice: number | null;
    descriptionRaw: string;
    fabricType: string;
    season: string;
  };
  seller: { sellerId: string; shopName: string; phone: string } | null;
  images: Array<{ publicUrl: string; thumbnailUrl: string | null; isPrimary: boolean }>;
  variants: SellerProductEditorVariant[];
}

export type ProductApprovalDecisionResult =
  | {
      ok: true;
      /** true only for the call that actually decided the request. */
      applied: boolean;
      /** true for an idempotent retry of an already-decided request. */
      already: boolean;
      approvalId: string;
      productId: string;
      action: ProductApprovalAction;
    }
  | {
      ok: false;
      reason:
        | 'NOT_FOUND'
        | 'NOT_PENDING'
        | 'NOT_SELLER_PRODUCT'
        | 'PRODUCT_MISSING'
        | 'INVALID_PAYLOAD'
        | 'INVALID_REASON'
        | 'NOT_APPLICABLE';
    };

/**
 * §2.1 — one gallery row as the EDIT page reads it.
 *
 * The storefront read models carry no `storagePath` and no row id on purpose
 * (nothing a customer sees needs them); the merchant's editor needs BOTH: the id
 * to reference an existing association stably, and the path so a new upload can
 * be distinguished from a row that predates this feature.
 */
export interface ProductImageEditorRow {
  id: string;
  storagePath: string;
  publicUrl: string;
  /**
   * D-198 A7/Milestone 3 — the 400 px variant stored beside the original, so the
   * gallery can show a real thumbnail instead of downloading every full-size
   * photo. `null`/absent for a row stored before the variant pipeline existed.
   */
  thumbnailUrl?: string | null;
  displayOrder: number;
  isPrimary: boolean;
}

export interface ProductImageEditor {
  productId: string;
  title: string;
  slug: string;
  status: ProductStatus;
  images: ProductImageEditorRow[];
}

/**
 * D-198 Milestone 3 — one row of the operator job log.
 *
 * A job plus the two facts the log needs from elsewhere: the product's title
 * (an operator reads titles, not uuids) and the lease stamp (`updated_at`,
 * which the worker writes when it claims the row).
 */
export interface SocialJobLogRow {
  id: string;
  productId: string;
  productTitle: string;
  channel: SocialChannel;
  status: SocialPublishJobStatus;
  scheduledAt: Date;
  currentIteration: number;
  repeatCount: number;
  intervalHours: number | null;
  attempts: number;
  lastError: string | null;
  lastErrorStack: string | null;
  /** D-197 Phase 3 — how a completed row was delivered; `null` = unknown. */
  deliveryMode?: SocialJobDeliveryMode | null;
  createdAt: Date;
  /** The lease stamp while `RUNNING`; the last write otherwise. */
  updatedAt: Date;
}

/**
 * D-197 Phase 2 — one row of the social workspace list.
 *
 * The draft plus the three product facts the list needs: a merchant reads
 * titles, not uuids, and the status tells them whether the product is even
 * publishable.
 */
export interface SocialDraftListItem {
  draft: SocialDraftRecord;
  productTitle: string;
  productSlug: string;
  productStatus: ProductStatus;
}

/* ---------------------------------------- D-205 Phase 4 — seller requests */

/**
 * D-205 Phase 4 — one `seller_social_requests` row, as read back.
 *
 * The row is the seller's review item ONLY: its `status` is the request's
 * review state (PENDING / APPROVED / REJECTED), never a publication state —
 * what the seller sees about publication is derived from the existing draft
 * and job rows (`@/lib/seller-social`).
 */
export interface SellerSocialRequestRecord {
  id: string;
  sellerId: string;
  productId: string;
  /** Phase 4 is Telegram-only (the column check pins it). */
  channel: 'TELEGRAM';
  status: SellerSocialRequestStatus;
  /** The owner's admin username; null exactly while PENDING. */
  reviewedBy: string | null;
  reviewedAt: Date | null;
  /** The owner's rejection reason; null unless REJECTED. */
  reason: string | null;
  createdAt: Date;
  updatedAt: Date;
}

/** What the service supplies to insert one request. */
export interface NewSellerSocialRequest {
  id: string;
  sellerId: string;
  productId: string;
  channel: 'TELEGRAM';
  createdAt: Date;
}

/** One seller request with the product facts its own list shows. */
export interface SellerSocialRequestListItem {
  request: SellerSocialRequestRecord;
  productTitle: string;
  productSlug: string;
  productStatus: ProductStatus;
}

/** One PENDING request with the context the owner reviews in /admin/social. */
export interface SellerSocialRequestQueueItem {
  request: SellerSocialRequestRecord;
  product: { id: string; title: string; slug: string; status: ProductStatus };
  seller: { sellerId: string; shopName: string; phone: string } | null;
}

/**
 * The outcome of one owner decision on a request, mirroring the approval
 * decision result: `applied` is true only for the call that decided it,
 * `already` is true for an idempotent retry of the SAME decision (the first
 * reviewer/reason stands), and `NOT_PENDING` is the other outcome.
 */
export type SellerSocialRequestDecisionResult =
  | { ok: true; applied: boolean; already: boolean; requestId: string }
  | { ok: false; reason: 'NOT_FOUND' | 'NOT_PENDING' };

/** The already-normalised write (`@/lib/product-images`), split keep/add. */
export interface ProductImagesWriteInput {
  keep: Array<{ id: string; displayOrder: number; isPrimary: boolean }>;
  add: Array<{
    storagePath: string;
    publicUrl: string;
    /** D-198 A7 — the generated thumbnail, when the upload produced one. */
    thumbnailPath?: string | null;
    thumbnailUrl?: string | null;
    displayOrder: number;
    isPrimary: boolean;
  }>;
}

export type ProductImagesWriteResult =
  | { ok: true; imageIds: string[] }
  | { ok: false; reason: 'PRODUCT_NOT_FOUND' | 'FOREIGN_IMAGE' };

export interface InventoryRow {
  variantId: string;
  productId: string;
  productTitle: string;
  productSlug: string;
  sku: string;
  size: string;
  colorName: string;
  colorHex: string;
  stockQuantity: number;
  priceOverride: number | null;
  basePrice: number;
  isActive: boolean;
}

/** D-198 Milestone 2 — one append-only stock-ledger row as read back. */
export interface StockMovementRecord {
  id: string;
  variantId: string;
  orderId: string | null;
  movementKind: StockMovementKind;
  quantityDelta: number;
  resultingStock: number;
  source: StockMovementSource;
  reason: string;
  createdAt: Date;
}

/** One ledger row plus the variant/product identity the admin view shows. */
export interface StockMovementLedgerRow extends StockMovementRecord {
  productId: string;
  productTitle: string;
  sku: string;
  size: string;
  colorName: string;
}

export interface OrderListItem {
  id: string;
  customerName: string;
  customerPhone: string;
  status: OrderStatus;
  /** D-198 A9 — the payment route, so revenue can be split without a detail read. */
  paymentMethod: OrderPaymentMethod;
  totalAmount: number;
  discountAmount: number;
  shippingAmount: number;
  /** D-175 snapshot; NULL on orders written before carriers existed. */
  carrierId: string | null;
  carrierName: string | null;
  trackingCode: string | null;
  itemCount: number;
  createdAt: Date;
}

/** D-198 A9 — one row of the "top movers" table. */
export interface TopSellingProduct {
  /** `null` on a legacy line whose variant row no longer exists. */
  productId: string | null;
  productTitle: string;
  quantity: number;
}

/**
 * D-198 C6 — the slice an admin table asks for.
 *
 * Both keys are optional so every caller written before pagination keeps its
 * existing "read the whole table" behaviour through the same method.
 */
export interface ListWindow {
  limit?: number;
  offset?: number;
}

export interface OrderItemView {
  id: string;
  sku: string;
  productTitle: string;
  size: string;
  colorName: string;
  quantity: number;
  unitPrice: number;
}

export interface OrderDetail extends OrderListItem {
  shippingAddress: string;
  postalCode: string;
  paymentRefId: string | null;
  paymentMethod: OrderPaymentMethod;
  items: OrderItemView[];
}

/**
 * D-205 Phase 3 — one own order line as `/seller/orders/[id]` reads it.
 *
 * `sellerStatus` is the LINE's own seller-facing status
 * (`order_items.seller_status`), never the shared order's. `OrderItemView`
 * itself stays unchanged, so the admin and packing-slip reads keep their exact
 * shape.
 */
export interface SellerOrderItemView extends OrderItemView {
  sellerStatus: OrderItemSellerStatus;
}

/** D-205 Phase 3 — the seller's own order detail: own items only. */
export interface SellerOrderDetail extends Omit<OrderDetail, 'items'> {
  items: SellerOrderItemView[];
}

/**
 * D-205 Phase 3 — the outcome of writing ONE line's seller status.
 *
 * `NOT_FOUND` — the line is not one of the seller's own lines in that order
 * (another seller's line, a store-owned line or an unknown id);
 * `STALE` — it IS the seller's own line, but its status is no longer the
 * `from` the caller read (a concurrent change; nothing was written).
 */
export type SellerItemStatusWriteResult =
  | { ok: true }
  | { ok: false; reason: 'NOT_FOUND' | 'STALE' };

/* ------------------------------------------- D-205 Phase 5 — seller settlements */

/** One seller's gross eligible sales in a period, integer Toman. */
export interface SellerEligibleSalesSummary {
  sellerId: string;
  grossAmount: number;
}

/** The immutable snapshot fields written once when a settlement is created. */
export interface NewSellerSettlement {
  sellerId: string;
  periodStart: Date;
  periodEnd: Date;
  grossAmount: number;
  commissionRatePercent: number;
  commissionAmount: number;
  payableAmount: number;
  currency: SellerSettlementCurrency;
}

/** One seller settlement ledger row as read back (snapshot + future admin fields). */
export interface SellerSettlementRecord extends NewSellerSettlement {
  id: string;
  status: SellerSettlementStatus;
  reviewedBy: string | null;
  reviewedAt: Date | null;
  rejectionReason: string | null;
  paidAt: Date | null;
  paidBy: string | null;
  createdAt: Date;
  updatedAt: Date;
}

/** The idempotent insert result: `created: false` returns the stored row untouched. */
export interface SellerSettlementCreateResult {
  created: boolean;
  settlement: SellerSettlementRecord;
}

/** One settlement row joined with its seller's shop name, for the admin ledger. */
export interface AdminSellerSettlementRow extends SellerSettlementRecord {
  sellerShopName: string;
}

/** A seller option for the admin finance filter. */
export interface SellerShopOption {
  sellerId: string;
  shopName: string;
}

/** Optional admin ledger filters (both applied server-side). */
export interface SellerSettlementAdminFilter {
  status?: SellerSettlementStatus;
  sellerId?: string;
}

/* ------------------------------------------- D-205 Phase 6 Step 1 — payout requests */

/** The fields written when a seller opens a payout request for a settlement. */
export interface NewSellerPayoutRequest {
  settlementId: string;
  /** Snapshot copied from the owned settlement; enforced equal by the schema. */
  sellerId: string;
  /** Canonical Iranian IBAN (`IR` + 24 digits). */
  iban: string;
  /** Optional trimmed seller note; NULL when absent. */
  note: string | null;
}

/** One payout request row as read back (audit fields + lifecycle status). */
export interface SellerPayoutRequestRecord extends NewSellerPayoutRequest {
  id: string;
  status: SellerPayoutRequestStatus;
  reviewedBy: string | null;
  reviewedAt: Date | null;
  rejectionReason: string | null;
  completedBy: string | null;
  completedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

/** One payout request joined with its settlement + seller shop, for /admin/finance. */
export interface AdminSellerPayoutRequestRow
  extends Omit<SellerPayoutRequestRecord, 'iban'> {
  /** Masked display form (last four digits); the full IBAN is never in the list payload. */
  ibanMasked: string;
  sellerShopName: string;
  settlementPeriodStart: Date;
  settlementPeriodEnd: Date;
  settlementPayableAmount: number;
  settlementCurrency: SellerSettlementCurrency;
  settlementStatus: SellerSettlementStatus;
}

/** The atomic completion result: request COMPLETED + linked settlement PAID. */
export interface SellerPayoutCompletionResult {
  request: SellerPayoutRequestRecord;
  settlement: SellerSettlementRecord;
}

/**
 * D-198 A4 — what the PUBLIC tracking page may show about an order.
 *
 * Deliberately narrower than `OrderDetail`: no address, no postal code, no
 * payment reference, no line items. A buyer who knows the order number AND the
 * phone it was placed with sees the status and the parcel's tracking code, and
 * nothing that would help someone who knows only one of the two.
 */
export interface PublicOrderTracking {
  orderNumber: string;
  status: OrderStatus;
  trackingCode: string | null;
  carrierName: string | null;
  totalAmount: number;
  itemCount: number;
  createdAt: Date;
  paymentMethod: OrderPaymentMethod;
}

/**
 * D-172 Phase 4 transition — one row of the order's audit trail, as read back.
 *
 * `fromStatus` is `null` only for the row that records the order's CREATION,
 * which is why the field is nullable rather than defaulted to the first status:
 * "there was nothing before this" and "it was PENDING before this" are different
 * facts, and an operator reading the trail needs to tell them apart.
 */
export interface OrderStatusHistoryEntry {
  id: string;
  orderId: string;
  fromStatus: OrderStatus | null;
  toStatus: OrderStatus;
  source: OrderStatusSource;
  /** Transition facts with no column of their own; never customer PII. */
  metadata: Record<string, unknown> | null;
  createdAt: Date;
}

/**
 * WHO is asking for a transition, and anything else worth recording with it.
 *
 * Required on every write that moves an order: the alternative — defaulting the
 * actor — would silently attribute a machine's transition to the merchant panel,
 * which is precisely the fact an audit trail exists to get right. `metadata` is
 * free-form because what is worth recording depends on the caller (a gateway
 * reference, a provider event id, a merchant note) and none of it is authority.
 */
export interface OrderTransitionTrigger {
  source: OrderStatusSource;
  metadata?: Record<string, unknown> | null;
}

/**
 * Thrown when the conditional stock decrement finds less stock than the locked
 * rows promised. It exists so a partial decrement can never commit: the throw
 * aborts the transaction, and `placeOrder` catches it OUTSIDE the transaction
 * and turns it into the ordinary `STOCK_INSUFFICIENT` refusal.
 */
class StockConflictError extends Error {
  readonly variantId: string;

  constructor(variantId: string) {
    super('stock was consumed by a concurrent order');
    this.name = 'StockConflictError';
    this.variantId = variantId;
  }
}

export interface NewProductGraph {
  product: {
    categoryId: string;
    title: string;
    slug: string;
    basePrice: number;
    discountPrice: number | null;
    descriptionRaw: string;
    descriptionHtml: string;
    fabricType: string;
    season: string;
    careInstructions: string | null;
    status: ProductStatus;
    /** Ordered 360° frame URLs stored for this product, or null. */
    spinFrames?: string[] | null;
    /**
     * D-205 Phase 0 — the seller who owns this product, or omitted/null for
     * the store's own product (the existing 7 PUBLISHED products).
     */
    sellerId?: string | null;
  };
  variants: Array<{
    sku: string;
    colorName: string;
    colorHex: string;
    size: string;
    stockQuantity: number;
    priceOverride: number | null;
  }>;
  images: Array<{
    variantIndex: number | null;
    storagePath: string;
    publicUrl: string;
    /** D-198 A7 — the generated 400 px WebP variant, when one was stored. */
    thumbnailPath?: string | null;
    thumbnailUrl?: string | null;
    displayOrder: number;
    isPrimary: boolean;
  }>;
}

export interface NewCouponInput {
  code: string;
  discountType: DiscountType;
  discountValue: number;
  minSpend: number;
  expiresAt: Date | null;
  usageLimit: number | null;
  description: string | null;
  isActive: boolean;
}

/* ------------------------------------------------- §3.1–§3.4 storefront rows */

/**
 * The storefront composes its read models from three narrow row shapes, and the
 * MAPPERS below are exported because both implementations (PostgreSQL and the
 * in-memory double) build their cards through them. One definition means the
 * double cannot drift from the real read path — a class of bug the live
 * PostgreSQL pass already caught once (§6 of D-172).
 */
export interface StorefrontHeadRow {
  id: string;
  slug: string;
  title: string;
  categoryName: string;
  basePrice: number;
  discountPrice: number | null;
  createdAt: Date;
}

export interface StorefrontImageRow {
  productId: string;
  publicUrl: string;
  /** D-198 A7 — the small variant; `null`/absent means "use `publicUrl`". */
  thumbnailUrl?: string | null;
  displayOrder: number;
  isPrimary: boolean;
  /** Set only when the photo is bound to a colour (see `StorefrontImageRef`). */
  variantId: string | null;
}

export interface StorefrontVariantRow {
  variantId: string;
  productId: string;
  size: string;
  colorName: string;
  colorHex: string;
  stockQuantity: number;
  priceOverride: number | null;
  isActive: boolean;
}

/** `discount_price ?? base_price`, which is the price the card advertises. */
export function productEffectivePrice(head: {
  basePrice: number;
  discountPrice: number | null;
}): number {
  return head.discountPrice ?? head.basePrice;
}

/** Primary first, then display order — the gallery contract §3.3 relies on. */
export function orderImages(rows: StorefrontImageRow[]): StorefrontImageRow[] {
  return [...rows].sort((left, right) => {
    if (left.isPrimary !== right.isPrimary) {
      return left.isPrimary ? -1 : 1;
    }
    return left.displayOrder - right.displayOrder;
  });
}

/**
 * Gallery references for the PDP, in the same order the card's `imageUrls` use.
 * A repeated public URL is kept once (the first occurrence wins), so the gallery
 * never shows the same photo twice with two different colour bindings.
 */
export function toImageRefs(rows: StorefrontImageRow[]): StorefrontImageRef[] {
  const seen = new Set<string>();
  const refs: StorefrontImageRef[] = [];
  for (const row of orderImages(rows)) {
    if (seen.has(row.publicUrl)) {
      continue;
    }
    seen.add(row.publicUrl);
    refs.push({
      url: row.publicUrl,
      thumbnailUrl: row.thumbnailUrl ?? null,
      variantId: row.variantId,
    });
  }
  return refs;
}

export function toVariantView(
  row: StorefrontVariantRow,
  productPrice: number,
): StorefrontVariantView {
  return {
    variantId: row.variantId,
    size: row.size,
    colorName: row.colorName,
    colorHex: row.colorHex,
    level: stockLevelFor(row.stockQuantity),
    // D-024: a variant override wins over the product price.
    effectivePrice: row.priceOverride ?? productPrice,
  };
}

/**
 * A card carries a stock LEVEL, never a quantity: the public surface states
 * «ناموجود / موجودی محدود / موجود» and the exact count stays in the panel.
 */
export function toStorefrontCard(
  head: StorefrontHeadRow,
  images: StorefrontImageRow[],
  variants: StorefrontVariantRow[],
): StorefrontProductCard {
  const active = variants.filter((variant) => variant.isActive);
  const ordered = orderImages(images);
  const imageUrls = [...new Set(ordered.map((image) => image.publicUrl))];
  const colors: ColorSwatch[] = [];
  for (const variant of active) {
    if (!colors.some((color) => color.name === variant.colorName)) {
      colors.push({ name: variant.colorName, hex: variant.colorHex });
    }
  }

  return {
    id: head.id,
    slug: head.slug,
    title: head.title,
    categoryName: head.categoryName,
    basePrice: head.basePrice,
    discountPrice: head.discountPrice,
    effectivePrice: productEffectivePrice(head),
    hasDiscount: head.discountPrice !== null && head.discountPrice < head.basePrice,
    primaryImageUrl: imageUrls[0] ?? null,
    imageUrls,
    sizes: sortSizes([...new Set(active.map((variant) => variant.size))]),
    colors,
    availability: active.some((variant) => variant.stockQuantity > 0) ? 'IN' : 'OUT',
    createdAt: head.createdAt,
  };
}

/* ------------------------------------------------------------ §3.4 ordering */

export interface PlaceOrderInput {
  customer: { fullName: string; phoneNumber: string; address: string; postalCode: string };
  shippingAddress: string;
  shippingMethodId: string;
  /** Server-resolved registry snapshot; direct callers get the process config. */
  shippingConfig?: ShippingConfig;
  items: Array<{ variantId: string; quantity: number }>;
  /**
   * D-198 A1 — how the order will be paid. Omitted means `ONLINE`, which is
   * what every caller written before this field existed meant.
   */
  paymentMethod?: OrderPaymentMethod;
  /** Coupon code, already upper-cased by the caller; `null` for none. */
  couponCode: string | null;
  /** Recorded only when a gateway actually authorised (AC-8); `null` otherwise. */
  paymentRefId: string | null;
  /** WHO placed it — the trail's opening row states its origin, not just its status. */
  source: OrderStatusSource;
  /** Optional facts recorded with the opening row (never customer PII). */
  statusMetadata?: Record<string, unknown> | null;
  /**
   * Checkout intent id. When present, at most one order may exist for it; a
   * second submission returns that order without repeating any side effect.
   * NULL is reserved for historical/non-storefront writers.
   */
  idempotencyKey?: string | null;
  /**
   * SHA-256 of the canonical intent. Required whenever `idempotencyKey` is set:
   * a replay must prove it carries the same payload, not merely the same key.
   * NULL is reserved for historical/non-storefront writers.
   */
  intentHash?: string | null;
}

export type PlaceOrderWriteResult =
  | {
      ok: true;
      orderId: string;
      customerId: string;
      totals: CheckoutTotals;
      couponApplied: boolean;
      /** The persisted status; a fresh storefront write is always PENDING. */
      status: OrderStatus;
      /** D-198 A1 — the persisted payment route (replay reports the stored one). */
      paymentMethod: OrderPaymentMethod;
      /** True when the key already named an order and nothing was written. */
      replayed: boolean;
      /** A VERIFIED payment reference, when one is already recorded. */
      paymentRefId: string | null;
      /** A provider authorisation already persisted on the existing order. */
      paymentAuthorization: {
        provider: string;
        authority: string;
        amount: number;
      } | null;
    }
  | {
      ok: false;
      code:
        | 'EMPTY_CART'
        | 'VARIANT_UNAVAILABLE'
        | 'STOCK_INSUFFICIENT'
        | 'COUPON_INVALID'
        | 'SHIPPING_UNKNOWN'
        | 'SHIPPING_DISABLED'
        | 'SHIPPING_INELIGIBLE'
        | 'IDEMPOTENCY_MISMATCH';
      message: string;
      field?: string;
      variantId?: string;
    };

/**
 * The durable answer for an idempotent replay: the order as it stands, with no
 * new stock, coupon or history write. Totals are reconstructed from the stored
 * amounts so the customer sees the same figures they were first quoted.
 */
function idempotencyMismatchRefusal(): PlaceOrderWriteResult {
  return {
    ok: false,
    code: 'IDEMPOTENCY_MISMATCH',
    message:
      'این شناسهٔ تسویه با سفارش ثبت‌شده هم‌خوان نیست؛ سفارش تازه‌ای ثبت نشد. سبد خرید را بازبینی کنید.',
    field: 'idempotencyKey',
  };
}

function replayOrderResult(
  existing: typeof orders.$inferSelect,
  intentHash: string | null,
): PlaceOrderWriteResult {
  // A keyed order must carry the payload it was created with. A NULL hash is a
  // legacy/keyless row and cannot prove payload equality, so it is refused
  // rather than treated as a wildcard replay.
  if (existing.checkoutIntentHash === null || existing.checkoutIntentHash !== intentHash) {
    return idempotencyMismatchRefusal();
  }

  return {
    ok: true,
    orderId: existing.id,
    customerId: existing.customerId,
    totals: {
      subtotal: existing.totalAmount - existing.shippingAmount + existing.discountAmount,
      discount: existing.discountAmount,
      shipping: existing.shippingAmount,
      total: existing.totalAmount,
    },
    couponApplied: existing.discountAmount > 0,
    status: existing.status,
    paymentMethod: existing.paymentMethod,
    replayed: true,
    paymentRefId: existing.paymentRefId,
    paymentAuthorization:
      existing.paymentProvider !== null &&
      existing.paymentAuthority !== null &&
      existing.paymentAmount !== null
        ? {
            provider: existing.paymentProvider,
            authority: existing.paymentAuthority,
            amount: existing.paymentAmount,
          }
        : null,
  };
}

export interface StorefrontCategory {
  name: string;
  slug: string;
  productCount: number;
}

/**
 * §6.1 — a provider authorisation as it is PERSISTED, read back by the callback.
 *
 * `amount` is integer Toman (D-010): the amount the provider was asked to
 * collect at `authorize()` time, which is exactly what its verify call needs.
 * The record carries the ORDER id because that is the only correlation a
 * redirect callback can be resolved through — there is no client-supplied order
 * id to trust and no in-process map to consult.
 */
export interface PaymentAuthorizationRecord {
  orderId: string;
  provider: string;
  authority: string;
  amount: number;
}

export interface RecordPaymentAuthorizationInput {
  orderId: string;
  provider: string;
  authority: string;
  amount: number;
}

/**
 * §6.2 — what a transition asks to ANNOUNCE, recorded in the same transaction.
 *
 * The type is narrower than a message: it names a KIND and a CHANNEL, both from
 * the closed sets in `@/lib/notification-rules`. Nothing here is a body, a
 * recipient or a provider — those belong to the dispatcher, which is what keeps
 * the payment path free of SMS concerns.
 */
export interface OrderNotificationIntent {
  kind: OrderNotificationKind;
  channel: OrderNotificationChannel;
}

/** §6.2 — one row of the outbox, as read back. */
export interface OrderNotification {
  id: string;
  orderId: string;
  kind: OrderNotificationKind;
  channel: OrderNotificationChannel;
  status: NotificationStatus;
  attempts: number;
  lastError: string | null;
  providerMessageId: string | null;
  payload: Record<string, unknown>;
  nextAttemptAt: Date;
  createdAt: Date;
  updatedAt: Date;
  /** Set exactly when `status` is `SENT` (the schema's own check). */
  sentAt: Date | null;
}

/** §6.2 — a claimed row handed to a dispatcher. The recipient is NOT here. */
export interface NotificationWorkItem {
  id: string;
  orderId: string;
  kind: OrderNotificationKind;
  channel: OrderNotificationChannel;
  /** Attempts INCLUDING the claim that produced this item. */
  attempts: number;
  payload: Record<string, unknown>;
}

/**
 * D-198 Milestone 2 — one operational alert write, already validated by the
 * pure rules in `@/lib/operational-alert`.
 */
export interface NewOperationalAlert {
  kind: OperationalAlertKind;
  severity: OperationalAlertSeverity;
  dedupeKey: string;
  /** Safe context only; no credentials, secrets or raw provider payloads. */
  metadata: Record<string, unknown>;
}

/** D-198 Milestone 2 — an alert row as stored and read back. */
export interface OperationalAlertRecord extends NewOperationalAlert {
  id: string;
  status: OperationalAlertStatus;
  occurrences: number;
  lastOccurredAt: Date;
  createdAt: Date;
  updatedAt: Date;
  resolvedAt: Date | null;
}

/** §1.1 — a stored category as the panel's management page reads it. */
export interface CategoryRecord {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  createdAt: Date;
}

/** §1.1 — the same row plus how many products point at it (a delete-risk signal). */
export interface CategoryAdminRow extends CategoryRecord {
  /** The self-referential parent already stored in `categories.parent_id`. */
  parentId: string | null;
  productCount: number;
}

export interface NewCategoryInput {
  name: string;
  slug: string;
  description: string | null;
}

/**
 * §2.1 — the admin EDIT page's read: every product-level field the form can
 * change, and nothing it must not (variants, SKUs, stock, media, orders).
 *
 * `descriptionHtml` is included because the service must preserve the stored
 * body when the raw description was not edited; only the raw text is editable.
 */
export interface ProductEditRecord {
  id: string;
  categoryId: string;
  title: string;
  slug: string;
  basePrice: number;
  discountPrice: number | null;
  descriptionRaw: string;
  descriptionHtml: string;
  /** D-191 — merchant-approved SEO description; null when never applied. */
  metaDescription: string | null;
  fabricType: string;
  season: string;
  careInstructions: string | null;
  status: ProductStatus;
  /** Ordered 360° frame URLs; null when no spin view is stored. */
  spinFrames: string[] | null;
}

/** The already-validated, already-trimmed product-level write (one row). */
export interface ProductDetailsWrite {
  categoryId: string;
  title: string;
  slug: string;
  basePrice: number;
  discountPrice: number | null;
  descriptionRaw: string;
  descriptionHtml: string;
  metaDescription: string | null;
  fabricType: string;
  season: string;
  careInstructions: string | null;
  status: ProductStatus;
}

/**
 * D-191 — the copy-only write, after sanitisation and HTML derivation.
 *
 * Deliberately narrower than `ProductDetailsWrite`: price, inventory, status,
 * title and the gallery cannot be named here, so "apply copy" can never grow
 * into "edit the product".
 */
export interface ProductCopyWrite {
  descriptionRaw: string;
  descriptionHtml: string;
  metaDescription: string | null;
}

/**
 * §2.1 — the update's refusal vocabulary, persisted-constraint shaped so the
 * memory double and PostgreSQL answer identically.
 */
export type ProductDetailsWriteResult =
  | { ok: true }
  | {
      ok: false;
      reason: 'NOT_FOUND' | 'DUPLICATE_SLUG' | 'CATEGORY_NOT_FOUND' | 'FOREIGN_IMAGE';
    };

export interface CommerceRepository {
  listCategories(): Promise<Array<{ id: string; name: string; slug: string }>>;

  /**
   * §1.1 — the merchant-facing category list, INCLUDING empty categories.
   *
   * `listCategories` above feeds the product form and answers exactly what it
   * needs; this one carries the description and the product count so the panel
   * can explain why a category cannot simply be deleted (the FK is RESTRICT).
   */
  listCategoryAdminRows(): Promise<CategoryAdminRow[]>;
  findCategoryBySlug(slug: string): Promise<{ id: string } | null>;

  /**
   * §1.1 — inserts one category. A slug the database already holds answers
   * `null`: the UNIQUE constraint is translated into a refusal the service can
   * render against the slug field, never an `UNEXPECTED` crash.
   */
  createCategory(input: NewCategoryInput): Promise<CategoryRecord | null>;
  createProductGraph(graph: NewProductGraph): Promise<{ productId: string; variantIds: string[] }>;

  /** The gallery editor's read: the product's identity plus its rows WITH paths. */
  getProductImageEditor(productId: string): Promise<ProductImageEditor | null>;

  /** §2.1 — the edit page's read; `null` for an unknown id (the page 404s). */
  getProductForEdit(productId: string): Promise<ProductEditRecord | null>;

  /** The id of the product holding `slug`, or `null` when the slug is free. */
  findProductIdBySlug(slug: string): Promise<string | null>;

  /* ------------------------------------------------- D-205 Phase 0 — sellers */

  /**
   * Creates one seller login account and its shop in ONE transaction: the
   * `users` row (`role = SELLER`, phone + scrypt hash) and the `sellers` row
   * (`PENDING` until the owner approves it). A duplicate phone or slug answers
   * `null` and writes nothing (the transaction rolls back).
   */
  createSellerAccount(input: NewSellerAccountInput): Promise<SellerAccountRecord | null>;

  /** The seller login pair by normalised phone, or `null` when none exists. */
  findSellerLogin(phone: string): Promise<SellerLoginRecord | null>;

  /**
   * The live seller row + role for one seller id. The guard re-reads this on
   * every `/seller/**` request, so a suspended seller loses access before the
   * signed cookie expires.
   */
  getSellerSessionRecord(sellerId: string): Promise<SellerSessionRecord | null>;

  /**
   * D-205 Phase 0 — the seller's OWN products only (`seller_id = sellerId`).
   * Store-owned products (`seller_id IS NULL`) and every other seller's
   * products are excluded.
   */
  listSellerProducts(sellerId: string, window?: ListWindow): Promise<ProductListItem[]>;

  /** The seller's own product for edit; `null` for any other seller's product. */
  getSellerProductForEdit(sellerId: string, productId: string): Promise<ProductEditRecord | null>;

  /**
   * Updates ONLY a product the seller owns: the UPDATE's WHERE carries
   * `seller_id = sellerId`, so another seller's product answers `NOT_FOUND`
   * and is not written (same contract as `updateProductDetails`).
   */
  updateSellerProductDetails(
    sellerId: string,
    productId: string,
    input: ProductDetailsWrite,
  ): Promise<ProductDetailsWriteResult>;

  /**
   * Orders containing at least one item owned by this seller; the item count is
   * the seller's own items only. Orders with no item of theirs are excluded.
   */
  listSellerOrders(sellerId: string, window?: ListWindow): Promise<OrderListItem[]>;

  /**
   * The order detail limited to the seller's OWN items; `null` when the order
   * holds none of them (so another seller's order reads as absent). Each own
   * line also carries its seller-facing status (D-205 Phase 3).
   */
  getSellerOrderDetail(sellerId: string, orderId: string): Promise<SellerOrderDetail | null>;

  /**
   * Records the tracking code only on an order that holds at least one of the
   * seller's items; `false` for another seller's order, nothing written.
   */
  updateSellerOrderTracking(
    sellerId: string,
    orderId: string,
    trackingCode: string,
  ): Promise<boolean>;

  /**
   * D-205 Phase 3 — writes ONE own line's seller-facing status: the ONLY
   * column written is `order_items.seller_status` (`orders.status`,
   * `order_status_history`, `orders.tracking_code` and stock are untouched).
   * Ownership and the expected current status are part of the UPDATE's WHERE
   * (`id`, `order_id`, `seller_id = sellerId`, `seller_status = from`), so
   * another seller's line, a store-owned line (`seller_id IS NULL`) or a
   * concurrent move can never be written — `NOT_FOUND` for a line that is not
   * one of the seller's own in that order, `STALE` when it is their own but
   * its status is no longer `from`. The allowed transitions themselves are
   * the pure rule in `@/lib/seller-orders` and are checked by the service.
   */
  updateSellerOrderItemStatus(
    sellerId: string,
    orderId: string,
    itemId: string,
    from: OrderItemSellerStatus,
    to: OrderItemSellerStatus,
  ): Promise<SellerItemStatusWriteResult>;

  /* ------------------------------------------- D-205 Phase 1 — profile + stats */

  /**
   * The seller's own shop profile by seller id, or `null`.
   * Used by `/seller/onboarding` and `/seller/settings`; the id always comes
   * from the verified seller session, never from the browser.
   */
  getSellerProfile(sellerId: string): Promise<SellerProfileRecord | null>;

  /**
   * D-205 Phase 1 — updates ONLY the four profile columns of the seller's own
   * row (shop name, address, description, image path/url) plus `updated_at`.
   * The WHERE carries `id = sellerId`, so one seller can never write another's
   * row; `slug`, `phone`, `status`, `commission_percent` and `user_id` are not
   * in the payload and cannot change here. `false` for an unknown seller.
   */
  updateSellerProfile(sellerId: string, input: SellerProfileWrite): Promise<boolean>;

  /**
   * Admin-only seller commission settings: every seller with its individual
   * override (`null` = no override, global default applies). There is no
   * seller-scoped write for commission — sellers can never edit their rate.
   */
  listSellerCommissionSettings(): Promise<SellerCommissionSettingRow[]>;

  /**
   * Admin-only commission override write: sets `sellers.commission_percent`
   * to a validated integer 0..100, or `null` to clear the override and fall
   * back to the global default. `null` for an unknown seller.
   */
  updateSellerCommissionPercent(
    sellerId: string,
    commissionPercent: number | null,
  ): Promise<SellerCommissionSettingRow | null>;

  /**
   * D-205 Phase 1 — the seller dashboard's three figures, computed in SQL for
   * ONE seller id (from the verified session):
   *  - `todaySales`: own lines (`seller_id = sellerId`) in revenue-bearing
   *    orders whose `created_at` is in `[window.start, window.end)`;
   *  - `newOrders`: distinct orders holding own lines with status PENDING/PAID;
   *  - `outOfStockProducts`: PUBLISHED own products with no ACTIVE variant
   *    holding a positive quantity.
   */
  getSellerDashboardStats(
    sellerId: string,
    window: { start: Date; end: Date },
  ): Promise<SellerDashboardStats>;

  /* ------------------------------------------- D-205 Phase 5 — seller settlements */

  /**
   * D-205 Phase 5 — gross eligible sales per seller for the half-open period
   * `[periodStart, periodEnd)`. Eligible = a line belonging to a seller
   * (`seller_id IS NOT NULL`) on an order whose status is one of
   * `SETTLEMENT_ELIGIBLE_ORDER_STATUSES` (`PAID`, `PROCESSING`, `SHIPPED`,
   * `DELIVERED`) and whose `created_at` is inside the period. Store-owned lines,
   * `PENDING`/`CANCELLED`/`RETURNED`/`REFUNDED` orders and other sellers are
   * excluded; a seller with no eligible lines is absent from the result.
   */
  listEligibleSellerSalesForSettlement(
    periodStart: Date,
    periodEnd: Date,
  ): Promise<SellerEligibleSalesSummary[]>;

  /**
   * D-205 Phase 5 — inserts ONE immutable settlement snapshot for a seller's
   * period. The unique index `(seller_id, period_start, period_end)` makes it
   * idempotent: an existing row is returned unchanged with `created: false`
   * (amounts and the commission rate used are never rewritten).
   */
  createSellerSettlementIfAbsent(
    input: NewSellerSettlement,
  ): Promise<SellerSettlementCreateResult>;

  /**
   * The seller's OWN settlement history, newest period first. Ownership is part
   * of the read (`seller_id = sellerId`), so another seller's rows are absent.
   */
  listSellerSettlements(sellerId: string): Promise<SellerSettlementRecord[]>;

  /**
   * One settlement by id, scoped to its owner (`id = settlementId AND
   * seller_id = sellerId`). Another seller's settlement answers `null`.
   */
  getSellerSettlement(
    sellerId: string,
    settlementId: string,
  ): Promise<SellerSettlementRecord | null>;

  /**
   * D-205 Phase 5 Step 2 — the admin ledger read: every settlement joined with
   * its seller's shop name, newest period first, optionally filtered by status
   * and/or seller. No seller session is involved; this is an owner-only read.
   */
  listSellerSettlementsForAdmin(
    filter?: SellerSettlementAdminFilter,
  ): Promise<AdminSellerSettlementRow[]>;

  /** Every seller (id + shop name) for the admin finance filter. */
  listSellerShops(): Promise<SellerShopOption[]>;

  /**
   * One settlement by id WITHOUT the seller-scope predicate, for the admin
   * transition service. `null` for an unknown id. (Seller reads keep using the
   * seller-scoped `getSellerSettlement`.)
   */
  getSellerSettlementById(settlementId: string): Promise<SellerSettlementRecord | null>;

  /**
   * D-205 Phase 5 Step 2 — admin status transitions. Each UPDATE carries the
   * required `from` status in its WHERE, so an illegal or concurrent move
   * writes nothing and returns `null`. Snapshot amount/rate columns are never
   * touched by these methods.
   */
  approveSellerSettlement(
    settlementId: string,
    reviewedBy: string,
    reviewedAt: Date,
  ): Promise<SellerSettlementRecord | null>;

  rejectSellerSettlement(
    settlementId: string,
    reviewedBy: string,
    reviewedAt: Date,
    rejectionReason: string,
  ): Promise<SellerSettlementRecord | null>;

  markSellerSettlementPaid(
    settlementId: string,
    paidBy: string,
    paidAt: Date,
  ): Promise<SellerSettlementRecord | null>;

  /* ------------------------------------------- D-205 Phase 6 Step 1 — payout requests */

  /**
   * Inserts one REQUESTED payout request. The partial unique index
   * `seller_payout_requests_one_active` allows at most one active request per
   * settlement; a duplicate returns `null` and writes nothing. The composite
   * FK keeps `seller_id` equal to the linked settlement's seller.
   */
  createSellerPayoutRequest(
    input: NewSellerPayoutRequest,
  ): Promise<SellerPayoutRequestRecord | null>;

  /** The active (REQUESTED) request for a settlement, or `null`. */
  getActiveSellerPayoutRequest(settlementId: string): Promise<SellerPayoutRequestRecord | null>;

  /** One payout request by id without seller scope, for the admin service. */
  getSellerPayoutRequestById(requestId: string): Promise<SellerPayoutRequestRecord | null>;

  /** A seller's OWN payout requests, newest first (`seller_id = sellerId`). */
  listSellerPayoutRequests(sellerId: string): Promise<SellerPayoutRequestRecord[]>;

  /**
   * Admin payout-request read joined with the settlement period/amount/status
   * and the seller shop name. Optional `settlementIds` limits the read to the
   * settlements currently shown; an explicit empty list returns no rows.
   */
  listAdminSellerPayoutRequests(
    settlementIds?: string[],
  ): Promise<AdminSellerPayoutRequestRow[]>;

  /**
   * REQUESTED → REJECTED with reviewer/time + required reason; conditional on
   * `status = 'REQUESTED'`, so a concurrent decision writes nothing (`null`).
   * The linked settlement is not touched (it stays APPROVED).
   */
  rejectSellerPayoutRequest(
    requestId: string,
    reviewedBy: string,
    reviewedAt: Date,
    rejectionReason: string,
  ): Promise<SellerPayoutRequestRecord | null>;

  /**
   * REQUESTED → COMPLETED AND linked settlement APPROVED → PAID in ONE
   * transaction. If either row is missing or in a wrong state the whole
   * transaction writes nothing and returns `null`; snapshot amounts/rate/period
   * are never touched.
   */
  completeSellerPayoutRequest(
    requestId: string,
    completedBy: string,
    completedAt: Date,
  ): Promise<SellerPayoutCompletionResult | null>;

  /* ------------------------------------------- D-205 Phase 2 — seller products */

  /**
   * The seller's OWN product rows for `/seller/products`, newest first:
   * details + variant/image counts + the primary image + the PENDING and the
   * most recent approval rows. ARCHIVED products (the seller deleted them) are
   * EXCLUDED. Scoped by `seller_id = sellerId` in SQL.
   */
  listSellerProductSummaries(sellerId: string): Promise<SellerProductSummaryRow[]>;

  /**
   * The seller's own product editor read (details + variants + ordered images
   * + PENDING/latest approval). `null` for another seller's product, a
   * store-owned product (`seller_id IS NULL`) or an unknown id.
   */
  getSellerProductEditor(sellerId: string, productId: string): Promise<SellerProductEditor | null>;

  /**
   * Replaces a DRAFT product's details, variant matrix and gallery in ONE
   * transaction — ONLY when the product is the seller's own and still DRAFT
   * and has NO pending approval. Price/stock here are the seller's own draft
   * values (never live: a draft is not public). Refusals are named:
   * NOT_FOUND / NOT_DRAFT / PENDING_APPROVAL / DUPLICATE_SKU /
   * CATEGORY_NOT_FOUND / HAS_ORDERS.
   */
  updateSellerDraftProduct(
    sellerId: string,
    productId: string,
    input: SellerDraftWrite,
  ): Promise<SellerDraftWriteResult>;

  /**
   * Deletes a seller's own DRAFT product (and its variants/images/approvals)
   * — ONLY when it is theirs, still DRAFT and has NO pending approval.
   * `false` for anything else (never another seller's or a live product).
   */
  deleteSellerDraftProduct(sellerId: string, productId: string): Promise<boolean>;

  /**
   * Updates ONLY the details + gallery of a seller's own ACTIVE product, in
   * one transaction, ONLY when it is still PUBLISHED and has NO pending
   * approval. Price, stock, status and slug are not in the write.
   */
  updateSellerLiveDetails(
    sellerId: string,
    productId: string,
    input: SellerLiveDetailsWrite,
  ): Promise<SellerLiveDetailsWriteResult>;

  /* ------------------------------------------- D-205 Phase 2 — approvals */

  /**
   * Inserts one PENDING approval request. The unique partial index
   * (`product_approvals_one_pending`: one PENDING row per product) refuses a
   * second pending request — the answer is `null`, not an exception, and
   * nothing is written.
   */
  createProductApproval(input: {
    productId: string;
    action: ProductApprovalAction;
    payload?: ProductApprovalPayload | null;
  }): Promise<ProductApprovalRecord | null>;

  /** One approval row by id, or `null`. */
  getProductApproval(id: string): Promise<ProductApprovalRecord | null>;

  /** The owner's queue: every PENDING request, oldest first, with context. */
  listPendingProductApprovals(): Promise<ProductApprovalQueueItem[]>;

  /**
   * Approves ONE PENDING request atomically (row locked `FOR UPDATE`):
   *  - the target product must exist and belong to a seller
   *    (`seller_id IS NOT NULL`), else NOT_SELLER_PRODUCT / PRODUCT_MISSING;
   *  - CREATE sets the DRAFT product PUBLISHED (one time);
   *  - EDIT_PRICE sets `products.base_price` to the proposed value;
   *  - EDIT_STOCK sets each proposed variant's stock (variants must belong to
   *    THIS product, else INVALID_PAYLOAD and nothing is written) and appends
   *    a MANUAL_ADJUST ledger row per actually changed variant;
   *  - DELETE archives the product (`status = ARCHIVED`) — order history keeps
   *    its FK (RESTRICT), so an approved deletion removes it from the
   *    storefront without deleting rows orders reference;
   *  - the request moves to APPROVED with `reviewed_by` + `reviewed_at`.
   * A retry on an already-APPROVED request is idempotent: `{ ok: true,
   * applied: false, already: true }` and NOTHING is applied twice. A REJECTED
   * request refuses with NOT_PENDING.
   */
  approveProductApproval(
    id: string,
    reviewedBy: string,
    now?: Date,
  ): Promise<ProductApprovalDecisionResult>;

  /**
   * Rejects ONE PENDING request atomically (row locked `FOR UPDATE`): the
   * request becomes REJECTED with the owner's `reviewedBy`, `reviewedAt` and
   * `reason`; the product, its variants, its price and its stock are NOT
   * touched (live data unchanged). A retry on an already-REJECTED request is
   * idempotent (`already: true`); an APPROVED request answers NOT_PENDING.
   */
  rejectProductApproval(
    id: string,
    reviewedBy: string,
    reason: string,
    now?: Date,
  ): Promise<ProductApprovalDecisionResult>;

  /**
   * §2.1 — updates ONLY the product row.
   *
   * One row means one statement: variants, inventory, media associations and
   * order snapshots are not touched at all, so no transaction is needed and no
   * failure can half-apply among them. The two constraints this write can meet
   * are reported by name (`DUPLICATE_SLUG`, `CATEGORY_NOT_FOUND`) so the service
   * can put the message on the field the merchant can fix.
   */
  updateProductDetails(
    productId: string,
    input: ProductDetailsWrite,
  ): Promise<ProductDetailsWriteResult>;

  /**
   * Replaces ONLY the product's ordered 360° frame URLs (`spin_frames`).
   * Returns `false` for an unknown product and writes nothing.
   */
  updateProductSpinFrames(productId: string, spinFrames: readonly string[]): Promise<boolean>;

  /**
   * D-191 — writes ONLY the copy columns of one product row.
   *
   * `description_raw`, `description_html`, `meta_description` and `updated_at`
   * are the whole statement. Price, discount, status, title, category, variants,
   * stock and media are not in the payload, so an "Apply to Product" click
   * cannot move money or inventory even if the browser sends extra fields.
   * Unknown product → `false`, nothing written.
   */
  updateProductCopy(productId: string, input: ProductCopyWrite): Promise<boolean>;

  /**
   * B7 social publishing — writes one queue row per channel in this batch.
   *
   * `(product_id, channel)` is unique, so a second apply UPDATES the two rows
   * instead of adding a pair: the queue holds the current post per channel.
   * The write sets `QUEUED`, refreshes `content`/`payload` and clears any
   * previous mock delivery, so a re-queued post is never mistaken for sent.
   */
  queueSocialPosts(productId: string, posts: SocialPostDraft[]): Promise<SocialPostRecord[]>;

  /** Marks one post `SENT_MOCK`; unknown id → `false`. Never sends anything. */
  markSocialPostSentMock(id: string, now?: Date): Promise<boolean>;

  /** The product's queued social posts, oldest first (empty when none). */
  listSocialPosts(productId: string): Promise<SocialPostRecord[]>;

  /**
   * D-197 — insert one scheduled publication attempt.
   *
   * The caller supplies the id and the `idempotencyKey` (D-197 §1), so the key
   * exists before the insert and the UNIQUE index can refuse a repeated chain
   * step. The row lands `PENDING`; nothing here sends anything.
   */
  createSocialPublishJob(input: NewSocialPublishJob): Promise<SocialPublishJobRecord>;

  /** The product's `PENDING` jobs, earliest first. Never `RUNNING` or history. */
  listPendingSocialPublishJobs(productId: string): Promise<SocialPublishJobRecord[]>;

  /** One job by id, or `null`. Used by the worker tests and the queue view. */
  getSocialPublishJob(id: string): Promise<SocialPublishJobRecord | null>;

  /**
   * The product's recent jobs, newest first, for the queue view.
   *
   * Bounded by `limit` because history grows with every iteration; the admin
   * panel shows the recent window, not an export of the whole table.
   */
  listSocialPublishJobs(productId: string, limit: number): Promise<SocialPublishJobRecord[]>;

  /**
   * D-197 Phase 2 — the recent jobs of a SET of products, newest first.
   *
   * The workspace list shows one draft's history per row, and one query per row
   * would make a page with twenty drafts twenty round trips. The caller passes
   * the product ids it is about to render and groups the answer itself
   * (`summariseJobHistory`), so the page keeps ONE query for its whole history
   * section.
   *
   * `limit` bounds the window across all of the products together, like
   * `listSocialPublishJobs` bounds it for one: this is a page of recent history,
   * not an export.
   */
  listSocialPublishJobsForProducts(
    productIds: readonly string[],
    limit: number,
  ): Promise<SocialPublishJobRecord[]>;


  /**
   * D-198 Milestone 3 — one page of the shop-wide job log, newest first.
   *
   * Newest is `created_at`, then `scheduled_at`, the same order the product's
   * own queue uses, so the two views never disagree about what "recent" means.
   * The filter is applied in SQL, so a page is a page of the FILTERED set.
   */
  listSocialJobLog(input: {
    limit: number;
    offset: number;
    status?: SocialPublishJobStatus;
    channel?: SocialChannel;
  }): Promise<SocialJobLogRow[]>;

  /** D-198 Milestone 3 — how many jobs the same filter matches, for the pager. */
  countSocialJobLog(filter: { status?: SocialPublishJobStatus; channel?: SocialChannel }): Promise<number>;

  /**
   * Cancels one job ONLY while it is still `PENDING`.
   *
   * A conditional update, so a cancel that races the dispatcher loses cleanly:
   * `true` means this call moved a `PENDING` row to `CANCELLED`, `false` means
   * the row was unknown, already cancelled, or already claimed.
   */
  cancelSocialPublishJob(id: string): Promise<boolean>;

  /**
   * D-197 §2.1 — the inventory guard, as ONE read.
   *
   * In stock means the product has at least one ACTIVE variant with a positive
   * quantity, the same rule the storefront uses to show "IN". An unknown
   * product, or every variant at zero, is `false`.
   */
  productHasStock(productId: string): Promise<boolean>;

  /**
   * D-197 §2 — claim up to `limit` due jobs for this worker.
   *
   * `PENDING` with `scheduled_at <= now` becomes `RUNNING` under a lock that
   * skips rows another worker holds, so two workers never claim the same row
   * and never wait on each other. `updated_at` is the lease stamp.
   */
  claimDueSocialPublishJobs(limit: number, now: Date): Promise<SocialPublishJobRecord[]>;

  /**
   * D-197 §2 — reclaim rows stuck in `RUNNING` past the lease.
   *
   * They become `FAILED` with a fixed reason and are NEVER re-sent: a run with
   * no receipt may already have reached the channel, so a retry would duplicate
   * the post.
   */
  reclaimStaleSocialPublishJobs(leaseMs: number, now: Date): Promise<SocialPublishJobRecord[]>;

  /**
   * Finish ONE claimed job, atomically.
   *
   * The update is conditional on `status = 'RUNNING'`, so exactly one caller can
   * move a row out of `RUNNING`; the recurrence child (if any) is inserted in
   * the same transaction as the completion. `false` means the row was not
   * `RUNNING` (already finished, or never claimed) and nothing was written.
   */
  finishSocialPublishJob(jobId: string, finish: SocialJobFinish): Promise<boolean>;

  /**
   * D-198 B2 — move a claimed job back to `PENDING` for its next attempt.
   *
   * Conditional on `status = 'RUNNING'`, so a retry can never overwrite a row
   * another caller already finished. `scheduled_at` is the backoff instant, so
   * the ordinary due-job claim picks the row up again; `false` means the row
   * was not RUNNING and nothing was written.
   */
  retrySocialPublishJob(jobId: string, retry: SocialJobRetry): Promise<boolean>;

  /**
   * D-198 A10 — the merchant retries a `FAILED`/`DEAD_LETTER` job by hand.
   *
   * The row becomes `PENDING` at `now` with a fresh attempt budget and no error,
   * because a retry is a NEW try: keeping the old error would make a waiting job
   * look broken. Terminal rows other than the two failure states are refused
   * (`false`).
   */
  requeueSocialPublishJob(jobId: string, now: Date): Promise<boolean>;

  /**
   * D-198 A10 — the merchant dismisses a `FAILED`/`DEAD_LETTER` job.
   *
   * It becomes `CANCELLED`: the row stays as history, but nothing will send it.
   * A job in any other state is refused, so a dismiss cannot cancel a live send.
   */
  dismissSocialPublishJob(jobId: string): Promise<boolean>;

  /**
   * D-197 Phase 2 — insert the merchant's working draft for one product/channel.
   *
   * `(product_id, channel)` is unique, so a second create for the same pair is
   * refused by the database rather than silently forking the workspace.
   */
  createSocialDraft(input: NewSocialDraft): Promise<SocialDraftRecord>;

  /** Every draft, newest edit first, with the product's title for the list. */
  listSocialDrafts(): Promise<SocialDraftListItem[]>;

  /** One draft by id, or `null`. */
  getSocialDraft(id: string): Promise<SocialDraftRecord | null>;

  /** The draft for one product/channel pair, or `null` (the unique pair). */
  getSocialDraftByProductChannel(
    productId: string,
    channel: SocialDraftChannel,
  ): Promise<SocialDraftRecord | null>;

  /**
   * Replace the editable content of a draft and advance its revision.
   *
   * The UPDATE is conditional on `expected_revision`, so two overlapping edits
   * cannot both win: the second sees `null` and the caller re-reads instead of
   * overwriting a version the merchant did not see. The same statement clears
   * `staged_*` and `approved_*` (the SQL check requires the pairs to move
   * together), which is what makes an edit drop the previous approval.
   */
  updateSocialDraftContent(
    id: string,
    expectedRevision: number,
    content: SocialDraftContent,
  ): Promise<SocialDraftRecord | null>;

  /**
   * Record the exact bundle staged from `revision` at `slot`.
   *
   * Conditional on the revision, so a stage that raced an edit is discarded
   * rather than attached to a version it was not built from.
   */
  recordSocialDraftStaged(
    id: string,
    input: { revision: number; bundleId: string; slot: Date },
  ): Promise<SocialDraftRecord | null>;

  /**
   * Record that the canonical ledger approved `revision`.
   *
   * Conditional on the revision AND on the staged bundle belonging to it, so an
   * approval can never name a version that was not staged first.
   */
  recordSocialDraftApproved(
    id: string,
    input: { revision: number; at: Date; by: string },
  ): Promise<SocialDraftRecord | null>;

  /** Delete one draft; `false` when the id is unknown. */
  deleteSocialDraft(id: string): Promise<boolean>;

  /* ---------------------------------------------- Batch-5b — AI drafts */

  /**
   * Insert one offline-AI draft (always DRAFT; approval/rejection are separate
   * guarded transitions). Facts are stored as an immutable snapshot and no
   * outbox/job row is written here.
   */
  createAiDraft(input: NewAiDraft): Promise<AiDraftRecord>;

  /** Drafts for one product, newest first. Scoped by product_id in SQL. */
  listAiDraftsByProduct(productId: string): Promise<AiDraftRecord[]>;

  /** One draft by id, or `null`. */
  getAiDraftById(id: string): Promise<AiDraftRecord | null>;

  /**
   * DRAFT -> APPROVED, conditional on DRAFT, AND atomically enqueues exactly
   * one existing `social_post_outbox` row (`channel='TELEGRAM'`, status
   * `QUEUED`, content=draft text, payload includes the draft facts snapshot and
   * idempotency key `ai-draft:<draftId>:TELEGRAM`) in the SAME transaction.
   * A retry on an already-APPROVED draft is idempotent (`already: true`, the
   * first approver/time stand and no second outbox write); a REJECTED draft
   * answers NOT_DRAFT (no outbox write). The existing outbox unique
   * `(product_id, channel)` means the row is the current queued post for that
   * product/channel: a fresh approval inserts it; an existing row for the same
   * product/channel is updated to the newly approved draft (never duplicated).
   * No publish job, worker, scheduler or external send is triggered here.
   */
  approveAiDraft(
    id: string,
    actor: string,
    now?: Date,
  ): Promise<AiDraftDecisionResult>;

  /**
   * DRAFT -> REJECTED with the required reason, conditional on DRAFT. A retry
   * on an already-REJECTED draft is idempotent (`already: true`, the first
   * reviewer/time/reason stand); an APPROVED draft answers NOT_DRAFT.
   */
  rejectAiDraft(
    id: string,
    actor: string,
    reason: string,
    now?: Date,
  ): Promise<AiDraftDecisionResult>;

  /* ---------------------------------------- D-205 Phase 4 — seller requests */

  /**
   * D-205 Phase 4 — inserts ONE seller social-publish request. `null` when the
   * partial unique index `seller_social_requests_one_pending` refused it (a
   * PENDING request for the same seller, product and channel already exists):
   * nothing is written in that case.
   */
  createSellerSocialRequest(input: NewSellerSocialRequest): Promise<SellerSocialRequestRecord | null>;

  /**
   * The seller's OWN requests, newest first — `seller_id = sellerId` in SQL, so
   * another seller's requests are never read. Each row carries its product's
   * title/slug/status for the seller's own list.
   */
  listSellerSocialRequests(sellerId: string, limit?: number): Promise<SellerSocialRequestListItem[]>;

  /** One request by id, or `null`. */
  getSellerSocialRequest(id: string): Promise<SellerSocialRequestRecord | null>;

  /**
   * The owner's review queue: every PENDING request, oldest first, with its
   * product and seller context. Never returns a decided request.
   */
  listPendingSellerSocialRequests(): Promise<SellerSocialRequestQueueItem[]>;

  /**
   * Approves ONE PENDING request atomically (`UPDATE … WHERE id AND status =
   * 'PENDING'`): PENDING → APPROVED with `reviewed_by`/`reviewed_at`. A retry
   * on an already-APPROVED request is idempotent (`already: true`, nothing
   * overwritten); a REJECTED request answers `NOT_PENDING`. It NEVER creates,
   * stages, schedules or dispatches anything — the draft/job work belongs to
   * the service and the admin workspace.
   */
  approveSellerSocialRequest(
    id: string,
    reviewedBy: string,
    now?: Date,
  ): Promise<SellerSocialRequestDecisionResult>;

  /**
   * Rejects ONE PENDING request atomically with the required reason: PENDING →
   * REJECTED with `reviewed_by`/`reviewed_at`/`reason`. A retry on an
   * already-REJECTED request is idempotent (`already: true`; the FIRST reason
   * stands); an APPROVED request answers `NOT_PENDING`. No draft or job is
   * touched.
   */
  rejectSellerSocialRequest(
    id: string,
    reviewedBy: string,
    reason: string,
    now?: Date,
  ): Promise<SellerSocialRequestDecisionResult>;

  /**
   * §2.1 — writes the product row and its gallery in ONE transaction.
   *
   * Used only when an update supplies `images`. The same ownership rule as
   * `replaceProductImages` is checked against the rows the product actually
   * holds BEFORE the product is changed, so a foreign/stale id refuses the
   * whole update. Any later failure rolls back both writes, including the
   * product row and its gallery associations.
   */
  updateProductDetailsWithImages(
    productId: string,
    input: ProductDetailsWrite,
    images: ProductImagesWriteInput,
  ): Promise<ProductDetailsWriteResult>;

  /**
   * Replaces a product's gallery ASSOCIATIONS in ONE transaction.
   *
   * Contract:
   *   - an unknown product → `PRODUCT_NOT_FOUND`, nothing written;
   *   - a kept id the product does NOT own → `FOREIGN_IMAGE`, nothing written.
   *     This is checked INSIDE the transaction against the rows the product
   *     actually holds, so a forged or stale id can never move another product's
   *     photo into this gallery (nor delete it);
   *   - otherwise the omitted rows are deleted, the kept rows get their new
   *     `display_order` / `is_primary`, the new rows are inserted, and the
   *     resulting ids are returned in display order.
   *
   * Deliberately scoped to `product_images`: variants, stock, prices, orders and
   * every other product column are untouched, so a gallery edit cannot disturb
   * the catalog around it.
   *
   * It does NOT delete any stored FILE. Keys are content-addressed, so the same
   * object can be shared by several galleries (and by a retried edit); removing an
   * association is not a licence to delete bytes. Collecting unreferenced objects
   * needs its own policy and is not part of this path.
   */
  replaceProductImages(
    productId: string,
    input: ProductImagesWriteInput,
  ): Promise<ProductImagesWriteResult>;

  /** D-198 C6 — `window` is optional; omitted means the whole table. */
  listProducts(window?: ListWindow, filter?: ProductListFilter): Promise<ProductListItem[]>;
  listInventory(window?: ListWindow): Promise<InventoryRow[]>;
  countProducts(filter?: ProductListFilter): Promise<number>;

  /**
   * D-198 Milestone 3 (products view) — stock per product, for ONE page of rows.
   *
   * Read as its own grouped query instead of a third aggregate on the product
   * join: a `sum()` beside the two `count(distinct)` aggregates would either
   * multiply by the image rows or need a `distinct` that silently drops two
   * variants holding the same quantity. Unknown ids are simply absent.
   */
  listProductStockTotals(productIds: readonly string[]): Promise<Record<string, number>>;

  /**
   * Batch-5b — the canonical SKU for one product's draft facts.
   *
   * Scoped to this product and its ACTIVE variants, ordered deterministically
   * by (colorName, size, sku) so a multi-variant product always resolves the
   * same exact SKU. `null` when the product has no active variant.
   */
  getProductPrimaryVariantSku(productId: string): Promise<string | null>;
  countInventory(): Promise<number>;
  countOrders(status?: OrderStatus): Promise<number>;
  /** D-198 A9 — quantities sold, from the revenue-bearing orders only. */
  listTopSellingProducts(limit: number): Promise<TopSellingProduct[]>;
  updateVariantStock(variantId: string, stockQuantity: number): Promise<boolean>;
  updateVariantPrice(variantId: string, priceOverride: number | null): Promise<boolean>;

  /**
   * D-198 Milestone 2 — the newest stock-ledger movements for the admin
   * inventory page, newest first and bounded by `limit`.
   */
  listRecentStockMovements(limit: number): Promise<StockMovementLedgerRow[]>;

  /**
   * D-198 Milestone 2 — the ledger movements caused by one order, oldest
   * first. An unknown/unrelated order answers an empty list.
   */
  listOrderStockMovements(orderId: string): Promise<StockMovementLedgerRow[]>;

  listOrders(window?: ListWindow, status?: OrderStatus): Promise<OrderListItem[]>;
  getOrderDetail(orderId: string): Promise<OrderDetail | null>;

  /**
   * Moves an order's status and APPENDS its audit row in ONE transaction
   * (D-172 Phase 4 transition).
   *
   * Contract, in order of precedence:
   *   - an unknown order                   → `false`, nothing written;
   *   - `status` equal to the current one  → `true`, and NOTHING written: no
   *     second audit row, no second restock. A repeat is a no-op, which is what
   *     makes a retried callback harmless;
   *   - otherwise the previous status is read under a row lock, a cancellation
   *     returns the stock the order consumed (exactly once, §3.4), the order row
   *     moves, and the history row (`from` = the previous status, `source` and
   *     `metadata` from the trigger) is appended — all in the same transaction,
   *     so a status change can never commit without its trail.
   *
   * The lifecycle MAP is not re-implemented here (that is `@/lib/order-rules`,
   * enforced by the service): this is the storage-level guard, and it is the
   * last line of defence for the restock and the trail rather than a second
   * authority on which edges are legal.
   *
   * `notifications` (§6.2) are enqueued IN THE SAME TRANSACTION, after the
   * trail row: a paid order that committed without its announcement is a message
   * no retry would ever send, so the queue entry is part of the same write. The
   * unique `(order_id, kind, channel)` index makes a repeat a no-op — which is
   * why a concurrent duplicate callback cannot produce a second SMS.
   */
  updateOrderStatus(
    orderId: string,
    status: OrderStatus,
    trigger: OrderTransitionTrigger,
    notifications?: OrderNotificationIntent[],
  ): Promise<boolean>;

  /** The order's audit trail, oldest first. Empty when the order is unknown. */
  listOrderStatusHistory(orderId: string): Promise<OrderStatusHistoryEntry[]>;

  /**
   * Records the postal tracking code. Deliberately NOT a status transition, so
   * it writes no audit row: `tracking_code` is an attribute of the parcel, and
   * the roadmap's SMS is triggered by this entry (Phase 6), not by a status.
   */
  updateOrderTracking(orderId: string, trackingCode: string): Promise<boolean>;

  /**
   * D-198 A4 — the public tracking lookup.
   *
   * Matches on the phone number AND the short order reference together, so a
   * reference alone is not enough to read an order. `null` covers "no such
   * order", "wrong phone" and "malformed input" alike: the page must not tell
   * a stranger which of the three happened.
   */
  findOrderForTracking(input: {
    orderNumber: string;
    phoneNumber: string;
  }): Promise<PublicOrderTracking | null>;

  /**
   * D-198 B8 — cancel every abandoned ONLINE order older than `cutoff`.
   *
   * An abandoned order is `PENDING` (no gateway ever completed it) and older
   * than the timeout. Each one is cancelled and its stock returned in ONE
   * transaction per order, with a `SYSTEM` audit row, so the sweep can never
   * restock without recording why. COD orders are excluded: they are
   * legitimately pending until the carrier collects.
   *
   * Returns the ids this call released; a concurrent sweep that already moved
   * a row simply does not see it.
   */
  releaseAbandonedOrders(cutoff: Date, now?: Date): Promise<string[]>;

  listCoupons(): Promise<Array<typeof coupons.$inferSelect>>;
  findCouponByCode(code: string): Promise<typeof coupons.$inferSelect | null>;
  createCoupon(input: NewCouponInput): Promise<typeof coupons.$inferSelect>;
  setCouponActive(couponId: string, isActive: boolean): Promise<boolean>;

  /* §3.1–§3.3 — storefront reads. PUBLISHED products only, no quantities out. */
  listStorefrontProducts(): Promise<StorefrontProductCard[]>;
  getStorefrontProduct(slug: string): Promise<StorefrontProductDetail | null>;
  listBestSellers(limit: number): Promise<StorefrontProductCard[]>;
  listStorefrontCategories(): Promise<StorefrontCategory[]>;

  /**
   * §3.3 — the optimistic pre-flight read. Returns one line per REQUESTED item
   * (same order), answering whether the requested QUANTITY is on hand; a
   * variant that no longer exists or whose product is unpublished answers
   * `available: false` with no price. Raw quantities never leave this call.
   */
  listVariantAvailability(
    items: Array<{ variantId: string; quantity: number }>,
  ): Promise<CartAvailabilityLine[]>;

  /*
   * §3.4 — the ONE authoritative money path for a storefront order.
   *
   * Everything authoritative happens inside this call: prices, stock, coupon
   * eligibility and the totals are resolved from the SSOT under row locks, and
   * the caller's numbers are never trusted.
   *
   * RESERVATION POLICY — ratified for Phase 3 (D-172 §3.4/§6, G-1/G-2/G-3):
   *   (a) placing an order CONSUMES its stock atomically, in the same
   *       transaction as the order row, so a `PENDING` order always has the
   *       pieces it asked for and the last piece cannot be sold twice;
   *   (b) cancelling an order returns EXACTLY the quantities it consumed, once
   *       — the restock is guarded by the previous status, so a repeated
   *       transition cannot inflate the shelf;
   *   (c) a redeemed coupon is NOT refunded on cancellation: the usage counter
   *       stays where the redemption put it (the conservative direction for a
   *       discount counter).
   * An order can therefore never exist without the stock it reserved, and the
   * merchant's grid reads the SAME rows the storefront just changed.
   */
  placeOrder(input: PlaceOrderInput): Promise<PlaceOrderWriteResult>;

  /**
   * §3.4 / Phase 6.1 — records the gateway's reference on the order. Called only
   * with a reference a gateway actually issued; the order's STATUS is never
   * changed here (a paid transition is Phase 6.1's, not a mock's).
   */
  setOrderPaymentRef(orderId: string, paymentRefId: string): Promise<boolean>;

  /**
   * §6.1 — persists what a redirect-based provider AUTHORISED, against the order
   * it authorised.
   *
   * This is the durable half of the payment seam. A provider's callback carries
   * only its authority, while its verify call requires the amount that was
   * requested — so the pair must survive the process. Storing it on the order
   * (not in a cache) is what makes a callback verifiable after a restart or on
   * another instance (G-1: PostgreSQL is the SSOT).
   *
   * Contract:
   *   - unknown order, or an order that is no longer `PENDING` → `false`, and
   *     NOTHING is written: an authorisation belongs to an order that can still
   *     be paid;
   *   - an authority already recorded for a DIFFERENT order → the unique index
   *     refuses the write (throws), because resolving a callback to two orders
   *     is not a state this table may represent;
   *   - otherwise the provider, authority and amount are written together and
   *     `true` is returned. A repeated authorisation for the same order
   *     SUPERSEDES the previous one (the customer retried with a new authority;
   *     the newest is the one whose callback can still be honoured).
   *
   * Deliberately does NOT touch `status` or `payment_ref_id`: requesting a
   * payment moves no money (AC-8).
   */
  recordPaymentAuthorization(input: RecordPaymentAuthorizationInput): Promise<boolean>;

  /**
   * §6.1 — the callback lookup, by provider + authority. `null` when no order
   * holds that authorisation, which the adapter answers with a refusal rather
   * than a verify call made up with a guessed amount.
   */
  findPaymentAuthorization(
    provider: string,
    authority: string,
  ): Promise<PaymentAuthorizationRecord | null>;

  /*
   * §6.2 — the notification queue.
   *
   * The queue is a STORAGE fact, which is why these four calls live on the
   * repository and not in the dispatcher: claiming has to be atomic across
   * processes (`FOR UPDATE SKIP LOCKED`), and only PostgreSQL can do that. The
   * in-memory double models the same contract so the dispatcher is unit-testable,
   * but the concurrency claim is proven against a real server (`smoke:db`).
   */

  /**
   * Claims up to `limit` due notifications, oldest first, and marks them
   * `SENDING` with `attempts` incremented — one transaction, so two dispatchers
   * can never claim the same row (the loser skips it, it does not wait).
   *
   * A row is due when it is `PENDING` and `next_attempt_at` has passed, or when it
   * is `SENDING` whose lease is older than `NOTIFICATION_LEASE_MS` (a claimant
   * crashed). Rows that have spent their attempt budget are not claimable.
   *
   * "Has passed" is evaluated against the LATER of the database's clock and
   * `now` (default: the caller's clock). `next_attempt_at` is stamped by the
   * database's `now()` at enqueue but by the caller's clock on a retry, so
   * trusting a single clock lets a few milliseconds of skew between the app host
   * and the server hide a freshly queued row from every poll. Taking the later
   * instant means skew can only make a row due EARLIER, never later — the safe
   * direction for a queue whose only harm is delay — while an injected clock
   * still advances time for the retry tests.
   */
  claimNotificationBatch(limit: number, now?: Date): Promise<NotificationWorkItem[]>;

  /** Records the provider's acceptance. Returns `false` for an unknown id. */
  markNotificationSent(
    id: string,
    providerMessageId: string | null,
    now?: Date,
  ): Promise<boolean>;

  /**
   * Records a refusal. `retryAt` non-null reschedules (`PENDING`); `null` is
   * terminal (`FAILED`). `code` is a stable adapter code, never a provider
   * message or a credential.
   */
  markNotificationFailed(
    id: string,
    code: string,
    retryAt: Date | null,
    now?: Date,
  ): Promise<boolean>;

  /** The order's queued notifications, oldest first (empty when unknown). */
  listOrderNotifications(orderId: string): Promise<OrderNotification[]>;

  /**
   * D-198 Milestone 2 — record one failure occurrence for `dedupeKey`.
   *
   * At most one OPEN alert exists per key: when an open row already has this
   * key it is UPDATED (`occurrences + 1`, latest metadata and
   * `lastOccurredAt`), otherwise a new OPEN row is INSERTED. A resolved row
   * never blocks a new occurrence, so resolving closes only the alert that
   * exists now. This write never resolves anything automatically.
   */
  recordOperationalAlert(
    input: NewOperationalAlert,
    now?: Date,
  ): Promise<OperationalAlertRecord>;

  /**
   * D-198 Milestone 2 — the open alerts, latest occurrence first, bounded by
   * `limit`; the dashboard reads this together with the count below.
   */
  listOpenOperationalAlerts(limit: number): Promise<OperationalAlertRecord[]>;

  /** D-198 Milestone 2 — how many alerts are currently OPEN. */
  countOpenOperationalAlerts(): Promise<number>;

  /**
   * D-198 Milestone 2 — the EXPLICIT resolution path.
   *
   * Conditional on `status = 'OPEN'`, so a second resolve cannot overwrite the
   * instant the alert was actually resolved; `false` means unknown or already
   * resolved. Nothing in a failure hook calls this — a later success must not
   * silently close an alert.
   */
  resolveOperationalAlert(id: string, now?: Date): Promise<boolean>;
}

/**
 * PostgreSQL's `unique_violation`. Used where a duplicate is an expected REFUSAL
 * (a repeated category slug) rather than a fault: the service turns `null` into a
 * field message instead of the panel reporting "the database broke".
 */
function isUniqueViolation(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    (error as { code: unknown }).code === '23505'
  );
}

/**
 * The SQLSTATE and constraint name of a driver refusal.
 *
 * Drizzle wraps the driver's error, so the fields live on the CAUSE chain. Used
 * by the product edit path, where a duplicate slug or a deleted category is an
 * expected refusal that must be named rather than reported as a database fault.
 */
function driverViolation(error: unknown): { code?: string; constraint?: string } {
  let current: unknown = error;
  const seen = new Set<unknown>();
  for (let depth = 0; depth < 4 && typeof current === 'object' && current !== null; depth += 1) {
    if (seen.has(current)) {
      break;
    }
    seen.add(current);
    const { code, constraint, cause } = current as {
      code?: unknown;
      constraint?: unknown;
      cause?: unknown;
    };
    if (typeof code === 'string') {
      return {
        code,
        constraint: typeof constraint === 'string' ? constraint : undefined,
      };
    }
    current = cause;
  }
  return {};
}

/** The columns every social-outbox read selects, in one place. */
const SOCIAL_POST_COLUMNS = {
  id: socialPostOutbox.id,
  productId: socialPostOutbox.productId,
  channel: socialPostOutbox.channel,
  status: socialPostOutbox.status,
  content: socialPostOutbox.content,
  payload: socialPostOutbox.payload,
  createdAt: socialPostOutbox.createdAt,
  updatedAt: socialPostOutbox.updatedAt,
  sentAt: socialPostOutbox.sentAt,
} as const;

function toSocialPostRecord(row: {
  id: string;
  productId: string;
  channel: string;
  status: string;
  content: string;
  payload: unknown;
  createdAt: Date;
  updatedAt: Date;
  sentAt: Date | null;
}): SocialPostRecord {
  return {
    id: row.id,
    productId: row.productId,
    channel: row.channel as SocialChannel,
    status: row.status as SocialPostStatus,
    content: row.content,
    payload: (row.payload as Record<string, unknown> | null) ?? {},
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    sentAt: row.sentAt,
  };
}

/** The columns every scheduled-job read selects, in one place. */
/** D-205 Phase 2 — the columns every approval read selects, in one place. */
const APPROVAL_COLUMNS = {
  id: productApprovals.id,
  productId: productApprovals.productId,
  action: productApprovals.action,
  status: productApprovals.status,
  reviewedBy: productApprovals.reviewedBy,
  reviewedAt: productApprovals.reviewedAt,
  reason: productApprovals.reason,
  payload: productApprovals.payload,
  createdAt: productApprovals.createdAt,
} as const;

/**
 * One approval row as the app reads it. The JSONB payload is parsed into its
 * TYPED proposal for the action (`{ basePrice }` / `{ items: […] }`); a payload
 * that does not fit answers `null` (approving it then answers INVALID_PAYLOAD
 * instead of guessing a value).
 */
function toApprovalRecord(row: {
  id: string;
  productId: string;
  action: ProductApprovalAction;
  status: ProductApprovalStatus;
  reviewedBy: string | null;
  reviewedAt: Date | null;
  reason: string | null;
  payload: Record<string, unknown> | null;
  createdAt: Date;
}): ProductApprovalRecord {
  const payload =
    row.action === 'EDIT_PRICE'
      ? parsePriceChangePayload(row.payload)
      : row.action === 'EDIT_STOCK'
        ? parseStockChangePayload(row.payload)
        : null;
  return {
    id: row.id,
    productId: row.productId,
    action: row.action,
    status: row.status,
    reviewedBy: row.reviewedBy,
    reviewedAt: row.reviewedAt,
    reason: row.reason,
    payload,
    createdAt: row.createdAt,
  };
}

/**
 * The catalog list's SQL conditions, in one place so the page read and the count
 * can never filter differently — a page of 20 rows reported against the wrong
 * total is the failure this prevents.
 */
function productFilterConditions(filter: ProductListFilter) {
  const conditions = [];
  const search = filter.search?.trim() ?? '';
  if (search !== '') {
    const pattern = `%${search}%`;
    conditions.push(
      or(ilike(products.title, pattern), ilike(products.slug, pattern)) as NonNullable<
        ReturnType<typeof eq>
      >,
    );
  }
  if (filter.status !== undefined) {
    conditions.push(eq(products.status, filter.status) as NonNullable<ReturnType<typeof eq>>);
  }
  if (filter.sellerId !== undefined) {
    conditions.push(eq(products.sellerId, filter.sellerId) as NonNullable<ReturnType<typeof eq>>);
  }
  return conditions;
}

const SOCIAL_PUBLISH_JOB_COLUMNS = {
  id: socialPublishJobs.id,
  parentJobId: socialPublishJobs.parentJobId,
  productId: socialPublishJobs.productId,
  bundleId: socialPublishJobs.bundleId,
  channel: socialPublishJobs.channel,
  scheduledAt: socialPublishJobs.scheduledAt,
  status: socialPublishJobs.status,
  repeatCount: socialPublishJobs.repeatCount,
  currentIteration: socialPublishJobs.currentIteration,
  intervalHours: socialPublishJobs.intervalHours,
  idempotencyKey: socialPublishJobs.idempotencyKey,
  lastError: socialPublishJobs.lastError,
  lastErrorStack: socialPublishJobs.lastErrorStack,
  attempts: socialPublishJobs.attempts,
  deliveryMode: socialPublishJobs.deliveryMode,
  createdAt: socialPublishJobs.createdAt,
  updatedAt: socialPublishJobs.updatedAt,
} as const;

/** One insert shape for both the first iteration and every child. */
function socialPublishJobValues(input: NewSocialPublishJob, now: Date) {
  return {
    id: input.id,
    parentJobId: input.parentJobId ?? null,
    productId: input.productId,
    bundleId: input.bundleId ?? null,
    channel: input.channel,
    scheduledAt: input.scheduledAt,
    status: 'PENDING' as const,
    repeatCount: input.repeatCount,
    currentIteration: input.currentIteration ?? 1,
    intervalHours: input.intervalHours,
    idempotencyKey: input.idempotencyKey,
    updatedAt: now,
  };
}

function toSocialPublishJobRecord(row: {
  id: string;
  parentJobId: string | null;
  productId: string;
  bundleId: string | null;
  channel: string;
  scheduledAt: Date;
  status: string;
  repeatCount: number;
  currentIteration: number;
  intervalHours: number | null;
  idempotencyKey: string;
  lastError: string | null;
  lastErrorStack: string | null;
  attempts: number;
  deliveryMode: string | null;
  createdAt: Date;
  updatedAt: Date;
}): SocialPublishJobRecord {
  return {
    id: row.id,
    parentJobId: row.parentJobId,
    productId: row.productId,
    bundleId: row.bundleId,
    channel: row.channel as SocialChannel,
    scheduledAt: row.scheduledAt,
    status: row.status as SocialPublishJobStatus,
    repeatCount: row.repeatCount,
    currentIteration: row.currentIteration,
    intervalHours: row.intervalHours,
    idempotencyKey: row.idempotencyKey,
    lastError: row.lastError,
    lastErrorStack: row.lastErrorStack,
    attempts: row.attempts,
    deliveryMode: isSocialJobDeliveryMode(row.deliveryMode) ? row.deliveryMode : null,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

const SOCIAL_DRAFT_COLUMNS = {
  id: socialDrafts.id,
  productId: socialDrafts.productId,
  channel: socialDrafts.channel,
  caption: socialDrafts.caption,
  telegramText: socialDrafts.telegramText,
  hashtags: socialDrafts.hashtags,
  metaDescription: socialDrafts.metaDescription,
  seoKeywords: socialDrafts.seoKeywords,
  imageIds: socialDrafts.imageIds,
  aspectRatio: socialDrafts.aspectRatio,
  revision: socialDrafts.revision,
  stagedBundleId: socialDrafts.stagedBundleId,
  stagedSlot: socialDrafts.stagedSlot,
  stagedRevision: socialDrafts.stagedRevision,
  approvedRevision: socialDrafts.approvedRevision,
  approvedAt: socialDrafts.approvedAt,
  approvedBy: socialDrafts.approvedBy,
  createdBy: socialDrafts.createdBy,
  createdAt: socialDrafts.createdAt,
  updatedAt: socialDrafts.updatedAt,
} as const;

/** A stored jsonb string list, defensively re-read as `string[]`. */
function stringListColumn(value: unknown, fallback: string[] = []): string[] {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === 'string')
    : fallback;
}

function toSocialDraftRecord(row: {
  id: string;
  productId: string;
  channel: string;
  caption: string;
  telegramText: string;
  hashtags: unknown;
  metaDescription: string;
  seoKeywords: unknown;
  imageIds: unknown;
  aspectRatio: string;
  revision: number;
  stagedBundleId: string | null;
  stagedSlot: Date | null;
  stagedRevision: number | null;
  approvedRevision: number | null;
  approvedAt: Date | null;
  approvedBy: string | null;
  createdBy: string;
  createdAt: Date;
  updatedAt: Date;
}): SocialDraftRecord {
  return {
    id: row.id,
    productId: row.productId,
    channel: row.channel as SocialDraftChannel,
    caption: row.caption,
    telegramText: row.telegramText,
    hashtags: stringListColumn(row.hashtags),
    metaDescription: row.metaDescription,
    seoKeywords: stringListColumn(row.seoKeywords),
    imageIds: stringListColumn(row.imageIds),
    aspectRatio: row.aspectRatio as SocialDraftRecord['aspectRatio'],
    revision: row.revision,
    stagedBundleId: row.stagedBundleId,
    stagedSlot: row.stagedSlot,
    stagedRevision: row.stagedRevision,
    approvedRevision: row.approvedRevision,
    approvedAt: row.approvedAt,
    approvedBy: row.approvedBy,
    createdBy: row.createdBy,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

const AI_DRAFT_COLUMNS = {
  id: aiDrafts.id,
  productId: aiDrafts.productId,
  text: aiDrafts.text,
  mode: aiDrafts.mode,
  facts: aiDrafts.facts,
  model: aiDrafts.model,
  status: aiDrafts.status,
  createdBy: aiDrafts.createdBy,
  approvedBy: aiDrafts.approvedBy,
  approvedAt: aiDrafts.approvedAt,
  rejectedBy: aiDrafts.rejectedBy,
  rejectedAt: aiDrafts.rejectedAt,
  rejectionReason: aiDrafts.rejectionReason,
  createdAt: aiDrafts.createdAt,
  updatedAt: aiDrafts.updatedAt,
} as const;

function toAiDraftRecord(row: {
  id: string;
  productId: string;
  text: string;
  mode: string;
  facts: unknown;
  model: string;
  status: string;
  createdBy: string;
  approvedBy: string | null;
  approvedAt: Date | null;
  rejectedBy: string | null;
  rejectedAt: Date | null;
  rejectionReason: string | null;
  createdAt: Date;
  updatedAt: Date;
}): AiDraftRecord {
  const raw =
    typeof row.facts === 'object' && row.facts !== null && !Array.isArray(row.facts)
      ? (row.facts as Record<string, unknown>)
      : {};
  const textFact = (key: keyof AiDraftFacts): string =>
    typeof raw[key] === 'string' ? (raw[key] as string) : '';
  return {
    id: row.id,
    productId: row.productId,
    text: row.text,
    mode: row.mode as AiDraftMode,
    facts: {
      productName: textFact('productName'),
      priceText: textFact('priceText'),
      stockText: textFact('stockText'),
      sku: textFact('sku'),
    },
    model: row.model,
    status: row.status as AiDraftStatus,
    createdBy: row.createdBy,
    approvedBy: row.approvedBy,
    approvedAt: row.approvedAt,
    rejectedBy: row.rejectedBy,
    rejectedAt: row.rejectedAt,
    rejectionReason: row.rejectionReason,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

const SELLER_SOCIAL_REQUEST_COLUMNS = {
  id: sellerSocialRequests.id,
  sellerId: sellerSocialRequests.sellerId,
  productId: sellerSocialRequests.productId,
  channel: sellerSocialRequests.channel,
  status: sellerSocialRequests.status,
  reviewedBy: sellerSocialRequests.reviewedBy,
  reviewedAt: sellerSocialRequests.reviewedAt,
  reason: sellerSocialRequests.reason,
  createdAt: sellerSocialRequests.createdAt,
  updatedAt: sellerSocialRequests.updatedAt,
} as const;

function toSellerSocialRequestRecord(row: {
  id: string;
  sellerId: string;
  productId: string;
  channel: string;
  status: string;
  reviewedBy: string | null;
  reviewedAt: Date | null;
  reason: string | null;
  createdAt: Date;
  updatedAt: Date;
}): SellerSocialRequestRecord {
  return {
    id: row.id,
    sellerId: row.sellerId,
    productId: row.productId,
    channel: row.channel as SellerSocialRequestRecord['channel'],
    status: row.status as SellerSocialRequestStatus,
    reviewedBy: row.reviewedBy,
    reviewedAt: row.reviewedAt,
    reason: row.reason,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

const OPERATIONAL_ALERT_COLUMNS = {
  id: operationalAlerts.id,
  kind: operationalAlerts.kind,
  severity: operationalAlerts.severity,
  dedupeKey: operationalAlerts.dedupeKey,
  status: operationalAlerts.status,
  metadata: operationalAlerts.metadata,
  occurrences: operationalAlerts.occurrences,
  lastOccurredAt: operationalAlerts.lastOccurredAt,
  createdAt: operationalAlerts.createdAt,
  updatedAt: operationalAlerts.updatedAt,
  resolvedAt: operationalAlerts.resolvedAt,
} as const;

function toOperationalAlertRecord(row: {
  id: string;
  kind: string;
  severity: string;
  dedupeKey: string;
  status: string;
  metadata: Record<string, unknown>;
  occurrences: number;
  lastOccurredAt: Date;
  createdAt: Date;
  updatedAt: Date;
  resolvedAt: Date | null;
}): OperationalAlertRecord {
  return {
    id: row.id,
    kind: row.kind as OperationalAlertKind,
    severity: row.severity as OperationalAlertSeverity,
    dedupeKey: row.dedupeKey,
    status: row.status as OperationalAlertStatus,
    metadata: row.metadata,
    occurrences: row.occurrences,
    lastOccurredAt: row.lastOccurredAt,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    resolvedAt: row.resolvedAt,
  };
}

const STOCK_MOVEMENT_COLUMNS = {
  id: stockMovements.id,
  variantId: stockMovements.variantId,
  orderId: stockMovements.orderId,
  movementKind: stockMovements.movementKind,
  quantityDelta: stockMovements.quantityDelta,
  resultingStock: stockMovements.resultingStock,
  source: stockMovements.source,
  reason: stockMovements.reason,
  createdAt: stockMovements.createdAt,
} as const;

function toStockMovementLedgerRow(row: {
  id: string;
  variantId: string;
  orderId: string | null;
  movementKind: string;
  quantityDelta: number;
  resultingStock: number;
  source: string;
  reason: string;
  createdAt: Date;
  productId: string;
  productTitle: string;
  sku: string;
  size: string;
  colorName: string;
}): StockMovementLedgerRow {
  return {
    id: row.id,
    variantId: row.variantId,
    orderId: row.orderId,
    movementKind: row.movementKind as StockMovementKind,
    quantityDelta: row.quantityDelta,
    resultingStock: row.resultingStock,
    source: row.source as StockMovementSource,
    reason: row.reason,
    createdAt: row.createdAt,
    productId: row.productId,
    productTitle: row.productTitle,
    sku: row.sku,
    size: row.size,
    colorName: row.colorName,
  };
}
type SellerSettlementRow = typeof sellerSettlements.$inferSelect;

function toSellerSettlementRecord(row: SellerSettlementRow): SellerSettlementRecord {
  return {
    id: row.id,
    sellerId: row.sellerId,
    periodStart: row.periodStart,
    periodEnd: row.periodEnd,
    grossAmount: row.grossAmount,
    commissionRatePercent: row.commissionRatePercent,
    commissionAmount: row.commissionAmount,
    payableAmount: row.payableAmount,
    currency: row.currency as SellerSettlementCurrency,
    status: row.status,
    reviewedBy: row.reviewedBy,
    reviewedAt: row.reviewedAt,
    rejectionReason: row.rejectionReason,
    paidAt: row.paidAt,
    paidBy: row.paidBy,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

type SellerPayoutRequestRow = typeof sellerPayoutRequests.$inferSelect;

function toSellerPayoutRequestRecord(row: SellerPayoutRequestRow): SellerPayoutRequestRecord {
  return {
    id: row.id,
    settlementId: row.settlementId,
    sellerId: row.sellerId,
    iban: row.iban,
    note: row.note,
    status: row.status,
    reviewedBy: row.reviewedBy,
    reviewedAt: row.reviewedAt,
    rejectionReason: row.rejectionReason,
    completedBy: row.completedBy,
    completedAt: row.completedAt,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

const SELLER_PAYOUT_REQUEST_COLUMNS = {
  id: sellerPayoutRequests.id,
  settlementId: sellerPayoutRequests.settlementId,
  sellerId: sellerPayoutRequests.sellerId,
  iban: sellerPayoutRequests.iban,
  note: sellerPayoutRequests.note,
  status: sellerPayoutRequests.status,
  reviewedBy: sellerPayoutRequests.reviewedBy,
  reviewedAt: sellerPayoutRequests.reviewedAt,
  rejectionReason: sellerPayoutRequests.rejectionReason,
  completedBy: sellerPayoutRequests.completedBy,
  completedAt: sellerPayoutRequests.completedAt,
  createdAt: sellerPayoutRequests.createdAt,
  updatedAt: sellerPayoutRequests.updatedAt,
} as const;

/** Postgres implementation — the only file that speaks SQL/schema. */
export function createPostgresRepository(db: CommerceDb): CommerceRepository {
  /* Three narrow reads composed in JS, rather than one wide aggregate: the
   * catalog is small (a boutique's published range), and this keeps the SQL
   * readable and the mapping shared with the in-memory double. */
  /**
   * D-205 Phase 2 — a product is VISIBLE on the public storefront only while
   * it is PUBLISHED and its seller (if any) is not SUSPENDED. Store-owned
   * products (`seller_id IS NULL`) are unaffected: the subquery's `sellers.id =
   * products.seller_id` never matches a NULL seller id.
   */
  function visibleOnStorefront() {
    return and(
      eq(products.status, 'PUBLISHED'),
      notExists(
        db
          .select({ id: sellers.id })
          .from(sellers)
          .where(and(eq(sellers.id, products.sellerId), eq(sellers.status, 'SUSPENDED'))),
      ),
    );
  }

  async function storefrontHeads(ids?: string[]): Promise<StorefrontHeadRow[]> {
    return db
      .select({
        id: products.id,
        slug: products.slug,
        title: products.title,
        categoryName: categories.name,
        basePrice: products.basePrice,
        discountPrice: products.discountPrice,
        createdAt: products.createdAt,
      })
      .from(products)
      .innerJoin(categories, eq(products.categoryId, categories.id))
      .where(
        ids
          ? and(visibleOnStorefront(), inArray(products.id, ids))
          : visibleOnStorefront(),
      )
      .orderBy(desc(products.createdAt));
  }

  async function storefrontImages(productIds: string[]): Promise<StorefrontImageRow[]> {
    if (productIds.length === 0) {
      return [];
    }
    return db
      .select({
        productId: productImages.productId,
        publicUrl: productImages.publicUrl,
        thumbnailUrl: productImages.thumbnailUrl,
        displayOrder: productImages.displayOrder,
        isPrimary: productImages.isPrimary,
        variantId: productImages.variantId,
      })
      .from(productImages)
      .where(inArray(productImages.productId, productIds))
      .orderBy(asc(productImages.displayOrder));
  }

  async function storefrontVariants(productIds: string[]): Promise<StorefrontVariantRow[]> {
    if (productIds.length === 0) {
      return [];
    }
    return db
      .select({
        variantId: productVariants.id,
        productId: productVariants.productId,
        size: productVariants.size,
        colorName: productVariants.colorName,
        colorHex: productVariants.colorHex,
        stockQuantity: productVariants.stockQuantity,
        priceOverride: productVariants.priceOverride,
        isActive: productVariants.isActive,
      })
      .from(productVariants)
      .where(inArray(productVariants.productId, productIds))
      .orderBy(asc(productVariants.colorName), asc(productVariants.size));
  }

  async function storefrontCards(ids?: string[]): Promise<StorefrontProductCard[]> {
    const heads = await storefrontHeads(ids);
    const productIds = heads.map((head) => head.id);
    const [images, variants] = await Promise.all([
      storefrontImages(productIds),
      storefrontVariants(productIds),
    ]);
    return heads.map((head) =>
      toStorefrontCard(
        head,
        images.filter((image) => image.productId === head.id),
        variants.filter((variant) => variant.productId === head.id),
      ),
    );
  }

  /*
   * D-205 Phase 0 — the product page read, shared by the admin list and the
   * seller's own list so the two cannot drift on JOINs, counts, ordering or
   * the window.
   *
   * Counts arrive as `count(distinct …)` over LEFT JOINs, not as correlated
   * subqueries written in raw `sql`: measured against live PostgreSQL (Phase 2
   * hardening), a raw `sql` chunk renders its column references UNQUALIFIED,
   * so `(select count(*) from product_variants where product_id = id)` bound
   * BOTH names to `product_variants` — `product_variants.product_id =
   * product_variants.id` — and every product reported 0 variants and 0 images
   * while the rows sat in the table. `distinct` is what keeps the two
   * one-to-many joins from multiplying each other's rows.
   */
  async function listProductsQuery(
    window: ListWindow,
    filter: ProductListFilter,
  ): Promise<ProductListItem[]> {
    const conditions = productFilterConditions(filter);
    const base = db
      .select({
        id: products.id,
        title: products.title,
        slug: products.slug,
        status: products.status,
        basePrice: products.basePrice,
        discountPrice: products.discountPrice,
        variantCount: sql<number>`count(distinct ${productVariants.id})`,
        imageCount: sql<number>`count(distinct ${productImages.id})`,
      })
      .from(products)
      .leftJoin(productVariants, eq(productVariants.productId, products.id))
      .leftJoin(productImages, eq(productImages.productId, products.id));
    const query = (conditions.length === 0 ? base : base.where(and(...conditions)))
      .groupBy(products.id)
      .orderBy(desc(products.createdAt));
    // D-198 C6 — a page, not a dump. `undefined` keeps the old full read.
    const rows =
      window.limit === undefined
        ? await query
        : await query.limit(window.limit).offset(window.offset ?? 0);
    return rows.map((row) => ({
      ...row,
      variantCount: Number(row.variantCount),
      imageCount: Number(row.imageCount),
    }));
  }

  return {
    async listCategories() {
      return db
        .select({ id: categories.id, name: categories.name, slug: categories.slug })
        .from(categories)
        .orderBy(categories.name);
    },

    async listCategoryAdminRows() {
      return db
        .select({
          id: categories.id,
          name: categories.name,
          slug: categories.slug,
          parentId: categories.parentId,
          description: categories.description,
          createdAt: categories.createdAt,
          // Grouped by the primary key, so PostgreSQL accepts the other columns
          // by functional dependency; the cast keeps `count(*)` a number, not a
          // string the UI would have to coerce.
          productCount: sql<number>`count(${products.id})::int`,
        })
        .from(categories)
        .leftJoin(products, eq(products.categoryId, categories.id))
        .groupBy(categories.id)
        .orderBy(asc(categories.name));
    },

    async findCategoryBySlug(slug) {
      const [row] = await db
        .select({ id: categories.id })
        .from(categories)
        .where(eq(categories.slug, slug))
        .limit(1);
      return row ?? null;
    },

    async createCategory(input) {
      try {
        const [row] = await db
          .insert(categories)
          .values(input)
          .returning({
            id: categories.id,
            name: categories.name,
            slug: categories.slug,
            description: categories.description,
            createdAt: categories.createdAt,
          });
        if (!row) {
          throw new Error('category insert returned no row');
        }
        return row;
      } catch (error) {
        if (isUniqueViolation(error)) {
          return null;
        }
        throw error;
      }
    },

    async createProductGraph(graph) {
      return db.transaction(async (tx) => {
        const [product] = await tx
          .insert(products)
          .values(graph.product)
          .returning({ id: products.id });
        if (!product) {
          throw new Error('product insert returned no row');
        }

        const variantIds: string[] = [];
        for (const variant of graph.variants) {
          const [row] = await tx
            .insert(productVariants)
            .values({ ...variant, productId: product.id })
            .returning({ id: productVariants.id });
          if (!row) {
            throw new Error('variant insert returned no row');
          }
          variantIds.push(row.id);
        }

        for (const image of graph.images) {
          const variantId =
            image.variantIndex === null ? null : (variantIds[image.variantIndex] ?? null);
          await tx.insert(productImages).values({
            productId: product.id,
            variantId,
            storagePath: image.storagePath,
            publicUrl: image.publicUrl,
            thumbnailPath: image.thumbnailPath ?? null,
            thumbnailUrl: image.thumbnailUrl ?? null,
            displayOrder: image.displayOrder,
            isPrimary: image.isPrimary,
          });
        }

        return { productId: product.id, variantIds };
      });
    },

    async getProductImageEditor(productId) {
      const [product] = await db
        .select({
          productId: products.id,
          title: products.title,
          slug: products.slug,
          status: products.status,
        })
        .from(products)
        .where(eq(products.id, productId))
        .limit(1);
      if (!product) {
        return null;
      }
      const rows = await db
        .select({
          id: productImages.id,
          storagePath: productImages.storagePath,
          publicUrl: productImages.publicUrl,
          thumbnailUrl: productImages.thumbnailUrl,
          displayOrder: productImages.displayOrder,
          isPrimary: productImages.isPrimary,
        })
        .from(productImages)
        .where(eq(productImages.productId, productId))
        .orderBy(asc(productImages.displayOrder), asc(productImages.id));
      return { ...product, images: rows };
    },

    async findProductIdBySlug(slug) {
      const [row] = await db
        .select({ id: products.id })
        .from(products)
        .where(eq(products.slug, slug))
        .limit(1);
      return row?.id ?? null;
    },

    async getProductForEdit(productId) {
      const [row] = await db
        .select({
          id: products.id,
          categoryId: products.categoryId,
          title: products.title,
          slug: products.slug,
          basePrice: products.basePrice,
          discountPrice: products.discountPrice,
          descriptionRaw: products.descriptionRaw,
          descriptionHtml: products.descriptionHtml,
          metaDescription: products.metaDescription,
          fabricType: products.fabricType,
          season: products.season,
          careInstructions: products.careInstructions,
          status: products.status,
          spinFrames: products.spinFrames,
        })
        .from(products)
        .where(eq(products.id, productId))
        .limit(1);
      if (!row) {
        return null;
      }
      return {
        ...row,
        spinFrames: Array.isArray(row.spinFrames)
          ? row.spinFrames.filter((frame): frame is string => typeof frame === 'string')
          : null,
      };
    },

    async updateProductCopy(productId, input) {
      const rows = await db
        .update(products)
        .set({ ...input, updatedAt: new Date() })
        .where(eq(products.id, productId))
        .returning({ id: products.id });
      return rows.length > 0;
    },

    async queueSocialPosts(productId, posts) {
      if (posts.length === 0) {
        return [];
      }
      const now = new Date();
      const rows = await db
        .insert(socialPostOutbox)
        .values(
          posts.map((post) => ({
            productId,
            channel: post.channel,
            status: 'QUEUED' as const,
            content: post.content,
            payload: post.payload,
            updatedAt: now,
          })),
        )
        .onConflictDoUpdate({
          target: [socialPostOutbox.productId, socialPostOutbox.channel],
          set: {
            content: sql`excluded.content`,
            payload: sql`excluded.payload`,
            status: 'QUEUED',
            updatedAt: now,
            // A fresh queue entry invalidates an earlier mock delivery.
            sentAt: null,
          },
        })
        .returning(SOCIAL_POST_COLUMNS);
      return rows.map(toSocialPostRecord);
    },

    async markSocialPostSentMock(id, now = new Date()) {
      const rows = await db
        .update(socialPostOutbox)
        .set({ status: 'SENT_MOCK', sentAt: now, updatedAt: now })
        .where(eq(socialPostOutbox.id, id))
        .returning({ id: socialPostOutbox.id });
      return rows.length === 1;
    },

    async listSocialPosts(productId) {
      const rows = await db
        .select(SOCIAL_POST_COLUMNS)
        .from(socialPostOutbox)
        .where(eq(socialPostOutbox.productId, productId))
        .orderBy(asc(socialPostOutbox.createdAt), asc(socialPostOutbox.channel));
      return rows.map(toSocialPostRecord);
    },

    async createSocialPublishJob(input) {
      const now = new Date();
      const [row] = await db
        .insert(socialPublishJobs)
        .values(socialPublishJobValues(input, now))
        .returning(SOCIAL_PUBLISH_JOB_COLUMNS);
      if (row === undefined) {
        throw new Error('social publish job insert returned no row');
      }
      return toSocialPublishJobRecord(row);
    },

    async listPendingSocialPublishJobs(productId) {
      const rows = await db
        .select(SOCIAL_PUBLISH_JOB_COLUMNS)
        .from(socialPublishJobs)
        .where(
          and(
            eq(socialPublishJobs.productId, productId),
            eq(socialPublishJobs.status, 'PENDING'),
          ),
        )
        .orderBy(asc(socialPublishJobs.scheduledAt), asc(socialPublishJobs.createdAt));
      return rows.map(toSocialPublishJobRecord);
    },

    async getSocialPublishJob(id) {
      const [row] = await db
        .select(SOCIAL_PUBLISH_JOB_COLUMNS)
        .from(socialPublishJobs)
        .where(eq(socialPublishJobs.id, id))
        .limit(1);
      return row === undefined ? null : toSocialPublishJobRecord(row);
    },

    async listSocialPublishJobs(productId, limit) {
      const rows = await db
        .select(SOCIAL_PUBLISH_JOB_COLUMNS)
        .from(socialPublishJobs)
        .where(eq(socialPublishJobs.productId, productId))
        .orderBy(desc(socialPublishJobs.createdAt), desc(socialPublishJobs.scheduledAt))
        .limit(limit);
      return rows.map(toSocialPublishJobRecord);
    },

    async listSocialPublishJobsForProducts(productIds, limit) {
      const ids = [...new Set(productIds)];
      if (ids.length === 0 || limit <= 0) {
        return [];
      }
      const rows = await db
        .select(SOCIAL_PUBLISH_JOB_COLUMNS)
        .from(socialPublishJobs)
        .where(inArray(socialPublishJobs.productId, ids))
        .orderBy(desc(socialPublishJobs.createdAt), desc(socialPublishJobs.scheduledAt))
        .limit(limit);
      return rows.map(toSocialPublishJobRecord);
    },

    async listSocialJobLog({ limit, offset, status, channel }) {
      const conditions = [
        status === undefined ? undefined : eq(socialPublishJobs.status, status),
        channel === undefined ? undefined : eq(socialPublishJobs.channel, channel),
      ].filter((entry): entry is NonNullable<typeof entry> => entry !== undefined);
      const rows = await db
        .select({
          ...SOCIAL_PUBLISH_JOB_COLUMNS,
          productTitle: products.title,
        })
        .from(socialPublishJobs)
        .innerJoin(products, eq(products.id, socialPublishJobs.productId))
        .where(conditions.length === 0 ? undefined : and(...conditions))
        .orderBy(desc(socialPublishJobs.createdAt), desc(socialPublishJobs.scheduledAt))
        .limit(limit)
        .offset(offset);
      return rows.map((row) => ({ ...toSocialPublishJobRecord(row), productTitle: row.productTitle }));
    },

    async countSocialJobLog({ status, channel }) {
      const conditions = [
        status === undefined ? undefined : eq(socialPublishJobs.status, status),
        channel === undefined ? undefined : eq(socialPublishJobs.channel, channel),
      ].filter((entry): entry is NonNullable<typeof entry> => entry !== undefined);
      const [row] = await db
        .select({ count: sql<number>`count(*)` })
        .from(socialPublishJobs)
        .where(conditions.length === 0 ? undefined : and(...conditions));
      return Number(row?.count ?? 0);
    },

    async cancelSocialPublishJob(id) {
      const rows = await db
        .update(socialPublishJobs)
        .set({ status: 'CANCELLED', updatedAt: new Date() })
        .where(
          and(eq(socialPublishJobs.id, id), eq(socialPublishJobs.status, 'PENDING')),
        )
        .returning({ id: socialPublishJobs.id });
      return rows.length === 1;
    },

    async productHasStock(productId) {
      const rows = await db
        .select({ id: productVariants.id })
        .from(productVariants)
        .where(
          and(
            eq(productVariants.productId, productId),
            eq(productVariants.isActive, true),
            gt(productVariants.stockQuantity, 0),
          ),
        )
        .limit(1);
      return rows.length > 0;
    },

    async claimDueSocialPublishJobs(limit, now) {
      return db.transaction(async (tx) => {
        // The lock lives on the SELECT, so the rows are held while this
        // transaction moves them to RUNNING. `skipLocked` is the optimistic
        // lock: a concurrent worker skips these rows instead of waiting.
        const due = await tx
          .select({ id: socialPublishJobs.id })
          .from(socialPublishJobs)
          .where(
            and(
              eq(socialPublishJobs.status, 'PENDING'),
              lte(socialPublishJobs.scheduledAt, now),
            ),
          )
          .orderBy(asc(socialPublishJobs.scheduledAt), asc(socialPublishJobs.createdAt))
          .limit(limit)
          .for('update', { skipLocked: true });
        if (due.length === 0) {
          return [];
        }
        const rows = await tx
          .update(socialPublishJobs)
          .set({ status: 'RUNNING', updatedAt: now })
          .where(
            inArray(
              socialPublishJobs.id,
              due.map((row) => row.id),
            ),
          )
          .returning(SOCIAL_PUBLISH_JOB_COLUMNS);
        return rows.map(toSocialPublishJobRecord);
      });
    },

    async reclaimStaleSocialPublishJobs(leaseMs, now) {
      const cutoff = new Date(now.getTime() - leaseMs);
      const rows = await db
        .update(socialPublishJobs)
        .set({
          status: 'FAILED',
          lastError: 'lease expired; no receipt',
          updatedAt: now,
        })
        .where(
          and(
            eq(socialPublishJobs.status, 'RUNNING'),
            lt(socialPublishJobs.updatedAt, cutoff),
          ),
        )
        .returning(SOCIAL_PUBLISH_JOB_COLUMNS);
      return rows.map(toSocialPublishJobRecord);
    },

    async finishSocialPublishJob(jobId, finish) {
      const now = new Date();
      return db.transaction(async (tx) => {
        const rows = await tx
          .update(socialPublishJobs)
          .set({
            status: finish.status,
            lastError: finish.error ?? null,
            // Only a completion may carry a delivery: a refused attempt never
            // reached an adapter, so it must not record one.
            ...(finish.status === 'COMPLETED' && finish.deliveryMode != null
              ? { deliveryMode: finish.deliveryMode }
              : {}),
            updatedAt: now,
          })
          .where(
            and(
              eq(socialPublishJobs.id, jobId),
              eq(socialPublishJobs.status, 'RUNNING'),
            ),
          )
          .returning({ id: socialPublishJobs.id });
        if (rows.length === 0) {
          return false;
        }
        if (finish.status === 'COMPLETED' && finish.next != null) {
          await tx.insert(socialPublishJobs).values(socialPublishJobValues(finish.next, now));
        }
        return true;
      });
    },

    async retrySocialPublishJob(jobId, retry) {
      const rows = await db
        .update(socialPublishJobs)
        .set({
          status: 'PENDING',
          attempts: retry.attempts,
          scheduledAt: retry.scheduledAt,
          lastError: retry.error,
          lastErrorStack: retry.stack,
          updatedAt: new Date(),
        })
        .where(
          and(eq(socialPublishJobs.id, jobId), eq(socialPublishJobs.status, 'RUNNING')),
        )
        .returning({ id: socialPublishJobs.id });
      return rows.length === 1;
    },

    async requeueSocialPublishJob(jobId, now) {
      const rows = await db
        .update(socialPublishJobs)
        .set({
          status: 'PENDING',
          attempts: 0,
          scheduledAt: now,
          lastError: null,
          lastErrorStack: null,
          updatedAt: now,
        })
        .where(
          and(
            eq(socialPublishJobs.id, jobId),
            inArray(socialPublishJobs.status, ['FAILED', 'DEAD_LETTER']),
          ),
        )
        .returning({ id: socialPublishJobs.id });
      return rows.length === 1;
    },

    async dismissSocialPublishJob(jobId) {
      const rows = await db
        .update(socialPublishJobs)
        .set({ status: 'CANCELLED', updatedAt: new Date() })
        .where(
          and(
            eq(socialPublishJobs.id, jobId),
            inArray(socialPublishJobs.status, ['FAILED', 'DEAD_LETTER']),
          ),
        )
        .returning({ id: socialPublishJobs.id });
      return rows.length === 1;
    },

    async createSocialDraft(input) {
      const now = new Date();
      const [row] = await db
        .insert(socialDrafts)
        .values({
          id: input.id,
          productId: input.productId,
          channel: input.channel,
          caption: input.caption,
          telegramText: input.telegramText,
          hashtags: input.hashtags,
          metaDescription: input.metaDescription,
          seoKeywords: input.seoKeywords,
          imageIds: input.imageIds,
          aspectRatio: input.aspectRatio,
          revision: 1,
          createdBy: input.createdBy,
          createdAt: now,
          updatedAt: now,
        })
        .returning(SOCIAL_DRAFT_COLUMNS);
      if (row === undefined) {
        throw new Error('social draft insert returned no row');
      }
      return toSocialDraftRecord(row);
    },

    async listSocialDrafts() {
      const rows = await db
        .select({
          ...SOCIAL_DRAFT_COLUMNS,
          productTitle: products.title,
          productSlug: products.slug,
          productStatus: products.status,
        })
        .from(socialDrafts)
        .innerJoin(products, eq(products.id, socialDrafts.productId))
        .orderBy(desc(socialDrafts.updatedAt));
      return rows.map((row) => ({
        draft: toSocialDraftRecord(row),
        productTitle: row.productTitle,
        productSlug: row.productSlug,
        productStatus: row.productStatus,
      }));
    },

    async getSocialDraft(id) {
      const [row] = await db
        .select(SOCIAL_DRAFT_COLUMNS)
        .from(socialDrafts)
        .where(eq(socialDrafts.id, id))
        .limit(1);
      return row === undefined ? null : toSocialDraftRecord(row);
    },

    async getSocialDraftByProductChannel(productId, channel) {
      const [row] = await db
        .select(SOCIAL_DRAFT_COLUMNS)
        .from(socialDrafts)
        .where(and(eq(socialDrafts.productId, productId), eq(socialDrafts.channel, channel)))
        .limit(1);
      return row === undefined ? null : toSocialDraftRecord(row);
    },

    async updateSocialDraftContent(id, expectedRevision, content) {
      // ONE statement, so the revision bump and the cleared staging/approval
      // cannot land separately: the SQL check requires both pairs to move
      // together, and the conditional `revision` makes a racing edit lose.
      const [row] = await db
        .update(socialDrafts)
        .set({
          caption: content.caption,
          telegramText: content.telegramText,
          hashtags: content.hashtags,
          metaDescription: content.metaDescription,
          seoKeywords: content.seoKeywords,
          imageIds: content.imageIds,
          aspectRatio: content.aspectRatio,
          revision: sql`${socialDrafts.revision} + 1`,
          stagedBundleId: null,
          stagedSlot: null,
          stagedRevision: null,
          approvedRevision: null,
          approvedAt: null,
          approvedBy: null,
          updatedAt: new Date(),
        })
        .where(and(eq(socialDrafts.id, id), eq(socialDrafts.revision, expectedRevision)))
        .returning(SOCIAL_DRAFT_COLUMNS);
      return row === undefined ? null : toSocialDraftRecord(row);
    },

    async recordSocialDraftStaged(id, input) {
      const [row] = await db
        .update(socialDrafts)
        .set({
          stagedBundleId: input.bundleId,
          stagedSlot: input.slot,
          stagedRevision: input.revision,
          updatedAt: new Date(),
        })
        .where(and(eq(socialDrafts.id, id), eq(socialDrafts.revision, input.revision)))
        .returning(SOCIAL_DRAFT_COLUMNS);
      return row === undefined ? null : toSocialDraftRecord(row);
    },

    async recordSocialDraftApproved(id, input) {
      const [row] = await db
        .update(socialDrafts)
        .set({
          approvedRevision: input.revision,
          approvedAt: input.at,
          approvedBy: input.by,
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(socialDrafts.id, id),
            eq(socialDrafts.revision, input.revision),
            eq(socialDrafts.stagedRevision, input.revision),
          ),
        )
        .returning(SOCIAL_DRAFT_COLUMNS);
      return row === undefined ? null : toSocialDraftRecord(row);
    },

    async deleteSocialDraft(id) {
      const rows = await db
        .delete(socialDrafts)
        .where(eq(socialDrafts.id, id))
        .returning({ id: socialDrafts.id });
      return rows.length === 1;
    },

    /* ---------------------------------------------- Batch-5b — AI drafts */

    async createAiDraft(input) {
      const [row] = await db
        .insert(aiDrafts)
        .values({
          id: input.id,
          productId: input.productId,
          text: input.text,
          mode: input.mode,
          facts: input.facts,
          model: input.model,
          status: 'DRAFT',
          createdBy: input.createdBy,
          createdAt: input.createdAt,
          updatedAt: input.updatedAt,
        })
        .returning(AI_DRAFT_COLUMNS);
      if (row === undefined) {
        throw new Error('ai draft insert returned no row');
      }
      return toAiDraftRecord(row);
    },

    async listAiDraftsByProduct(productId) {
      const rows = await db
        .select(AI_DRAFT_COLUMNS)
        .from(aiDrafts)
        .where(eq(aiDrafts.productId, productId))
        .orderBy(desc(aiDrafts.createdAt), desc(aiDrafts.id));
      return rows.map(toAiDraftRecord);
    },

    async getAiDraftById(id) {
      const [row] = await db
        .select(AI_DRAFT_COLUMNS)
        .from(aiDrafts)
        .where(eq(aiDrafts.id, id))
        .limit(1);
      return row === undefined ? null : toAiDraftRecord(row);
    },

    async approveAiDraft(id, actor, now = new Date()) {
      // Transactional outbox: approval and its single outbox row commit together.
      // The ai_drafts row is locked FOR UPDATE so concurrent double-approve/retry
      // serializes: only the DRAFT -> APPROVED transition enqueues; a retry sees
      // APPROVED and returns `already: true` with no second write.
      return db.transaction(async (tx) => {
        const [current] = await tx
          .select(AI_DRAFT_COLUMNS)
          .from(aiDrafts)
          .where(eq(aiDrafts.id, id))
          .for('update');
        if (current === undefined) {
          return { ok: false as const, reason: 'NOT_FOUND' as const };
        }
        if (current.status === 'APPROVED') {
          return {
            ok: true as const,
            applied: false,
            already: true,
            draft: toAiDraftRecord(current),
          };
        }
        if (current.status !== 'DRAFT') {
          return { ok: false as const, reason: 'NOT_DRAFT' as const };
        }
        const [updated] = await tx
          .update(aiDrafts)
          .set({ status: 'APPROVED', approvedBy: actor, approvedAt: now, updatedAt: now })
          .where(and(eq(aiDrafts.id, id), eq(aiDrafts.status, 'DRAFT')))
          .returning(AI_DRAFT_COLUMNS);
        if (updated === undefined) {
          return { ok: false as const, reason: 'NOT_DRAFT' as const };
        }
        const record = toAiDraftRecord(updated);
        const payload = buildAiDraftOutboxPayload(record);
        await tx
          .insert(socialPostOutbox)
          .values({
            productId: record.productId,
            channel: AI_DRAFT_OUTBOX_CHANNEL,
            status: 'QUEUED',
            content: record.text,
            payload,
            createdAt: now,
            updatedAt: now,
            sentAt: null,
          })
          .onConflictDoUpdate({
            target: [socialPostOutbox.productId, socialPostOutbox.channel],
            set: {
              status: 'QUEUED',
              content: record.text,
              payload,
              updatedAt: now,
              sentAt: null,
            },
          });
        return { ok: true as const, applied: true, already: false, draft: record };
      });
    },

    async rejectAiDraft(id, actor, reason, now = new Date()) {
      const rows = await db
        .update(aiDrafts)
        .set({
          status: 'REJECTED',
          rejectedBy: actor,
          rejectedAt: now,
          rejectionReason: reason,
          updatedAt: now,
        })
        .where(and(eq(aiDrafts.id, id), eq(aiDrafts.status, 'DRAFT')))
        .returning(AI_DRAFT_COLUMNS);
      if (rows[0] !== undefined) {
        return { ok: true, applied: true, already: false, draft: toAiDraftRecord(rows[0]) };
      }
      const [current] = await db
        .select(AI_DRAFT_COLUMNS)
        .from(aiDrafts)
        .where(eq(aiDrafts.id, id))
        .limit(1);
      if (current === undefined) {
        return { ok: false, reason: 'NOT_FOUND' };
      }
      if (current.status === 'REJECTED') {
        return { ok: true, applied: false, already: true, draft: toAiDraftRecord(current) };
      }
      return { ok: false, reason: 'NOT_DRAFT' };
    },

    /* ---------------------------------------- D-205 Phase 4 — seller requests */

    async createSellerSocialRequest(input) {
      try {
        const [row] = await db
          .insert(sellerSocialRequests)
          .values({
            id: input.id,
            sellerId: input.sellerId,
            productId: input.productId,
            channel: input.channel,
            createdAt: input.createdAt,
            updatedAt: input.createdAt,
          })
          .returning(SELLER_SOCIAL_REQUEST_COLUMNS);
        return row === undefined ? null : toSellerSocialRequestRecord(row);
      } catch (error) {
        const { code, constraint } = driverViolation(error);
        if (code === '23505' && constraint === 'seller_social_requests_one_pending') {
          // The partial unique index: a PENDING request already holds the
          // seller + product + channel slot; nothing was written.
          return null;
        }
        throw error;
      }
    },

    async listSellerSocialRequests(sellerId, limit = 100) {
      const rows = await db
        .select({
          ...SELLER_SOCIAL_REQUEST_COLUMNS,
          productTitle: products.title,
          productSlug: products.slug,
          productStatus: products.status,
        })
        .from(sellerSocialRequests)
        .innerJoin(products, eq(sellerSocialRequests.productId, products.id))
        .where(eq(sellerSocialRequests.sellerId, sellerId))
        .orderBy(desc(sellerSocialRequests.createdAt))
        .limit(limit);
      return rows.map((row) => ({
        request: toSellerSocialRequestRecord(row),
        productTitle: row.productTitle,
        productSlug: row.productSlug,
        productStatus: row.productStatus,
      }));
    },

    async getSellerSocialRequest(id) {
      const [row] = await db
        .select(SELLER_SOCIAL_REQUEST_COLUMNS)
        .from(sellerSocialRequests)
        .where(eq(sellerSocialRequests.id, id))
        .limit(1);
      return row === undefined ? null : toSellerSocialRequestRecord(row);
    },

    async listPendingSellerSocialRequests() {
      const rows = await db
        .select({
          ...SELLER_SOCIAL_REQUEST_COLUMNS,
          productTitle: products.title,
          productSlug: products.slug,
          productStatus: products.status,
          sellerShopName: sellers.shopName,
          sellerPhone: sellers.phone,
        })
        .from(sellerSocialRequests)
        .innerJoin(products, eq(sellerSocialRequests.productId, products.id))
        .innerJoin(sellers, eq(sellerSocialRequests.sellerId, sellers.id))
        .where(eq(sellerSocialRequests.status, 'PENDING'))
        .orderBy(asc(sellerSocialRequests.createdAt));
      return rows.map((row) => ({
        request: toSellerSocialRequestRecord(row),
        product: {
          id: row.productId,
          title: row.productTitle,
          slug: row.productSlug,
          status: row.productStatus,
        },
        seller: {
          sellerId: row.sellerId,
          shopName: row.sellerShopName,
          phone: row.sellerPhone,
        },
      }));
    },

    async approveSellerSocialRequest(id, reviewedBy, now = new Date()) {
      // Conditional on PENDING: the FIRST decision wins and a retry can never
      // overwrite it. No draft, job or schedule row is written here.
      const rows = await db
        .update(sellerSocialRequests)
        .set({ status: 'APPROVED', reviewedBy, reviewedAt: now, updatedAt: now })
        .where(and(eq(sellerSocialRequests.id, id), eq(sellerSocialRequests.status, 'PENDING')))
        .returning({ id: sellerSocialRequests.id });
      if (rows.length === 1) {
        return { ok: true as const, applied: true, already: false, requestId: id };
      }
      const [current] = await db
        .select({ status: sellerSocialRequests.status })
        .from(sellerSocialRequests)
        .where(eq(sellerSocialRequests.id, id))
        .limit(1);
      if (current === undefined) {
        return { ok: false as const, reason: 'NOT_FOUND' as const };
      }
      if (current.status === 'APPROVED') {
        return { ok: true as const, applied: false, already: true, requestId: id };
      }
      return { ok: false as const, reason: 'NOT_PENDING' as const };
    },

    async rejectSellerSocialRequest(id, reviewedBy, reason, now = new Date()) {
      // Conditional on PENDING: the first rejection's reason stands (a retry
      // never overwrites `reason`); an APPROVED request answers NOT_PENDING.
      const rows = await db
        .update(sellerSocialRequests)
        .set({ status: 'REJECTED', reviewedBy, reviewedAt: now, reason, updatedAt: now })
        .where(and(eq(sellerSocialRequests.id, id), eq(sellerSocialRequests.status, 'PENDING')))
        .returning({ id: sellerSocialRequests.id });
      if (rows.length === 1) {
        return { ok: true as const, applied: true, already: false, requestId: id };
      }
      const [current] = await db
        .select({ status: sellerSocialRequests.status })
        .from(sellerSocialRequests)
        .where(eq(sellerSocialRequests.id, id))
        .limit(1);
      if (current === undefined) {
        return { ok: false as const, reason: 'NOT_FOUND' as const };
      }
      if (current.status === 'REJECTED') {
        return { ok: true as const, applied: false, already: true, requestId: id };
      }
      return { ok: false as const, reason: 'NOT_PENDING' as const };
    },

    async updateProductDetails(productId, input) {
      try {
        const rows = await db
          .update(products)
          .set({ ...input, updatedAt: new Date() })
          .where(eq(products.id, productId))
          .returning({ id: products.id });
        return rows.length === 0
          ? { ok: false as const, reason: 'NOT_FOUND' as const }
          : { ok: true as const };
      } catch (error) {
        const { code, constraint } = driverViolation(error);
        if (code === '23505' && constraint === 'products_slug_unique') {
          return { ok: false as const, reason: 'DUPLICATE_SLUG' as const };
        }
        if (code === '23503' && constraint === 'products_category_id_categories_id_fk') {
          return { ok: false as const, reason: 'CATEGORY_NOT_FOUND' as const };
        }
        throw error;
      }
    },

    async updateProductSpinFrames(productId, spinFrames) {
      const rows = await db
        .update(products)
        .set({ spinFrames: [...spinFrames], updatedAt: new Date() })
        .where(eq(products.id, productId))
        .returning({ id: products.id });
      return rows.length === 1;
    },

    async updateProductDetailsWithImages(productId, input, images) {
      try {
        return await db.transaction(async (tx) => {
          // Lock the product before checking gallery ownership, then keep that
          // lock through the product write and gallery replacement.
          const [product] = await tx
            .select({ id: products.id })
            .from(products)
            .where(eq(products.id, productId))
            .for('update');
          if (!product) {
            return { ok: false as const, reason: 'NOT_FOUND' as const };
          }

          if (images.keep.length > 0) {
            const ownedRows = await tx
              .select({ id: productImages.id })
              .from(productImages)
              .where(eq(productImages.productId, productId))
              .for('update');
            const ownedIds = new Set(ownedRows.map((row) => row.id));
            if (images.keep.some((entry) => !ownedIds.has(entry.id))) {
              return { ok: false as const, reason: 'FOREIGN_IMAGE' as const };
            }
          }

          const rows = await tx
            .update(products)
            .set({ ...input, updatedAt: new Date() })
            .where(eq(products.id, productId))
            .returning({ id: products.id });
          if (rows.length === 0) {
            return { ok: false as const, reason: 'NOT_FOUND' as const };
          }

          const ownedRows = await tx
            .select({ id: productImages.id })
            .from(productImages)
            .where(eq(productImages.productId, productId))
            .for('update');
          const keepIds = new Set(images.keep.map((entry) => entry.id));
          const removeIds = ownedRows
            .map((row) => row.id)
            .filter((id) => !keepIds.has(id));
          if (removeIds.length > 0) {
            await tx
              .delete(productImages)
              .where(
                and(
                  eq(productImages.productId, productId),
                  inArray(productImages.id, removeIds),
                ),
              );
          }

          for (const entry of images.keep) {
            await tx
              .update(productImages)
              .set({ displayOrder: entry.displayOrder, isPrimary: entry.isPrimary })
              .where(
                and(eq(productImages.id, entry.id), eq(productImages.productId, productId)),
              );
          }

          if (images.add.length > 0) {
            await tx.insert(productImages).values(
              images.add.map((entry) => ({
                productId,
                variantId: null,
                storagePath: entry.storagePath,
                publicUrl: entry.publicUrl,
                thumbnailPath: entry.thumbnailPath ?? null,
                thumbnailUrl: entry.thumbnailUrl ?? null,
                displayOrder: entry.displayOrder,
                isPrimary: entry.isPrimary,
              })),
            );
          }

          return { ok: true as const };
        });
      } catch (error) {
        const { code, constraint } = driverViolation(error);
        if (code === '23505' && constraint === 'products_slug_unique') {
          return { ok: false as const, reason: 'DUPLICATE_SLUG' as const };
        }
        if (code === '23503' && constraint === 'products_category_id_categories_id_fk') {
          return { ok: false as const, reason: 'CATEGORY_NOT_FOUND' as const };
        }
        throw error;
      }
    },

    async replaceProductImages(productId, input) {
      return db.transaction(async (tx) => {
        // Lock the product first: a gallery edit on a product being archived or
        // deleted in another request must serialize against it, not race it.
        const [product] = await tx
          .select({ id: products.id })
          .from(products)
          .where(eq(products.id, productId))
          .for('update');
        if (!product) {
          return { ok: false as const, reason: 'PRODUCT_NOT_FOUND' as const };
        }

        const ownedRows = await tx
          .select({ id: productImages.id })
          .from(productImages)
          .where(eq(productImages.productId, productId))
          .for('update');
        const ownedIds = new Set(ownedRows.map((row) => row.id));
        if (input.keep.some((entry) => !ownedIds.has(entry.id))) {
          // Nothing has been written yet, so this transaction commits unchanged.
          return { ok: false as const, reason: 'FOREIGN_IMAGE' as const };
        }

        const keepIds = new Set(input.keep.map((entry) => entry.id));
        const removeIds = [...ownedIds].filter((id) => !keepIds.has(id));
        if (removeIds.length > 0) {
          await tx
            .delete(productImages)
            .where(
              and(
                eq(productImages.productId, productId),
                inArray(productImages.id, removeIds),
              ),
            );
        }

        for (const entry of input.keep) {
          await tx
            .update(productImages)
            .set({ displayOrder: entry.displayOrder, isPrimary: entry.isPrimary })
            .where(
              and(eq(productImages.id, entry.id), eq(productImages.productId, productId)),
            );
        }

        if (input.add.length > 0) {
          await tx.insert(productImages).values(
            input.add.map((entry) => ({
              productId,
              // Variant binding is still not accepted from the panel (§2.1): the
              // colour↔image link is a Phase 3 display concern.
              variantId: null,
              storagePath: entry.storagePath,
              publicUrl: entry.publicUrl,
              thumbnailPath: entry.thumbnailPath ?? null,
              thumbnailUrl: entry.thumbnailUrl ?? null,
              displayOrder: entry.displayOrder,
              isPrimary: entry.isPrimary,
            })),
          );
        }

        const rows = await tx
          .select({ id: productImages.id })
          .from(productImages)
          .where(eq(productImages.productId, productId))
          .orderBy(asc(productImages.displayOrder), asc(productImages.id));
        return { ok: true as const, imageIds: rows.map((row) => row.id) };
      });
    },

    async listProducts(window: ListWindow = {}, filter: ProductListFilter = {}) {
      return listProductsQuery(window, filter);
    },

    /* ------------------------------------------- D-205 Phase 0 — seller scope */

    async listSellerProducts(sellerId, window: ListWindow = {}) {
      // Same query, ordering, counts and window as the admin list — only the
      // WHERE gains `seller_id = sellerId`. Store-owned products (NULL) and
      // every other seller's products are excluded in SQL, not in the page.
      return listProductsQuery(window, { sellerId });
    },

    async createSellerAccount(input) {
      try {
        return await db.transaction(async (tx) => {
          const [user] = await tx
            .insert(users)
            .values({ role: 'SELLER', phone: input.phone, passwordHash: input.passwordHash })
            .returning({ id: users.id });
          if (!user) {
            throw new Error('user insert returned no row');
          }
          const [seller] = await tx
            .insert(sellers)
            .values({
              userId: user.id,
              shopName: input.shopName,
              slug: input.slug,
              phone: input.phone,
              status: 'PENDING',
              commissionPercent: input.commissionPercent ?? null,
            })
            .returning({ id: sellers.id, status: sellers.status });
          if (!seller) {
            throw new Error('seller insert returned no row');
          }
          return { sellerId: seller.id, userId: user.id, status: seller.status };
        });
      } catch (error) {
        // A duplicate phone or slug is a refusal (`null`), not a database
        // fault. Drizzle wraps the driver's unique_violation in its cause
        // chain, which is what `driverViolation` reads through.
        if (driverViolation(error).code === '23505') {
          return null;
        }
        throw error;
      }
    },

    async findSellerLogin(phone) {
      const [row] = await db
        .select({
          sellerId: sellers.id,
          userId: users.id,
          shopName: sellers.shopName,
          status: sellers.status,
          role: users.role,
          passwordHash: users.passwordHash,
          commissionPercent: sellers.commissionPercent,
        })
        .from(sellers)
        .innerJoin(users, eq(sellers.userId, users.id))
        .where(eq(users.phone, phone))
        .limit(1);
      return row ?? null;
    },

    async getSellerSessionRecord(sellerId) {
      const [row] = await db
        .select({
          sellerId: sellers.id,
          userId: users.id,
          shopName: sellers.shopName,
          status: sellers.status,
          role: users.role,
        })
        .from(sellers)
        .innerJoin(users, eq(sellers.userId, users.id))
        .where(eq(sellers.id, sellerId))
        .limit(1);
      return row ?? null;
    },

    async getSellerProductForEdit(sellerId, productId) {
      // The ownership predicate is IN the WHERE, so another seller's product
      // (and a store-owned product) is indistinguishable from an unknown id.
      const [row] = await db
        .select({
          id: products.id,
          categoryId: products.categoryId,
          title: products.title,
          slug: products.slug,
          basePrice: products.basePrice,
          discountPrice: products.discountPrice,
          descriptionRaw: products.descriptionRaw,
          descriptionHtml: products.descriptionHtml,
          metaDescription: products.metaDescription,
          fabricType: products.fabricType,
          season: products.season,
          careInstructions: products.careInstructions,
          status: products.status,
          spinFrames: products.spinFrames,
        })
        .from(products)
        .where(and(eq(products.id, productId), eq(products.sellerId, sellerId)))
        .limit(1);
      if (!row) {
        return null;
      }
      return {
        ...row,
        spinFrames: Array.isArray(row.spinFrames)
          ? row.spinFrames.filter((frame): frame is string => typeof frame === 'string')
          : null,
      };
    },

    async updateSellerProductDetails(sellerId, productId, input) {
      try {
        const rows = await db
          .update(products)
          .set({ ...input, updatedAt: new Date() })
          .where(and(eq(products.id, productId), eq(products.sellerId, sellerId)))
          .returning({ id: products.id });
        return rows.length === 0
          ? { ok: false as const, reason: 'NOT_FOUND' as const }
          : { ok: true as const };
      } catch (error) {
        const { code, constraint } = driverViolation(error);
        if (code === '23505' && constraint === 'products_slug_unique') {
          return { ok: false as const, reason: 'DUPLICATE_SLUG' as const };
        }
        if (code === '23503' && constraint === 'products_category_id_categories_id_fk') {
          return { ok: false as const, reason: 'CATEGORY_NOT_FOUND' as const };
        }
        throw error;
      }
    },

    async countProducts(filter: ProductListFilter = {}) {
      const conditions = productFilterConditions(filter);
      const [row] = await db
        .select({ count: sql<number>`count(*)` })
        .from(products)
        .where(conditions.length === 0 ? undefined : and(...conditions));
      return Number(row?.count ?? 0);
    },

    async listProductStockTotals(productIds) {
      if (productIds.length === 0) {
        return {};
      }
      const rows = await db
        .select({
          productId: productVariants.productId,
          total: sql<number>`coalesce(sum(${productVariants.stockQuantity}), 0)`,
        })
        .from(productVariants)
        .where(inArray(productVariants.productId, [...productIds]))
        .groupBy(productVariants.productId);
      const totals: Record<string, number> = {};
      for (const row of rows) {
        totals[row.productId] = Number(row.total);
      }
      return totals;
    },

    async getProductPrimaryVariantSku(productId) {
      const [row] = await db
        .select({ sku: productVariants.sku })
        .from(productVariants)
        .where(and(eq(productVariants.productId, productId), eq(productVariants.isActive, true)))
        .orderBy(
          asc(productVariants.colorName),
          asc(productVariants.size),
          asc(productVariants.sku),
        )
        .limit(1);
      return row?.sku ?? null;
    },

    async countInventory() {
      const [row] = await db.select({ count: sql<number>`count(*)` }).from(productVariants);
      return Number(row?.count ?? 0);
    },

    async countOrders(status?: OrderStatus) {
      const [row] = await db
        .select({ count: sql<number>`count(*)` })
        .from(orders)
        .where(status === undefined ? undefined : eq(orders.status, status));
      return Number(row?.count ?? 0);
    },

    async listTopSellingProducts(limit) {
      const quantity = sql<number>`sum(${orderItems.quantity})`;
      const rows = await db
        .select({
          productId: productVariants.productId,
          productTitle: products.title,
          quantity,
        })
        .from(orderItems)
        .innerJoin(orders, eq(orderItems.orderId, orders.id))
        .innerJoin(productVariants, eq(orderItems.variantId, productVariants.id))
        .innerJoin(products, eq(productVariants.productId, products.id))
        .where(inArray(orders.status, REVENUE_STATUSES))
        .groupBy(productVariants.productId, products.title)
        .orderBy(desc(quantity), asc(products.title))
        .limit(limit);
      return rows.map((row) => ({
        productId: row.productId,
        productTitle: row.productTitle,
        quantity: Number(row.quantity),
      }));
    },

    async listInventory(window: ListWindow = {}) {
      const rows = await db
        .select({
          variantId: productVariants.id,
          productId: products.id,
          productTitle: products.title,
          productSlug: products.slug,
          sku: productVariants.sku,
          size: productVariants.size,
          colorName: productVariants.colorName,
          colorHex: productVariants.colorHex,
          stockQuantity: productVariants.stockQuantity,
          priceOverride: productVariants.priceOverride,
          basePrice: products.basePrice,
          isActive: productVariants.isActive,
        })
        .from(productVariants)
        .innerJoin(products, eq(productVariants.productId, products.id))
        .orderBy(products.title, productVariants.size)
        .limit(window.limit ?? -1)
        .offset(window.offset ?? 0);
      return rows;
    },

    async updateVariantStock(variantId, stockQuantity) {
      return db.transaction(async (tx) => {
        const [current] = await tx
          .select({ stockQuantity: productVariants.stockQuantity })
          .from(productVariants)
          .where(eq(productVariants.id, variantId))
          .for('update');
        if (!current) {
          return false;
        }
        const delta = stockQuantity - current.stockQuantity;
        if (delta === 0) {
          return true;
        }
        const [updated] = await tx
          .update(productVariants)
          .set({ stockQuantity })
          .where(eq(productVariants.id, variantId))
          .returning({ stockQuantity: productVariants.stockQuantity });
        if (!updated) {
          return false;
        }
        await tx.insert(stockMovements).values({
          variantId,
          orderId: null,
          movementKind: 'MANUAL_ADJUST',
          quantityDelta: delta,
          resultingStock: updated.stockQuantity,
          source: 'MERCHANT_PANEL',
          reason: STOCK_MOVEMENT_REASONS.MANUAL_ADJUSTMENT,
        });
        return true;
      });
    },

    async listRecentStockMovements(limit) {
      const rows = await db
        .select({
          ...STOCK_MOVEMENT_COLUMNS,
          productId: productVariants.productId,
          productTitle: products.title,
          sku: productVariants.sku,
          size: productVariants.size,
          colorName: productVariants.colorName,
        })
        .from(stockMovements)
        .innerJoin(productVariants, eq(stockMovements.variantId, productVariants.id))
        .innerJoin(products, eq(productVariants.productId, products.id))
        .orderBy(desc(stockMovements.createdAt), desc(stockMovements.id))
        .limit(Math.max(0, Math.trunc(limit)));
      return rows.map(toStockMovementLedgerRow);
    },

    async listOrderStockMovements(orderId) {
      const rows = await db
        .select({
          ...STOCK_MOVEMENT_COLUMNS,
          productId: productVariants.productId,
          productTitle: products.title,
          sku: productVariants.sku,
          size: productVariants.size,
          colorName: productVariants.colorName,
        })
        .from(stockMovements)
        .innerJoin(productVariants, eq(stockMovements.variantId, productVariants.id))
        .innerJoin(products, eq(productVariants.productId, products.id))
        .where(eq(stockMovements.orderId, orderId))
        .orderBy(asc(stockMovements.createdAt), asc(stockMovements.id));
      return rows.map(toStockMovementLedgerRow);
    },

    async updateVariantPrice(variantId, priceOverride) {
      const rows = await db
        .update(productVariants)
        .set({ priceOverride })
        .where(eq(productVariants.id, variantId))
        .returning({ id: productVariants.id });
      return rows.length === 1;
    },

    async listOrders(window: ListWindow = {}, status?: OrderStatus) {
      // Same measured trap as `listProducts`: a raw `sql` subquery rendered
      // `where "order_id" = "id"` with BOTH names bound to `order_items`, so
      // every order reported a line count of 0 (vacuously, because the join
      // condition was never true). The aggregate over the LEFT JOIN is correct
      // and stays metadata-driven; `coalesce` keeps an order without lines at 0
      // rather than NULL.
      const rows = await db
        .select({
          id: orders.id,
          customerName: customers.fullName,
          customerPhone: customers.phoneNumber,
          status: orders.status,
          paymentMethod: orders.paymentMethod,
          totalAmount: orders.totalAmount,
          discountAmount: orders.discountAmount,
          shippingAmount: orders.shippingAmount,
          carrierId: orders.carrierId,
          carrierName: orders.carrierName,
          trackingCode: orders.trackingCode,
          createdAt: orders.createdAt,
          itemCount: sql<number>`coalesce(sum(${orderItems.quantity}), 0)`,
        })
        .from(orders)
        .innerJoin(customers, eq(orders.customerId, customers.id))
        .leftJoin(orderItems, eq(orderItems.orderId, orders.id))
        .where(status === undefined ? undefined : eq(orders.status, status))
        .groupBy(orders.id, customers.id)
        .orderBy(desc(orders.createdAt))
        // D-198 C6 — `-1` means "no LIMIT" in PostgreSQL, which is the old read.
        .limit(window.limit ?? -1)
        .offset(window.offset ?? 0);
      return rows.map((row) => ({ ...row, itemCount: Number(row.itemCount) }));
    },

    async getOrderDetail(orderId) {
      const [head] = await db
        .select({
          id: orders.id,
          customerName: customers.fullName,
          customerPhone: customers.phoneNumber,
          status: orders.status,
          totalAmount: orders.totalAmount,
          discountAmount: orders.discountAmount,
          shippingAmount: orders.shippingAmount,
          carrierId: orders.carrierId,
          carrierName: orders.carrierName,
          trackingCode: orders.trackingCode,
          createdAt: orders.createdAt,
          shippingAddress: orders.shippingAddress,
          postalCode: customers.postalCode,
          paymentRefId: orders.paymentRefId,
          paymentMethod: orders.paymentMethod,
        })
        .from(orders)
        .innerJoin(customers, eq(orders.customerId, customers.id))
        .where(eq(orders.id, orderId));
      if (!head) {
        return null;
      }

      const items = await db
        .select({
          id: orderItems.id,
          sku: productVariants.sku,
          productTitle: products.title,
          size: productVariants.size,
          colorName: productVariants.colorName,
          quantity: orderItems.quantity,
          unitPrice: orderItems.unitPrice,
        })
        .from(orderItems)
        .innerJoin(productVariants, eq(orderItems.variantId, productVariants.id))
        .innerJoin(products, eq(productVariants.productId, products.id))
        .where(eq(orderItems.orderId, orderId))
        .orderBy(products.title);

      const itemCount = items.reduce((total, item) => total + item.quantity, 0);
      return { ...head, itemCount, items };
    },

    /* ------------------------------------------- D-205 Phase 0 — seller scope */

    async listSellerOrders(sellerId, window: ListWindow = {}) {
      // The join to `order_items` is filtered to the seller, so the list is the
      // orders containing THEIR items and `itemCount` is their own quantities
      // only — never the whole order's item count.
      const rows = await db
        .select({
          id: orders.id,
          customerName: customers.fullName,
          customerPhone: customers.phoneNumber,
          status: orders.status,
          paymentMethod: orders.paymentMethod,
          totalAmount: orders.totalAmount,
          discountAmount: orders.discountAmount,
          shippingAmount: orders.shippingAmount,
          carrierId: orders.carrierId,
          carrierName: orders.carrierName,
          trackingCode: orders.trackingCode,
          createdAt: orders.createdAt,
          itemCount: sql<number>`coalesce(sum(${orderItems.quantity}), 0)`,
        })
        .from(orders)
        .innerJoin(customers, eq(orders.customerId, customers.id))
        .innerJoin(
          orderItems,
          and(eq(orderItems.orderId, orders.id), eq(orderItems.sellerId, sellerId)),
        )
        .groupBy(orders.id, customers.id)
        .orderBy(desc(orders.createdAt))
        .limit(window.limit ?? -1)
        .offset(window.offset ?? 0);
      return rows.map((row) => ({ ...row, itemCount: Number(row.itemCount) }));
    },

    async getSellerOrderDetail(sellerId, orderId) {
      // Own items first: an order holding none of them answers `null`, so
      // another seller's order reads as absent instead of an empty shell.
      const items = await db
        .select({
          id: orderItems.id,
          sku: productVariants.sku,
          productTitle: products.title,
          size: productVariants.size,
          colorName: productVariants.colorName,
          quantity: orderItems.quantity,
          unitPrice: orderItems.unitPrice,
          // D-205 Phase 3 — the LINE's own seller-facing status, never the
          // order's; the shared order head below is read-only for the seller.
          sellerStatus: orderItems.sellerStatus,
        })
        .from(orderItems)
        .innerJoin(productVariants, eq(orderItems.variantId, productVariants.id))
        .innerJoin(products, eq(productVariants.productId, products.id))
        .where(and(eq(orderItems.orderId, orderId), eq(orderItems.sellerId, sellerId)))
        .orderBy(products.title);
      if (items.length === 0) {
        return null;
      }

      const [head] = await db
        .select({
          id: orders.id,
          customerName: customers.fullName,
          customerPhone: customers.phoneNumber,
          status: orders.status,
          totalAmount: orders.totalAmount,
          discountAmount: orders.discountAmount,
          shippingAmount: orders.shippingAmount,
          carrierId: orders.carrierId,
          carrierName: orders.carrierName,
          trackingCode: orders.trackingCode,
          createdAt: orders.createdAt,
          shippingAddress: orders.shippingAddress,
          postalCode: customers.postalCode,
          paymentRefId: orders.paymentRefId,
          paymentMethod: orders.paymentMethod,
        })
        .from(orders)
        .innerJoin(customers, eq(orders.customerId, customers.id))
        .where(eq(orders.id, orderId));
      if (!head) {
        return null;
      }
      const itemCount = items.reduce((total, item) => total + item.quantity, 0);
      return { ...head, itemCount, items };
    },

    async updateSellerOrderTracking(sellerId, orderId, trackingCode) {
      // The EXISTS predicate makes ownership part of the UPDATE itself: a
      // seller can never write another seller's order, and a read-then-write
      // race cannot slip between the check and the update.
      const rows = await db
        .update(orders)
        .set({ trackingCode, updatedAt: new Date() })
        .where(
          and(
            eq(orders.id, orderId),
            exists(
              db
                .select({ id: orderItems.id })
                .from(orderItems)
                .where(
                  and(eq(orderItems.orderId, orders.id), eq(orderItems.sellerId, sellerId)),
                ),
            ),
          ),
        )
        .returning({ id: orders.id });
      return rows.length === 1;
    },

    async updateSellerOrderItemStatus(sellerId, orderId, itemId, from, to) {
      // Ownership AND the expected current status are part of the UPDATE's
      // WHERE: only an own line (`seller_id = sellerId`) of THAT order in the
      // `from` state is written, and the ONLY column written is the line's
      // own seller status — the shared order row, its history, its tracking
      // code and stock are not touched at all.
      const rows = await db
        .update(orderItems)
        .set({ sellerStatus: to })
        .where(
          and(
            eq(orderItems.id, itemId),
            eq(orderItems.orderId, orderId),
            eq(orderItems.sellerId, sellerId),
            eq(orderItems.sellerStatus, from),
          ),
        )
        .returning({ id: orderItems.id });
      if (rows.length === 1) {
        return { ok: true as const };
      }
      // Nothing was written: a line that is not one of the seller's own in
      // this order answers NOT_FOUND; their own line that is no longer in
      // `from` (a concurrent move) answers STALE.
      const [current] = await db
        .select({ id: orderItems.id })
        .from(orderItems)
        .where(
          and(
            eq(orderItems.id, itemId),
            eq(orderItems.orderId, orderId),
            eq(orderItems.sellerId, sellerId),
          ),
        )
        .limit(1);
      return current === undefined
        ? { ok: false as const, reason: 'NOT_FOUND' as const }
        : { ok: false as const, reason: 'STALE' as const };
    },

    /* ------------------------------------------- D-205 Phase 1 — profile + stats */

    async getSellerProfile(sellerId) {
      const [row] = await db
        .select({
          sellerId: sellers.id,
          shopName: sellers.shopName,
          slug: sellers.slug,
          phone: sellers.phone,
          status: sellers.status,
          commissionPercent: sellers.commissionPercent,
          description: sellers.description,
          address: sellers.address,
          imagePath: sellers.imagePath,
          imageUrl: sellers.imageUrl,
        })
        .from(sellers)
        .where(eq(sellers.id, sellerId))
        .limit(1);
      return row ?? null;
    },

    async updateSellerProfile(sellerId, input) {
      // Only the four profile columns (+ updated_at) are in the SET; the WHERE
      // carries `id = sellerId`, so neither slug/phone/status/commission nor
      // another seller's row can be touched by this write.
      const rows = await db
        .update(sellers)
        .set({
          shopName: input.shopName,
          address: input.address,
          description: input.description,
          imagePath: input.imagePath,
          imageUrl: input.imageUrl,
          updatedAt: new Date(),
        })
        .where(eq(sellers.id, sellerId))
        .returning({ id: sellers.id });
      return rows.length === 1;
    },

    async listSellerCommissionSettings() {
      return db
        .select({
          sellerId: sellers.id,
          shopName: sellers.shopName,
          commissionPercent: sellers.commissionPercent,
        })
        .from(sellers)
        .orderBy(asc(sellers.shopName));
    },

    async updateSellerCommissionPercent(sellerId, commissionPercent) {
      const [row] = await db
        .update(sellers)
        .set({ commissionPercent, updatedAt: new Date() })
        .where(eq(sellers.id, sellerId))
        .returning({
          sellerId: sellers.id,
          shopName: sellers.shopName,
          commissionPercent: sellers.commissionPercent,
        });
      return row ?? null;
    },

    async getSellerDashboardStats(sellerId, window) {
      // Today's sales: the seller's OWN lines only, in revenue-bearing orders
      // whose created_at falls in the Tehran day window. Commission is not
      // subtracted here (Phase 5 finance owns that).
      const [sales] = await db
        .select({
          total: sql<number>`coalesce(sum(${orderItems.quantity} * ${orderItems.unitPrice}), 0)`,
        })
        .from(orderItems)
        .innerJoin(orders, eq(orderItems.orderId, orders.id))
        .where(
          and(
            eq(orderItems.sellerId, sellerId),
            inArray(orders.status, SELLER_TODAY_SALES_STATUSES),
            gte(orders.createdAt, window.start),
            lt(orders.createdAt, window.end),
          ),
        );

      // New orders: DISTINCT orders holding an own line that are still PENDING
      // or PAID (awaiting fulfilment).
      const [incoming] = await db
        .select({ count: sql<number>`count(distinct ${orders.id})` })
        .from(orders)
        .innerJoin(orderItems, eq(orderItems.orderId, orders.id))
        .where(
          and(
            eq(orderItems.sellerId, sellerId),
            inArray(orders.status, SELLER_NEW_ORDER_STATUSES),
          ),
        );

      // Out-of-stock: PUBLISHED own products with NO active variant holding a
      // positive quantity — the inverse of the storefront's in-stock rule.
      const [out] = await db
        .select({ count: sql<number>`count(*)` })
        .from(products)
        .where(
          and(
            eq(products.sellerId, sellerId),
            eq(products.status, 'PUBLISHED'),
            notExists(
              db
                .select({ id: productVariants.id })
                .from(productVariants)
                .where(
                  and(
                    eq(productVariants.productId, products.id),
                    eq(productVariants.isActive, true),
                    gt(productVariants.stockQuantity, 0),
                  ),
                ),
            ),
          ),
        );

      return {
        todaySales: Number(sales?.total ?? 0),
        newOrders: Number(incoming?.count ?? 0),
        outOfStockProducts: Number(out?.count ?? 0),
      };
    },

    /* ------------------------------------------- D-205 Phase 5 — seller settlements */

    async listEligibleSellerSalesForSettlement(periodStart, periodEnd) {
      // Same eligibility rule as SETTLEMENT_ELIGIBLE_ORDER_STATUSES: own lines
      // only, revenue-bearing (paid, not cancelled/returned/refunded) orders
      // whose created_at is inside the half-open period. A seller with no line
      // is absent from the GROUP BY result.
      const rows = await db
        .select({
          sellerId: orderItems.sellerId,
          grossAmount: sql<string>`coalesce(sum(${orderItems.quantity} * ${orderItems.unitPrice}), 0)`,
        })
        .from(orderItems)
        .innerJoin(orders, eq(orderItems.orderId, orders.id))
        .where(
          and(
            isNotNull(orderItems.sellerId),
            inArray(orders.status, SETTLEMENT_ELIGIBLE_ORDER_STATUSES),
            gte(orders.createdAt, periodStart),
            lt(orders.createdAt, periodEnd),
          ),
        )
        .groupBy(orderItems.sellerId);
      return rows.flatMap((row) =>
        row.sellerId === null
          ? []
          : [{ sellerId: row.sellerId, grossAmount: Number(row.grossAmount) }],
      );
    },

    async createSellerSettlementIfAbsent(input) {
      // The unique index (seller_id, period_start, period_end) is the
      // idempotency boundary: the second insert writes nothing and the stored
      // snapshot is returned untouched.
      const [inserted] = await db
        .insert(sellerSettlements)
        .values({
          sellerId: input.sellerId,
          periodStart: input.periodStart,
          periodEnd: input.periodEnd,
          grossAmount: input.grossAmount,
          commissionRatePercent: input.commissionRatePercent,
          commissionAmount: input.commissionAmount,
          payableAmount: input.payableAmount,
          currency: input.currency,
        })
        .onConflictDoNothing({
          target: [
            sellerSettlements.sellerId,
            sellerSettlements.periodStart,
            sellerSettlements.periodEnd,
          ],
        })
        .returning();
      if (inserted !== undefined) {
        return { created: true, settlement: toSellerSettlementRecord(inserted) };
      }
      const [existing] = await db
        .select()
        .from(sellerSettlements)
        .where(
          and(
            eq(sellerSettlements.sellerId, input.sellerId),
            eq(sellerSettlements.periodStart, input.periodStart),
            eq(sellerSettlements.periodEnd, input.periodEnd),
          ),
        )
        .limit(1);
      if (existing === undefined) {
        throw new Error('seller settlement conflict did not resolve to a row');
      }
      return { created: false, settlement: toSellerSettlementRecord(existing) };
    },

    async listSellerSettlements(sellerId) {
      // Ownership is in the WHERE: another seller's settlements are never read.
      const rows = await db
        .select()
        .from(sellerSettlements)
        .where(eq(sellerSettlements.sellerId, sellerId))
        .orderBy(desc(sellerSettlements.periodStart), desc(sellerSettlements.createdAt));
      return rows.map(toSellerSettlementRecord);
    },

    async getSellerSettlement(sellerId, settlementId) {
      const [row] = await db
        .select()
        .from(sellerSettlements)
        .where(
          and(
            eq(sellerSettlements.id, settlementId),
            eq(sellerSettlements.sellerId, sellerId),
          ),
        )
        .limit(1);
      return row === undefined ? null : toSellerSettlementRecord(row);
    },

    async listSellerSettlementsForAdmin(filter = {}) {
      const conditions = [];
      if (filter.status !== undefined) {
        conditions.push(eq(sellerSettlements.status, filter.status));
      }
      if (filter.sellerId !== undefined) {
        conditions.push(eq(sellerSettlements.sellerId, filter.sellerId));
      }
      const rows = await db
        .select({
          id: sellerSettlements.id,
          sellerId: sellerSettlements.sellerId,
          sellerShopName: sellers.shopName,
          periodStart: sellerSettlements.periodStart,
          periodEnd: sellerSettlements.periodEnd,
          grossAmount: sellerSettlements.grossAmount,
          commissionRatePercent: sellerSettlements.commissionRatePercent,
          commissionAmount: sellerSettlements.commissionAmount,
          payableAmount: sellerSettlements.payableAmount,
          currency: sellerSettlements.currency,
          status: sellerSettlements.status,
          reviewedBy: sellerSettlements.reviewedBy,
          reviewedAt: sellerSettlements.reviewedAt,
          rejectionReason: sellerSettlements.rejectionReason,
          paidBy: sellerSettlements.paidBy,
          paidAt: sellerSettlements.paidAt,
          createdAt: sellerSettlements.createdAt,
          updatedAt: sellerSettlements.updatedAt,
        })
        .from(sellerSettlements)
        .innerJoin(sellers, eq(sellerSettlements.sellerId, sellers.id))
        .where(conditions.length === 0 ? undefined : and(...conditions))
        .orderBy(desc(sellerSettlements.periodStart), desc(sellerSettlements.createdAt));
      return rows.map((row) => ({
        ...toSellerSettlementRecord(row),
        sellerShopName: row.sellerShopName,
      }));
    },

    async listSellerShops() {
      return db
        .select({ sellerId: sellers.id, shopName: sellers.shopName })
        .from(sellers)
        .orderBy(asc(sellers.shopName));
    },

    async getSellerSettlementById(settlementId) {
      const [row] = await db
        .select()
        .from(sellerSettlements)
        .where(eq(sellerSettlements.id, settlementId))
        .limit(1);
      return row === undefined ? null : toSellerSettlementRecord(row);
    },

    async approveSellerSettlement(settlementId, reviewedBy, reviewedAt) {
      const [row] = await db
        .update(sellerSettlements)
        .set({
          status: 'APPROVED',
          reviewedBy,
          reviewedAt,
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(sellerSettlements.id, settlementId),
            eq(sellerSettlements.status, 'PENDING'),
          ),
        )
        .returning();
      return row === undefined ? null : toSellerSettlementRecord(row);
    },

    async rejectSellerSettlement(settlementId, reviewedBy, reviewedAt, rejectionReason) {
      const [row] = await db
        .update(sellerSettlements)
        .set({
          status: 'REJECTED',
          reviewedBy,
          reviewedAt,
          rejectionReason,
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(sellerSettlements.id, settlementId),
            eq(sellerSettlements.status, 'PENDING'),
          ),
        )
        .returning();
      return row === undefined ? null : toSellerSettlementRecord(row);
    },

    async markSellerSettlementPaid(settlementId, paidBy, paidAt) {
      const [row] = await db
        .update(sellerSettlements)
        .set({
          status: 'PAID',
          paidBy,
          paidAt,
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(sellerSettlements.id, settlementId),
            eq(sellerSettlements.status, 'APPROVED'),
          ),
        )
        .returning();
      return row === undefined ? null : toSellerSettlementRecord(row);
    },

    /* ------------------------------------------- D-205 Phase 6 Step 1 — payout requests */

    async createSellerPayoutRequest(input) {
      try {
        const [row] = await db
          .insert(sellerPayoutRequests)
          .values({
            settlementId: input.settlementId,
            sellerId: input.sellerId,
            iban: input.iban,
            note: input.note,
          })
          .returning();
        if (row === undefined) {
          throw new Error('seller payout request insert returned no row');
        }
        return toSellerPayoutRequestRecord(row);
      } catch (error) {
        const { code, constraint } = driverViolation(error);
        if (code === '23505' && constraint === 'seller_payout_requests_one_active') {
          // The partial unique index: an active request already holds this
          // settlement's slot; nothing was written.
          return null;
        }
        throw error;
      }
    },

    async getActiveSellerPayoutRequest(settlementId) {
      const [row] = await db
        .select()
        .from(sellerPayoutRequests)
        .where(
          and(
            eq(sellerPayoutRequests.settlementId, settlementId),
            eq(sellerPayoutRequests.status, 'REQUESTED'),
          ),
        )
        .limit(1);
      return row === undefined ? null : toSellerPayoutRequestRecord(row);
    },

    async getSellerPayoutRequestById(requestId) {
      const [row] = await db
        .select()
        .from(sellerPayoutRequests)
        .where(eq(sellerPayoutRequests.id, requestId))
        .limit(1);
      return row === undefined ? null : toSellerPayoutRequestRecord(row);
    },

    async listSellerPayoutRequests(sellerId) {
      const rows = await db
        .select()
        .from(sellerPayoutRequests)
        .where(eq(sellerPayoutRequests.sellerId, sellerId))
        .orderBy(desc(sellerPayoutRequests.createdAt));
      return rows.map(toSellerPayoutRequestRecord);
    },

    async listAdminSellerPayoutRequests(settlementIds) {
      if (settlementIds !== undefined && settlementIds.length === 0) {
        return [];
      }
      const rows = await db
        .select({
          ...SELLER_PAYOUT_REQUEST_COLUMNS,
          sellerShopName: sellers.shopName,
          settlementPeriodStart: sellerSettlements.periodStart,
          settlementPeriodEnd: sellerSettlements.periodEnd,
          settlementPayableAmount: sellerSettlements.payableAmount,
          settlementCurrency: sellerSettlements.currency,
          settlementStatus: sellerSettlements.status,
        })
        .from(sellerPayoutRequests)
        .innerJoin(
          sellerSettlements,
          eq(sellerPayoutRequests.settlementId, sellerSettlements.id),
        )
        .innerJoin(sellers, eq(sellerPayoutRequests.sellerId, sellers.id))
        .where(
          settlementIds === undefined
            ? undefined
            : inArray(sellerPayoutRequests.settlementId, settlementIds),
        )
        .orderBy(desc(sellerPayoutRequests.createdAt));
      return rows.map((row) => {
        const { iban, ...record } = toSellerPayoutRequestRecord(row);
        return {
          ...record,
          ibanMasked: maskIranianIban(iban),
          sellerShopName: row.sellerShopName,
          settlementPeriodStart: row.settlementPeriodStart,
          settlementPeriodEnd: row.settlementPeriodEnd,
          settlementPayableAmount: Number(row.settlementPayableAmount),
          settlementCurrency: row.settlementCurrency as SellerSettlementCurrency,
          settlementStatus: row.settlementStatus,
        };
      });
    },

    async rejectSellerPayoutRequest(requestId, reviewedBy, reviewedAt, rejectionReason) {
      const [row] = await db
        .update(sellerPayoutRequests)
        .set({
          status: 'REJECTED',
          reviewedBy,
          reviewedAt,
          rejectionReason,
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(sellerPayoutRequests.id, requestId),
            eq(sellerPayoutRequests.status, 'REQUESTED'),
          ),
        )
        .returning();
      return row === undefined ? null : toSellerPayoutRequestRecord(row);
    },

    async completeSellerPayoutRequest(requestId, completedBy, completedAt) {
      const rollback = Symbol('seller payout completion rollback');
      try {
        return await db.transaction(async (tx) => {
          const [request] = await tx
            .select()
            .from(sellerPayoutRequests)
            .where(eq(sellerPayoutRequests.id, requestId))
            .limit(1)
            .for('update');
          if (request === undefined || request.status !== 'REQUESTED') {
            return null;
          }
          const [settlement] = await tx
            .select()
            .from(sellerSettlements)
            .where(eq(sellerSettlements.id, request.settlementId))
            .limit(1)
            .for('update');
          if (
            settlement === undefined ||
            settlement.status !== 'APPROVED' ||
            settlement.sellerId !== request.sellerId
          ) {
            return null;
          }
          const [updatedRequest] = await tx
            .update(sellerPayoutRequests)
            .set({
              status: 'COMPLETED',
              completedBy,
              completedAt,
              updatedAt: new Date(),
            })
            .where(
              and(
                eq(sellerPayoutRequests.id, request.id),
                eq(sellerPayoutRequests.status, 'REQUESTED'),
              ),
            )
            .returning();
          if (updatedRequest === undefined) {
            throw rollback;
          }
          const [updatedSettlement] = await tx
            .update(sellerSettlements)
            .set({
              status: 'PAID',
              paidBy: completedBy,
              paidAt: completedAt,
              updatedAt: new Date(),
            })
            .where(
              and(
                eq(sellerSettlements.id, settlement.id),
                eq(sellerSettlements.status, 'APPROVED'),
              ),
            )
            .returning();
          if (updatedSettlement === undefined) {
            throw rollback;
          }
          return {
            request: toSellerPayoutRequestRecord(updatedRequest),
            settlement: toSellerSettlementRecord(updatedSettlement),
          };
        });
      } catch (error) {
        if (error === rollback) {
          return null;
        }
        throw error;
      }
    },

    /* ------------------------------------------- D-205 Phase 2 — seller products */

    async listSellerProductSummaries(sellerId) {
      const productRows = await db
        .select({
          id: products.id,
          title: products.title,
          slug: products.slug,
          status: products.status,
          basePrice: products.basePrice,
          discountPrice: products.discountPrice,
          variantCount: sql<number>`count(${productVariants.id})`,
          stockTotal: sql<number>`coalesce(sum(${productVariants.stockQuantity}), 0)`,
        })
        .from(products)
        .leftJoin(productVariants, eq(productVariants.productId, products.id))
        .where(and(eq(products.sellerId, sellerId), ne(products.status, 'ARCHIVED')))
        .groupBy(products.id)
        .orderBy(desc(products.createdAt));
      if (productRows.length === 0) {
        return [];
      }
      const ids = productRows.map((row) => row.id);
      const [imageRows, approvalRows] = await Promise.all([
        db
          .select({
            productId: productImages.productId,
            publicUrl: productImages.publicUrl,
            isPrimary: productImages.isPrimary,
            displayOrder: productImages.displayOrder,
          })
          .from(productImages)
          .where(inArray(productImages.productId, ids))
          .orderBy(
            desc(productImages.isPrimary),
            asc(productImages.displayOrder),
            asc(productImages.id),
          ),
        db
          .select(APPROVAL_COLUMNS)
          .from(productApprovals)
          .where(inArray(productApprovals.productId, ids))
          .orderBy(desc(productApprovals.createdAt), desc(productApprovals.id)),
      ]);
      return productRows.map((row) => {
        const approvals = approvalRows
          .filter((approval) => approval.productId === row.id)
          .map(toApprovalRecord);
        const image = imageRows.find((entry) => entry.productId === row.id) ?? null;
        return {
          id: row.id,
          title: row.title,
          slug: row.slug,
          status: row.status,
          basePrice: row.basePrice,
          discountPrice: row.discountPrice,
          variantCount: Number(row.variantCount),
          stockTotal: Number(row.stockTotal),
          primaryImageUrl: image?.publicUrl ?? null,
          pendingApproval:
            approvals.find((approval) => approval.status === 'PENDING') ?? null,
          latestApproval: approvals[0] ?? null,
        };
      });
    },

    async getSellerProductEditor(sellerId, productId) {
      const [product] = await db
        .select({
          id: products.id,
          sellerId: products.sellerId,
          title: products.title,
          slug: products.slug,
          status: products.status,
          categoryId: products.categoryId,
          basePrice: products.basePrice,
          discountPrice: products.discountPrice,
          descriptionRaw: products.descriptionRaw,
          descriptionHtml: products.descriptionHtml,
          fabricType: products.fabricType,
          season: products.season,
          careInstructions: products.careInstructions,
        })
        .from(products)
        .where(and(eq(products.id, productId), eq(products.sellerId, sellerId)))
        .limit(1);
      if (!product || product.sellerId === null) {
        return null;
      }
      const [variantRows, imageRows, approvalRows] = await Promise.all([
        db
          .select({
            id: productVariants.id,
            sku: productVariants.sku,
            colorName: productVariants.colorName,
            colorHex: productVariants.colorHex,
            size: productVariants.size,
            stockQuantity: productVariants.stockQuantity,
            priceOverride: productVariants.priceOverride,
            isActive: productVariants.isActive,
          })
          .from(productVariants)
          .where(eq(productVariants.productId, productId))
          .orderBy(asc(productVariants.colorName), asc(productVariants.size)),
        db
          .select({
            id: productImages.id,
            storagePath: productImages.storagePath,
            publicUrl: productImages.publicUrl,
            thumbnailPath: productImages.thumbnailPath,
            thumbnailUrl: productImages.thumbnailUrl,
            displayOrder: productImages.displayOrder,
            isPrimary: productImages.isPrimary,
          })
          .from(productImages)
          .where(eq(productImages.productId, productId))
          .orderBy(asc(productImages.displayOrder), asc(productImages.id)),
        db
          .select(APPROVAL_COLUMNS)
          .from(productApprovals)
          .where(eq(productApprovals.productId, productId))
          .orderBy(desc(productApprovals.createdAt), desc(productApprovals.id)),
      ]);
      const approvals = approvalRows.map(toApprovalRecord);
      return {
        id: product.id,
        sellerId: product.sellerId,
        title: product.title,
        slug: product.slug,
        status: product.status,
        categoryId: product.categoryId,
        basePrice: product.basePrice,
        discountPrice: product.discountPrice,
        descriptionRaw: product.descriptionRaw,
        descriptionHtml: product.descriptionHtml,
        fabricType: product.fabricType,
        season: product.season,
        careInstructions: product.careInstructions,
        variants: variantRows,
        images: imageRows,
        pendingApproval:
          approvals.find((approval) => approval.status === 'PENDING') ?? null,
        latestApproval: approvals[0] ?? null,
      };
    },

    async updateSellerDraftProduct(sellerId, productId, input) {
      try {
        return await db.transaction(async (tx) => {
          const [product] = await tx
            .select({ id: products.id, status: products.status })
            .from(products)
            .where(and(eq(products.id, productId), eq(products.sellerId, sellerId)))
            .for('update');
          if (!product) {
            return { ok: false as const, reason: 'NOT_FOUND' as const };
          }
          if (product.status !== 'DRAFT') {
            return { ok: false as const, reason: 'NOT_DRAFT' as const };
          }
          const [pending] = await tx
            .select({ id: productApprovals.id })
            .from(productApprovals)
            .where(
              and(
                eq(productApprovals.productId, productId),
                eq(productApprovals.status, 'PENDING'),
              ),
            )
            .limit(1);
          if (pending) {
            return { ok: false as const, reason: 'PENDING_APPROVAL' as const };
          }

          await tx
            .update(products)
            .set({
              categoryId: input.categoryId,
              title: input.title,
              basePrice: input.basePrice,
              descriptionRaw: input.descriptionRaw,
              descriptionHtml: input.descriptionHtml,
              fabricType: input.fabricType,
              season: input.season,
              updatedAt: new Date(),
            })
            .where(eq(products.id, productId));

          await tx.delete(productImages).where(eq(productImages.productId, productId));
          await tx.delete(productVariants).where(eq(productVariants.productId, productId));

          const variantIds: string[] = [];
          for (const variant of input.variants) {
            const [row] = await tx
              .insert(productVariants)
              .values({ ...variant, productId })
              .returning({ id: productVariants.id });
            if (!row) {
              throw new Error('variant insert returned no row');
            }
            variantIds.push(row.id);
          }

          if (input.images.length > 0) {
            await tx.insert(productImages).values(
              input.images.map((image) => ({
                productId,
                variantId: null,
                storagePath: image.storagePath,
                publicUrl: image.publicUrl,
                thumbnailPath: image.thumbnailPath,
                thumbnailUrl: image.thumbnailUrl,
                displayOrder: image.displayOrder,
                isPrimary: image.isPrimary,
              })),
            );
          }

          return { ok: true as const, variantIds };
        });
      } catch (error) {
        const { code, constraint } = driverViolation(error);
        if (
          code === '23505' &&
          (constraint === 'product_variants_sku_unique' ||
            constraint === 'product_variants_matrix_unique')
        ) {
          return { ok: false, reason: 'DUPLICATE_SKU' };
        }
        if (code === '23505' && constraint === 'products_slug_unique') {
          return { ok: false, reason: 'DUPLICATE_SLUG' };
        }
        if (code === '23503' && constraint === 'products_category_id_categories_id_fk') {
          return { ok: false, reason: 'CATEGORY_NOT_FOUND' };
        }
        if (code === '23503') {
          return { ok: false, reason: 'HAS_ORDERS' };
        }
        throw error;
      }
    },

    async deleteSellerDraftProduct(sellerId, productId) {
      try {
        const rows = await db
          .delete(products)
          .where(
            and(
              eq(products.id, productId),
              eq(products.sellerId, sellerId),
              eq(products.status, 'DRAFT'),
              notExists(
                db
                  .select({ id: productApprovals.id })
                  .from(productApprovals)
                  .where(
                    and(
                      eq(productApprovals.productId, products.id),
                      eq(productApprovals.status, 'PENDING'),
                    ),
                  ),
              ),
            ),
          )
          .returning({ id: products.id });
        return rows.length === 1;
      } catch (error) {
        if (driverViolation(error).code === '23503') {
          return false;
        }
        throw error;
      }
    },

    async updateSellerLiveDetails(sellerId, productId, input) {
      try {
        return await db.transaction(async (tx) => {
          const [product] = await tx
            .select({ id: products.id, status: products.status })
            .from(products)
            .where(and(eq(products.id, productId), eq(products.sellerId, sellerId)))
            .for('update');
          if (!product) {
            return { ok: false as const, reason: 'NOT_FOUND' as const };
          }
          if (product.status !== 'PUBLISHED') {
            return { ok: false as const, reason: 'NOT_LIVE' as const };
          }
          const [pending] = await tx
            .select({ id: productApprovals.id })
            .from(productApprovals)
            .where(
              and(
                eq(productApprovals.productId, productId),
                eq(productApprovals.status, 'PENDING'),
              ),
            )
            .limit(1);
          if (pending) {
            return { ok: false as const, reason: 'PENDING_APPROVAL' as const };
          }

          await tx
            .update(products)
            .set({
              categoryId: input.categoryId,
              title: input.title,
              descriptionRaw: input.descriptionRaw,
              descriptionHtml: input.descriptionHtml,
              fabricType: input.fabricType,
              season: input.season,
              updatedAt: new Date(),
            })
            .where(eq(products.id, productId));

          await tx.delete(productImages).where(eq(productImages.productId, productId));
          if (input.images.length > 0) {
            await tx.insert(productImages).values(
              input.images.map((image) => ({
                productId,
                variantId: null,
                storagePath: image.storagePath,
                publicUrl: image.publicUrl,
                thumbnailPath: image.thumbnailPath,
                thumbnailUrl: image.thumbnailUrl,
                displayOrder: image.displayOrder,
                isPrimary: image.isPrimary,
              })),
            );
          }
          return { ok: true as const };
        });
      } catch (error) {
        const { code, constraint } = driverViolation(error);
        if (code === '23505' && constraint === 'products_slug_unique') {
          return { ok: false, reason: 'DUPLICATE_SLUG' };
        }
        if (code === '23503' && constraint === 'products_category_id_categories_id_fk') {
          return { ok: false, reason: 'CATEGORY_NOT_FOUND' };
        }
        throw error;
      }
    },

    /* ------------------------------------------- D-205 Phase 2 — approvals */

    async createProductApproval(input) {
      try {
        const [row] = await db
          .insert(productApprovals)
          .values({
            productId: input.productId,
            action: input.action,
            status: 'PENDING',
            payload:
              input.payload === undefined || input.payload === null
                ? null
                : (input.payload as unknown as Record<string, unknown>),
          })
          .returning(APPROVAL_COLUMNS);
        return row ? toApprovalRecord(row) : null;
      } catch (error) {
        if (driverViolation(error).code === '23505') {
          return null;
        }
        throw error;
      }
    },

    async getProductApproval(id) {
      const [row] = await db
        .select(APPROVAL_COLUMNS)
        .from(productApprovals)
        .where(eq(productApprovals.id, id))
        .limit(1);
      return row ? toApprovalRecord(row) : null;
    },

    async listPendingProductApprovals() {
      const approvalRows = await db
        .select(APPROVAL_COLUMNS)
        .from(productApprovals)
        .where(eq(productApprovals.status, 'PENDING'))
        .orderBy(asc(productApprovals.createdAt), asc(productApprovals.id));
      if (approvalRows.length === 0) {
        return [];
      }
      const productIds = [...new Set(approvalRows.map((row) => row.productId))];
      const productRows = await db
        .select({
          id: products.id,
          sellerId: products.sellerId,
          title: products.title,
          slug: products.slug,
          status: products.status,
          basePrice: products.basePrice,
          discountPrice: products.discountPrice,
          descriptionRaw: products.descriptionRaw,
          fabricType: products.fabricType,
          season: products.season,
        })
        .from(products)
        .where(inArray(products.id, productIds));
      const sellerIds = [
        ...new Set(
          productRows
            .map((row) => row.sellerId)
            .filter((id): id is string => id !== null),
        ),
      ];
      const sellerRows =
        sellerIds.length === 0
          ? []
          : await db
              .select({ sellerId: sellers.id, shopName: sellers.shopName, phone: sellers.phone })
              .from(sellers)
              .where(inArray(sellers.id, sellerIds));
      const [imageRows, variantRows] = await Promise.all([
        db
          .select({
            productId: productImages.productId,
            publicUrl: productImages.publicUrl,
            thumbnailUrl: productImages.thumbnailUrl,
            isPrimary: productImages.isPrimary,
          })
          .from(productImages)
          .where(inArray(productImages.productId, productIds))
          .orderBy(desc(productImages.isPrimary), asc(productImages.displayOrder)),
        db
          .select({
            id: productVariants.id,
            productId: productVariants.productId,
            sku: productVariants.sku,
            colorName: productVariants.colorName,
            colorHex: productVariants.colorHex,
            size: productVariants.size,
            stockQuantity: productVariants.stockQuantity,
            priceOverride: productVariants.priceOverride,
            isActive: productVariants.isActive,
          })
          .from(productVariants)
          .where(inArray(productVariants.productId, productIds))
          .orderBy(asc(productVariants.colorName), asc(productVariants.size)),
      ]);

      const items: ProductApprovalQueueItem[] = [];
      for (const approvalRow of approvalRows) {
        const product = productRows.find((row) => row.id === approvalRow.productId);
        // Every PENDING approval must be visible in the owner's queue, store-
        // owned products included (their seller is reported as null). Hiding
        // them left such rows orphaned forever; the decision endpoints still
        // answer NOT_SELLER_PRODUCT for a store-owned product.
        if (!product) {
          continue;
        }
        const seller =
          product.sellerId === null
            ? null
            : (sellerRows.find((row) => row.sellerId === product.sellerId) ?? null);
        items.push({
          approval: toApprovalRecord(approvalRow),
          product: {
            id: product.id,
            title: product.title,
            slug: product.slug,
            status: product.status,
            basePrice: product.basePrice,
            discountPrice: product.discountPrice,
            descriptionRaw: product.descriptionRaw,
            fabricType: product.fabricType,
            season: product.season,
          },
          seller,
          images: imageRows
            .filter((image) => image.productId === product.id)
            .map((image) => ({
              publicUrl: image.publicUrl,
              thumbnailUrl: image.thumbnailUrl,
              isPrimary: image.isPrimary,
            })),
          variants: variantRows
            .filter((variant) => variant.productId === product.id)
            .map((variant) => ({
              id: variant.id,
              sku: variant.sku,
              colorName: variant.colorName,
              colorHex: variant.colorHex,
              size: variant.size,
              stockQuantity: variant.stockQuantity,
              priceOverride: variant.priceOverride,
              isActive: variant.isActive,
            })),
        });
      }
      return items;
    },

    async approveProductApproval(id, reviewedBy, now = new Date()) {
      return db.transaction(async (tx) => {
        const [approval] = await tx
          .select(APPROVAL_COLUMNS)
          .from(productApprovals)
          .where(eq(productApprovals.id, id))
          .for('update');
        if (!approval) {
          return { ok: false as const, reason: 'NOT_FOUND' as const };
        }
        if (approval.status === 'APPROVED') {
          // Idempotent retry: the first approval applied the change; nothing
          // is applied a second time.
          return {
            ok: true as const,
            applied: false,
            already: true,
            approvalId: approval.id,
            productId: approval.productId,
            action: approval.action,
          };
        }
        if (approval.status !== 'PENDING') {
          return { ok: false as const, reason: 'NOT_PENDING' as const };
        }

        const [product] = await tx
          .select({ id: products.id, status: products.status, sellerId: products.sellerId })
          .from(products)
          .where(eq(products.id, approval.productId))
          .for('update');
        if (!product) {
          return { ok: false as const, reason: 'PRODUCT_MISSING' as const };
        }
        if (product.sellerId === null) {
          return { ok: false as const, reason: 'NOT_SELLER_PRODUCT' as const };
        }

        if (approval.action === 'CREATE') {
          if (product.status === 'ARCHIVED') {
            return { ok: false as const, reason: 'NOT_APPLICABLE' as const };
          }
          await tx
            .update(products)
            .set({ status: 'PUBLISHED', updatedAt: now })
            .where(eq(products.id, product.id));
        } else if (approval.action === 'EDIT_PRICE') {
          const payload = parsePriceChangePayload(approval.payload);
          if (payload === null) {
            return { ok: false as const, reason: 'INVALID_PAYLOAD' as const };
          }
          await tx
            .update(products)
            .set({ basePrice: payload.basePrice, updatedAt: now })
            .where(eq(products.id, product.id));
        } else if (approval.action === 'EDIT_STOCK') {
          const payload = parseStockChangePayload(approval.payload);
          if (payload === null) {
            return { ok: false as const, reason: 'INVALID_PAYLOAD' as const };
          }
          const variantIds = payload.items.map((item) => item.variantId);
          const variantRows = await tx
            .select({ id: productVariants.id, stockQuantity: productVariants.stockQuantity })
            .from(productVariants)
            .where(
              and(
                eq(productVariants.productId, product.id),
                inArray(productVariants.id, variantIds),
              ),
            )
            .for('update');
          // Every proposed variant must belong to THIS product; otherwise the
          // request is refused BEFORE the first write.
          if (variantRows.length !== variantIds.length) {
            return { ok: false as const, reason: 'INVALID_PAYLOAD' as const };
          }
          for (const item of payload.items) {
            const current = variantRows.find((row) => row.id === item.variantId);
            if (!current) {
              return { ok: false as const, reason: 'INVALID_PAYLOAD' as const };
            }
            const delta = item.stockQuantity - current.stockQuantity;
            await tx
              .update(productVariants)
              .set({ stockQuantity: item.stockQuantity })
              .where(
                and(
                  eq(productVariants.id, item.variantId),
                  eq(productVariants.productId, product.id),
                ),
              );
            if (delta !== 0) {
              await tx.insert(stockMovements).values({
                variantId: item.variantId,
                orderId: null,
                movementKind: 'MANUAL_ADJUST',
                quantityDelta: delta,
                resultingStock: item.stockQuantity,
                source: 'MERCHANT_PANEL',
                reason: STOCK_MOVEMENT_REASONS.MANUAL_ADJUSTMENT,
              });
            }
          }
        } else {
          // DELETE — archive the product: order history keeps its FK
          // (RESTRICT), so an approved deletion removes the product from the
          // storefront without deleting rows orders reference.
          await tx
            .update(products)
            .set({ status: 'ARCHIVED', updatedAt: now })
            .where(eq(products.id, product.id));
        }

        await tx
          .update(productApprovals)
          .set({ status: 'APPROVED', reviewedBy, reviewedAt: now })
          .where(and(eq(productApprovals.id, id), eq(productApprovals.status, 'PENDING')));

        return {
          ok: true as const,
          applied: true,
          already: false,
          approvalId: id,
          productId: product.id,
          action: approval.action,
        };
      });
    },

    async rejectProductApproval(id, reviewedBy, reason, now = new Date()) {
      return db.transaction(async (tx) => {
        const [approval] = await tx
          .select(APPROVAL_COLUMNS)
          .from(productApprovals)
          .where(eq(productApprovals.id, id))
          .for('update');
        if (!approval) {
          return { ok: false as const, reason: 'NOT_FOUND' as const };
        }
        if (approval.status === 'REJECTED') {
          // Idempotent retry: the first rejection already decided the request;
          // its first reason stands and live data stays untouched.
          return {
            ok: true as const,
            applied: false,
            already: true,
            approvalId: approval.id,
            productId: approval.productId,
            action: approval.action,
          };
        }
        if (approval.status !== 'PENDING') {
          return { ok: false as const, reason: 'NOT_PENDING' as const };
        }

        const [product] = await tx
          .select({ id: products.id, sellerId: products.sellerId })
          .from(products)
          .where(eq(products.id, approval.productId))
          .for('update');
        if (!product) {
          return { ok: false as const, reason: 'PRODUCT_MISSING' as const };
        }
        if (product.sellerId === null) {
          return { ok: false as const, reason: 'NOT_SELLER_PRODUCT' as const };
        }

        await tx
          .update(productApprovals)
          .set({ status: 'REJECTED', reviewedBy, reviewedAt: now, reason })
          .where(and(eq(productApprovals.id, id), eq(productApprovals.status, 'PENDING')));

        return {
          ok: true as const,
          applied: true,
          already: false,
          approvalId: id,
          productId: product.id,
          action: approval.action,
        };
      });
    },

    /**
     * Status change, with the TWO things a status change owes the record:
     * cancelling an order returns the stock that order consumed (§3.4
     * reservation), and EVERY transition appends its audit row (Phase 4
     * transition).
     *
     * All of it runs in one transaction with the order row locked first, so a
     * cancellation restocks exactly once under concurrent requests and a status
     * change can never commit without its trail. The previous status is what the
     * audit row's `from_status` carries — read under the lock, never re-derived
     * from the caller.
     *
     * A variant referenced by an order line can never have been deleted
     * (`order_items.variant_id` is RESTRICT), so every line has a row to credit.
     */
    async updateOrderStatus(orderId, status, trigger, notifications = []) {
      return db.transaction(async (tx) => {
        const [current] = await tx
          .select({ status: orders.status })
          .from(orders)
          .where(eq(orders.id, orderId))
          .for('update');
        if (!current) {
          return false;
        }

        // A repeat is a NO-OP that reports success and writes NOTHING: no second
        // restock, and no second audit row (which the unique index would refuse
        // anyway). This is what makes a retried provider callback harmless.
        if (current.status === status) {
          return true;
        }

        // Only reachable on a real move now, so the `previous !== 'CANCELLED'`
        // guard the earlier version needed is implied by the branch above.
        // D-198 A3 — a RETURNED parcel puts its goods back on the shelf, so it
        // restocks by the same rule as a cancellation. The movement row is
        // written IN THE SAME TRANSACTION as the stock update and the order
        // move: the ledger and the shelf cannot commit apart.
        const restockKind = stockMovementKindForRestock(status);
        if (restockKind !== null) {
          const lines = await tx
            .select({ variantId: orderItems.variantId, quantity: orderItems.quantity })
            .from(orderItems)
            .where(eq(orderItems.orderId, orderId));
          const quantities = new Map<string, number>();
          for (const line of lines) {
            quantities.set(
              line.variantId,
              (quantities.get(line.variantId) ?? 0) + line.quantity,
            );
          }
          for (const [variantId, quantity] of quantities) {
            const [restocked] = await tx
              .update(productVariants)
              .set({ stockQuantity: sql`${productVariants.stockQuantity} + ${quantity}` })
              .where(eq(productVariants.id, variantId))
              .returning({ stockQuantity: productVariants.stockQuantity });
            if (!restocked) {
              throw new Error('stock restock returned no row');
            }
            await tx.insert(stockMovements).values({
              variantId,
              orderId,
              movementKind: restockKind,
              quantityDelta: quantity,
              resultingStock: restocked.stockQuantity,
              source: trigger.source,
              reason:
                restockKind === 'CANCEL'
                  ? STOCK_MOVEMENT_REASONS.ORDER_CANCELLED
                  : STOCK_MOVEMENT_REASONS.ORDER_RETURNED,
            });
          }
        }

        const rows = await tx
          .update(orders)
          .set({ status, updatedAt: new Date() })
          .where(eq(orders.id, orderId))
          .returning({ id: orders.id });
        if (rows.length !== 1) {
          return false;
        }

        // The trail is appended LAST and in the same transaction: an order row
        // that moved without its history row would roll back together with it.
        await tx.insert(orderStatusHistory).values({
          orderId,
          fromStatus: current.status,
          toStatus: status,
          source: trigger.source,
          metadata: trigger.metadata ?? null,
        });

        // §6.2 — the announcement is part of the SAME commit. `DO NOTHING` is
        // the idempotency boundary: a concurrent duplicate that somehow reaches
        // this line (it cannot, the row lock serialises it) writes no second SMS.
        if (notifications.length > 0) {
          await tx
            .insert(notificationOutbox)
            .values(
              notifications.map((intent) => ({
                orderId,
                kind: intent.kind,
                channel: intent.channel,
                payload: { orderRef: orderReference(orderId) },
              })),
            )
            .onConflictDoNothing({
              target: [
                notificationOutbox.orderId,
                notificationOutbox.kind,
                notificationOutbox.channel,
              ],
            });
        }
        return true;
      });
    },

    /**
     * The audit trail, oldest first. `created_at` is the transaction's own
     * timestamp (`now()`, stable across a transaction), and an order acquires at
     * most one row per transaction, so the order is total without a tiebreaker.
     */
    async listOrderStatusHistory(orderId) {
      return db
        .select({
          id: orderStatusHistory.id,
          orderId: orderStatusHistory.orderId,
          fromStatus: orderStatusHistory.fromStatus,
          toStatus: orderStatusHistory.toStatus,
          source: orderStatusHistory.source,
          metadata: orderStatusHistory.metadata,
          createdAt: orderStatusHistory.createdAt,
        })
        .from(orderStatusHistory)
        .where(eq(orderStatusHistory.orderId, orderId))
        .orderBy(asc(orderStatusHistory.createdAt));
    },

    async updateOrderTracking(orderId, trackingCode) {
      const rows = await db
        .update(orders)
        .set({ trackingCode, updatedAt: new Date() })
        .where(eq(orders.id, orderId))
        .returning({ id: orders.id });
      return rows.length === 1;
    },

    /**
     * D-198 A4 — phone + short reference, both required.
     *
     * The reference is matched against the upper-cased order id prefix, which
     * is the same eight characters the SMS body and the checkout receipt use.
     * The phone is compared in its normalised `09…` form, so `+98…` and `09…`
     * both resolve. A malformed reference answers `null` before any query.
     */
    async findOrderForTracking(input) {
      const prefix = normalizeOrderNumber(input.orderNumber);
      // The same MSISDN rule the SMS path uses, so `+98…`, `0098…` and `09…`
      // all resolve to the number the customer row holds.
      const phoneNumber = normalizeSmsRecipient(input.phoneNumber);
      if (prefix === null || phoneNumber === null) {
        return null;
      }

      const [head] = await db
        .select({
          id: orders.id,
          status: orders.status,
          trackingCode: orders.trackingCode,
          carrierName: orders.carrierName,
          totalAmount: orders.totalAmount,
          createdAt: orders.createdAt,
          paymentMethod: orders.paymentMethod,
        })
        .from(orders)
        .innerJoin(customers, eq(orders.customerId, customers.id))
        .where(
          and(
            eq(customers.phoneNumber, phoneNumber),
            sql`upper(${orders.id}::text) like ${`${prefix}%`}`,
          ),
        )
        .limit(1);
      if (!head) {
        return null;
      }

      const [counted] = await db
        .select({ itemCount: sql<number>`coalesce(sum(${orderItems.quantity}), 0)` })
        .from(orderItems)
        .where(eq(orderItems.orderId, head.id));

      return {
        orderNumber: head.id.replace(/[^0-9a-zA-Z]/g, '').slice(0, 8).toUpperCase(),
        status: head.status,
        trackingCode: head.trackingCode,
        carrierName: head.carrierName,
        totalAmount: head.totalAmount,
        itemCount: Number(counted?.itemCount ?? 0),
        createdAt: head.createdAt,
        paymentMethod: head.paymentMethod,
      };
    },

    /**
     * D-198 B8 — the abandoned-order sweep.
     *
     * Rows are selected `FOR UPDATE SKIP LOCKED` so two sweeps cannot restock
     * the same order twice; the stock is returned, the row is cancelled and the
     * `SYSTEM` audit row is appended in the same transaction. The `paymentMethod`
     * guard keeps COD orders out: they are pending by design until delivery.
     */
    async releaseAbandonedOrders(cutoff, now = new Date()) {
      return db.transaction(async (tx) => {
        const abandoned = await tx
          .select({ id: orders.id })
          .from(orders)
          .where(
            and(
              eq(orders.status, 'PENDING'),
              eq(orders.paymentMethod, 'ONLINE'),
              lt(orders.createdAt, cutoff),
            ),
          )
          .for('update', { skipLocked: true });

        for (const order of abandoned) {
          const lines = await tx
            .select({ variantId: orderItems.variantId, quantity: orderItems.quantity })
            .from(orderItems)
            .where(eq(orderItems.orderId, order.id));
          const quantities = new Map<string, number>();
          for (const line of lines) {
            quantities.set(
              line.variantId,
              (quantities.get(line.variantId) ?? 0) + line.quantity,
            );
          }
          for (const [variantId, quantity] of quantities) {
            const [restocked] = await tx
              .update(productVariants)
              .set({ stockQuantity: sql`${productVariants.stockQuantity} + ${quantity}` })
              .where(eq(productVariants.id, variantId))
              .returning({ stockQuantity: productVariants.stockQuantity });
            if (!restocked) {
              throw new Error('abandoned-order restock returned no row');
            }
            await tx.insert(stockMovements).values({
              variantId,
              orderId: order.id,
              movementKind: 'CANCEL',
              quantityDelta: quantity,
              resultingStock: restocked.stockQuantity,
              source: 'SYSTEM',
              reason: STOCK_MOVEMENT_REASONS.ABANDONED_PENDING_TIMEOUT,
            });
          }
          await tx
            .update(orders)
            .set({ status: 'CANCELLED', updatedAt: now })
            .where(eq(orders.id, order.id));
          await tx.insert(orderStatusHistory).values({
            orderId: order.id,
            fromStatus: 'PENDING',
            toStatus: 'CANCELLED',
            source: 'SYSTEM',
            metadata: { reason: 'ABANDONED_PENDING_TIMEOUT' },
          });
        }

        return abandoned.map((order) => order.id);
      });
    },

    async listCoupons() {
      return db.select().from(coupons).orderBy(desc(coupons.createdAt));
    },

    async findCouponByCode(code) {
      const [row] = await db.select().from(coupons).where(eq(coupons.code, code));
      return row ?? null;
    },

    async createCoupon(input) {
      const [row] = await db.insert(coupons).values(input).returning();
      if (!row) {
        throw new Error('coupon insert returned no row');
      }
      return row;
    },

    async setCouponActive(couponId, isActive) {
      const rows = await db
        .update(coupons)
        .set({ isActive, updatedAt: new Date() })
        .where(and(eq(coupons.id, couponId)))
        .returning({ id: coupons.id });
      return rows.length === 1;
    },

    /* ------------------------------------------------- §3.1–§3.3 reads */

    async listStorefrontProducts() {
      return storefrontCards();
    },

    async getStorefrontProduct(slug) {
      const [head] = await db
        .select({
          id: products.id,
          slug: products.slug,
          title: products.title,
          categoryName: categories.name,
          basePrice: products.basePrice,
          discountPrice: products.discountPrice,
          createdAt: products.createdAt,
          descriptionRaw: products.descriptionRaw,
          descriptionHtml: products.descriptionHtml,
          metaDescription: products.metaDescription,
          fabricType: products.fabricType,
          season: products.season,
          careInstructions: products.careInstructions,
          spinFrames: products.spinFrames,
        })
        .from(products)
        .innerJoin(categories, eq(products.categoryId, categories.id))
        .where(and(eq(products.slug, slug), visibleOnStorefront()));
      if (!head) {
        return null;
      }

      const [images, variants] = await Promise.all([
        storefrontImages([head.id]),
        storefrontVariants([head.id]),
      ]);
      const active = variants.filter((variant) => variant.isActive);
      const card = toStorefrontCard(head, images, variants);

      return {
        ...card,
        descriptionRaw: head.descriptionRaw,
        descriptionHtml: head.descriptionHtml,
        metaDescription: head.metaDescription,
        fabricType: head.fabricType,
        season: head.season,
        careInstructions: head.careInstructions,
        images: toImageRefs(images),
        spinFrames: Array.isArray(head.spinFrames)
          ? head.spinFrames.filter((frame): frame is string => typeof frame === 'string')
          : undefined,
        variants: active.map((variant) => toVariantView(variant, card.effectivePrice)),
      };
    },

    async listBestSellers(limit) {
      const ranked = await db
        .select({
          productId: productVariants.productId,
          sold: sql<number>`coalesce(sum(${orderItems.quantity}), 0)`,
        })
        .from(orderItems)
        .innerJoin(orders, eq(orderItems.orderId, orders.id))
        .innerJoin(productVariants, eq(orderItems.variantId, productVariants.id))
        .innerJoin(products, eq(productVariants.productId, products.id))
        .where(and(ne(orders.status, 'CANCELLED'), visibleOnStorefront()))
        .groupBy(productVariants.productId)
        .orderBy(desc(sql`coalesce(sum(${orderItems.quantity}), 0)`))
        .limit(Math.max(0, Math.trunc(limit)));

      const ids = ranked.map((row) => row.productId);
      if (ids.length === 0) {
        return [];
      }
      const cards = await storefrontCards(ids);
      // Preserve the ranking order the database produced.
      return ids
        .map((id) => cards.find((card) => card.id === id))
        .filter((card): card is StorefrontProductCard => card !== undefined);
    },

    async listStorefrontCategories() {
      const rows = await db
        .select({
          name: categories.name,
          slug: categories.slug,
          productCount: sql<number>`count(${products.id})`,
        })
        .from(categories)
        .leftJoin(
          products,
          and(eq(products.categoryId, categories.id), visibleOnStorefront()),
        )
        .groupBy(categories.id, categories.name, categories.slug)
        .orderBy(asc(categories.name));
      return rows.map((row) => ({ ...row, productCount: Number(row.productCount) }));
    },

    async listVariantAvailability(items) {
      const variantIds = items.map((item) => item.variantId);
      if (variantIds.length === 0) {
        return [];
      }
      const rows = await db
        .select({
          variantId: productVariants.id,
          productTitle: products.title,
          size: productVariants.size,
          colorName: productVariants.colorName,
          stockQuantity: productVariants.stockQuantity,
          priceOverride: productVariants.priceOverride,
          basePrice: products.basePrice,
          discountPrice: products.discountPrice,
          isActive: productVariants.isActive,
          status: products.status,
          sellerStatus: sellers.status,
        })
        .from(productVariants)
        .innerJoin(products, eq(productVariants.productId, products.id))
        .leftJoin(sellers, eq(products.sellerId, sellers.id))
        .where(inArray(productVariants.id, variantIds));

      return items.map((item): CartAvailabilityLine => {
        const row = rows.find((entry) => entry.variantId === item.variantId);
        if (
          !row ||
          !row.isActive ||
          row.status !== 'PUBLISHED' ||
          row.sellerStatus === 'SUSPENDED'
        ) {
          // Not "zero in stock": the line is not sellable at all. No price and
          // no title are invented for it — the drawer keeps the customer's own
          // label and simply refuses the line.
          return {
            variantId: item.variantId,
            productTitle: '',
            size: '',
            colorName: '',
            level: 'OUT' as StockLevel,
            available: false,
            effectivePrice: null,
          };
        }
        const level = stockLevelFor(row.stockQuantity);
        return {
          variantId: row.variantId,
          productTitle: row.productTitle,
          size: row.size,
          colorName: row.colorName,
          level,
          available: level !== 'OUT' && row.stockQuantity >= item.quantity,
          effectivePrice: row.priceOverride ?? row.discountPrice ?? row.basePrice,
        };
      });
    },

    /* --------------------------------------------------------- §3.4 ordering */

    async placeOrder(input) {
      if (input.items.length === 0) {
        return { ok: false, code: 'EMPTY_CART', message: 'سبد خرید خالی است.' };
      }

      // D-175 — the server re-derives the quote from the registry, the address
      // and the cart quantity. The browser sends only a carrier id, never a
      // price, and a disabled/ineligible carrier is refused rather than swapped.
      const shippingConfig = input.shippingConfig ?? getShippingConfig();
      const parcel = estimateParcel(
        shippingConfig.parcelPolicy,
        input.items.reduce((total, item) => total + item.quantity, 0),
      );
      if (parcel === null) {
        return {
          ok: false,
          code: 'SHIPPING_INELIGIBLE',
          message: 'سبد خرید برای ارسال از طریق این فروشگاه مناسب نیست.',
          field: 'shippingMethodId',
        };
      }
      const shippingQuote = quoteShipping(shippingConfig, input.shippingMethodId, {
        address: input.shippingAddress,
        parcel,
      });
      if (!shippingQuote.ok) {
        return {
          ok: false,
          code: shippingQuote.code,
          message: shippingQuote.message,
          field: 'shippingMethodId',
        };
      }
      const shippingAmount = shippingQuote.quote.amount;
      const paymentMethod: OrderPaymentMethod = input.paymentMethod ?? 'ONLINE';

      try {
        return await db.transaction(async (tx) => {
          const idempotencyKey = input.idempotencyKey ?? null;

          // Resolve a retry BEFORE pricing/stock checks: the first submission may
          // have consumed the last piece, and a replay must return that order
          // rather than turn into STOCK_INSUFFICIENT. The transaction-scoped
          // advisory lock serialises same-key writers, so a concurrent second
          // submission waits here and then sees the committed order instead of
          // racing into a stock refusal; a rolled-back first attempt releases the
          // lock and leaves the key free. Different keys hash apart and do not
          // serialise.
          if (idempotencyKey !== null) {
            await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${idempotencyKey}))`);
            const [existing] = await tx
              .select()
              .from(orders)
              .where(eq(orders.idempotencyKey, idempotencyKey));
            if (existing) {
              return replayOrderResult(existing, input.intentHash ?? null);
            }
          }

          const variantIds = input.items.map((item) => item.variantId);

          // Lock the variant rows for the duration of the write: two customers
          // buying the last piece cannot both pass the availability check.
          //
          // The lock is taken with a SINGLE-TABLE select on purpose. The variant
          // rows are locked so catalog rows stay writeable, but PostgreSQL
          // refuses `for update of "commerce"."product_variants"` (42601:
          // "FOR UPDATE must specify unqualified relation names") and Drizzle
          // renders this schema-bound table qualified — so asking for `of: table`
          // on the join made EVERY checkout fail at the lock before it could
          // write anything. A lock on `product_variants` alone needs no `OF`
          // clause at all, and the product columns are read in the next query.
          // The live storefront suite is what caught this.
          const locked = await tx
            .select({
              variantId: productVariants.id,
              productId: productVariants.productId,
              isActive: productVariants.isActive,
              stockQuantity: productVariants.stockQuantity,
              priceOverride: productVariants.priceOverride,
            })
            .from(productVariants)
            .where(inArray(productVariants.id, variantIds))
            .for('update');

          const productIds = [...new Set(locked.map((row) => row.productId))];
          const productRows =
            productIds.length === 0
              ? []
              : await tx
                  .select({
                    id: products.id,
                    status: products.status,
                    basePrice: products.basePrice,
                    discountPrice: products.discountPrice,
                    // D-205 Phase 0 — the product's seller is snapshotted onto
                    // the order line below, so a seller's order list is the
                    // orders containing their own items.
                    sellerId: products.sellerId,
                    sellerStatus: sellers.status,
                  })
                  .from(products)
                  .leftJoin(sellers, eq(products.sellerId, sellers.id))
                  .where(inArray(products.id, productIds));

          const unitPriceByVariant = new Map<string, number>();
          const sellerByVariant = new Map<string, string | null>();
          let subtotal = 0;

          for (const item of input.items) {
            const variant = locked.find((entry) => entry.variantId === item.variantId);
            const product = variant
              ? productRows.find((entry) => entry.id === variant.productId)
              : undefined;
            if (
              !variant ||
              !product ||
              !variant.isActive ||
              product.status !== 'PUBLISHED' ||
              product.sellerStatus === 'SUSPENDED'
            ) {
              return {
                ok: false,
                code: 'VARIANT_UNAVAILABLE',
                message: 'این گونه دیگر در دسترس نیست.',
                variantId: item.variantId,
              };
            }
            if (variant.stockQuantity < item.quantity) {
              return {
                ok: false,
                code: 'STOCK_INSUFFICIENT',
                message: 'موجودی این گونه کافی نیست.',
                variantId: item.variantId,
              };
            }
            // Same resolution the storefront displayed (D-024), re-read here.
            const unitPrice = variant.priceOverride ?? product.discountPrice ?? product.basePrice;
            unitPriceByVariant.set(item.variantId, unitPrice);
            sellerByVariant.set(item.variantId, product.sellerId ?? null);
            subtotal += unitPrice * item.quantity;
          }

          let discount = 0;
          let couponId: string | null = null;
          if (input.couponCode) {
            const [coupon] = await tx
              .select()
              .from(coupons)
              .where(eq(coupons.code, input.couponCode))
              .for('update');
            if (!coupon) {
              return {
                ok: false,
                code: 'COUPON_INVALID',
                message: 'کد تخفیف معتبر نیست.',
                field: 'couponCode',
              };
            }
            const decision = evaluateCoupon(
              {
                id: coupon.id,
                code: coupon.code,
                discountType: coupon.discountType,
                discountValue: coupon.discountValue,
                minSpend: coupon.minSpend,
                expiresAt: coupon.expiresAt,
                usageLimit: coupon.usageLimit,
                usedCount: coupon.usedCount,
                isActive: coupon.isActive,
              },
              subtotal,
            );
            if (!decision.ok) {
              return { ok: false, code: 'COUPON_INVALID', message: decision.message, field: 'couponCode' };
            }
            discount = decision.discount;
            couponId = coupon.id;
          }

          const phoneNumber = normalizePhoneNumber(input.customer.phoneNumber);
          // Idempotent by identity, not by name: an existing customer row is
          // reused UNTOUCHED (no silent overwrite of the profile), while this
          // order carries the address the customer typed for THIS shipment.
          const [inserted] = await tx
            .insert(customers)
            .values({
              phoneNumber,
              fullName: input.customer.fullName.trim(),
              address: input.customer.address.trim(),
              postalCode: normalizePostalCode(input.customer.postalCode),
            })
            .onConflictDoNothing({ target: customers.phoneNumber })
            .returning({ id: customers.id });
          const customerId =
            inserted?.id ??
            (
              await tx
                .select({ id: customers.id })
                .from(customers)
                .where(eq(customers.phoneNumber, phoneNumber))
            )[0]?.id;
          if (!customerId) {
            throw new Error('customer resolution returned no row');
          }

          const totals = computeCheckoutTotals({ subtotal, discount, shipping: shippingAmount });

          // Insert the ORDER before consuming stock or coupon usage. A retried
          // intent therefore collides here and returns the existing order without
          // any second decrement; a failure after this point (stock conflict,
          // items/history write) rolls the order and its key back with the
          // transaction, so the key is never left committed on a refusal.
          const insertedOrders = idempotencyKey
            ? await tx
                .insert(orders)
                .values({
                  customerId,
                  totalAmount: totals.total,
                  discountAmount: totals.discount,
                  shippingAmount: totals.shipping,
                                    carrierId: shippingQuote.quote.carrierId,
                  carrierName: shippingQuote.quote.carrierName,
                  status: 'PENDING',
                  paymentMethod,

                  idempotencyKey,
                  checkoutIntentHash: input.intentHash ?? null,
                  paymentRefId: input.paymentRefId,
                  shippingAddress: input.shippingAddress.trim(),
                })
                .onConflictDoNothing({ target: orders.idempotencyKey })
                .returning({ id: orders.id })
            : await tx
                .insert(orders)
                .values({
                  customerId,
                  totalAmount: totals.total,
                  discountAmount: totals.discount,
                  shippingAmount: totals.shipping,
                  carrierId: shippingQuote.quote.carrierId,
                  carrierName: shippingQuote.quote.carrierName,
                  status: 'PENDING',
                  paymentMethod,
                  paymentRefId: input.paymentRefId,
                  shippingAddress: input.shippingAddress.trim(),
                })
                .returning({ id: orders.id });

          if (insertedOrders.length === 0) {
            if (idempotencyKey === null) {
              throw new Error('order insert returned no row');
            }
            // The other transaction has committed by the time ON CONFLICT sees
            // it, so this read is the durable order for this intent. Nothing was
            // consumed yet in THIS transaction: return it unchanged.
            const [existing] = await tx
              .select()
              .from(orders)
              .where(eq(orders.idempotencyKey, idempotencyKey));
            if (!existing) {
              throw new Error('idempotency key conflict without an order row');
            }
            return replayOrderResult(existing, input.intentHash ?? null);
          }
          const order = insertedOrders[0];
          if (!order) {
            throw new Error('order insert returned no row');
          }

          // ── consume the stock, only after the order owns this intent ────────
          // The rows are already locked `for update`, so nothing can slip between
          // the check above and this write; the conditional update still repeats
          // the bound (`stock_quantity >= quantity`, backed by the column's
          // `>= 0` CHECK) so check-and-consume is ONE statement per variant and
          // overselling stays impossible even if a future edit drops the lock.
          // A mismatch here is therefore an invariant violation, not a customer
          // error: it THROWS so the whole transaction rolls back (an order must
          // never exist without the stock it consumed), and the catch below turns
          // it into the ordinary refusal.
          const quantities = new Map<string, number>();
          for (const item of input.items) {
            quantities.set(
              item.variantId,
              (quantities.get(item.variantId) ?? 0) + item.quantity,
            );
          }
          for (const [variantId, quantity] of quantities) {
            const consumed = await tx
              .update(productVariants)
              .set({ stockQuantity: sql`${productVariants.stockQuantity} - ${quantity}` })
              .where(
                and(
                  eq(productVariants.id, variantId),
                  gte(productVariants.stockQuantity, quantity),
                ),
              )
              .returning({
                id: productVariants.id,
                stockQuantity: productVariants.stockQuantity,
              });
            if (consumed.length !== 1 || consumed[0] === undefined) {
              throw new StockConflictError(variantId);
            }
            await tx.insert(stockMovements).values({
              variantId,
              orderId: order.id,
              movementKind: 'RESERVATION',
              quantityDelta: -quantity,
              resultingStock: consumed[0].stockQuantity,
              source: input.source,
              reason: STOCK_MOVEMENT_REASONS.CHECKOUT_RESERVATION,
            });
          }

          await tx.insert(orderItems).values(
            input.items.map((item) => ({
              orderId: order.id,
              variantId: item.variantId,
              sellerId: sellerByVariant.get(item.variantId) ?? null,
              quantity: item.quantity,
              unitPrice: unitPriceByVariant.get(item.variantId) as number,
            })),
          );

          // The trail's opening row, written in the SAME transaction as the
          // order it describes: `from_status` is NULL because nothing preceded
          // it, and the source is the caller's (the storefront checkout today).
          await tx.insert(orderStatusHistory).values({
            orderId: order.id,
            fromStatus: null,
            toStatus: 'PENDING',
            source: input.source,
            metadata: input.statusMetadata ?? null,
          });

          if (couponId !== null) {
            await tx
              .update(coupons)
              .set({ usedCount: sql`${coupons.usedCount} + 1`, updatedAt: new Date() })
              .where(eq(coupons.id, couponId));
          }

          return {
            ok: true as const,
            orderId: order.id,
            customerId,
            totals,
            couponApplied: couponId !== null,
            status: 'PENDING' as const,
            paymentMethod,
            replayed: false,
            paymentRefId: input.paymentRefId,
            paymentAuthorization: null,
          };
        });
      } catch (error) {
        // The ONLY refusal raised from inside the transaction: the stock it was
        // about to consume had already moved. Reported as the same code the
        // pre-check uses, and never as a partial write.
        if (error instanceof StockConflictError) {
          return {
            ok: false,
            code: 'STOCK_INSUFFICIENT',
            message: 'موجودی این گونه کافی نیست.',
            variantId: error.variantId,
          };
        }
        throw error;
      }
    },

    async setOrderPaymentRef(orderId, paymentRefId) {
      const rows = await db
        .update(orders)
        .set({ paymentRefId, updatedAt: new Date() })
        .where(eq(orders.id, orderId))
        .returning({ id: orders.id });
      return rows.length === 1;
    },

    async recordPaymentAuthorization(input) {
      // The `PENDING` guard is part of the contract, not a convenience: an order
      // that has already been cancelled or paid must not acquire a fresh
      // authorisation, and the adapter treats `false` as "do not redirect".
      const rows = await db
        .update(orders)
        .set({
          paymentProvider: input.provider,
          paymentAuthority: input.authority,
          paymentAmount: input.amount,
          updatedAt: new Date(),
        })
        .where(and(eq(orders.id, input.orderId), eq(orders.status, 'PENDING')))
        .returning({ id: orders.id });
      return rows.length === 1;
    },

    async findPaymentAuthorization(provider, authority) {
      const [row] = await db
        .select({
          orderId: orders.id,
          provider: orders.paymentProvider,
          authority: orders.paymentAuthority,
          amount: orders.paymentAmount,
        })
        .from(orders)
        .where(and(eq(orders.paymentProvider, provider), eq(orders.paymentAuthority, authority)));

      // The check constraint makes a half-written authorisation impossible, but
      // the read is narrowed field by field anyway: a NULL amount is "nothing to
      // verify", never a zero.
      if (!row || row.provider === null || row.authority === null || row.amount === null) {
        return null;
      }
      return {
        orderId: row.orderId,
        provider: row.provider,
        authority: row.authority,
        amount: row.amount,
      };
    },

    /**
     * §6.2 — claim due notifications.
     *
     * Two statements in ONE transaction: select the candidate ids with
     * `FOR UPDATE SKIP LOCKED` (so a concurrent dispatcher skips them instead of
     * blocking behind them), then move exactly those rows to `SENDING` with the
     * attempt counter bumped. Because the claim is the status change, a row can
     * belong to exactly one claimant — that is what makes "one SMS" a property of
     * the storage rather than of the caller's good manners.
     *
     * `attempts < MAX_SMS_ATTEMPTS` keeps a spent row out of every future batch:
     * the budget, not a timer, is what finally stops a bad recipient.
     *
     * DUE-NESS USES ONE REFERENCE INSTANT — the later of the two clocks
     * (`greatest(now(), $now)`) — for the pending branch, the lease floor AND the
     * `updated_at` this claim writes, so no two parts of the claim can disagree
     * about when "now" is. A row stamped by the database is therefore visible to
     * a claimant whose own clock lags, and an injected future clock still advances
     * time as the retry tests require.
     *
     * The written lease matters as much as the read: stamping `updated_at` with
     * the caller's clock while measuring the lease against the reference instant
     * would let a claimant whose clock lags the server hand out a lease that is
     * already expired — a second dispatcher would take the row and send a second
     * message. Writing it with the same instant can only make a lease look fresher
     * than the writer's own clock would, never staler, so the skew that remains
     * delays crash recovery instead of duplicating a send.
     *
     * `now()` is the TRANSACTION-START instant on purpose: the enqueue default and
     * this claim's three uses of the reference instant must read one identical
     * value. `clock_timestamp()` is re-evaluated per call and
     * `statement_timestamp()` per statement, so either would let the predicate and
     * the written lease disagree by a few microseconds for no benefit.
     */
    async claimNotificationBatch(limit, now = new Date()) {
      if (!Number.isInteger(limit) || limit <= 0) {
        return [];
      }
      // Bound as text with an explicit cast: without it PostgreSQL cannot resolve
      // `greatest(now(), $1)`'s argument types, and the statement fails rather
      // than falling back to the caller's clock.
      const referenceNow = sql`greatest(now(), ${now.toISOString()}::timestamptz)`;

      return db.transaction(async (tx) => {
        const due = await tx
          .select({ id: notificationOutbox.id })
          .from(notificationOutbox)
          .where(
            and(
              lt(notificationOutbox.attempts, MAX_SMS_ATTEMPTS),
              or(
                and(
                  eq(notificationOutbox.status, 'PENDING'),
                  lte(notificationOutbox.nextAttemptAt, referenceNow),
                ),
                // A crashed claimant's lease. Without this a deploy at the wrong
                // moment would strand `SENDING` rows forever.
                and(
                  eq(notificationOutbox.status, 'SENDING'),
                  lt(
                    notificationOutbox.updatedAt,
                    sql`${referenceNow} - (${NOTIFICATION_LEASE_MS} * interval '1 millisecond')`,
                  ),
                ),
              ),
            ),
          )
          .orderBy(asc(notificationOutbox.createdAt))
          .limit(limit)
          .for('update', { skipLocked: true });

        if (due.length === 0) {
          return [];
        }

        const rows = await tx
          .update(notificationOutbox)
          .set({
            status: 'SENDING',
            attempts: sql`${notificationOutbox.attempts} + 1`,
            // The instant this lease will be measured against, not the caller's
            // clock — see the contract above.
            updatedAt: referenceNow,
          })
          .where(
            inArray(
              notificationOutbox.id,
              due.map((entry) => entry.id),
            ),
          )
          .returning({
            id: notificationOutbox.id,
            orderId: notificationOutbox.orderId,
            kind: notificationOutbox.kind,
            channel: notificationOutbox.channel,
            attempts: notificationOutbox.attempts,
            payload: notificationOutbox.payload,
          });

        return rows.map((row) => ({
          id: row.id,
          orderId: row.orderId,
          kind: row.kind as OrderNotificationKind,
          channel: row.channel as OrderNotificationChannel,
          attempts: row.attempts,
          payload: row.payload,
        }));
      });
    },

    async markNotificationSent(id, providerMessageId, now = new Date()) {
      const rows = await db
        .update(notificationOutbox)
        .set({
          status: 'SENT',
          providerMessageId,
          lastError: null,
          sentAt: now,
          updatedAt: now,
        })
        .where(eq(notificationOutbox.id, id))
        .returning({ id: notificationOutbox.id });
      return rows.length === 1;
    },

    async markNotificationFailed(id, code, retryAt, now = new Date()) {
      const rows = await db
        .update(notificationOutbox)
        .set({
          status: retryAt === null ? 'FAILED' : 'PENDING',
          lastError: code.slice(0, 64),
          updatedAt: now,
          // A terminal row keeps the instant it became due; only a rescheduled
          // one moves its clock forward, so "when did this give up" stays readable.
          ...(retryAt === null ? {} : { nextAttemptAt: retryAt }),
        })
        .where(eq(notificationOutbox.id, id))
        .returning({ id: notificationOutbox.id });
      return rows.length === 1;
    },

    async listOrderNotifications(orderId) {
      const rows = await db
        .select({
          id: notificationOutbox.id,
          orderId: notificationOutbox.orderId,
          kind: notificationOutbox.kind,
          channel: notificationOutbox.channel,
          status: notificationOutbox.status,
          attempts: notificationOutbox.attempts,
          lastError: notificationOutbox.lastError,
          providerMessageId: notificationOutbox.providerMessageId,
          payload: notificationOutbox.payload,
          nextAttemptAt: notificationOutbox.nextAttemptAt,
          createdAt: notificationOutbox.createdAt,
          updatedAt: notificationOutbox.updatedAt,
          sentAt: notificationOutbox.sentAt,
        })
        .from(notificationOutbox)
        .where(eq(notificationOutbox.orderId, orderId))
        .orderBy(asc(notificationOutbox.createdAt));

      return rows.map((row) => ({
        ...row,
        kind: row.kind as OrderNotificationKind,
        channel: row.channel as OrderNotificationChannel,
        status: row.status as NotificationStatus,
      }));
    },

    async recordOperationalAlert(input, now = new Date()) {
      const [row] = await db
        .insert(operationalAlerts)
        .values({
          kind: input.kind,
          severity: input.severity,
          dedupeKey: input.dedupeKey,
          status: 'OPEN',
          metadata: input.metadata,
          occurrences: 1,
          lastOccurredAt: now,
          createdAt: now,
          updatedAt: now,
        })
        .onConflictDoUpdate({
          target: operationalAlerts.dedupeKey,
          targetWhere: sql`${operationalAlerts.status} = 'OPEN'`,
          set: {
            severity: input.severity,
            metadata: input.metadata,
            occurrences: sql`${operationalAlerts.occurrences} + 1`,
            lastOccurredAt: now,
            updatedAt: now,
          },
        })
        .returning(OPERATIONAL_ALERT_COLUMNS);
      if (row === undefined) {
        throw new Error('operational alert upsert returned no row');
      }
      return toOperationalAlertRecord(row);
    },

    async listOpenOperationalAlerts(limit) {
      const rows = await db
        .select(OPERATIONAL_ALERT_COLUMNS)
        .from(operationalAlerts)
        .where(eq(operationalAlerts.status, 'OPEN'))
        .orderBy(
          desc(operationalAlerts.lastOccurredAt),
          desc(operationalAlerts.createdAt),
        )
        .limit(Math.max(0, Math.trunc(limit)));
      return rows.map(toOperationalAlertRecord);
    },

    async countOpenOperationalAlerts() {
      const [row] = await db
        .select({ count: sql<number>`count(*)` })
        .from(operationalAlerts)
        .where(eq(operationalAlerts.status, 'OPEN'));
      return Number(row?.count ?? 0);
    },

    async resolveOperationalAlert(id, now = new Date()) {
      const rows = await db
        .update(operationalAlerts)
        .set({ status: 'RESOLVED', resolvedAt: now, updatedAt: now })
        .where(
          and(
            eq(operationalAlerts.id, id),
            eq(operationalAlerts.status, 'OPEN'),
          ),
        )
        .returning({ id: operationalAlerts.id });
      return rows.length === 1;
    },
  };
}
