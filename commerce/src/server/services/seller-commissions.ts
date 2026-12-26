import {
  DEFAULT_SELLER_COMMISSION_PERCENT,
  validateSellerCommissionRateInput,
} from '@/lib/seller-settlements';
import { isUuid } from '@/lib/validation';

import type { CommerceRepository, SellerCommissionSettingRow } from '../repository';

/**
 * Per-seller commission overrides (admin-only).
 *
 * Effective rate at generation time = the seller's `commission_percent` when
 * set, otherwise DEFAULT_SELLER_COMMISSION_PERCENT (10%). These functions are
 * called only by admin-guarded finance actions; there is no seller-side write
 * for commission, so a seller can never change their own rate.
 */

export type SellerCommissionFailureCode = 'VALIDATION_ERROR' | 'NOT_FOUND' | 'UNEXPECTED';

export interface SellerCommissionFailure {
  ok: false;
  code: SellerCommissionFailureCode;
  message: string;
  field?: string;
}

export const SELLER_COMMISSIONS_READ_FAILED_MESSAGE =
  'خواندن نرخ‌های کمیسیون فروشندگان ممکن نشد؛ دوباره تلاش کنید.';
export const SELLER_COMMISSION_UPDATE_FAILED_MESSAGE =
  'ثبت نرخ کمیسیون انجام نشد؛ دوباره تلاش کنید.';
export const SELLER_COMMISSION_NOT_FOUND_MESSAGE = 'فروشندهٔ مورد نظر پیدا نشد.';

function failure(
  code: SellerCommissionFailureCode,
  message: string,
  field?: string,
): SellerCommissionFailure {
  return field === undefined ? { ok: false, code, message } : { ok: false, code, message, field };
}

export type SellerCommissionSettingsRead =
  | { ok: true; rows: SellerCommissionSettingRow[] }
  | { ok: false; message: string };

/** Every seller with its raw override (`null` = global default applies). */
export async function listSellerCommissionSettings(
  repository: CommerceRepository,
): Promise<SellerCommissionSettingsRead> {
  try {
    return { ok: true, rows: await repository.listSellerCommissionSettings() };
  } catch {
    return { ok: false, message: SELLER_COMMISSIONS_READ_FAILED_MESSAGE };
  }
}

export type SellerCommissionUpdateResult =
  | {
      ok: true;
      setting: SellerCommissionSettingRow;
      effectiveCommissionPercent: number;
    }
  | SellerCommissionFailure;

function normalizeSellerId(raw: unknown): string | null {
  const sellerId = typeof raw === 'string' ? raw.trim() : '';
  return isUuid(sellerId) ? sellerId : null;
}

/**
 * Sets one seller's individual commission override. The rate is validated
 * server-side: integer 0..100 only; invalid values are refused before any
 * write. Existing settlement snapshots are never touched.
 */
export async function setSellerCommissionPercent(
  repository: CommerceRepository,
  input: { sellerId: unknown; commissionPercent: unknown },
): Promise<SellerCommissionUpdateResult> {
  const sellerId = normalizeSellerId(input?.sellerId);
  if (sellerId === null) {
    return failure('NOT_FOUND', SELLER_COMMISSION_NOT_FOUND_MESSAGE);
  }
  const validated = validateSellerCommissionRateInput(input?.commissionPercent);
  if (!validated.ok) {
    return failure('VALIDATION_ERROR', validated.message, 'commissionPercent');
  }
  try {
    const setting = await repository.updateSellerCommissionPercent(sellerId, validated.value);
    if (setting === null) {
      return failure('NOT_FOUND', SELLER_COMMISSION_NOT_FOUND_MESSAGE);
    }
    return { ok: true, setting, effectiveCommissionPercent: validated.value };
  } catch {
    return failure('UNEXPECTED', SELLER_COMMISSION_UPDATE_FAILED_MESSAGE);
  }
}

/**
 * Clears one seller's individual override (stores NULL) so the seller falls
 * back to the global default (10%) for future settlement generations.
 */
export async function clearSellerCommissionPercent(
  repository: CommerceRepository,
  input: { sellerId: unknown },
): Promise<SellerCommissionUpdateResult> {
  const sellerId = normalizeSellerId(input?.sellerId);
  if (sellerId === null) {
    return failure('NOT_FOUND', SELLER_COMMISSION_NOT_FOUND_MESSAGE);
  }
  try {
    const setting = await repository.updateSellerCommissionPercent(sellerId, null);
    if (setting === null) {
      return failure('NOT_FOUND', SELLER_COMMISSION_NOT_FOUND_MESSAGE);
    }
    return {
      ok: true,
      setting,
      effectiveCommissionPercent: DEFAULT_SELLER_COMMISSION_PERCENT,
    };
  } catch {
    return failure('UNEXPECTED', SELLER_COMMISSION_UPDATE_FAILED_MESSAGE);
  }
}
