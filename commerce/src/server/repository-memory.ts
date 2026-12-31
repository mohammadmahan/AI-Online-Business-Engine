import { randomUUID } from 'node:crypto';

import type { CheckoutTotals, CouponRuleInput, StockLevel } from '@/contracts/storefront';
import type { CouponRow } from '@/contracts/promotions';
import type {
  OrderItemSellerStatus,
  OrderPaymentMethod,
  OrderStatus,
  OrderStatusSource,
  ProductStatus,
  SellerSocialRequestStatus,
  SellerStatus,
  UserRole,
} from '@/db/schema';
import { computeCheckoutTotals, evaluateCoupon } from '@/lib/checkout-rules';
import {
  MAX_SMS_ATTEMPTS,
  NOTIFICATION_LEASE_MS,
  normalizeSmsRecipient,
  orderReference,
} from '@/lib/notification-rules';
import { stockLevelFor } from '@/lib/inventory-rules';
import { REVENUE_STATUSES, normalizeOrderNumber } from '@/lib/order-rules';
import {
  SELLER_NEW_ORDER_STATUSES,
  SELLER_TODAY_SALES_STATUSES,
} from '@/lib/seller-dashboard';
import type { SellerProfileWrite } from '@/lib/seller-profile';
import {
  STOCK_MOVEMENT_REASONS,
  stockMovementKindForRestock,
  type StockMovementKind,
  type StockMovementSource,
} from '@/lib/stock-ledger';
import type { SocialPostRecord, SocialPostStatus } from '@/lib/social-copy';
import type {
  SocialJobFinish,
  SocialJobRetry,
  SocialPublishJobRecord,
  SocialPublishJobStatus,
} from '@/lib/social-schedule';
import type { SocialDraftRecord } from '@/lib/social-draft';
import {
  AI_DRAFT_OUTBOX_CHANNEL,
  buildAiDraftOutboxPayload,
  type AiDraftDecisionResult,
  type AiDraftRecord,
} from '@/lib/ai-draft';
import {
  estimateParcel,
  quoteShipping,
  type ShippingConfig,
} from '@/lib/shipping';
import { getShippingConfig } from '@/server/shipping/config';
import { normalizePhoneNumber, normalizePostalCode } from '@/lib/validation';
import {
  parsePriceChangePayload,
  parseStockChangePayload,
} from '@/lib/seller-products';
import { SETTLEMENT_ELIGIBLE_ORDER_STATUSES } from '@/lib/seller-settlements';
import { maskIranianIban } from '@/lib/seller-payout-requests';

import {
  toImageRefs,
  toStorefrontCard,
  toVariantView,
  type CommerceRepository,
  type InventoryRow,
  type NewCouponInput,
  type NewOperationalAlert,
  type NewProductGraph,
  type OperationalAlertRecord,
  type OrderDetail,
  type OrderItemView,
  type OrderListItem,
  type OrderNotification,
  type OrderNotificationIntent,
  type OrderStatusHistoryEntry,
  type PaymentAuthorizationRecord,
  type PlaceOrderWriteResult,
  type ProductApprovalDecisionResult,
  type ProductApprovalQueueItem,
  type ProductApprovalRecord,
  type ProductListFilter,
  type ProductListItem,
  type SellerDraftWriteResult,
  type SellerLiveDetailsWriteResult,
  type SellerSettlementRecord,
  type AdminSellerSettlementRow,
  type SellerPayoutRequestRecord,
  type AdminSellerPayoutRequestRow,
  type SellerProductEditor,
  type SellerProductSummaryRow,
  type SellerSocialRequestRecord,
  type StockMovementLedgerRow,
  type StockMovementRecord,
  type StorefrontHeadRow,
} from './repository';

/**
 * D-172 Phase 2/3 — deterministic in-memory repository.
 *
 * This is the TEST DOUBLE that lets the service layer be unit tested without a
 * database (`npm test`). It is deliberately NOT wired into any route: the admin
 * surface never renders invented data, and when `DATABASE_URL` is absent the
 * panel says so instead (see `db-context.ts`).
 *
 * What it models: identity generation, the joins the admin and the storefront
 * read, mutation semantics and the counters — including the checkout write path,
 * so the storefront's rules (price resolution D-024, coupon eligibility, PENDING
 * status) are exercised without PostgreSQL. What it does NOT model: the
 * database's CHECK/UNIQUE constraints and its row locks (those are verified
 * against real PostgreSQL 16 in the migration validation, `drizzle/` + D-172 §6)
 * — so a service test here proves the SERVICE rule, the schema test proves the
 * STORAGE rule, and `placeOrder`'s serialisation of two concurrent buyers is a
 * property of the SQL path that this double cannot demonstrate.
 *
 * The storefront read models are built through the SAME mappers the Postgres
 * implementation uses (`toStorefrontCard`, `toVariantView`), so the double can
 * never disagree with the real read path about a card's price, stock level or
 * image order.
 */
/**
 * D-198 C6 — the same slice the SQL `LIMIT`/`OFFSET` produces.
 *
 * `undefined` keeps the historical "read the whole table" behaviour; the double
 * must not invent a default page size the database does not have.
 */
function sliceWindow<T>(
  rows: readonly T[],
  window: { limit?: number; offset?: number },
): T[] {
  const offset = Math.max(0, window.offset ?? 0);
  if (window.limit === undefined) {
    return rows.slice(offset);
  }
  return rows.slice(offset, offset + Math.max(0, window.limit));
}

export interface MemoryCategorySeed {
  id: string;
  name: string;
  slug: string;
  parentId?: string | null;
  description?: string | null;
  createdAt?: Date;
}

export interface MemoryRepositorySeed {
  categories?: MemoryCategorySeed[];
  productGraphs?: NewProductGraph[];
  orders?: Array<{
    id: string;
    customerName: string;
    customerPhone: string;
    postalCode: string;
    status: OrderStatus;
    /** D-198 A1 — omitted fixtures are legacy ONLINE orders. */
    paymentMethod?: OrderPaymentMethod;
    totalAmount: number;
    discountAmount: number;
    shippingAmount: number;
    carrierId?: string | null;
    carrierName?: string | null;
    trackingCode: string | null;
    shippingAddress: string;
    paymentRefId: string | null;
    createdAt: Date;
    items: Array<{
      sku: string;
      productTitle: string;
      size: string;
      colorName: string;
      quantity: number;
      unitPrice: number;
      /** D-205 commission tests — optional owning seller on a seeded line (default store). */
      sellerId?: string | null;
    }>;
  }>;
  coupons?: Array<Partial<CouponRow> & { code: string }>;
  /**
   * Past audit rows for a seeded order. A fixture must STATE a history it did
   * not replay: the double records what it observes, and inventing a path for a
   * seeded status (was it PENDING first? PAID before SHIPPED?) would be the
   * double lying about the very trail this table exists to make honest. Omit it
   * and the seeded order simply has no trail yet — which is the truth about a
   * fixture that was never walked through the lifecycle.
   */
  history?: MemoryStatusHistorySeed[];
  /**
   * D-205 Phase 0 — seller accounts seeded as one `users` + `sellers` pair
   * each, mirroring `createSellerAccount`. `sellerId`/`userId` are generated
   * when omitted, like the database's `defaultRandom()`.
   */
  sellers?: MemorySellerSeed[];
}

/** D-205 Phase 0 — one seeded seller account (login + shop row). */
export interface MemorySellerSeed {
  sellerId?: string;
  userId?: string;
  phone: string;
  /** Omitted = a placeholder hash no password verifies against. */
  passwordHash?: string;
  shopName: string;
  slug: string;
  status?: SellerStatus;
  /** Omitted = no individual override (NULL → global default applies). */
  commissionPercent?: number | null;
  description?: string | null;
  address?: string | null;
  imagePath?: string | null;
  imageUrl?: string | null;
  createdAt?: Date;
}

/** A seeded audit row; `id` and `createdAt` are generated when omitted. */
export interface MemoryStatusHistorySeed {
  orderId: string;
  fromStatus: OrderStatus | null;
  toStatus: OrderStatus;
  source: OrderStatusSource;
  metadata?: Record<string, unknown> | null;
  createdAt?: Date;
}

/**
 * The write models mint ids the way PostgreSQL does (`defaultRandom()`).
 *
 * A `var-0001`-style id would be a shape the real database can never return, and
 * the service-level `isUuid` refusal would then be exercised against an id space
 * production never has.
 */
function nextId(): string {
  return randomUUID();
}

/** Copies a stored settlement row so callers cannot mutate the ledger snapshot. */
function cloneSellerSettlement(row: SellerSettlementRecord): SellerSettlementRecord {
  return {
    ...row,
    periodStart: new Date(row.periodStart),
    periodEnd: new Date(row.periodEnd),
    reviewedAt: row.reviewedAt === null ? null : new Date(row.reviewedAt),
    paidAt: row.paidAt === null ? null : new Date(row.paidAt),
    createdAt: new Date(row.createdAt),
    updatedAt: new Date(row.updatedAt),
  };
}

/** Copies a stored payout request row and its Date audit fields. */
function cloneSellerPayoutRequest(row: SellerPayoutRequestRecord): SellerPayoutRequestRecord {
  return {
    ...row,
    reviewedAt: row.reviewedAt === null ? null : new Date(row.reviewedAt),
    completedAt: row.completedAt === null ? null : new Date(row.completedAt),
    createdAt: new Date(row.createdAt),
    updatedAt: new Date(row.updatedAt),
  };
}

/** A stored catalog row: the product columns the public read path needs. */
interface MemoryProductRow {
  id: string;
  /** D-205 Phase 0 — `null` is the store's own product. */
  sellerId: string | null;
  title: string;
  slug: string;
  status: ProductStatus;
  basePrice: number;
  discountPrice: number | null;
  categoryId: string;
  categoryName: string;
  descriptionRaw: string;
  descriptionHtml: string;
  metaDescription: string | null;
  fabricType: string;
  season: string;
  careInstructions: string | null;
  spinFrames: string[] | null;
  createdAt: Date;
}

interface MemoryImageRow {
  id: string;
  productId: string;
  storagePath: string;
  publicUrl: string;
  /** D-198 A7 — the generated thumbnail, when the upload produced one. */
  thumbnailPath?: string | null;
  thumbnailUrl?: string | null;
  displayOrder: number;
  isPrimary: boolean;
  variantId: string | null;
}

interface MemoryCustomerRow {
  id: string;
  phoneNumber: string;
  fullName: string;
  address: string;
  postalCode: string;
}

/**
 * The double's stored order line: the public view plus the variant binding a
 * cancellation needs to return stock. PostgreSQL carries the same information in
 * `order_items.variant_id` — here it is spelled out on the row rather than kept
 * in a side table, so the double still has ONE source of truth per order.
 */
type MemoryOrderItem = OrderItemView & {
  variantId: string | null;
  /** D-205 Phase 0 — `null` is the store's own line. */
  sellerId: string | null;
  /** D-205 Phase 3 — the LINE's own seller-facing status (default NEW). */
  sellerStatus: OrderItemSellerStatus;
};

/** D-205 Phase 0 — one seller account (the `users` + `sellers` pair in one row). */
interface MemorySellerRow {
  sellerId: string;
  userId: string;
  phone: string;
  passwordHash: string;
  shopName: string;
  slug: string;
  status: SellerStatus;
  role: UserRole;
  commissionPercent: number | null;
  description: string | null;
  address: string | null;
  imagePath: string | null;
  imageUrl: string | null;
  createdAt: Date;
}

type MemoryOrderRow = Omit<OrderDetail, 'items'> & { items: MemoryOrderItem[] };

/**
 * D-198 Milestone 3 — the memory double's catalog filter, mirroring the SQL:
 * a case-insensitive substring of the title or the slug, then the exact status.
 */
function matchesProductFilter(
  product: { title: string; slug: string; status: ProductStatus; sellerId?: string | null },
  filter: ProductListFilter,
): boolean {
  const search = filter.search?.trim().toLowerCase() ?? '';
  if (search !== '') {
    const haystack = `${product.title} ${product.slug}`.toLowerCase();
    if (!haystack.includes(search)) {
      return false;
    }
  }
  if (filter.status !== undefined && product.status !== filter.status) {
    return false;
  }
  if (filter.sellerId !== undefined && product.sellerId !== filter.sellerId) {
    return false;
  }
  return true;
}

export function createMemoryRepository(seed: MemoryRepositorySeed = {}): CommerceRepository {
  // Mutable because the panel can create a category (§1.1); the seed stays the
  // starting state, exactly like a migrated database with the demo catalog.
  const categories: MemoryCategorySeed[] = [...(seed.categories ?? [
    { id: 'cat-1', name: 'مانتو', slug: 'manto' },
    { id: 'cat-2', name: 'شومیز', slug: 'shomiz' },
  ])];

  let createdAtCursor = new Date('2026-01-01T00:00:00.000Z').getTime();
  const productsTable: MemoryProductRow[] = [];
  const variantsTable: InventoryRow[] = [];
  const imagesTable: MemoryImageRow[] = [];
  const customersTable: MemoryCustomerRow[] = [];

  /**
   * D-205 Phase 0 — seller accounts. One row is the `users` + `sellers` pair
   * the database keeps in two tables per login account, so the double can
   * model the UNIQUE phone/slug refusals and the role the same way.
   */
  const sellersTable: MemorySellerRow[] = (seed.sellers ?? []).map((seller) => ({
    sellerId: seller.sellerId ?? nextId(),
    userId: seller.userId ?? nextId(),
    phone: seller.phone,
    passwordHash: seller.passwordHash ?? 'unverifiable',
    shopName: seller.shopName,
    slug: seller.slug,
    status: seller.status ?? 'PENDING',
    role: 'SELLER',
    commissionPercent: seller.commissionPercent ?? null,
    description: seller.description ?? null,
    address: seller.address ?? null,
    imagePath: seller.imagePath ?? null,
    imageUrl: seller.imageUrl ?? null,
    createdAt: seller.createdAt ?? new Date('2026-07-01T00:00:00.000Z'),
  }));

  /**
   * D-205 Phase 2 — approval requests. Each row is stamped one minute after
   * the last, so "latest" and the queue's oldest-first order never depend on
   * how fast the test ran.
   */
  const approvalsTable: ProductApprovalRecord[] = [];
  const APPROVAL_EPOCH = new Date('2026-08-01T00:00:00.000Z');
  let approvalCursor = 0;

  function nextApprovalTime(): Date {
    approvalCursor += 1;
    return new Date(APPROVAL_EPOCH.getTime() + approvalCursor * 60_000);
  }

  function approvalsFor(productId: string): ProductApprovalRecord[] {
    return approvalsTable
      .filter((row) => row.productId === productId)
      .slice()
      .sort(
        (left, right) =>
          right.createdAt.getTime() - left.createdAt.getTime() ||
          right.id.localeCompare(left.id),
      );
  }

  function pendingApprovalFor(productId: string): ProductApprovalRecord | null {
    return (
      approvalsTable.find(
        (row) => row.productId === productId && row.status === 'PENDING',
      ) ?? null
    );
  }

  /** D-205 Phase 2 — a suspended seller's products are hidden from the storefront. */
  function sellerSuspended(sellerId: string | null): boolean {
    return (
      sellerId !== null &&
      sellersTable.some(
        (seller) => seller.sellerId === sellerId && seller.status === 'SUSPENDED',
      )
    );
  }

  function storefrontVisible(product: MemoryProductRow): boolean {
    return product.status === 'PUBLISHED' && !sellerSuspended(product.sellerId);
  }

  function addProduct(graph: NewProductGraph): { productId: string; variantIds: string[] } {
    const productId = nextId();
    const category = categories.find((entry) => entry.id === graph.product.categoryId);
    createdAtCursor += 60_000;
    productsTable.push({
      id: productId,
      sellerId: graph.product.sellerId ?? null,
      title: graph.product.title,
      slug: graph.product.slug,
      status: graph.product.status,
      basePrice: graph.product.basePrice,
      discountPrice: graph.product.discountPrice,
      categoryId: graph.product.categoryId,
      categoryName: category?.name ?? '',
      descriptionRaw: graph.product.descriptionRaw,
      descriptionHtml: graph.product.descriptionHtml,
      metaDescription: null,
      fabricType: graph.product.fabricType,
      season: graph.product.season,
      careInstructions: graph.product.careInstructions,
      spinFrames:
        Array.isArray(graph.product.spinFrames) && graph.product.spinFrames.length > 0
          ? [...graph.product.spinFrames]
          : null,
      createdAt: new Date(createdAtCursor),
    });
    const variantIds: string[] = [];
    graph.variants.forEach((variant) => {
      const variantId = nextId();
      variantIds.push(variantId);
      variantsTable.push({
        variantId,
        productId,
        productTitle: graph.product.title,
        productSlug: graph.product.slug,
        sku: variant.sku,
        size: variant.size,
        colorName: variant.colorName,
        colorHex: variant.colorHex,
        stockQuantity: variant.stockQuantity,
        priceOverride: variant.priceOverride,
        basePrice: graph.product.basePrice,
        isActive: true,
      });
    });
    graph.images.forEach((image, index) => {
      imagesTable.push({
        id: nextId(),
        productId,
        storagePath: image.storagePath,
        publicUrl: image.publicUrl,
        thumbnailPath: image.thumbnailPath ?? null,
        thumbnailUrl: image.thumbnailUrl ?? null,
        displayOrder: image.displayOrder ?? index,
        isPrimary: image.isPrimary,
        // The write path binds an image to a variant through `variantIndex`
        // (`null` in Phase 2, so this is normally `null` as well).
        variantId: image.variantIndex === null ? null : (variantIds[image.variantIndex] ?? null),
      });
    });
    return { productId, variantIds };
  }

  (seed.productGraphs ?? []).forEach((graph) => {
    addProduct(graph);
  });

  /** One checkout intent id → its order and payload digest, mirroring the unique index. */
  const ordersByIdempotencyKey = new Map<string, { orderId: string; intentHash: string | null }>();

  const ordersTable: MemoryOrderRow[] = (seed.orders ?? []).map((order) => ({
    ...order,
    paymentMethod: order.paymentMethod ?? 'ONLINE',
    carrierId: order.carrierId ?? null,
    carrierName: order.carrierName ?? null,
    itemCount: order.items.reduce((total, item) => total + item.quantity, 0),
    // A seeded order carries no variant binding, so cancelling one restocks
    // nothing — the double cannot invent which variant it was. A seeded line
    // is the store's own unless the fixture labels a seller explicitly.
    items: order.items.map((item) => ({
      ...item,
      id: nextId(),
      variantId: null,
      sellerId: item.sellerId ?? null,
      sellerStatus: 'NEW',
    })),
  }));

  const couponsTable: CouponRow[] = (seed.coupons ?? []).map((coupon) => ({
    id: coupon.id ?? nextId(),
    code: coupon.code,
    discountType: coupon.discountType ?? 'PERCENT',
    discountValue: coupon.discountValue ?? 10,
    minSpend: coupon.minSpend ?? 0,
    expiresAt: coupon.expiresAt ?? null,
    usageLimit: coupon.usageLimit ?? null,
    usedCount: coupon.usedCount ?? 0,
    isActive: coupon.isActive ?? true,
    description: coupon.description ?? null,
    createdAt: coupon.createdAt ?? new Date('2026-01-01T00:00:00.000Z'),
    updatedAt: coupon.updatedAt ?? new Date('2026-01-01T00:00:00.000Z'),
  }));

    /* ------------------------------------------------------- audit trail */

  /** The instant the double's fixtures begin; every generated row steps past it. */
  const HISTORY_EPOCH = new Date('2026-03-01T00:00:00.000Z');

  const statusHistoryTable: OrderStatusHistoryEntry[] = (seed.history ?? []).map((row) => ({
    id: nextId(),
    orderId: row.orderId,
    fromStatus: row.fromStatus,
    toStatus: row.toStatus,
    source: row.source,
    metadata: row.metadata ?? null,
    createdAt: row.createdAt ?? HISTORY_EPOCH,
  }));

  /**
   * §6.1 — the provider authorisation held against an order, keyed by ORDER id.
   *
   * One record per order is what the real table models (three columns on
   * `commerce.orders`), so a second authorisation for the same order supersedes
   * the first here too. It is deliberately NOT a process-wide cache keyed by
   * authority alone: this double is a storage stand-in, and its shape must not
   * teach a caller something the database cannot do.
   */
  const paymentAuthorizationsTable = new Map<string, PaymentAuthorizationRecord>();

  /** Builds the replay answer from the stored row without writing anything. */
  function replayOrderResult(order: MemoryOrderRow): PlaceOrderWriteResult {
    const authorization = paymentAuthorizationsTable.get(order.id) ?? null;
    return {
      ok: true,
      orderId: order.id,
      customerId:
        customersTable.find((entry) => entry.phoneNumber === order.customerPhone)?.id ?? '',
      totals: {
        subtotal: order.totalAmount - order.shippingAmount + order.discountAmount,
        discount: order.discountAmount,
        shipping: order.shippingAmount,
        total: order.totalAmount,
      },
      couponApplied: order.discountAmount > 0,
      status: order.status,
      paymentMethod: order.paymentMethod,
      replayed: true,
      paymentRefId: order.paymentRefId,
      paymentAuthorization: authorization
        ? {
            provider: authorization.provider,
            authority: authorization.authority,
            amount: authorization.amount,
          }
        : null,
    };
  }

  /**
   * §6.2 — the notification outbox.
   *
   * The double models the ONE rule the real table adds that a caller could
   * otherwise get wrong: `(order_id, kind, channel)` is unique, so enqueuing the
   * same announcement twice keeps one row. Ordering and timestamps are synthetic
   * (a fixture's clock must not depend on how fast the test ran), and every
   * enqueued row is due immediately so a dispatch test needs no sleeping.
   */
  const notificationOutboxTable: OrderNotification[] = [];
  const NOTIFICATION_EPOCH = new Date('2026-05-01T00:00:00.000Z');
  let notificationCursor = 0;

  /**
   * B7 social publishing — the local outbox.
   *
   * The double models the ONE storage rule the table adds: `(product_id,
   * channel)` is unique, so queueing the same product again UPDATES its two
   * rows and clears an earlier mock delivery. Nothing here sends anything.
   */
  const socialPostOutboxTable: SocialPostRecord[] = [];
  const SOCIAL_POST_EPOCH = new Date('2026-06-01T00:00:00.000Z');
  let socialPostCursor = 0;

  function nextSocialPostTime(): Date {
    socialPostCursor += 1;
    return new Date(SOCIAL_POST_EPOCH.getTime() + socialPostCursor * 60_000);
  }

  /**
   * D-197 — the scheduled publication queue.
   *
   * The double models the TWO rules the real table adds that a caller could
   * otherwise get wrong: `idempotency_key` is unique (one chain step, one row),
   * and a cancel is a conditional update that only moves a `PENDING` row. No
   * clock is faked here: a job keeps exactly the `scheduledAt` it was given, so
   * a test can assert the stored instant without guessing.
   */
  const socialPublishJobsTable: SocialPublishJobRecord[] = [];

  /**
   * D-197 Phase 2 — the merchant's editable drafts.
   *
   * The double models the THREE storage rules the real table adds: one draft per
   * `(productId, channel)`, staging and approval moving as all-or-nothing pairs,
   * and both conditional on the revision they were granted for. A caller that
   * gets those rules wrong fails here exactly as it would in PostgreSQL.
   */
  const socialDraftsTable: SocialDraftRecord[] = [];

  /** Batch-5b — offline-AI drafts; DRAFT -> APPROVED | REJECTED once, inert. */
  const aiDraftsTable: AiDraftRecord[] = [];

  /**
   * D-205 Phase 4 — the seller's Telegram publish requests.
   *
   * The double models the TWO storage rules the real table adds: the partial
   * unique index (one PENDING request per seller + product + channel) and the
   * conditional decision (a request leaves PENDING exactly once; a retry keeps
   * the first decision and its first reason).
   */
  const sellerSocialRequestsTable: SellerSocialRequestRecord[] = [];

  /** D-205 Phase 5 — immutable settlement ledger snapshots (the memory double). */
  const sellerSettlementsTable: SellerSettlementRecord[] = [];

  /** D-205 Phase 6 Step 1 — payout requests against APPROVED settlements. */
  const sellerPayoutRequestsTable: SellerPayoutRequestRecord[] = [];

  function cloneSellerSocialRequest(row: SellerSocialRequestRecord): SellerSocialRequestRecord {
    return {
      ...row,
      reviewedAt: row.reviewedAt === null ? null : new Date(row.reviewedAt.getTime()),
      createdAt: new Date(row.createdAt.getTime()),
      updatedAt: new Date(row.updatedAt.getTime()),
    };
  }

  /**
   * A draft read is a copy: the caller may hold it after the next write, and a
   * shared array (or Date) would make a stale read change under it.
   */
  function cloneSocialDraft(row: SocialDraftRecord): SocialDraftRecord {
    return {
      ...row,
      hashtags: [...row.hashtags],
      seoKeywords: [...row.seoKeywords],
      imageIds: [...row.imageIds],
      stagedSlot: row.stagedSlot === null ? null : new Date(row.stagedSlot.getTime()),
      approvedAt: row.approvedAt === null ? null : new Date(row.approvedAt.getTime()),
      createdAt: new Date(row.createdAt.getTime()),
      updatedAt: new Date(row.updatedAt.getTime()),
    };
  }

  function cloneAiDraft(row: AiDraftRecord): AiDraftRecord {
    return {
      ...row,
      facts: { ...row.facts },
      approvedAt: row.approvedAt === null ? null : new Date(row.approvedAt.getTime()),
      rejectedAt: row.rejectedAt === null ? null : new Date(row.rejectedAt.getTime()),
      createdAt: new Date(row.createdAt.getTime()),
      updatedAt: new Date(row.updatedAt.getTime()),
    };
  }

  /**
   * D-198 Milestone 2 — durable failure alerts.
   *
   * The double models the ONE storage rule the partial unique index adds: one
   * OPEN row per `dedupeKey`. A second occurrence updates that open row, while
   * a resolved row no longer matches and a later failure opens a new one. No
   * automatic resolution exists here either.
   */
  const operationalAlertsTable: OperationalAlertRecord[] = [];

  function cloneOperationalAlert(row: OperationalAlertRecord): OperationalAlertRecord {
    return {
      ...row,
      metadata: { ...row.metadata },
      lastOccurredAt: new Date(row.lastOccurredAt.getTime()),
      createdAt: new Date(row.createdAt.getTime()),
      updatedAt: new Date(row.updatedAt.getTime()),
      resolvedAt: row.resolvedAt === null ? null : new Date(row.resolvedAt.getTime()),
    };
  }

  /**
   * D-198 Milestone 2 — append-only stock history.
   *
   * The double models the partial unique index for order-driven movements:
   * one reservation, one cancel or one return per order line; a duplicate
   * throws instead of silently appending. Manual adjustments have no order id
   * and may repeat. Timestamps are synthetic and monotonic so "newest first"
   * does not depend on how fast the test ran.
   */
  const stockMovementsTable: StockMovementRecord[] = [];
  const STOCK_MOVEMENT_EPOCH = new Date('2026-07-01T00:00:00.000Z');
  let stockMovementCursor = 0;

  function appendStockMovement(input: {
    variantId: string;
    orderId: string | null;
    movementKind: StockMovementKind;
    quantityDelta: number;
    resultingStock: number;
    source: StockMovementSource;
    reason: string;
  }): StockMovementRecord {
    if (input.orderId !== null && input.movementKind !== 'MANUAL_ADJUST') {
      const duplicate = stockMovementsTable.some(
        (row) =>
          row.orderId === input.orderId &&
          row.variantId === input.variantId &&
          row.movementKind === input.movementKind,
      );
      if (duplicate) {
        throw new Error('order-driven stock movement already posted');
      }
    }
    stockMovementCursor += 1;
    const createdAt = new Date(
      STOCK_MOVEMENT_EPOCH.getTime() + stockMovementCursor * 60_000,
    );
    const row: StockMovementRecord = {
      id: nextId(),
      ...input,
      createdAt,
    };
    stockMovementsTable.push(row);
    return row;
  }

  function ledgerRowOf(row: StockMovementRecord): StockMovementLedgerRow {
    const variant = variantsTable.find((entry) => entry.variantId === row.variantId);
    return {
      ...row,
      productId: variant?.productId ?? '',
      productTitle: variant?.productTitle ?? '',
      sku: variant?.sku ?? '',
      size: variant?.size ?? '',
      colorName: variant?.colorName ?? '',
      createdAt: new Date(row.createdAt.getTime()),
    };
  }

  function enqueueOrderNotifications(
    orderId: string,
    intents: OrderNotificationIntent[],
  ): void {
    for (const intent of intents) {
      const exists = notificationOutboxTable.some(
        (row) =>
          row.orderId === orderId && row.kind === intent.kind && row.channel === intent.channel,
      );
      if (exists) {
        continue;
      }
      notificationCursor += 1;
      const at = new Date(NOTIFICATION_EPOCH.getTime() + notificationCursor * 60_000);
      notificationOutboxTable.push({
        id: nextId(),
        orderId,
        kind: intent.kind,
        channel: intent.channel,
        status: 'PENDING',
        attempts: 0,
        lastError: null,
        providerMessageId: null,
        payload: { orderRef: orderReference(orderId) },
        nextAttemptAt: at,
        createdAt: at,
        updatedAt: at,
        sentAt: null,
      });
    }
  }

  /**
   * Appends one audit row, stamped one minute after the last one written. The
   * clock is deliberately synthetic and monotonic: "oldest first" must be a
   * property of the fixture, not of how fast the machine ran the test.
   */
  function appendStatusHistory(entry: {
    orderId: string;
    fromStatus: OrderStatus | null;
    toStatus: OrderStatus;
    source: OrderStatusSource;
    metadata?: Record<string, unknown> | null;
  }): void {
    const last = statusHistoryTable[statusHistoryTable.length - 1];
    statusHistoryTable.push({
      id: nextId(),
      orderId: entry.orderId,
      fromStatus: entry.fromStatus,
      toStatus: entry.toStatus,
      source: entry.source,
      metadata: entry.metadata ?? null,
      createdAt: new Date((last?.createdAt.getTime() ?? HISTORY_EPOCH.getTime()) + 60_000),
    });
  }

  /* ---------------------------------------------- storefront read plumbing */

  function headOf(product: MemoryProductRow): StorefrontHeadRow {
    return {
      id: product.id,
      slug: product.slug,
      title: product.title,
      categoryName: product.categoryName,
      basePrice: product.basePrice,
      discountPrice: product.discountPrice,
      createdAt: product.createdAt,
    };
  }

  function imageRowsOf(productId: string) {
    return imagesTable
      .filter((image) => image.productId === productId)
      .map((image) => ({
        productId: image.productId,
        publicUrl: image.publicUrl,
        thumbnailUrl: image.thumbnailUrl ?? null,
        displayOrder: image.displayOrder,
        isPrimary: image.isPrimary,
        variantId: image.variantId,
      }));
  }

  function variantRowsOf(productId: string) {
    return variantsTable
      .filter((variant) => variant.productId === productId)
      .map((variant) => ({
        variantId: variant.variantId,
        productId: variant.productId,
        size: variant.size,
        colorName: variant.colorName,
        colorHex: variant.colorHex,
        stockQuantity: variant.stockQuantity,
        priceOverride: variant.priceOverride,
        isActive: variant.isActive,
      }));
  }

  function cardOf(product: MemoryProductRow) {
    return toStorefrontCard(headOf(product), imageRowsOf(product.id), variantRowsOf(product.id));
  }

  function published(): MemoryProductRow[] {
    return productsTable
      .filter((product) => storefrontVisible(product))
      .sort((left, right) => right.createdAt.getTime() - left.createdAt.getTime());
  }

  return {
    async listCategories() {
      return categories.map((category) => ({
        id: category.id,
        name: category.name,
        slug: category.slug,
      }));
    },

    async listCategoryAdminRows() {
      return categories
        .map((category) => ({
          id: category.id,
          name: category.name,
          slug: category.slug,
          parentId: category.parentId ?? null,
          description: category.description ?? null,
          createdAt: category.createdAt ?? new Date('2026-01-01T00:00:00.000Z'),
          productCount: productsTable.filter((product) => product.categoryId === category.id)
            .length,
        }))
        .sort((left, right) => left.name.localeCompare(right.name));
    },

    async findCategoryBySlug(slug) {
      const found = categories.find((category) => category.slug === slug);
      return found === undefined ? null : { id: found.id };
    },

    async createCategory(input) {
      // The UNIQUE constraint, modelled: a duplicate slug answers `null` and the
      // service renders it against the field.
      if (categories.some((category) => category.slug === input.slug)) {
        return null;
      }
      const row: MemoryCategorySeed = {
        id: nextId(),
        name: input.name,
        slug: input.slug,
        description: input.description,
        createdAt: new Date('2026-03-01T00:00:00.000Z'),
      };
      categories.push(row);
      return {
        id: row.id,
        name: row.name,
        slug: row.slug,
        description: row.description ?? null,
        createdAt: row.createdAt ?? new Date('2026-03-01T00:00:00.000Z'),
      };
    },

    async createProductGraph(graph) {
      return addProduct(graph);
    },

    async getProductImageEditor(productId) {
      const product = productsTable.find((row) => row.id === productId);
      if (!product) {
        return null;
      }
      return {
        productId: product.id,
        title: product.title,
        slug: product.slug,
        status: product.status,
        images: imagesTable
          .filter((row) => row.productId === productId)
          .slice()
          .sort((left, right) => left.displayOrder - right.displayOrder)
          .map((row) => ({
            id: row.id,
            storagePath: row.storagePath,
            publicUrl: row.publicUrl,
            thumbnailUrl: row.thumbnailUrl ?? null,
            displayOrder: row.displayOrder,
            isPrimary: row.isPrimary,
          })),
      };
    },

    async findProductIdBySlug(slug) {
      return productsTable.find((row) => row.slug === slug)?.id ?? null;
    },

    async getProductForEdit(productId) {
      const product = productsTable.find((row) => row.id === productId);
      if (!product) {
        return null;
      }
      return {
        id: product.id,
        categoryId: product.categoryId,
        title: product.title,
        slug: product.slug,
        basePrice: product.basePrice,
        discountPrice: product.discountPrice,
        descriptionRaw: product.descriptionRaw,
        descriptionHtml: product.descriptionHtml,
        metaDescription: product.metaDescription,
        fabricType: product.fabricType,
        season: product.season,
        careInstructions: product.careInstructions,
        status: product.status,
        spinFrames: product.spinFrames === null ? null : [...product.spinFrames],
      };
    },

    async updateProductSpinFrames(productId, spinFrames) {
      const product = productsTable.find((row) => row.id === productId);
      if (!product) {
        return false;
      }
      product.spinFrames = [...spinFrames];
      return true;
    },

    async updateProductDetails(productId, input) {
      const product = productsTable.find((row) => row.id === productId);
      if (!product) {
        return { ok: false, reason: 'NOT_FOUND' };
      }
      if (
        productsTable.some(
          (candidate) => candidate.id !== productId && candidate.slug === input.slug,
        )
      ) {
        return { ok: false, reason: 'DUPLICATE_SLUG' };
      }
      if (!categories.some((category) => category.id === input.categoryId)) {
        return { ok: false, reason: 'CATEGORY_NOT_FOUND' };
      }
      product.title = input.title;
      product.slug = input.slug;
      product.categoryId = input.categoryId;
      product.categoryName =
        categories.find((category) => category.id === input.categoryId)?.name ?? product.categoryName;
      product.basePrice = input.basePrice;
      product.discountPrice = input.discountPrice;
      product.descriptionRaw = input.descriptionRaw;
      product.descriptionHtml = input.descriptionHtml;
      product.metaDescription = input.metaDescription;
      product.fabricType = input.fabricType;
      product.season = input.season;
      product.careInstructions = input.careInstructions;
      product.status = input.status;
      // The inventory read joins the product in PostgreSQL; this double stores
      // the display mirrors, so an edit must refresh them to stay faithful.
      for (const variant of variantsTable) {
        if (variant.productId === productId) {
          variant.productTitle = input.title;
          variant.productSlug = input.slug;
          variant.basePrice = input.basePrice;
        }
      }
      return { ok: true };
    },

    async updateProductCopy(productId, input) {
      const product = productsTable.find((row) => row.id === productId);
      if (!product) {
        return false;
      }
      product.descriptionRaw = input.descriptionRaw;
      product.descriptionHtml = input.descriptionHtml;
      product.metaDescription = input.metaDescription;
      return true;
    },

    async queueSocialPosts(productId, posts) {
      const rows: SocialPostRecord[] = [];
      for (const post of posts) {
        const at = nextSocialPostTime();
        const existing = socialPostOutboxTable.find(
          (row) => row.productId === productId && row.channel === post.channel,
        );
        if (existing === undefined) {
          const row: SocialPostRecord = {
            id: nextId(),
            productId,
            channel: post.channel,
            status: 'QUEUED',
            content: post.content,
            payload: { ...post.payload },
            createdAt: at,
            updatedAt: at,
            sentAt: null,
          };
          socialPostOutboxTable.push(row);
          rows.push(row);
          continue;
        }
        existing.content = post.content;
        existing.payload = { ...post.payload };
        existing.status = 'QUEUED';
        existing.updatedAt = at;
        // A fresh queue entry invalidates an earlier mock delivery.
        existing.sentAt = null;
        rows.push(existing);
      }
      return rows;
    },

    async markSocialPostSentMock(id, now = new Date()) {
      const row = socialPostOutboxTable.find((entry) => entry.id === id);
      if (row === undefined) {
        return false;
      }
      const status: SocialPostStatus = 'SENT_MOCK';
      row.status = status;
      row.sentAt = now;
      row.updatedAt = now;
      return true;
    },

    async listSocialPosts(productId) {
      return socialPostOutboxTable
        .filter((row) => row.productId === productId)
        .sort(
          (left, right) =>
            left.createdAt.getTime() - right.createdAt.getTime() ||
            left.channel.localeCompare(right.channel),
        );
    },

    async createSocialPublishJob(input) {
      if (socialPublishJobsTable.some((row) => row.idempotencyKey === input.idempotencyKey)) {
        throw new Error('social publish job idempotency key already exists');
      }
      const at = new Date();
      const status: SocialPublishJobStatus = 'PENDING';
      const row: SocialPublishJobRecord = {
        id: input.id,
        parentJobId: input.parentJobId ?? null,
        productId: input.productId,
        bundleId: input.bundleId ?? null,
        channel: input.channel,
        scheduledAt: new Date(input.scheduledAt.getTime()),
        status,
        repeatCount: input.repeatCount,
        currentIteration: input.currentIteration ?? 1,
        intervalHours: input.intervalHours,
        idempotencyKey: input.idempotencyKey,
        lastError: null,
        lastErrorStack: null,
        attempts: 0,
        deliveryMode: null,
        createdAt: at,
        updatedAt: at,
      };
      socialPublishJobsTable.push(row);
      return row;
    },

    async listPendingSocialPublishJobs(productId) {
      return socialPublishJobsTable
        .filter((row) => row.productId === productId && row.status === 'PENDING')
        .sort(
          (left, right) =>
            left.scheduledAt.getTime() - right.scheduledAt.getTime() ||
            left.createdAt.getTime() - right.createdAt.getTime(),
        );
    },

    async getSocialPublishJob(id) {
      return socialPublishJobsTable.find((entry) => entry.id === id) ?? null;
    },

    async listSocialPublishJobs(productId, limit) {
      return socialPublishJobsTable
        .filter((row) => row.productId === productId)
        .sort(
          (left, right) =>
            right.createdAt.getTime() - left.createdAt.getTime() ||
            right.scheduledAt.getTime() - left.scheduledAt.getTime(),
        )
        .slice(0, Math.max(0, limit));
    },

    async listSocialPublishJobsForProducts(productIds, limit) {
      const ids = new Set(productIds);
      return socialPublishJobsTable
        .filter((row) => ids.has(row.productId))
        .sort(
          (left, right) =>
            right.createdAt.getTime() - left.createdAt.getTime() ||
            right.scheduledAt.getTime() - left.scheduledAt.getTime(),
        )
        .slice(0, Math.max(0, limit));
    },

    async listSocialJobLog({ limit, offset, status, channel }) {
      const matching = socialPublishJobsTable.filter(
        (row) =>
          (status === undefined || row.status === status) &&
          (channel === undefined || row.channel === channel),
      );
      return matching
        .slice()
        .sort(
          (left, right) =>
            right.createdAt.getTime() - left.createdAt.getTime() ||
            right.scheduledAt.getTime() - left.scheduledAt.getTime(),
        )
        .slice(Math.max(0, offset), Math.max(0, offset) + Math.max(0, limit))
        .map((row) => ({
          id: row.id,
          productId: row.productId,
          productTitle:
            productsTable.find((product) => product.id === row.productId)?.title ?? '—',
          channel: row.channel,
          status: row.status,
          scheduledAt: row.scheduledAt,
          currentIteration: row.currentIteration,
          repeatCount: row.repeatCount,
          intervalHours: row.intervalHours,
          attempts: row.attempts,
          deliveryMode: row.deliveryMode ?? null,
          lastError: row.lastError,
          lastErrorStack: row.lastErrorStack,
          createdAt: row.createdAt,
          updatedAt: row.updatedAt,
        }));
    },

    async countSocialJobLog({ status, channel }) {
      return socialPublishJobsTable.filter(
        (row) =>
          (status === undefined || row.status === status) &&
          (channel === undefined || row.channel === channel),
      ).length;
    },

    async cancelSocialPublishJob(id) {
      const row = socialPublishJobsTable.find((entry) => entry.id === id);
      if (row === undefined || row.status !== 'PENDING') {
        return false;
      }
      row.status = 'CANCELLED';
      row.updatedAt = new Date();
      return true;
    },

    async productHasStock(productId) {
      return variantsTable.some(
        (variant) =>
          variant.productId === productId &&
          variant.isActive &&
          variant.stockQuantity > 0,
      );
    },

    async claimDueSocialPublishJobs(limit, now) {
      const due = socialPublishJobsTable
        .filter((row) => row.status === 'PENDING' && row.scheduledAt.getTime() <= now.getTime())
        .sort(
          (left, right) =>
            left.scheduledAt.getTime() - right.scheduledAt.getTime() ||
            left.createdAt.getTime() - right.createdAt.getTime(),
        )
        .slice(0, Math.max(0, limit));
      for (const row of due) {
        row.status = 'RUNNING';
        row.updatedAt = now;
      }
      return due;
    },

    async reclaimStaleSocialPublishJobs(leaseMs, now) {
      const cutoff = now.getTime() - leaseMs;
      const stale = socialPublishJobsTable.filter(
        (row) => row.status === 'RUNNING' && row.updatedAt.getTime() < cutoff,
      );
      for (const row of stale) {
        row.status = 'FAILED';
        row.lastError = 'lease expired; no receipt';
        row.updatedAt = now;
      }
      return stale;
    },

    async finishSocialPublishJob(jobId, finish: SocialJobFinish) {
      const row = socialPublishJobsTable.find((entry) => entry.id === jobId);
      if (row === undefined || row.status !== 'RUNNING') {
        return false;
      }
      row.status = finish.status;
      row.lastError = finish.error ?? null;
      row.lastErrorStack = finish.stack ?? null;
      if (finish.status === 'COMPLETED' && finish.deliveryMode != null) {
        row.deliveryMode = finish.deliveryMode;
      }
      row.updatedAt = new Date();
      if (finish.status === 'COMPLETED' && finish.next != null) {
        const next = finish.next;
        if (socialPublishJobsTable.some((entry) => entry.idempotencyKey === next.idempotencyKey)) {
          throw new Error('social publish job idempotency key already exists');
        }
        const at = new Date();
        const status: SocialPublishJobStatus = 'PENDING';
        socialPublishJobsTable.push({
          id: next.id,
          parentJobId: next.parentJobId ?? null,
          productId: next.productId,
          bundleId: next.bundleId ?? null,
          channel: next.channel,
          scheduledAt: new Date(next.scheduledAt.getTime()),
          status,
          repeatCount: next.repeatCount,
          currentIteration: next.currentIteration ?? 1,
          intervalHours: next.intervalHours,
          idempotencyKey: next.idempotencyKey,
          lastError: null,
          lastErrorStack: null,
          attempts: 0,
          deliveryMode: null,
          createdAt: at,
          updatedAt: at,
        });
      }
      return true;
    },

    async retrySocialPublishJob(jobId, retry: SocialJobRetry) {
      const row = socialPublishJobsTable.find((entry) => entry.id === jobId);
      if (row === undefined || row.status !== 'RUNNING') {
        return false;
      }
      row.status = 'PENDING';
      row.attempts = retry.attempts;
      row.scheduledAt = new Date(retry.scheduledAt.getTime());
      row.lastError = retry.error;
      row.lastErrorStack = retry.stack;
      row.updatedAt = new Date();
      return true;
    },

    async requeueSocialPublishJob(jobId, now: Date) {
      const row = socialPublishJobsTable.find((entry) => entry.id === jobId);
      if (row === undefined || (row.status !== 'FAILED' && row.status !== 'DEAD_LETTER')) {
        return false;
      }
      row.status = 'PENDING';
      row.attempts = 0;
      row.scheduledAt = new Date(now.getTime());
      row.lastError = null;
      row.lastErrorStack = null;
      row.updatedAt = new Date(now.getTime());
      return true;
    },

    async dismissSocialPublishJob(jobId) {
      const row = socialPublishJobsTable.find((entry) => entry.id === jobId);
      if (row === undefined || (row.status !== 'FAILED' && row.status !== 'DEAD_LETTER')) {
        return false;
      }
      row.status = 'CANCELLED';
      row.updatedAt = new Date();
      return true;
    },

    async createSocialDraft(input) {      if (
        socialDraftsTable.some(
          (row) => row.productId === input.productId && row.channel === input.channel,
        )
      ) {
        throw new Error('social draft already exists for this product and channel');
      }
      const at = new Date();
      const row: SocialDraftRecord = {
        id: input.id,
        productId: input.productId,
        channel: input.channel,
        caption: input.caption,
        telegramText: input.telegramText,
        hashtags: [...input.hashtags],
        metaDescription: input.metaDescription,
        seoKeywords: [...input.seoKeywords],
        imageIds: [...input.imageIds],
        aspectRatio: input.aspectRatio,
        revision: 1,
        stagedBundleId: null,
        stagedSlot: null,
        stagedRevision: null,
        approvedRevision: null,
        approvedAt: null,
        approvedBy: null,
        createdBy: input.createdBy,
        createdAt: at,
        updatedAt: at,
      };
      socialDraftsTable.push(row);
      return cloneSocialDraft(row);
    },

    async listSocialDrafts() {
      return socialDraftsTable
        .slice()
        .sort((left, right) => right.updatedAt.getTime() - left.updatedAt.getTime())
        .map((draft) => {
          const product = productsTable.find((row) => row.id === draft.productId);
          return {
            draft: cloneSocialDraft(draft),
            productTitle: product?.title ?? '',
            productSlug: product?.slug ?? '',
            productStatus: product?.status ?? ('DRAFT' as ProductStatus),
          };
        });
    },

    async getSocialDraft(id) {
      const row = socialDraftsTable.find((entry) => entry.id === id);
      return row === undefined ? null : cloneSocialDraft(row);
    },

    async getSocialDraftByProductChannel(productId, channel) {
      const row = socialDraftsTable.find(
        (entry) => entry.productId === productId && entry.channel === channel,
      );
      return row === undefined ? null : cloneSocialDraft(row);
    },

    async updateSocialDraftContent(id, expectedRevision, content) {
      const row = socialDraftsTable.find((entry) => entry.id === id);
      if (row === undefined || row.revision !== expectedRevision) {
        return null;
      }
      row.caption = content.caption;
      row.telegramText = content.telegramText;
      row.hashtags = [...content.hashtags];
      row.metaDescription = content.metaDescription;
      row.seoKeywords = [...content.seoKeywords];
      row.imageIds = [...content.imageIds];
      row.aspectRatio = content.aspectRatio;
      row.revision += 1;
      row.stagedBundleId = null;
      row.stagedSlot = null;
      row.stagedRevision = null;
      row.approvedRevision = null;
      row.approvedAt = null;
      row.approvedBy = null;
      row.updatedAt = new Date();
      return cloneSocialDraft(row);
    },

    async recordSocialDraftStaged(id, input) {
      const row = socialDraftsTable.find((entry) => entry.id === id);
      if (row === undefined || row.revision !== input.revision) {
        return null;
      }
      row.stagedBundleId = input.bundleId;
      row.stagedSlot = new Date(input.slot.getTime());
      row.stagedRevision = input.revision;
      row.updatedAt = new Date();
      return cloneSocialDraft(row);
    },

    async recordSocialDraftApproved(id, input) {
      const row = socialDraftsTable.find((entry) => entry.id === id);
      if (
        row === undefined ||
        row.revision !== input.revision ||
        row.stagedRevision !== input.revision
      ) {
        return null;
      }
      row.approvedRevision = input.revision;
      row.approvedAt = new Date(input.at.getTime());
      row.approvedBy = input.by;
      row.updatedAt = new Date();
      return cloneSocialDraft(row);
    },

    async deleteSocialDraft(id) {
      const index = socialDraftsTable.findIndex((entry) => entry.id === id);
      if (index < 0) {
        return false;
      }
      socialDraftsTable.splice(index, 1);
      return true;
    },

    /* ---------------------------------------------- Batch-5b — AI drafts */

    async createAiDraft(input) {
      const row: AiDraftRecord = {
        id: input.id,
        productId: input.productId,
        text: input.text,
        mode: input.mode,
        facts: { ...input.facts },
        model: input.model,
        status: 'DRAFT',
        createdBy: input.createdBy,
        approvedBy: null,
        approvedAt: null,
        rejectedBy: null,
        rejectedAt: null,
        rejectionReason: null,
        createdAt: new Date(input.createdAt.getTime()),
        updatedAt: new Date(input.updatedAt.getTime()),
      };
      aiDraftsTable.push(row);
      return cloneAiDraft(row);
    },

    async listAiDraftsByProduct(productId) {
      return aiDraftsTable
        .filter((row) => row.productId === productId)
        .slice()
        .sort(
          (left, right) =>
            right.createdAt.getTime() - left.createdAt.getTime() ||
            right.id.localeCompare(left.id),
        )
        .map(cloneAiDraft);
    },

    async getAiDraftById(id) {
      const row = aiDraftsTable.find((entry) => entry.id === id);
      return row === undefined ? null : cloneAiDraft(row);
    },

    async approveAiDraft(id, actor, now = new Date()): Promise<AiDraftDecisionResult> {
      const row = aiDraftsTable.find((entry) => entry.id === id);
      if (row === undefined) {
        return { ok: false, reason: 'NOT_FOUND' };
      }
      if (row.status === 'APPROVED') {
        return { ok: true, applied: false, already: true, draft: cloneAiDraft(row) };
      }
      if (row.status !== 'DRAFT') {
        return { ok: false, reason: 'NOT_DRAFT' };
      }
      const approvedAt = new Date(now.getTime());
      const approved: AiDraftRecord = {
        ...row,
        status: 'APPROVED',
        approvedBy: actor,
        approvedAt,
        updatedAt: approvedAt,
      };
      const payload = buildAiDraftOutboxPayload(approved);
      const existing = socialPostOutboxTable.find(
        (entry) =>
          entry.productId === approved.productId &&
          entry.channel === AI_DRAFT_OUTBOX_CHANNEL,
      );
      if (existing === undefined) {
        socialPostOutboxTable.push({
          id: nextId(),
          productId: approved.productId,
          channel: AI_DRAFT_OUTBOX_CHANNEL,
          status: 'QUEUED',
          content: approved.text,
          payload: { ...payload, facts: { ...payload.facts } },
          createdAt: approvedAt,
          updatedAt: approvedAt,
          sentAt: null,
        });
      } else {
        existing.status = 'QUEUED';
        existing.content = approved.text;
        existing.payload = { ...payload, facts: { ...payload.facts } };
        existing.updatedAt = approvedAt;
        existing.sentAt = null;
      }
      row.status = 'APPROVED';
      row.approvedBy = actor;
      row.approvedAt = approvedAt;
      row.updatedAt = approvedAt;
      return {
        ok: true,
        applied: true,
        already: false,
        draft: cloneAiDraft(row),
      };
    },

    async rejectAiDraft(
      id,
      actor,
      reason,
      now = new Date(),
    ): Promise<AiDraftDecisionResult> {
      const row = aiDraftsTable.find((entry) => entry.id === id);
      if (row === undefined) {
        return { ok: false, reason: 'NOT_FOUND' };
      }
      if (row.status === 'REJECTED') {
        return { ok: true, applied: false, already: true, draft: cloneAiDraft(row) };
      }
      if (row.status !== 'DRAFT') {
        return { ok: false, reason: 'NOT_DRAFT' };
      }
      row.status = 'REJECTED';
      row.rejectedBy = actor;
      row.rejectedAt = new Date(now.getTime());
      row.rejectionReason = reason;
      row.updatedAt = new Date(now.getTime());
      return { ok: true, applied: true, already: false, draft: cloneAiDraft(row) };
    },

    /* ---------------------------------------- D-205 Phase 4 — seller requests */

    async createSellerSocialRequest(input) {
      const duplicate = sellerSocialRequestsTable.some(
        (row) =>
          row.sellerId === input.sellerId &&
          row.productId === input.productId &&
          row.channel === input.channel &&
          row.status === 'PENDING',
      );
      if (duplicate) {
        return null;
      }
      const row: SellerSocialRequestRecord = {
        id: input.id,
        sellerId: input.sellerId,
        productId: input.productId,
        channel: input.channel,
        status: 'PENDING' as SellerSocialRequestStatus,
        reviewedBy: null,
        reviewedAt: null,
        reason: null,
        createdAt: new Date(input.createdAt.getTime()),
        updatedAt: new Date(input.createdAt.getTime()),
      };
      sellerSocialRequestsTable.push(row);
      return cloneSellerSocialRequest(row);
    },

    async listSellerSocialRequests(sellerId, limit = 100) {
      return sellerSocialRequestsTable
        .filter((row) => row.sellerId === sellerId)
        .slice()
        .sort((left, right) => right.createdAt.getTime() - left.createdAt.getTime())
        .slice(0, limit)
        .map((row) => {
          const product = productsTable.find((entry) => entry.id === row.productId);
          return {
            request: cloneSellerSocialRequest(row),
            productTitle: product?.title ?? '',
            productSlug: product?.slug ?? '',
            productStatus: product?.status ?? ('DRAFT' as ProductStatus),
          };
        });
    },

    async getSellerSocialRequest(id) {
      const row = sellerSocialRequestsTable.find((entry) => entry.id === id);
      return row === undefined ? null : cloneSellerSocialRequest(row);
    },

    async listPendingSellerSocialRequests() {
      return sellerSocialRequestsTable
        .filter((row) => row.status === 'PENDING')
        .slice()
        .sort((left, right) => left.createdAt.getTime() - right.createdAt.getTime())
        .map((row) => {
          const product = productsTable.find((entry) => entry.id === row.productId);
          const seller = sellersTable.find((entry) => entry.sellerId === row.sellerId);
          return {
            request: cloneSellerSocialRequest(row),
            product: {
              id: row.productId,
              title: product?.title ?? '',
              slug: product?.slug ?? '',
              status: product?.status ?? ('DRAFT' as ProductStatus),
            },
            seller:
              seller === undefined
                ? null
                : { sellerId: row.sellerId, shopName: seller.shopName, phone: seller.phone },
          };
        });
    },

    async approveSellerSocialRequest(id, reviewedBy, now = new Date()) {
      const row = sellerSocialRequestsTable.find((entry) => entry.id === id);
      if (row === undefined) {
        return { ok: false as const, reason: 'NOT_FOUND' as const };
      }
      if (row.status === 'APPROVED') {
        return { ok: true as const, applied: false, already: true, requestId: id };
      }
      if (row.status !== 'PENDING') {
        return { ok: false as const, reason: 'NOT_PENDING' as const };
      }
      row.status = 'APPROVED';
      row.reviewedBy = reviewedBy;
      row.reviewedAt = new Date(now.getTime());
      row.updatedAt = new Date(now.getTime());
      return { ok: true as const, applied: true, already: false, requestId: id };
    },

    async rejectSellerSocialRequest(id, reviewedBy, reason, now = new Date()) {
      const row = sellerSocialRequestsTable.find((entry) => entry.id === id);
      if (row === undefined) {
        return { ok: false as const, reason: 'NOT_FOUND' as const };
      }
      if (row.status === 'REJECTED') {
        return { ok: true as const, applied: false, already: true, requestId: id };
      }
      if (row.status !== 'PENDING') {
        return { ok: false as const, reason: 'NOT_PENDING' as const };
      }
      row.status = 'REJECTED';
      row.reviewedBy = reviewedBy;
      row.reviewedAt = new Date(now.getTime());
      row.reason = reason;
      row.updatedAt = new Date(now.getTime());
      return { ok: true as const, applied: true, already: false, requestId: id };
    },

    async updateProductDetailsWithImages(productId, input, images) {
      const product = productsTable.find((row) => row.id === productId);
      if (!product) {
        return { ok: false, reason: 'NOT_FOUND' };
      }
      const ownedIds = new Set(
        imagesTable.filter((row) => row.productId === productId).map((row) => row.id),
      );
      if (images.keep.some((entry) => !ownedIds.has(entry.id))) {
        return { ok: false, reason: 'FOREIGN_IMAGE' };
      }

      const updated = await this.updateProductDetails(productId, input);
      if (!updated.ok) {
        return updated;
      }
      const written = await this.replaceProductImages(productId, images);
      if (!written.ok) {
        return {
          ok: false,
          reason: written.reason === 'FOREIGN_IMAGE' ? 'FOREIGN_IMAGE' : 'NOT_FOUND',
        };
      }
      return { ok: true };
    },

    async replaceProductImages(productId, input) {
      const product = productsTable.find((row) => row.id === productId);
      if (!product) {
        return { ok: false, reason: 'PRODUCT_NOT_FOUND' };
      }
      const owned = imagesTable.filter((row) => row.productId === productId);
      const ownedIds = new Set(owned.map((row) => row.id));
      if (input.keep.some((entry) => !ownedIds.has(entry.id))) {
        return { ok: false, reason: 'FOREIGN_IMAGE' };
      }
      const keepIds = new Set(input.keep.map((entry) => entry.id));
      for (let index = imagesTable.length - 1; index >= 0; index -= 1) {
        const row = imagesTable[index]!;
        if (row.productId === productId && !keepIds.has(row.id)) {
          imagesTable.splice(index, 1);
        }
      }
      for (const entry of input.keep) {
        const row = imagesTable.find((candidate) => candidate.id === entry.id);
        if (row) {
          row.displayOrder = entry.displayOrder;
          row.isPrimary = entry.isPrimary;
        }
      }
      for (const entry of input.add) {
        imagesTable.push({
          id: nextId(),
          productId,
          storagePath: entry.storagePath,
          publicUrl: entry.publicUrl,
          thumbnailPath: entry.thumbnailPath ?? null,
          thumbnailUrl: entry.thumbnailUrl ?? null,
          displayOrder: entry.displayOrder,
          isPrimary: entry.isPrimary,
          variantId: null,
        });
      }
      return {
        ok: true,
        imageIds: imagesTable
          .filter((row) => row.productId === productId)
          .slice()
          .sort((left, right) => left.displayOrder - right.displayOrder)
          .map((row) => row.id),
      };
    },

    async listProducts(window = {}, filter = {}): Promise<ProductListItem[]> {
      return sliceWindow(
        productsTable
          .filter((product) => matchesProductFilter(product, filter))
          .map((product) => ({
            id: product.id,
            title: product.title,
            slug: product.slug,
            status: product.status,
            basePrice: product.basePrice,
            discountPrice: product.discountPrice,
            variantCount: variantsTable.filter((row) => row.productId === product.id).length,
            imageCount: imagesTable.filter((row) => row.productId === product.id).length,
          })),
        window,
      );
    },

    /* ------------------------------------------- D-205 Phase 0 — seller scope */

    async listSellerProducts(sellerId, window = {}): Promise<ProductListItem[]> {
      // The SAME filter as the SQL: `seller_id = sellerId`, so store-owned
      // products (`sellerId === null`) and every other seller's are excluded.
      return sliceWindow(
        productsTable
          .filter((product) => product.sellerId === sellerId)
          .map((product) => ({
            id: product.id,
            title: product.title,
            slug: product.slug,
            status: product.status,
            basePrice: product.basePrice,
            discountPrice: product.discountPrice,
            variantCount: variantsTable.filter((row) => row.productId === product.id).length,
            imageCount: imagesTable.filter((row) => row.productId === product.id).length,
          })),
        window,
      );
    },

    async createSellerAccount(input) {
      // The UNIQUE phone and UNIQUE slug, modelled: either collision answers
      // `null` and writes nothing, exactly like the rolled-back transaction.
      if (
        sellersTable.some((row) => row.phone === input.phone) ||
        sellersTable.some((row) => row.slug === input.slug)
      ) {
        return null;
      }
      const sellerId = nextId();
      const userId = nextId();
      sellersTable.push({
        sellerId,
        userId,
        phone: input.phone,
        passwordHash: input.passwordHash,
        shopName: input.shopName,
        slug: input.slug,
        status: 'PENDING',
        role: 'SELLER',
        commissionPercent: input.commissionPercent ?? null,
        description: null,
        address: null,
        imagePath: null,
        imageUrl: null,
        createdAt: new Date('2026-07-01T00:00:00.000Z'),
      });
      return { sellerId, userId, status: 'PENDING' };
    },

    async findSellerLogin(phone) {
      const row = sellersTable.find((seller) => seller.phone === phone);
      if (!row) {
        return null;
      }
      return {
        sellerId: row.sellerId,
        userId: row.userId,
        shopName: row.shopName,
        status: row.status,
        role: row.role,
        passwordHash: row.passwordHash,
        commissionPercent: row.commissionPercent,
      };
    },

    async getSellerSessionRecord(sellerId) {
      const row = sellersTable.find((seller) => seller.sellerId === sellerId);
      if (!row) {
        return null;
      }
      return {
        sellerId: row.sellerId,
        userId: row.userId,
        shopName: row.shopName,
        status: row.status,
        role: row.role,
      };
    },

    async getSellerProductForEdit(sellerId, productId) {
      // Ownership is part of the lookup: another seller's product (and a
      // store-owned one) is indistinguishable from an unknown id.
      const product = productsTable.find(
        (row) => row.id === productId && row.sellerId === sellerId,
      );
      if (!product) {
        return null;
      }
      return {
        id: product.id,
        categoryId: product.categoryId,
        title: product.title,
        slug: product.slug,
        basePrice: product.basePrice,
        discountPrice: product.discountPrice,
        descriptionRaw: product.descriptionRaw,
        descriptionHtml: product.descriptionHtml,
        metaDescription: product.metaDescription,
        fabricType: product.fabricType,
        season: product.season,
        careInstructions: product.careInstructions,
        status: product.status,
        spinFrames: product.spinFrames === null ? null : [...product.spinFrames],
      };
    },

    async updateSellerProductDetails(sellerId, productId, input) {
      const product = productsTable.find(
        (row) => row.id === productId && row.sellerId === sellerId,
      );
      if (!product) {
        return { ok: false, reason: 'NOT_FOUND' };
      }
      if (
        productsTable.some(
          (candidate) => candidate.id !== productId && candidate.slug === input.slug,
        )
      ) {
        return { ok: false, reason: 'DUPLICATE_SLUG' };
      }
      if (!categories.some((category) => category.id === input.categoryId)) {
        return { ok: false, reason: 'CATEGORY_NOT_FOUND' };
      }
      product.title = input.title;
      product.slug = input.slug;
      product.categoryId = input.categoryId;
      product.categoryName =
        categories.find((category) => category.id === input.categoryId)?.name ??
        product.categoryName;
      product.basePrice = input.basePrice;
      product.discountPrice = input.discountPrice;
      product.descriptionRaw = input.descriptionRaw;
      product.descriptionHtml = input.descriptionHtml;
      product.metaDescription = input.metaDescription;
      product.fabricType = input.fabricType;
      product.season = input.season;
      product.careInstructions = input.careInstructions;
      product.status = input.status;
      for (const variant of variantsTable) {
        if (variant.productId === productId) {
          variant.productTitle = input.title;
          variant.productSlug = input.slug;
          variant.basePrice = input.basePrice;
        }
      }
      return { ok: true };
    },

    async listSellerOrders(sellerId, window = {}): Promise<OrderListItem[]> {
      // Orders holding at least one of the seller's lines; `itemCount` is the
      // seller's OWN quantities only, mirroring the filtered SQL join.
      return sliceWindow(
        ordersTable
          .filter((order) => order.items.some((item) => item.sellerId === sellerId))
          .map((order) => ({
            id: order.id,
            customerName: order.customerName,
            customerPhone: order.customerPhone,
            status: order.status,
            paymentMethod: order.paymentMethod,
            totalAmount: order.totalAmount,
            discountAmount: order.discountAmount,
            shippingAmount: order.shippingAmount,
            carrierId: order.carrierId,
            carrierName: order.carrierName,
            trackingCode: order.trackingCode,
            itemCount: order.items
              .filter((item) => item.sellerId === sellerId)
              .reduce((total, item) => total + item.quantity, 0),
            createdAt: order.createdAt,
          })),
        window,
      );
    },

    async getSellerOrderDetail(sellerId, orderId) {
      const order = ordersTable.find((entry) => entry.id === orderId);
      if (!order) {
        return null;
      }
      const items = order.items.filter((item) => item.sellerId === sellerId);
      if (items.length === 0) {
        return null;
      }
      return {
        ...order,
        itemCount: items.reduce((total, item) => total + item.quantity, 0),
        items,
      };
    },

    async updateSellerOrderTracking(sellerId, orderId, trackingCode) {
      const order = ordersTable.find((entry) => entry.id === orderId);
      if (!order || !order.items.some((item) => item.sellerId === sellerId)) {
        return false;
      }
      order.trackingCode = trackingCode;
      return true;
    },

    async updateSellerOrderItemStatus(sellerId, orderId, itemId, from, to) {
      // Mirrors the SQL WHERE: the line must be one of the seller's OWN in
      // THAT order and still in the `from` state; only `sellerStatus` moves.
      const order = ordersTable.find((entry) => entry.id === orderId);
      const item = order?.items.find(
        (entry) => entry.id === itemId && entry.sellerId === sellerId,
      );
      if (!order || !item) {
        return { ok: false as const, reason: 'NOT_FOUND' as const };
      }
      if (item.sellerStatus !== from) {
        return { ok: false as const, reason: 'STALE' as const };
      }
      item.sellerStatus = to;
      return { ok: true as const };
    },

    /* ------------------------------------------- D-205 Phase 2 — seller products */

    async listSellerProductSummaries(sellerId): Promise<SellerProductSummaryRow[]> {
      return productsTable
        .filter((product) => product.sellerId === sellerId && product.status !== 'ARCHIVED')
        .slice()
        .sort((left, right) => right.createdAt.getTime() - left.createdAt.getTime())
        .map((product) => {
          const approvals = approvalsFor(product.id);
          const images = imagesTable
            .filter((image) => image.productId === product.id)
            .slice()
            .sort(
              (left, right) =>
                Number(right.isPrimary) - Number(left.isPrimary) ||
                left.displayOrder - right.displayOrder ||
                left.id.localeCompare(right.id),
            );
          const variants = variantsTable.filter((variant) => variant.productId === product.id);
          return {
            id: product.id,
            title: product.title,
            slug: product.slug,
            status: product.status,
            basePrice: product.basePrice,
            discountPrice: product.discountPrice,
            variantCount: variants.length,
            stockTotal: variants.reduce((sum, variant) => sum + variant.stockQuantity, 0),
            primaryImageUrl: images[0]?.publicUrl ?? null,
            pendingApproval: approvals.find((approval) => approval.status === 'PENDING') ?? null,
            latestApproval: approvals[0] ?? null,
          };
        });
    },

    async getSellerProductEditor(sellerId, productId): Promise<SellerProductEditor | null> {
      const product = productsTable.find(
        (row) => row.id === productId && row.sellerId === sellerId,
      );
      if (!product || product.sellerId === null) {
        return null;
      }
      const approvals = approvalsFor(productId);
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
        variants: variantsTable
          .filter((variant) => variant.productId === productId)
          .slice()
          .sort(
            (left, right) =>
              left.colorName.localeCompare(right.colorName) ||
              left.size.localeCompare(right.size),
          )
          .map((variant) => ({
            id: variant.variantId,
            sku: variant.sku,
            colorName: variant.colorName,
            colorHex: variant.colorHex,
            size: variant.size,
            stockQuantity: variant.stockQuantity,
            priceOverride: variant.priceOverride,
            isActive: variant.isActive,
          })),
        images: imagesTable
          .filter((image) => image.productId === productId)
          .slice()
          .sort(
            (left, right) =>
              left.displayOrder - right.displayOrder || left.id.localeCompare(right.id),
          )
          .map((image) => ({
            id: image.id,
            storagePath: image.storagePath,
            publicUrl: image.publicUrl,
            thumbnailPath: image.thumbnailPath ?? null,
            thumbnailUrl: image.thumbnailUrl ?? null,
            displayOrder: image.displayOrder,
            isPrimary: image.isPrimary,
          })),
        pendingApproval: approvals.find((approval) => approval.status === 'PENDING') ?? null,
        latestApproval: approvals[0] ?? null,
      };
    },

    async updateSellerDraftProduct(sellerId, productId, input): Promise<SellerDraftWriteResult> {
      const product = productsTable.find(
        (row) => row.id === productId && row.sellerId === sellerId,
      );
      if (!product) {
        return { ok: false, reason: 'NOT_FOUND' };
      }
      if (product.status !== 'DRAFT') {
        return { ok: false, reason: 'NOT_DRAFT' };
      }
      if (pendingApprovalFor(productId)) {
        return { ok: false, reason: 'PENDING_APPROVAL' };
      }
      if (!categories.some((category) => category.id === input.categoryId)) {
        return { ok: false, reason: 'CATEGORY_NOT_FOUND' };
      }
      const oldVariantIds = new Set(
        variantsTable
          .filter((variant) => variant.productId === productId)
          .map((variant) => variant.variantId),
      );
      if (
        ordersTable.some((order) =>
          order.items.some(
            (item) => item.variantId !== null && oldVariantIds.has(item.variantId),
          ),
        )
      ) {
        return { ok: false, reason: 'HAS_ORDERS' };
      }
      if (
        input.variants.some((variant) =>
          variantsTable.some(
            (row) => row.productId !== productId && row.sku === variant.sku,
          ),
        )
      ) {
        return { ok: false, reason: 'DUPLICATE_SKU' };
      }

      product.categoryId = input.categoryId;
      product.categoryName =
        categories.find((category) => category.id === input.categoryId)?.name ??
        product.categoryName;
      product.title = input.title;
      product.basePrice = input.basePrice;
      product.descriptionRaw = input.descriptionRaw;
      product.descriptionHtml = input.descriptionHtml;
      product.fabricType = input.fabricType;
      product.season = input.season;

      for (let index = variantsTable.length - 1; index >= 0; index -= 1) {
        const entry = variantsTable[index];
        if (entry !== undefined && entry.productId === productId) {
          variantsTable.splice(index, 1);
        }
      }
      for (let index = imagesTable.length - 1; index >= 0; index -= 1) {
        const entry = imagesTable[index];
        if (entry !== undefined && entry.productId === productId) {
          imagesTable.splice(index, 1);
        }
      }

      const variantIds: string[] = [];
      for (const variant of input.variants) {
        const variantId = nextId();
        variantIds.push(variantId);
        variantsTable.push({
          variantId,
          productId,
          productTitle: input.title,
          productSlug: product.slug,
          sku: variant.sku,
          size: variant.size,
          colorName: variant.colorName,
          colorHex: variant.colorHex,
          stockQuantity: variant.stockQuantity,
          priceOverride: variant.priceOverride,
          basePrice: input.basePrice,
          isActive: variant.isActive,
        });
      }
      for (const image of input.images) {
        imagesTable.push({
          id: nextId(),
          productId,
          storagePath: image.storagePath,
          publicUrl: image.publicUrl,
          thumbnailPath: image.thumbnailPath,
          thumbnailUrl: image.thumbnailUrl,
          displayOrder: image.displayOrder,
          isPrimary: image.isPrimary,
          variantId: null,
        });
      }
      return { ok: true, variantIds };
    },

    async deleteSellerDraftProduct(sellerId, productId) {
      const index = productsTable.findIndex(
        (row) => row.id === productId && row.sellerId === sellerId && row.status === 'DRAFT',
      );
      if (index === -1) {
        return false;
      }
      if (pendingApprovalFor(productId)) {
        return false;
      }
      const variantIds = new Set(
        variantsTable
          .filter((variant) => variant.productId === productId)
          .map((variant) => variant.variantId),
      );
      if (
        ordersTable.some((order) =>
          order.items.some(
            (item) => item.variantId !== null && variantIds.has(item.variantId),
          ),
        )
      ) {
        return false;
      }
      productsTable.splice(index, 1);
      for (let i = variantsTable.length - 1; i >= 0; i -= 1) {
        const entry = variantsTable[i];
        if (entry !== undefined && entry.productId === productId) {
          variantsTable.splice(i, 1);
        }
      }
      for (let i = imagesTable.length - 1; i >= 0; i -= 1) {
        const entry = imagesTable[i];
        if (entry !== undefined && entry.productId === productId) {
          imagesTable.splice(i, 1);
        }
      }
      for (let i = approvalsTable.length - 1; i >= 0; i -= 1) {
        const entry = approvalsTable[i];
        if (entry !== undefined && entry.productId === productId) {
          approvalsTable.splice(i, 1);
        }
      }
      for (let i = aiDraftsTable.length - 1; i >= 0; i -= 1) {
        const entry = aiDraftsTable[i];
        if (entry !== undefined && entry.productId === productId) {
          aiDraftsTable.splice(i, 1);
        }
      }
      return true;
    },

    async updateSellerLiveDetails(sellerId, productId, input): Promise<SellerLiveDetailsWriteResult> {
      const product = productsTable.find(
        (row) => row.id === productId && row.sellerId === sellerId,
      );
      if (!product) {
        return { ok: false, reason: 'NOT_FOUND' };
      }
      if (product.status !== 'PUBLISHED') {
        return { ok: false, reason: 'NOT_LIVE' };
      }
      if (pendingApprovalFor(productId)) {
        return { ok: false, reason: 'PENDING_APPROVAL' };
      }
      if (!categories.some((category) => category.id === input.categoryId)) {
        return { ok: false, reason: 'CATEGORY_NOT_FOUND' };
      }
      product.categoryId = input.categoryId;
      product.categoryName =
        categories.find((category) => category.id === input.categoryId)?.name ??
        product.categoryName;
      product.title = input.title;
      product.descriptionRaw = input.descriptionRaw;
      product.descriptionHtml = input.descriptionHtml;
      product.fabricType = input.fabricType;
      product.season = input.season;
      for (const variant of variantsTable) {
        if (variant.productId === productId) {
          variant.productTitle = input.title;
        }
      }
      for (let i = imagesTable.length - 1; i >= 0; i -= 1) {
        const entry = imagesTable[i];
        if (entry !== undefined && entry.productId === productId) {
          imagesTable.splice(i, 1);
        }
      }
      for (const image of input.images) {
        imagesTable.push({
          id: nextId(),
          productId,
          storagePath: image.storagePath,
          publicUrl: image.publicUrl,
          thumbnailPath: image.thumbnailPath,
          thumbnailUrl: image.thumbnailUrl,
          displayOrder: image.displayOrder,
          isPrimary: image.isPrimary,
          variantId: null,
        });
      }
      return { ok: true };
    },

    /* ------------------------------------------- D-205 Phase 2 — approvals */

    async createProductApproval(input) {
      if (pendingApprovalFor(input.productId)) {
        return null;
      }
      const row: ProductApprovalRecord = {
        id: nextId(),
        productId: input.productId,
        action: input.action,
        status: 'PENDING',
        reviewedBy: null,
        reviewedAt: null,
        reason: null,
        payload: input.payload ?? null,
        createdAt: nextApprovalTime(),
      };
      approvalsTable.push(row);
      return { ...row };
    },

    async getProductApproval(id) {
      const row = approvalsTable.find((entry) => entry.id === id);
      return row ? { ...row } : null;
    },

    async listPendingProductApprovals(): Promise<ProductApprovalQueueItem[]> {
      const pending = approvalsTable
        .filter((row) => row.status === 'PENDING')
        .slice()
        .sort(
          (left, right) =>
            left.createdAt.getTime() - right.createdAt.getTime() ||
            left.id.localeCompare(right.id),
        );
      const items: ProductApprovalQueueItem[] = [];
      for (const approval of pending) {
        const product = productsTable.find((entry) => entry.id === approval.productId);
        // Same rule as the SQL: every PENDING approval is listed, store-owned
        // products included with a null seller.
        if (!product) {
          continue;
        }
        const sellerRow =
          product.sellerId === null
            ? null
            : (sellersTable.find((seller) => seller.sellerId === product.sellerId) ?? null);
        items.push({
          approval: { ...approval },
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
          seller: sellerRow
            ? {
                sellerId: sellerRow.sellerId,
                shopName: sellerRow.shopName,
                phone: sellerRow.phone,
              }
            : null,
          images: imagesTable
            .filter((image) => image.productId === product.id)
            .slice()
            .sort(
              (left, right) =>
                Number(right.isPrimary) - Number(left.isPrimary) ||
                left.displayOrder - right.displayOrder,
            )
            .map((image) => ({
              publicUrl: image.publicUrl,
              thumbnailUrl: image.thumbnailUrl ?? null,
              isPrimary: image.isPrimary,
            })),
          variants: variantsTable
            .filter((variant) => variant.productId === product.id)
            .slice()
            .sort(
              (left, right) =>
                left.colorName.localeCompare(right.colorName) ||
                left.size.localeCompare(right.size),
            )
            .map((variant) => ({
              id: variant.variantId,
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

    async approveProductApproval(id, reviewedBy, now = new Date()): Promise<ProductApprovalDecisionResult> {
      const approval = approvalsTable.find((row) => row.id === id);
      if (!approval) {
        return { ok: false, reason: 'NOT_FOUND' };
      }
      if (approval.status === 'APPROVED') {
        return {
          ok: true,
          applied: false,
          already: true,
          approvalId: approval.id,
          productId: approval.productId,
          action: approval.action,
        };
      }
      if (approval.status !== 'PENDING') {
        return { ok: false, reason: 'NOT_PENDING' };
      }
      const product = productsTable.find((row) => row.id === approval.productId);
      if (!product) {
        return { ok: false, reason: 'PRODUCT_MISSING' };
      }
      if (product.sellerId === null) {
        return { ok: false, reason: 'NOT_SELLER_PRODUCT' };
      }

      if (approval.action === 'CREATE') {
        if (product.status === 'ARCHIVED') {
          return { ok: false, reason: 'NOT_APPLICABLE' };
        }
        product.status = 'PUBLISHED';
      } else if (approval.action === 'EDIT_PRICE') {
        const payload = parsePriceChangePayload(approval.payload);
        if (payload === null) {
          return { ok: false, reason: 'INVALID_PAYLOAD' };
        }
        product.basePrice = payload.basePrice;
        for (const variant of variantsTable) {
          if (variant.productId === product.id) {
            variant.basePrice = payload.basePrice;
          }
        }
      } else if (approval.action === 'EDIT_STOCK') {
        const payload = parseStockChangePayload(approval.payload);
        if (payload === null) {
          return { ok: false, reason: 'INVALID_PAYLOAD' };
        }
        const targets = payload.items.map((item) => ({
          item,
          variant: variantsTable.find(
            (variant) =>
              variant.variantId === item.variantId && variant.productId === product.id,
          ),
        }));
        if (targets.some((target) => target.variant === undefined)) {
          return { ok: false, reason: 'INVALID_PAYLOAD' };
        }
        for (const { item, variant } of targets) {
          if (!variant) {
            continue;
          }
          const delta = item.stockQuantity - variant.stockQuantity;
          variant.stockQuantity = item.stockQuantity;
          if (delta !== 0) {
            appendStockMovement({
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
        product.status = 'ARCHIVED';
      }

      approval.status = 'APPROVED';
      approval.reviewedBy = reviewedBy;
      approval.reviewedAt = now;
      return {
        ok: true,
        applied: true,
        already: false,
        approvalId: id,
        productId: product.id,
        action: approval.action,
      };
    },

    async rejectProductApproval(id, reviewedBy, reason, now = new Date()): Promise<ProductApprovalDecisionResult> {
      const approval = approvalsTable.find((row) => row.id === id);
      if (!approval) {
        return { ok: false, reason: 'NOT_FOUND' };
      }
      if (approval.status === 'REJECTED') {
        return {
          ok: true,
          applied: false,
          already: true,
          approvalId: approval.id,
          productId: approval.productId,
          action: approval.action,
        };
      }
      if (approval.status !== 'PENDING') {
        return { ok: false, reason: 'NOT_PENDING' };
      }
      const product = productsTable.find((row) => row.id === approval.productId);
      if (!product) {
        return { ok: false, reason: 'PRODUCT_MISSING' };
      }
      if (product.sellerId === null) {
        return { ok: false, reason: 'NOT_SELLER_PRODUCT' };
      }
      if (reason.trim() === '') {
        return { ok: false, reason: 'INVALID_REASON' };
      }
      approval.status = 'REJECTED';
      approval.reviewedBy = reviewedBy;
      approval.reviewedAt = now;
      approval.reason = reason.trim();
      return {
        ok: true,
        applied: true,
        already: false,
        approvalId: id,
        productId: product.id,
        action: approval.action,
      };
    },

    /* ------------------------------------------- D-205 Phase 1 — profile + stats */

    async getSellerProfile(sellerId) {
      const row = sellersTable.find((seller) => seller.sellerId === sellerId);
      if (!row) {
        return null;
      }
      return {
        sellerId: row.sellerId,
        shopName: row.shopName,
        slug: row.slug,
        phone: row.phone,
        status: row.status,
        commissionPercent: row.commissionPercent,
        description: row.description,
        address: row.address,
        imagePath: row.imagePath,
        imageUrl: row.imageUrl,
      };
    },

    async updateSellerProfile(sellerId, input: SellerProfileWrite) {
      // Only the four profile columns change; slug/phone/status/commission and
      // every other seller's row are untouched (`id = sellerId`).
      const row = sellersTable.find((seller) => seller.sellerId === sellerId);
      if (!row) {
        return false;
      }
      row.shopName = input.shopName;
      row.address = input.address;
      row.description = input.description;
      row.imagePath = input.imagePath;
      row.imageUrl = input.imageUrl;
      return true;
    },

    async listSellerCommissionSettings() {
      return sellersTable
        .map((seller) => ({
          sellerId: seller.sellerId,
          shopName: seller.shopName,
          commissionPercent: seller.commissionPercent,
        }))
        .sort((left, right) => left.shopName.localeCompare(right.shopName));
    },

    async updateSellerCommissionPercent(sellerId, commissionPercent) {
      const row = sellersTable.find((seller) => seller.sellerId === sellerId);
      if (!row) {
        return null;
      }
      row.commissionPercent = commissionPercent;
      return {
        sellerId: row.sellerId,
        shopName: row.shopName,
        commissionPercent: row.commissionPercent,
      };
    },

    async getSellerDashboardStats(sellerId, window) {
      // The same three rules as the SQL: own lines only, revenue statuses only
      // inside the Tehran day window / PENDING|PAID for new orders, and the
      // inverse of the storefront's in-stock rule for published own products.
      let todaySales = 0;
      for (const order of ordersTable) {
        const at = order.createdAt.getTime();
        if (at < window.start.getTime() || at >= window.end.getTime()) {
          continue;
        }
        if (!SELLER_TODAY_SALES_STATUSES.includes(order.status)) {
          continue;
        }
        for (const item of order.items) {
          if (item.sellerId !== sellerId) {
            continue;
          }
          todaySales += item.quantity * item.unitPrice;
        }
      }

      const newOrders = ordersTable.filter(
        (order) =>
          SELLER_NEW_ORDER_STATUSES.includes(order.status) &&
          order.items.some((item) => item.sellerId === sellerId),
      ).length;

      const outOfStockProducts = productsTable.filter(
        (product) =>
          product.sellerId === sellerId &&
          product.status === 'PUBLISHED' &&
          !variantsTable.some(
            (variant) =>
              variant.productId === product.id &&
              variant.isActive &&
              variant.stockQuantity > 0,
          ),
      ).length;

      return { todaySales, newOrders, outOfStockProducts };
    },

    /* ------------------------------------------- D-205 Phase 5 — seller settlements */

    async listEligibleSellerSalesForSettlement(periodStart, periodEnd) {
      // Same rule as the SQL: own lines only on PAID/PROCESSING/SHIPPED/
      // DELIVERED orders whose created_at is in the half-open period. A seller
      // with no eligible line never appears in the map.
      const startMs = periodStart.getTime();
      const endMs = periodEnd.getTime();
      const totals = new Map<string, number>();
      for (const order of ordersTable) {
        const createdAt = order.createdAt.getTime();
        if (createdAt < startMs || createdAt >= endMs) {
          continue;
        }
        if (!SETTLEMENT_ELIGIBLE_ORDER_STATUSES.includes(order.status)) {
          continue;
        }
        for (const item of order.items) {
          if (item.sellerId === null) {
            continue;
          }
          totals.set(
            item.sellerId,
            (totals.get(item.sellerId) ?? 0) + item.quantity * item.unitPrice,
          );
        }
      }
      return [...totals.entries()]
        .map(([sellerId, grossAmount]) => ({ sellerId, grossAmount }))
        .sort((left, right) => left.sellerId.localeCompare(right.sellerId));
    },

    async createSellerSettlementIfAbsent(input) {
      const existing = sellerSettlementsTable.find(
        (row) =>
          row.sellerId === input.sellerId &&
          row.periodStart.getTime() === input.periodStart.getTime() &&
          row.periodEnd.getTime() === input.periodEnd.getTime(),
      );
      if (existing !== undefined) {
        return { created: false, settlement: cloneSellerSettlement(existing) };
      }
      const now = new Date();
      const row: SellerSettlementRecord = {
        id: nextId(),
        sellerId: input.sellerId,
        periodStart: new Date(input.periodStart),
        periodEnd: new Date(input.periodEnd),
        grossAmount: input.grossAmount,
        commissionRatePercent: input.commissionRatePercent,
        commissionAmount: input.commissionAmount,
        payableAmount: input.payableAmount,
        currency: input.currency,
        status: 'PENDING',
        reviewedBy: null,
        reviewedAt: null,
        rejectionReason: null,
        paidAt: null,
        paidBy: null,
        createdAt: now,
        updatedAt: now,
      };
      sellerSettlementsTable.push(row);
      return { created: true, settlement: cloneSellerSettlement(row) };
    },

    async listSellerSettlements(sellerId) {
      // Ownership is part of the filter: another seller's rows are absent.
      return sellerSettlementsTable
        .filter((row) => row.sellerId === sellerId)
        .sort(
          (left, right) =>
            right.periodStart.getTime() - left.periodStart.getTime() ||
            right.createdAt.getTime() - left.createdAt.getTime(),
        )
        .map(cloneSellerSettlement);
    },

    async getSellerSettlement(sellerId, settlementId) {
      const row = sellerSettlementsTable.find(
        (entry) => entry.id === settlementId && entry.sellerId === sellerId,
      );
      return row === undefined ? null : cloneSellerSettlement(row);
    },

    async listSellerSettlementsForAdmin(filter = {}) {
      return sellerSettlementsTable
        .filter(
          (row) =>
            (filter.status === undefined || row.status === filter.status) &&
            (filter.sellerId === undefined || row.sellerId === filter.sellerId),
        )
        .sort(
          (left, right) =>
            right.periodStart.getTime() - left.periodStart.getTime() ||
            right.createdAt.getTime() - left.createdAt.getTime(),
        )
        .map((row): AdminSellerSettlementRow => ({
          ...cloneSellerSettlement(row),
          sellerShopName:
            sellersTable.find((seller) => seller.sellerId === row.sellerId)?.shopName ?? '',
        }));
    },

    async listSellerShops() {
      return sellersTable
        .map((seller) => ({ sellerId: seller.sellerId, shopName: seller.shopName }))
        .sort((left, right) => left.shopName.localeCompare(right.shopName));
    },

    async getSellerSettlementById(settlementId) {
      const row = sellerSettlementsTable.find((entry) => entry.id === settlementId);
      return row === undefined ? null : cloneSellerSettlement(row);
    },

    async approveSellerSettlement(settlementId, reviewedBy, reviewedAt) {
      const row = sellerSettlementsTable.find(
        (entry) => entry.id === settlementId && entry.status === 'PENDING',
      );
      if (row === undefined) {
        return null;
      }
      row.status = 'APPROVED';
      row.reviewedBy = reviewedBy;
      row.reviewedAt = new Date(reviewedAt);
      row.updatedAt = new Date();
      return cloneSellerSettlement(row);
    },

    async rejectSellerSettlement(settlementId, reviewedBy, reviewedAt, rejectionReason) {
      const row = sellerSettlementsTable.find(
        (entry) => entry.id === settlementId && entry.status === 'PENDING',
      );
      if (row === undefined) {
        return null;
      }
      row.status = 'REJECTED';
      row.reviewedBy = reviewedBy;
      row.reviewedAt = new Date(reviewedAt);
      row.rejectionReason = rejectionReason;
      row.updatedAt = new Date();
      return cloneSellerSettlement(row);
    },

    async markSellerSettlementPaid(settlementId, paidBy, paidAt) {
      const row = sellerSettlementsTable.find(
        (entry) => entry.id === settlementId && entry.status === 'APPROVED',
      );
      if (row === undefined) {
        return null;
      }
      row.status = 'PAID';
      row.paidBy = paidBy;
      row.paidAt = new Date(paidAt);
      row.updatedAt = new Date();
      return cloneSellerSettlement(row);
    },

    /* ------------------------------------------- D-205 Phase 6 Step 1 — payout requests */

    async createSellerPayoutRequest(input) {
      const settlement = sellerSettlementsTable.find((row) => row.id === input.settlementId);
      if (settlement === undefined || settlement.sellerId !== input.sellerId) {
        throw new Error('seller payout request settlement/seller mismatch');
      }
      const active = sellerPayoutRequestsTable.find(
        (row) => row.settlementId === input.settlementId && row.status === 'REQUESTED',
      );
      if (active !== undefined) {
        // Mirrors the partial unique index `seller_payout_requests_one_active`.
        return null;
      }
      const now = new Date();
      const row: SellerPayoutRequestRecord = {
        id: nextId(),
        settlementId: input.settlementId,
        sellerId: input.sellerId,
        iban: input.iban,
        note: input.note,
        status: 'REQUESTED',
        reviewedBy: null,
        reviewedAt: null,
        rejectionReason: null,
        completedBy: null,
        completedAt: null,
        createdAt: now,
        updatedAt: now,
      };
      sellerPayoutRequestsTable.push(row);
      return cloneSellerPayoutRequest(row);
    },

    async getActiveSellerPayoutRequest(settlementId) {
      const row = sellerPayoutRequestsTable.find(
        (entry) => entry.settlementId === settlementId && entry.status === 'REQUESTED',
      );
      return row === undefined ? null : cloneSellerPayoutRequest(row);
    },

    async getSellerPayoutRequestById(requestId) {
      const row = sellerPayoutRequestsTable.find((entry) => entry.id === requestId);
      return row === undefined ? null : cloneSellerPayoutRequest(row);
    },

    async listSellerPayoutRequests(sellerId) {
      return sellerPayoutRequestsTable
        .filter((row) => row.sellerId === sellerId)
        .sort((left, right) => right.createdAt.getTime() - left.createdAt.getTime())
        .map(cloneSellerPayoutRequest);
    },

    async listAdminSellerPayoutRequests(settlementIds) {
      if (settlementIds !== undefined && settlementIds.length === 0) {
        return [];
      }
      return sellerPayoutRequestsTable
        .filter(
          (row) =>
            settlementIds === undefined || settlementIds.includes(row.settlementId),
        )
        .sort((left, right) => right.createdAt.getTime() - left.createdAt.getTime())
        .flatMap((row): AdminSellerPayoutRequestRow[] => {
          const settlement = sellerSettlementsTable.find(
            (entry) => entry.id === row.settlementId,
          );
          if (settlement === undefined) {
            return [];
          }
          const seller = sellersTable.find((entry) => entry.sellerId === row.sellerId);
          const { iban, ...record } = cloneSellerPayoutRequest(row);
          return [
            {
              ...record,
              ibanMasked: maskIranianIban(iban),
              sellerShopName: seller?.shopName ?? '',
              settlementPeriodStart: new Date(settlement.periodStart),
              settlementPeriodEnd: new Date(settlement.periodEnd),
              settlementPayableAmount: settlement.payableAmount,
              settlementCurrency: settlement.currency,
              settlementStatus: settlement.status,
            },
          ];
        });
    },

    async rejectSellerPayoutRequest(requestId, reviewedBy, reviewedAt, rejectionReason) {
      const row = sellerPayoutRequestsTable.find(
        (entry) => entry.id === requestId && entry.status === 'REQUESTED',
      );
      if (row === undefined) {
        return null;
      }
      row.status = 'REJECTED';
      row.reviewedBy = reviewedBy;
      row.reviewedAt = new Date(reviewedAt);
      row.rejectionReason = rejectionReason;
      row.updatedAt = new Date();
      return cloneSellerPayoutRequest(row);
    },

    async completeSellerPayoutRequest(requestId, completedBy, completedAt) {
      const request = sellerPayoutRequestsTable.find(
        (entry) => entry.id === requestId && entry.status === 'REQUESTED',
      );
      if (request === undefined) {
        return null;
      }
      const settlement = sellerSettlementsTable.find(
        (entry) =>
          entry.id === request.settlementId &&
          entry.sellerId === request.sellerId &&
          entry.status === 'APPROVED',
      );
      if (settlement === undefined) {
        return null;
      }
      // Both mutations happen together (no awaits between them).
      request.status = 'COMPLETED';
      request.completedBy = completedBy;
      request.completedAt = new Date(completedAt);
      request.updatedAt = new Date();
      settlement.status = 'PAID';
      settlement.paidBy = completedBy;
      settlement.paidAt = new Date(completedAt);
      settlement.updatedAt = new Date();
      return {
        request: cloneSellerPayoutRequest(request),
        settlement: cloneSellerSettlement(settlement),
      };
    },

    async countProducts(filter = {}) {
      return productsTable.filter((product) => matchesProductFilter(product, filter)).length;
    },

    async listProductStockTotals(productIds) {
      // The same rule as the SQL `sum(stock_quantity) group by product_id`: the
      // total is over EVERY variant, active or not, because the database does
      // not filter either.
      const totals: Record<string, number> = {};
      for (const id of productIds) {
        if (!productsTable.some((product) => product.id === id)) {
          continue;
        }
        totals[id] = variantsTable
          .filter((row) => row.productId === id)
          .reduce((sum, row) => sum + row.stockQuantity, 0);
      }
      return totals;
    },

    async getProductPrimaryVariantSku(productId) {
      const match = variantsTable
        .filter((row) => row.productId === productId && row.isActive)
        .slice()
        .sort(
          (left, right) =>
            left.colorName.localeCompare(right.colorName) ||
            left.size.localeCompare(right.size) ||
            left.sku.localeCompare(right.sku),
        )[0];
      return match?.sku ?? null;
    },

    async countInventory() {
      return variantsTable.length;
    },

    async countOrders(status?: OrderStatus) {
      return status === undefined
        ? ordersTable.length
        : ordersTable.filter((order) => order.status === status).length;
    },

    async listTopSellingProducts(limit) {
      // Same rule as the SQL aggregate: revenue-bearing orders only, quantity
      // summed per product. A line whose variant row is gone groups by title so
      // the double never invents a product id the database would not return.
      const totals = new Map<string, { productId: string | null; productTitle: string; quantity: number }>();
      for (const order of ordersTable) {
        if (!REVENUE_STATUSES.includes(order.status)) {
          continue;
        }
        for (const item of order.items) {
          const productId =
            item.variantId === null
              ? null
              : (variantsTable.find((row) => row.variantId === item.variantId)?.productId ?? null);
          const key = productId ?? `title:${item.productTitle}`;
          const entry = totals.get(key) ?? {
            productId,
            productTitle: item.productTitle,
            quantity: 0,
          };
          entry.quantity += item.quantity;
          totals.set(key, entry);
        }
      }
      return [...totals.values()]
        .sort(
          (left, right) =>
            right.quantity - left.quantity || left.productTitle.localeCompare(right.productTitle),
        )
        .slice(0, Math.max(0, limit));
    },

    async listInventory(window = {}) {
      return sliceWindow(variantsTable, window);
    },

    async updateVariantStock(variantId, stockQuantity) {
      const row = variantsTable.find((entry) => entry.variantId === variantId);
      if (!row) {
        return false;
      }
      const delta = stockQuantity - row.stockQuantity;
      if (delta === 0) {
        return true;
      }
      row.stockQuantity = stockQuantity;
      appendStockMovement({
        variantId,
        orderId: null,
        movementKind: 'MANUAL_ADJUST',
        quantityDelta: delta,
        resultingStock: stockQuantity,
        source: 'MERCHANT_PANEL',
        reason: STOCK_MOVEMENT_REASONS.MANUAL_ADJUSTMENT,
      });
      return true;
    },

    async listRecentStockMovements(limit) {
      return [...stockMovementsTable]
        .sort(
          (left, right) =>
            right.createdAt.getTime() - left.createdAt.getTime() ||
            right.id.localeCompare(left.id),
        )
        .slice(0, Math.max(0, Math.trunc(limit)))
        .map(ledgerRowOf);
    },

    async listOrderStockMovements(orderId) {
      return stockMovementsTable
        .filter((row) => row.orderId === orderId)
        .sort(
          (left, right) =>
            left.createdAt.getTime() - right.createdAt.getTime() ||
            left.id.localeCompare(right.id),
        )
        .map(ledgerRowOf);
    },

    async updateVariantPrice(variantId, priceOverride) {
      const row = variantsTable.find((entry) => entry.variantId === variantId);
      if (!row) {
        return false;
      }
      row.priceOverride = priceOverride;
      return true;
    },

    async listOrders(window = {}, status?: OrderStatus): Promise<OrderListItem[]> {
      // The list view carries the head fields only — the address, postal code,
      // payment reference and line items belong to the detail read.
      return sliceWindow(
        ordersTable
          .filter((order) => status === undefined || order.status === status)
          .map((order) => ({
        id: order.id,
        customerName: order.customerName,
        customerPhone: order.customerPhone,
        status: order.status,
        paymentMethod: order.paymentMethod,
        totalAmount: order.totalAmount,
        discountAmount: order.discountAmount,
        shippingAmount: order.shippingAmount,
        carrierId: order.carrierId,
        carrierName: order.carrierName,
        trackingCode: order.trackingCode,
        itemCount: order.itemCount,
        createdAt: order.createdAt,
          })),
        window,
      );
    },

    async getOrderDetail(orderId) {
      return ordersTable.find((order) => order.id === orderId) ?? null;
    },

    async updateOrderStatus(orderId, status, trigger, notifications = []) {
      const order = ordersTable.find((entry) => entry.id === orderId);
      if (!order) {
        return false;
      }
      // A repeat is a no-op that reports success and writes nothing — no second
      // restock and no second audit row. Mirrors the SQL path, where the same
      // branch is what makes a retried callback harmless.
      if (order.status === status) {
        return true;
      }
      // Cancelling or receiving a RETURNED parcel returns the stock the order
      // consumed — the same rule the SQL path applies (D-198 A3). The ledger
      // row is written with the stock update, so the shelf and history agree.
      const restockKind = stockMovementKindForRestock(status);
      if (restockKind !== null) {
        const quantities = new Map<string, number>();
        for (const item of order.items) {
          if (item.variantId === null) {
            continue;
          }
          quantities.set(
            item.variantId,
            (quantities.get(item.variantId) ?? 0) + item.quantity,
          );
        }
        for (const [variantId, quantity] of quantities) {
          const variant = variantsTable.find((entry) => entry.variantId === variantId);
          if (!variant) {
            continue;
          }
          variant.stockQuantity += quantity;
          appendStockMovement({
            variantId,
            orderId,
            movementKind: restockKind,
            quantityDelta: quantity,
            resultingStock: variant.stockQuantity,
            source: trigger.source,
            reason:
              restockKind === 'CANCEL'
                ? STOCK_MOVEMENT_REASONS.ORDER_CANCELLED
                : STOCK_MOVEMENT_REASONS.ORDER_RETURNED,
          });
        }
      }
      const previous = order.status;
      order.status = status;
      appendStatusHistory({
        orderId,
        fromStatus: previous,
        toStatus: status,
        source: trigger.source,
        metadata: trigger.metadata ?? null,
      });
      // §6.2 — the announcement rides the same move, and the dedupe above is the
      // double's stand-in for the real unique index.
      enqueueOrderNotifications(orderId, notifications);
      return true;
    },

    async listOrderStatusHistory(orderId) {
      return statusHistoryTable
        .filter((row) => row.orderId === orderId)
        .sort((left, right) => left.createdAt.getTime() - right.createdAt.getTime());
    },

    async updateOrderTracking(orderId, trackingCode) {
      const order = ordersTable.find((entry) => entry.id === orderId);
      if (!order) {
        return false;
      }
      order.trackingCode = trackingCode;
      return true;
    },

    async findOrderForTracking(input) {
      const prefix = normalizeOrderNumber(input.orderNumber);
      const phoneNumber = normalizeSmsRecipient(input.phoneNumber);
      if (prefix === null || phoneNumber === null) {
        return null;
      }
      const order = ordersTable.find(
        (entry) =>
          entry.customerPhone === phoneNumber &&
          entry.id.replace(/[^0-9a-zA-Z]/g, '').toUpperCase().startsWith(prefix),
      );
      if (!order) {
        return null;
      }
      return {
        orderNumber: orderReference(order.id),
        status: order.status,
        trackingCode: order.trackingCode,
        carrierName: order.carrierName,
        totalAmount: order.totalAmount,
        itemCount: order.itemCount,
        createdAt: order.createdAt,
        paymentMethod: order.paymentMethod,
      };
    },

    async releaseAbandonedOrders(cutoff, now = new Date()) {
      const released: string[] = [];
      for (const order of ordersTable) {
        if (
          order.status !== 'PENDING' ||
          order.paymentMethod !== 'ONLINE' ||
          order.createdAt.getTime() >= cutoff.getTime()
        ) {
          continue;
        }
        const quantities = new Map<string, number>();
        for (const item of order.items) {
          if (item.variantId === null) {
            continue;
          }
          quantities.set(
            item.variantId,
            (quantities.get(item.variantId) ?? 0) + item.quantity,
          );
        }
        for (const [variantId, quantity] of quantities) {
          const variant = variantsTable.find((entry) => entry.variantId === variantId);
          if (!variant) {
            continue;
          }
          variant.stockQuantity += quantity;
          appendStockMovement({
            variantId,
            orderId: order.id,
            movementKind: 'CANCEL',
            quantityDelta: quantity,
            resultingStock: variant.stockQuantity,
            source: 'SYSTEM',
            reason: STOCK_MOVEMENT_REASONS.ABANDONED_PENDING_TIMEOUT,
          });
        }
        order.status = 'CANCELLED';
        appendStatusHistory({
          orderId: order.id,
          fromStatus: 'PENDING',
          toStatus: 'CANCELLED',
          source: 'SYSTEM',
          metadata: { reason: 'ABANDONED_PENDING_TIMEOUT' },
        });
        released.push(order.id);
      }
      void now;
      return released;
    },

    async listCoupons() {
      return couponsTable;
    },

    async findCouponByCode(code) {
      return couponsTable.find((coupon) => coupon.code === code) ?? null;
    },

    async createCoupon(input: NewCouponInput) {
      const row: CouponRow = {
        ...input,
        id: nextId(),
        usedCount: 0,
        createdAt: new Date('2026-02-01T00:00:00.000Z'),
        updatedAt: new Date('2026-02-01T00:00:00.000Z'),
      };
      couponsTable.push(row);
      return row;
    },

    async setCouponActive(couponId, isActive) {
      const coupon = couponsTable.find((entry) => entry.id === couponId);
      if (!coupon) {
        return false;
      }
      coupon.isActive = isActive;
      return true;
    },

    /* ------------------------------------------------ §3.1–§3.3 reads */

    async listStorefrontProducts() {
      return published().map(cardOf);
    },

    async getStorefrontProduct(slug) {
      const product = productsTable.find(
        (entry) => entry.slug === slug && storefrontVisible(entry),
      );
      if (!product) {
        return null;
      }
      const card = cardOf(product);
      return {
        ...card,
        descriptionRaw: product.descriptionRaw,
        descriptionHtml: product.descriptionHtml,
        metaDescription: product.metaDescription,
        spinFrames: product.spinFrames === null ? [] : [...product.spinFrames],
        fabricType: product.fabricType,
        season: product.season,
        careInstructions: product.careInstructions,
        images: toImageRefs(imageRowsOf(product.id)),
        variants: variantsTable
          .filter((variant) => variant.productId === product.id && variant.isActive)
          .map((variant) =>
            toVariantView(
              {
                variantId: variant.variantId,
                productId: variant.productId,
                size: variant.size,
                colorName: variant.colorName,
                colorHex: variant.colorHex,
                stockQuantity: variant.stockQuantity,
                priceOverride: variant.priceOverride,
                isActive: variant.isActive,
              },
              card.effectivePrice,
            ),
          ),
      };
    },

    async listBestSellers(limit) {
      // Quantity shipped per product, `CANCELLED` orders excluded — the same
      // aggregate the SQL path computes, so the "پرفروش" rail means one thing.
      const sold = new Map<string, number>();
      for (const order of ordersTable) {
        if (order.status === 'CANCELLED') {
          continue;
        }
        for (const item of order.items) {
          const variant = variantsTable.find((entry) => entry.sku === item.sku);
          if (!variant) {
            continue;
          }
          sold.set(variant.productId, (sold.get(variant.productId) ?? 0) + item.quantity);
        }
      }

      return [...sold.entries()]
        .sort((left, right) => right[1] - left[1])
        .slice(0, Math.max(0, Math.trunc(limit)))
        .map(([productId]) => productsTable.find((entry) => entry.id === productId))
        .filter((product): product is MemoryProductRow => product !== undefined)
        .filter((product) => storefrontVisible(product))
        .map(cardOf);
    },

    async listStorefrontCategories() {
      return categories
        .map((category) => ({
          name: category.name,
          slug: category.slug,
          productCount: productsTable.filter(
            (product) => product.categoryId === category.id && storefrontVisible(product),
          ).length,
        }))
        .sort((left, right) => left.name.localeCompare(right.name, 'fa'));
    },

    async listVariantAvailability(items) {
      return items.map((item) => {
        const variant = variantsTable.find((entry) => entry.variantId === item.variantId);
        const product = variant
          ? productsTable.find((entry) => entry.id === variant.productId)
          : undefined;
        if (!variant || !product || !variant.isActive || !storefrontVisible(product)) {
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
        const level = stockLevelFor(variant.stockQuantity);
        return {
          variantId: variant.variantId,
          productTitle: variant.productTitle,
          size: variant.size,
          colorName: variant.colorName,
          level,
          available: level !== 'OUT' && variant.stockQuantity >= item.quantity,
          effectivePrice: variant.priceOverride ?? product.discountPrice ?? product.basePrice,
        };
      });
    },

    /* ------------------------------------------------ §3.4 ordering */

    async placeOrder(input) {
      const idempotencyKey = input.idempotencyKey ?? null;
      if (idempotencyKey !== null) {
        const record = ordersByIdempotencyKey.get(idempotencyKey);
        const existing = record
          ? ordersTable.find((order) => order.id === record.orderId)
          : undefined;
        if (existing) {
          if (record?.intentHash === null || record?.intentHash !== (input.intentHash ?? null)) {
            return {
              ok: false,
              code: 'IDEMPOTENCY_MISMATCH',
              message:
                'این شناسهٔ تسویه با سفارش ثبت‌شده هم‌خوان نیست؛ سفارش تازه‌ای ثبت نشد. سبد خرید را بازبینی کنید.',
              field: 'idempotencyKey',
            };
          }
          return replayOrderResult(existing);
        }
      }

      if (input.items.length === 0) {
        return { ok: false, code: 'EMPTY_CART', message: 'سبد خرید خالی است.' };
      }
      const shippingConfig: ShippingConfig = input.shippingConfig ?? getShippingConfig();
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
      const quoted = quoteShipping(shippingConfig, input.shippingMethodId, {
        address: input.shippingAddress,
        parcel,
      });
      if (!quoted.ok) {
        return {
          ok: false,
          code: quoted.code,
          message: quoted.message,
          field: 'shippingMethodId',
        };
      }
      const shipping = quoted.quote.amount;

      const priced: Array<{ item: (typeof input.items)[number]; unitPrice: number }> = [];
      let subtotal = 0;

      for (const item of input.items) {
        const variant = variantsTable.find((entry) => entry.variantId === item.variantId);
        const product = variant
          ? productsTable.find((entry) => entry.id === variant.productId)
          : undefined;
        if (!variant || !product || !variant.isActive || !storefrontVisible(product)) {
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
        const unitPrice = variant.priceOverride ?? product.discountPrice ?? product.basePrice;
        priced.push({ item, unitPrice });
        subtotal += unitPrice * item.quantity;
      }

      let discount = 0;
      let coupon: CouponRow | null = null;
      if (input.couponCode) {
        const found = couponsTable.find((entry) => entry.code === input.couponCode) ?? null;
        if (!found) {
          return {
            ok: false,
            code: 'COUPON_INVALID',
            message: 'کد تخفیف معتبر نیست.',
            field: 'couponCode',
          };
        }
        const ruleInput: CouponRuleInput = {
          id: found.id,
          code: found.code,
          discountType: found.discountType,
          discountValue: found.discountValue,
          minSpend: found.minSpend,
          expiresAt: found.expiresAt,
          usageLimit: found.usageLimit,
          usedCount: found.usedCount,
          isActive: found.isActive,
        };
        const decision = evaluateCoupon(ruleInput, subtotal);
        if (!decision.ok) {
          return { ok: false, code: 'COUPON_INVALID', message: decision.message, field: 'couponCode' };
        }
        discount = decision.discount;
        coupon = found;
      }

      const phoneNumber = normalizePhoneNumber(input.customer.phoneNumber);
      const existing = customersTable.find((entry) => entry.phoneNumber === phoneNumber);
      if (!existing) {
        customersTable.push({
          id: nextId(),
          phoneNumber,
          fullName: input.customer.fullName.trim(),
          address: input.customer.address.trim(),
          postalCode: normalizePostalCode(input.customer.postalCode),
        });
      }
      const customer = customersTable.find((entry) => entry.phoneNumber === phoneNumber);
      if (!customer) {
        throw new Error('customer resolution returned no row');
      }

      const totals: CheckoutTotals = computeCheckoutTotals({
        subtotal,
        discount,
        shipping,
      });
      const orderId = nextId();

      ordersTable.unshift({
        id: orderId,
        customerName: customer.fullName,
        customerPhone: customer.phoneNumber,
        postalCode: customer.postalCode,
        status: 'PENDING',
        paymentMethod: input.paymentMethod ?? 'ONLINE',
        totalAmount: totals.total,
        discountAmount: totals.discount,
        shippingAmount: totals.shipping,
        carrierId: quoted.quote.carrierId,
        carrierName: quoted.quote.carrierName,
        trackingCode: null,
        shippingAddress: input.shippingAddress.trim(),
        paymentRefId: input.paymentRefId,
        createdAt: new Date('2026-03-01T00:00:00.000Z'),
        itemCount: input.items.reduce((total, item) => total + item.quantity, 0),
        items: priced.map(({ item, unitPrice }) => {
          const variant = variantsTable.find((entry) => entry.variantId === item.variantId);
          const product = productsTable.find((entry) => entry.id === variant?.productId);
          return {
            id: nextId(),
            variantId: item.variantId,
            sellerId: product?.sellerId ?? null,
            sellerStatus: 'NEW' as const,
            sku: variant?.sku ?? '',
            productTitle: product?.title ?? '',
            size: variant?.size ?? '',
            colorName: variant?.colorName ?? '',
            quantity: item.quantity,
            unitPrice,
          };
        }),
      });

      // Stock is consumed only after the order owns this intent, mirroring the
      // SQL transaction's insert-before-effects order. One ledger row per
      // variant records the reservation and resulting quantity.
      const quantities = new Map<string, number>();
      for (const item of input.items) {
        quantities.set(
          item.variantId,
          (quantities.get(item.variantId) ?? 0) + item.quantity,
        );
      }
      for (const [variantId, quantity] of quantities) {
        const variant = variantsTable.find((entry) => entry.variantId === variantId);
        if (!variant) {
          continue;
        }
        variant.stockQuantity -= quantity;
        appendStockMovement({
          variantId,
          orderId,
          movementKind: 'RESERVATION',
          quantityDelta: -quantity,
          resultingStock: variant.stockQuantity,
          source: input.source,
          reason: STOCK_MOVEMENT_REASONS.CHECKOUT_RESERVATION,
        });
      }

      if (coupon) {
        coupon.usedCount += 1;
      }

      if (idempotencyKey !== null) {
        ordersByIdempotencyKey.set(idempotencyKey, {
          orderId,
          intentHash: input.intentHash ?? null,
        });
      }

      // The trail's opening row, appended with the order itself: `fromStatus`
      // NULL because nothing preceded it, the source the caller's.
      appendStatusHistory({
        orderId,
        fromStatus: null,
        toStatus: 'PENDING',
        source: input.source,
        metadata: input.statusMetadata ?? null,
      });

      return {
        ok: true,
        orderId,
        customerId: customer.id,
        totals,
        couponApplied: coupon !== null,
        status: 'PENDING',
        paymentMethod: input.paymentMethod ?? 'ONLINE',
        replayed: false,
        paymentRefId: input.paymentRefId,
        paymentAuthorization: null,
      };
    },

    async setOrderPaymentRef(orderId, paymentRefId) {
      const order = ordersTable.find((entry) => entry.id === orderId);
      if (!order) {
        return false;
      }
      order.paymentRefId = paymentRefId;
      return true;
    },

    async recordPaymentAuthorization(input) {
      const order = ordersTable.find((entry) => entry.id === input.orderId);
      if (!order || order.status !== 'PENDING') {
        return false;
      }
      // Mirrors `orders_payment_authority_unique`: one authority, one order.
      for (const [orderId, record] of paymentAuthorizationsTable) {
        if (
          orderId !== input.orderId &&
          record.provider === input.provider &&
          record.authority === input.authority
        ) {
          throw new Error('payment authority already recorded for another order');
        }
      }
      paymentAuthorizationsTable.set(input.orderId, {
        orderId: input.orderId,
        provider: input.provider,
        authority: input.authority,
        amount: input.amount,
      });
      return true;
    },

    async findPaymentAuthorization(provider, authority) {
      for (const record of paymentAuthorizationsTable.values()) {
        if (record.provider === provider && record.authority === authority) {
          return { ...record };
        }
      }
      return null;
    },

    async claimNotificationBatch(limit, now = new Date()) {
      if (!Number.isInteger(limit) || limit <= 0) {
        return [];
      }
      const leaseFloor = now.getTime() - NOTIFICATION_LEASE_MS;
      const due = notificationOutboxTable
        .filter(
          (row) =>
            row.attempts < MAX_SMS_ATTEMPTS &&
            ((row.status === 'PENDING' && row.nextAttemptAt.getTime() <= now.getTime()) ||
              (row.status === 'SENDING' && row.updatedAt.getTime() < leaseFloor)),
        )
        .sort((left, right) => left.createdAt.getTime() - right.createdAt.getTime())
        .slice(0, limit);

      // Synchronous claim: two concurrent dispatchers cannot interleave between
      // the filter and the status write, which is the property the SQL path gets
      // from `FOR UPDATE SKIP LOCKED`.
      for (const row of due) {
        row.status = 'SENDING';
        row.attempts += 1;
        row.updatedAt = now;
      }

      return due.map((row) => ({
        id: row.id,
        orderId: row.orderId,
        kind: row.kind,
        channel: row.channel,
        attempts: row.attempts,
        payload: row.payload,
      }));
    },

    async markNotificationSent(id, providerMessageId, now = new Date()) {
      const row = notificationOutboxTable.find((entry) => entry.id === id);
      if (!row) {
        return false;
      }
      row.status = 'SENT';
      row.providerMessageId = providerMessageId;
      row.lastError = null;
      row.sentAt = now;
      row.updatedAt = now;
      return true;
    },

    async markNotificationFailed(id, code, retryAt, now = new Date()) {
      const row = notificationOutboxTable.find((entry) => entry.id === id);
      if (!row) {
        return false;
      }
      row.status = retryAt === null ? 'FAILED' : 'PENDING';
      row.lastError = code.slice(0, 64);
      row.updatedAt = now;
      if (retryAt !== null) {
        row.nextAttemptAt = retryAt;
      }
      return true;
    },

    async listOrderNotifications(orderId) {
      return notificationOutboxTable
        .filter((row) => row.orderId === orderId)
        .sort((left, right) => left.createdAt.getTime() - right.createdAt.getTime());
    },

    async recordOperationalAlert(input: NewOperationalAlert, now = new Date()) {
      const existing = operationalAlertsTable.find(
        (row) => row.status === 'OPEN' && row.dedupeKey === input.dedupeKey,
      );
      if (existing !== undefined) {
        existing.severity = input.severity;
        existing.metadata = { ...input.metadata };
        existing.occurrences += 1;
        existing.lastOccurredAt = new Date(now.getTime());
        existing.updatedAt = new Date(now.getTime());
        return cloneOperationalAlert(existing);
      }
      const row: OperationalAlertRecord = {
        id: nextId(),
        kind: input.kind,
        severity: input.severity,
        dedupeKey: input.dedupeKey,
        status: 'OPEN',
        metadata: { ...input.metadata },
        occurrences: 1,
        lastOccurredAt: new Date(now.getTime()),
        createdAt: new Date(now.getTime()),
        updatedAt: new Date(now.getTime()),
        resolvedAt: null,
      };
      operationalAlertsTable.push(row);
      return cloneOperationalAlert(row);
    },

    async listOpenOperationalAlerts(limit) {
      return operationalAlertsTable
        .filter((row) => row.status === 'OPEN')
        .sort(
          (left, right) =>
            right.lastOccurredAt.getTime() - left.lastOccurredAt.getTime() ||
            right.createdAt.getTime() - left.createdAt.getTime(),
        )
        .slice(0, Math.max(0, Math.trunc(limit)))
        .map(cloneOperationalAlert);
    },

    async countOpenOperationalAlerts() {
      return operationalAlertsTable.filter((row) => row.status === 'OPEN').length;
    },

    async resolveOperationalAlert(id, now = new Date()) {
      const row = operationalAlertsTable.find(
        (entry) => entry.id === id && entry.status === 'OPEN',
      );
      if (row === undefined) {
        return false;
      }
      row.status = 'RESOLVED';
      row.resolvedAt = new Date(now.getTime());
      row.updatedAt = new Date(now.getTime());
      return true;
    },
  };
}
