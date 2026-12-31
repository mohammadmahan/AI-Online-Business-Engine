import {
  OPERATIONAL_ALERT_KINDS,
  OPERATIONAL_ALERT_SEVERITIES,
  OPERATIONAL_ALERT_STATUSES,
  type OperationalAlertKind,
  type OperationalAlertSeverity,
  type OperationalAlertStatus,
} from '../../lib/operational-alert';
import {
  STOCK_MOVEMENT_KINDS,
  STOCK_MOVEMENT_SOURCES,
  type StockMovementKind,
  type StockMovementSource,
} from '../../lib/stock-ledger';
import {
  SELLER_SETTLEMENT_STATUSES,
  type SellerSettlementStatus,
} from '../../lib/seller-settlements';
import {
  SELLER_PAYOUT_REQUEST_STATUSES,
  type SellerPayoutRequestStatus,
} from '../../lib/seller-payout-requests';
import { commerce } from './schema';

/** D-172 §1.2 — product lifecycle: DRAFT → PUBLISHED → ARCHIVED. */
export const productStatus = commerce.enum('product_status', [
  'DRAFT',
  'PUBLISHED',
  'ARCHIVED',
]);

/**
 * D-172 §1.5 order lifecycle, extended by D-198 A3.
 *
 * The first five values are the D-172 set. D-198 adds the states a parcel
 * reaches AFTER it leaves the shop, so the merchant can record what actually
 * happened to a delivered or returned order instead of leaving it `SHIPPED`
 * forever:
 *
 *   - `DELIVERED` — the carrier delivered the parcel to the buyer;
 *   - `RETURNED`  — the parcel came back to the shop (goods are restocked);
 *   - `REFUNDED`  — the buyer's money was returned.
 */
export const orderStatus = commerce.enum('order_status', [
  'PENDING',
  'PAID',
  'PROCESSING',
  'SHIPPED',
  'CANCELLED',
  'DELIVERED',
  'RETURNED',
  'REFUNDED',
]);

/**
 * D-198 A1 — HOW the order is expected to be paid.
 *
 * The distinction is load-bearing, not cosmetic: an `ONLINE` order waits for a
 * gateway authorisation, while a `CASH_ON_DELIVERY` order is never sent to a
 * gateway at all and is collected by the carrier on delivery. It also keeps the
 * abandoned-order sweep (D-198 B8) away from COD orders, which are legitimately
 * `PENDING` until the parcel arrives.
 */
export const orderPaymentMethod = commerce.enum('order_payment_method', [
  'ONLINE',
  'CASH_ON_DELIVERY',
]);

/** D-172 §2.4 — coupon kind: percentage or fixed amount. */
export const discountType = commerce.enum('discount_type', ['PERCENT', 'FIXED']);

/**
 * D-172 Phase 3.5 / §6 — WHO moved an order's status.
 *
 * The audit trail records a transition's actor as a CLOSED set rather than a
 * free-text note, because the value is read by humans investigating a parcel
 * and by tests asserting that a slot was served by the path it claims:
 *
 *   - `STOREFRONT`        — the customer's own checkout wrote the opening row;
 *   - `MERCHANT_PANEL`    — the owner moved the order from `/admin/orders`;
 *   - `PAYMENT_CALLBACK`  — an async gateway/notification callback (the seam
 *                           scaffolded under `/api/webhooks/payment`);
 *   - `SYSTEM`            — a future automated rule (timeout, reconciliation).
 *
 * A provider-specific `actor` is deliberately NOT modelled here: the payment
 * and SMS providers are still open owner decisions (G-4 / decisions 10 and 11),
 * so a provider identity would be invented today and changed tomorrow. It
 * belongs in `metadata` until its provider exists.
 */
export const orderStatusSource = commerce.enum('order_status_source', [
  'STOREFRONT',
  'MERCHANT_PANEL',
  'PAYMENT_CALLBACK',
  'SYSTEM',
]);

/**
 * D-172 §6.2 — the delivery channel of a queued notification.
 *
 * A closed set of ONE today, on purpose: the owner selected Kavenegar as the
 * SMS provider (decision-register row 74), and no other channel has a provider.
 * Adding `EMAIL` later is a migration, not a free-text column that quietly
 * accumulates values nothing can deliver.
 */
export const notificationChannel = commerce.enum('notification_channel', ['SMS']);

/**
 * D-172 §6.2 — a queued notification's delivery state.
 *
 *   - `PENDING`  — enqueued, due at `next_attempt_at` (the initial state);
 *   - `SENDING`  — CLAIMED by a dispatcher, whose lease expires so a crashed
 *                  claimant cannot strand the row forever;
 *   - `SENT`     — the provider accepted it (`sent_at` is set);
 *   - `FAILED`   — terminal: a permanent refusal, or the attempt budget spent.
 *
 * `SENT` and `ready_to_send` are deliberately different facts: a queue entry is
 * not a delivery, and only the provider's own acceptance moves this row on.
 */
export const notificationStatus = commerce.enum('notification_status', [
  'PENDING',
  'SENDING',
  'SENT',
  'FAILED',
]);

/**
 * B7 social publishing — the channel a queued post is formatted for.
 *
 * A closed set, on purpose: every value must have a formatter, so a new channel
 * is a migration plus a contract, never a free-text column that quietly
 * accumulates values nothing can format.
 *
 * D-198 A6 added the two Iranian bot APIs:
 *  - `BALE`  — Telegram-compatible Bot API (`tapi.bale.ai`);
 *  - `EITAA` — Eitaayar API (body token, no inline keyboard).
 */
export const socialChannel = commerce.enum('social_channel', [
  'INSTAGRAM',
  'TELEGRAM',
  'BALE',
  'EITAA',
]);

/**
 * B7 social publishing — the local outbox lifecycle.
 *
 *   - `DRAFT`     — written but not marked ready to go;
 *   - `QUEUED`    — ready for a publisher that does not exist yet;
 *   - `SENT_MOCK` — the local mock publisher marked it delivered. NO real
 *                   network call happened; the name is the warning.
 */
export const socialPostStatus = commerce.enum('social_post_status', [
  'DRAFT',
  'QUEUED',
  'SENT_MOCK',
]);

/**
 * D-197 — one scheduled social publication attempt.
 *
 * The set is the D-197 lifecycle, nothing more:
 *
 *   - `PENDING`              — due at `scheduled_at`, not claimed yet;
 *   - `RUNNING`              — claimed by the dispatcher under a short lease;
 *   - `COMPLETED`            — the dispatch returned a durable receipt;
 *   - `FAILED`               — terminal, with `last_error` explaining why;
 *   - `CANCELLED`            — the merchant cancelled it before a claim;
 *   - `SKIPPED_OUT_OF_STOCK` — the inventory guard refused; nothing was sent;
 *   - `DEAD_LETTER`          — D-198 B2: every attempt failed. Terminal until the
 *                              merchant retries or dismisses it, so a broken
 *                              post cannot loop forever.
 */
export const socialPublishJobStatus = commerce.enum('social_publish_job_status', [
  'PENDING',
  'RUNNING',
  'COMPLETED',
  'FAILED',
  'CANCELLED',
  'SKIPPED_OUT_OF_STOCK',
  'DEAD_LETTER',
]);

/**
 * D-198 Milestone 2 — the closed operational-alert vocabulary.
 *
 * The arrays live in `@/lib/operational-alert` so the pure validator, the
 * database enums and the admin screen read ONE list. Adding a value there is a
 * migration too (`operational_alerts_kind` / `_severity` / `_status`), never a
 * free-text column that accumulates values no screen can label.
 */
export const operationalAlertKind = commerce.enum('operational_alert_kind', [
  ...OPERATIONAL_ALERT_KINDS,
] as [OperationalAlertKind, ...OperationalAlertKind[]]);

export const operationalAlertSeverity = commerce.enum('operational_alert_severity', [
  ...OPERATIONAL_ALERT_SEVERITIES,
] as [OperationalAlertSeverity, ...OperationalAlertSeverity[]]);

export const operationalAlertStatus = commerce.enum('operational_alert_status', [
  ...OPERATIONAL_ALERT_STATUSES,
] as [OperationalAlertStatus, ...OperationalAlertStatus[]]);

/**
 * D-198 Milestone 2 — the stock history / restock ledger vocabulary.
 *
 * The arrays live in `@/lib/stock-ledger` so the pure rules, the database
 * enums, the repository writers and the admin ledger table read ONE set.
 * Adding a movement kind or source is a migration, never free text.
 */
export const stockMovementKind = commerce.enum('stock_movement_kind', [
  ...STOCK_MOVEMENT_KINDS,
] as [StockMovementKind, ...StockMovementKind[]]);

export const stockMovementSource = commerce.enum('stock_movement_source', [
  ...STOCK_MOVEMENT_SOURCES,
] as [StockMovementSource, ...StockMovementSource[]]);

/**
 * D-205 Phase 0 — the seller panel's closed vocabularies.
 *
 * `user_role` — the role an account carries. Phase 0 creates `SELLER` rows
 * only: the existing admin identity stays environment-based (single operator,
 * `admin-auth.ts`) and is not migrated into the `users` table; `SUPPORT` is
 * "later" in the plan and arrives by its own migration when it is built.
 *
 * `seller_status` — the seller account lifecycle:
 *   - `PENDING`   — created by the owner, not approved yet (no sign-in);
 *   - `ACTIVE`    — may sign in and use `/seller/**`;
 *   - `SUSPENDED` — sign-in blocked and the seller's products are hidden from
 *                   the public storefront.
 *
 * `seller_payout_status` — `REQUESTED → APPROVED → PAID`.
 *
 * `product_approval_action` / `product_approval_status` — the owner's review
 * queue: a seller product/create, a seller price change, a stock change or a
 * deletion (D-205 Phase 2), each PENDING until the owner approves or rejects
 * it.
 */
export const userRole = commerce.enum('user_role', ['SELLER']);

export const sellerStatus = commerce.enum('seller_status', [
  'PENDING',
  'ACTIVE',
  'SUSPENDED',
]);

export const sellerPayoutStatus = commerce.enum('seller_payout_status', [
  'REQUESTED',
  'APPROVED',
  'PAID',
]);

/**
 * D-205 Phase 5 — the settlement ledger lifecycle:
 * `PENDING` (generated, awaiting review) → `APPROVED` (accepted, unpaid) →
 * `PAID` (payout recorded), or `REJECTED` (declined with a reason).
 *
 * The array lives in `@/lib/seller-settlements` so the pure rules, this enum
 * and the repository read ONE vocabulary; adding a state is a migration.
 */
export const sellerSettlementStatus = commerce.enum('seller_settlement_status', [
  ...SELLER_SETTLEMENT_STATUSES,
] as [SellerSettlementStatus, ...SellerSettlementStatus[]]);

/**
 * D-205 Phase 6 Step 1 — the seller payout-request lifecycle:
 * `REQUESTED` (awaiting the owner's decision) → `COMPLETED` (recorded paid in
 * the same transaction as the settlement's PAID) or `REJECTED` (declined with
 * a reason; the seller may submit a fresh request for the same settlement).
 *
 * The array lives in `@/lib/seller-payout-requests` so the pure rules, this
 * enum and the repository read ONE vocabulary.
 */
export const sellerPayoutRequestStatus = commerce.enum('seller_payout_request_status', [
  ...SELLER_PAYOUT_REQUEST_STATUSES,
] as [SellerPayoutRequestStatus, ...SellerPayoutRequestStatus[]]);

export const productApprovalAction = commerce.enum('product_approval_action', [
  'CREATE',
  'EDIT_PRICE',
  'EDIT_STOCK',
  // D-205 Phase 2 — an active product's deletion request (the owner's approval
  // archives the product; live data is unchanged until then).
  'DELETE',
]);

export const productApprovalStatus = commerce.enum('product_approval_status', [
  'PENDING',
  'APPROVED',
  'REJECTED',
]);

/**
 * D-205 Phase 3 — the SELLER-FACING status of ONE order line.
 *
 * It lives on `order_items` (NOT on the shared order): one status per line,
 * one-way and adjacent-step only — NEW → PREPARING → SHIPPED — with SHIPPED
 * terminal for the seller. Writing it never moves `orders.status`, appends no
 * `order_status_history` row and touches no tracking code or stock; an
 * order-level status (CANCELLED, DELIVERED, RETURNED, REFUNDED) is never set
 * from here.
 */
export const orderItemSellerStatus = commerce.enum('order_item_seller_status', [
  'NEW',
  'PREPARING',
  'SHIPPED',
]);

/**
 * D-205 Phase 4 — the seller's request to publish ONE of their own products on
 * the store's Telegram channel; the owner reviews it in /admin/social.
 *
 *   - `PENDING`  — submitted, awaiting the owner's decision;
 *   - `APPROVED` — the owner accepted it and the existing TELEGRAM social draft
 *                  was created or reused; the admin workspace owns the rest;
 *   - `REJECTED` — the owner declined with a required reason.
 *
 * The REQUEST status is NOT the publication state: what the seller sees about
 * publication is DERIVED from the existing social_drafts / social_publish_jobs
 * rows (see `@/lib/seller-social`), never stored on this row.
 */
export const sellerSocialRequestStatus = commerce.enum('seller_social_request_status', [
  'PENDING',
  'APPROVED',
  'REJECTED',
]);

/**
 * Batch-5b — the offline-AI draft lifecycle. A human approves or rejects a
 * draft once; both decisions are terminal and no publication consumer reads
 * this table (APPROVED is deliberately inert).
 */
export const aiDraftStatus = commerce.enum('ai_draft_status', [
  'DRAFT',
  'APPROVED',
  'REJECTED',
]);

/**
 * Batch-5b — which path produced the stored text, recorded honestly:
 *  - `deterministic` — flag off or no model call; `model` is empty;
 *  - `ai` — the local model's paraphrase passed every deterministic guard;
 *  - `fallback` — a model call was attempted and rejected/failed; text is the
 *                  clean deterministic renderer text.
 */
export const aiDraftMode = commerce.enum('ai_draft_mode', [
  'deterministic',
  'ai',
  'fallback',
]);

export type ProductStatus = (typeof productStatus.enumValues)[number];
export type OrderStatus = (typeof orderStatus.enumValues)[number];
export type OrderPaymentMethod = (typeof orderPaymentMethod.enumValues)[number];
export type DiscountType = (typeof discountType.enumValues)[number];
export type OrderStatusSource = (typeof orderStatusSource.enumValues)[number];
export type NotificationChannel = (typeof notificationChannel.enumValues)[number];
export type NotificationStatus = (typeof notificationStatus.enumValues)[number];
export type SocialChannel = (typeof socialChannel.enumValues)[number];
export type SocialPostStatus = (typeof socialPostStatus.enumValues)[number];
export type SocialPublishJobStatus = (typeof socialPublishJobStatus.enumValues)[number];
export type {
  OperationalAlertKind,
  OperationalAlertSeverity,
  OperationalAlertStatus,
};
export type { StockMovementKind, StockMovementSource };
export type { SellerSettlementStatus };
export type { SellerPayoutRequestStatus };
export type UserRole = (typeof userRole.enumValues)[number];
export type SellerStatus = (typeof sellerStatus.enumValues)[number];
export type SellerPayoutStatus = (typeof sellerPayoutStatus.enumValues)[number];
export type ProductApprovalAction = (typeof productApprovalAction.enumValues)[number];
export type ProductApprovalStatus = (typeof productApprovalStatus.enumValues)[number];
export type OrderItemSellerStatus = (typeof orderItemSellerStatus.enumValues)[number];
export type SellerSocialRequestStatus = (typeof sellerSocialRequestStatus.enumValues)[number];
export type AiDraftStatus = (typeof aiDraftStatus.enumValues)[number];
export type AiDraftMode = (typeof aiDraftMode.enumValues)[number];
