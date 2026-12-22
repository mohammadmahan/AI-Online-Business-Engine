import {
  isUuid,
  issuesToMessage,
  validatePriceOverride,
  validateStockValue,
} from '@/lib/validation';
import { buildPage, type Page, type PageRequest } from '@/lib/pagination';

import type {
  CommerceRepository,
  InventoryRow,
  StockMovementLedgerRow,
} from '../repository';

/**
 * D-172 §2.2 — inventory service (server half).
 *
 * The display rules (badge, filters, summary, effective price) live in
 * `@/lib/inventory-rules` because the browser renders them; this module owns
 * only the two WRITES, each validated before it reaches the database.
 */

/** D-198 C6 — one page of the inventory grid, with its unsliced total. */
export async function listInventoryPage(
  repo: CommerceRepository,
  request: PageRequest,
): Promise<Page<InventoryRow>> {
  const [rows, total] = await Promise.all([
    repo.listInventory({ limit: request.pageSize, offset: request.offset }),
    repo.countInventory(),
  ]);
  return buildPage(rows, total, request);
}

/** D-198 Milestone 2 — how many recent ledger rows the inventory page shows. */
export const RECENT_STOCK_MOVEMENT_LIMIT = 25;

export async function listRecentStockMovements(
  repo: CommerceRepository,
  limit: number = RECENT_STOCK_MOVEMENT_LIMIT,
): Promise<StockMovementLedgerRow[]> {
  if (!Number.isFinite(limit) || limit <= 0) {
    return [];
  }
  return repo.listRecentStockMovements(Math.min(100, Math.trunc(limit)));
}

/**
 * D-198 Milestone 2 — one order's ledger rows. A malformed/unknown id answers
 * an empty list rather than reaching PostgreSQL's uuid cast.
 */
export async function listOrderStockMovements(
  repo: CommerceRepository,
  orderId: string,
): Promise<StockMovementLedgerRow[]> {
  if (!isUuid(orderId)) {
    return [];
  }
  return repo.listOrderStockMovements(orderId);
}

export type InventoryMutationResult =
  | { ok: true; variantId: string }
  | {
      ok: false;
      code: 'VALIDATION_ERROR' | 'NOT_FOUND';
      message: string;
      issues?: Array<{ field: string; message: string }>;
    };

/**
 * A malformed id is invalid INPUT, not a missing row: refusing it here keeps the
 * driver out of the path, so the merchant sees a field message instead of the
 * repository boundary's coarse `UNEXPECTED` (D-171 §2.2).
 */
function invalidVariantId(): InventoryMutationResult {
  return {
    ok: false,
    code: 'VALIDATION_ERROR',
    message: 'شناسهٔ گونه معتبر نیست.',
    issues: [{ field: 'variantId', message: 'شناسهٔ گونه معتبر نیست.' }],
  };
}

export async function updateStock(
  repo: CommerceRepository,
  variantId: string,
  stockQuantity: unknown,
): Promise<InventoryMutationResult> {
  if (!isUuid(variantId)) {
    return invalidVariantId();
  }
  const validation = validateStockValue(stockQuantity);
  if (!validation.ok) {
    return {
      ok: false,
      code: 'VALIDATION_ERROR',
      message: issuesToMessage(validation.issues),
      issues: validation.issues,
    };
  }
  const updated = await repo.updateVariantStock(variantId, stockQuantity as number);
  return updated
    ? { ok: true, variantId }
    : { ok: false, code: 'NOT_FOUND', message: 'این گونه در فهرست موجودی پیدا نشد.' };
}

export async function updatePrice(
  repo: CommerceRepository,
  variantId: string,
  priceOverride: unknown,
): Promise<InventoryMutationResult> {
  if (!isUuid(variantId)) {
    return invalidVariantId();
  }
  const validation = validatePriceOverride(priceOverride);
  if (!validation.ok) {
    return {
      ok: false,
      code: 'VALIDATION_ERROR',
      message: issuesToMessage(validation.issues),
      issues: validation.issues,
    };
  }
  const updated = await repo.updateVariantPrice(
    variantId,
    priceOverride === null ? null : (priceOverride as number),
  );
  return updated
    ? { ok: true, variantId }
    : { ok: false, code: 'NOT_FOUND', message: 'این گونه در فهرست موجودی پیدا نشد.' };
}
