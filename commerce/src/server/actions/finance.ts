'use server';

import { revalidatePath } from 'next/cache';

import { ADMIN_REQUIRED_MESSAGE } from '../auth/admin-auth';
import { getAdminSession } from '../auth/admin-request';
import { withRepository, type CommerceActionResult } from '../db-context';
import {
  approveSellerSettlement,
  generateSellerSettlementsForPeriod,
  markSellerSettlementPaid,
  rejectSellerSettlement,
} from '../services/seller-settlements';
import {
  completeSellerPayoutRequest,
  getSellerPayoutRequestForAdminActionView,
  rejectSellerPayoutRequest,
} from '../services/seller-payout-requests';
import {
  clearSellerCommissionPercent,
  setSellerCommissionPercent,
} from '../services/seller-commissions';

/**
 * D-205 Phase 5 Step 2 — the admin finance actions.
 *
 * ADMIN ONLY: the proxy guards `/admin/**`, and because a Server Action is its
 * own global entry point every action re-checks the admin session HERE before
 * reading or validating anything. The actor (`reviewed_by` / `paid_by`) is
 * always the verified session username, never an argument from the browser.
 *
 * Strict transitions are enforced by the service + the repository's conditional
 * UPDATEs (PENDING → APPROVED | REJECTED; APPROVED → PAID). No action touches a
 * snapshot amount or rate, and "mark paid" only records status/timestamps.
 */

async function adminActor(): Promise<string | null> {
  const session = await getAdminSession();
  return session?.username ?? null;
}

function revalidateFinance(): void {
  revalidatePath('/admin/finance');
}

export async function generateSellerSettlementsAction(input: {
  periodStart: string;
  periodEnd: string;
}): Promise<CommerceActionResult<{ created: number; existing: number }>> {
  const actor = await adminActor();
  if (actor === null) {
    return { ok: false, code: 'UNAUTHORIZED', message: ADMIN_REQUIRED_MESSAGE };
  }
  const periodStart =
    typeof input?.periodStart === 'string' ? new Date(input.periodStart) : new Date(NaN);
  const periodEnd =
    typeof input?.periodEnd === 'string' ? new Date(input.periodEnd) : new Date(NaN);
  const result = await withRepository(async (repository) => {
    const outcome = await generateSellerSettlementsForPeriod(repository, {
      periodStart,
      periodEnd,
    });
    if (!outcome.ok) {
      return { ok: false as const, code: outcome.code, message: outcome.message };
    }
    return {
      ok: true as const,
      data: { created: outcome.created.length, existing: outcome.existing.length },
    };
  });
  if (result.ok) {
    revalidateFinance();
  }
  return result;
}

export async function approveSellerSettlementAction(
  settlementId: string,
): Promise<CommerceActionResult<{ settlementId: string }>> {
  const actor = await adminActor();
  if (actor === null) {
    return { ok: false, code: 'UNAUTHORIZED', message: ADMIN_REQUIRED_MESSAGE };
  }
  const result = await withRepository(async (repository) => {
    const outcome = await approveSellerSettlement(repository, {
      settlementId: typeof settlementId === 'string' ? settlementId : '',
      reviewedBy: actor,
    });
    if (!outcome.ok) {
      return { ok: false as const, code: outcome.code, message: outcome.message };
    }
    return { ok: true as const, data: { settlementId: outcome.settlement.id } };
  });
  if (result.ok) {
    revalidateFinance();
  }
  return result;
}

export async function rejectSellerSettlementAction(input: {
  settlementId: string;
  reason: string;
}): Promise<CommerceActionResult<{ settlementId: string }>> {
  const actor = await adminActor();
  if (actor === null) {
    return { ok: false, code: 'UNAUTHORIZED', message: ADMIN_REQUIRED_MESSAGE };
  }
  const result = await withRepository(async (repository) => {
    const outcome = await rejectSellerSettlement(repository, {
      settlementId: typeof input?.settlementId === 'string' ? input.settlementId : '',
      reviewedBy: actor,
      reason: input?.reason,
    });
    if (!outcome.ok) {
      return { ok: false as const, code: outcome.code, message: outcome.message };
    }
    return { ok: true as const, data: { settlementId: outcome.settlement.id } };
  });
  if (result.ok) {
    revalidateFinance();
  }
  return result;
}

export async function markSellerSettlementPaidAction(
  settlementId: string,
): Promise<CommerceActionResult<{ settlementId: string }>> {
  const actor = await adminActor();
  if (actor === null) {
    return { ok: false, code: 'UNAUTHORIZED', message: ADMIN_REQUIRED_MESSAGE };
  }
  const result = await withRepository(async (repository) => {
    const outcome = await markSellerSettlementPaid(repository, {
      settlementId: typeof settlementId === 'string' ? settlementId : '',
      paidBy: actor,
    });
    if (!outcome.ok) {
      return { ok: false as const, code: outcome.code, message: outcome.message };
    }
    return { ok: true as const, data: { settlementId: outcome.settlement.id } };
  });
  if (result.ok) {
    revalidateFinance();
  }
  return result;
}

/* ------------------------------------------- D-205 Phase 6 Step 1 — payout requests */

/**
 * Complete a REQUESTED payout request: request COMPLETED + settlement PAID in
 * ONE transaction (record only — no money moves). `completed_by`/`paid_by` is
 * the verified admin session username, never an argument from the browser.
 */
export async function completeSellerPayoutRequestAction(
  requestId: string,
): Promise<CommerceActionResult<{ requestId: string; settlementId: string }>> {
  const actor = await adminActor();
  if (actor === null) {
    return { ok: false, code: 'UNAUTHORIZED', message: ADMIN_REQUIRED_MESSAGE };
  }
  const result = await withRepository(async (repository) => {
    const outcome = await completeSellerPayoutRequest(repository, {
      requestId: typeof requestId === 'string' ? requestId : '',
      completedBy: actor,
    });
    if (!outcome.ok) {
      return { ok: false as const, code: outcome.code, message: outcome.message };
    }
    return {
      ok: true as const,
      data: { requestId: outcome.request.id, settlementId: outcome.settlement.id },
    };
  });
  if (result.ok) {
    revalidateFinance();
    revalidatePath('/seller/finance');
  }
  return result;
}

/**
 * Owner-only: fetch the FULL IBAN for ONE REQUESTED payout request when the
 * admin explicitly opens its action view. The finance list payload never
 * carries the full IBAN — only this on-demand call returns it, and only for a
 * request that is still REQUESTED (terminal requests answer NOT_FOUND).
 */
export async function getSellerPayoutRequestIbanAction(
  requestId: string,
): Promise<CommerceActionResult<{ requestId: string; iban: string }>> {
  const actor = await adminActor();
  if (actor === null) {
    return { ok: false, code: 'UNAUTHORIZED', message: ADMIN_REQUIRED_MESSAGE };
  }
  const result = await withRepository(async (repository) => {
    const outcome = await getSellerPayoutRequestForAdminActionView(repository, {
      requestId: typeof requestId === 'string' ? requestId : '',
    });
    if (!outcome.ok) {
      return {
        ok: false as const,
        code: outcome.code,
        message: outcome.message,
        ...(outcome.field === undefined ? {} : { field: outcome.field }),
      };
    }
    return {
      ok: true as const,
      data: { requestId: outcome.request.id, iban: outcome.request.iban },
    };
  });
  return result;
}

/**
 * Reject a REQUESTED payout request with the shared 1..1000 reason; the linked
 * settlement stays APPROVED and the seller may submit a fresh request.
 */
export async function rejectSellerPayoutRequestAction(input: {
  requestId: string;
  reason: string;
}): Promise<CommerceActionResult<{ requestId: string }>> {
  const actor = await adminActor();
  if (actor === null) {
    return { ok: false, code: 'UNAUTHORIZED', message: ADMIN_REQUIRED_MESSAGE };
  }
  const result = await withRepository(async (repository) => {
    const outcome = await rejectSellerPayoutRequest(repository, {
      requestId: typeof input?.requestId === 'string' ? input.requestId : '',
      reviewedBy: actor,
      reason: input?.reason,
    });
    if (!outcome.ok) {
      return {
        ok: false as const,
        code: outcome.code,
        message: outcome.message,
        ...(outcome.field === undefined ? {} : { field: outcome.field }),
      };
    }
    return { ok: true as const, data: { requestId: outcome.request.id } };
  });
  if (result.ok) {
    revalidateFinance();
    revalidatePath('/seller/finance');
  }
  return result;
}

/* ------------------------------------------- D-205 per-seller commission rates */

/**
 * Admin-only: set one seller's individual commission override (integer 0..100,
 * validated server-side). Only future settlements use the new rate; existing
 * snapshots are untouched. The seller can never call or influence this write.
 */
export async function setSellerCommissionRateAction(input: {
  sellerId: unknown;
  commissionPercent: unknown;
}): Promise<CommerceActionResult<{ sellerId: string; effectiveCommissionPercent: number }>> {
  const actor = await adminActor();
  if (actor === null) {
    return { ok: false, code: 'UNAUTHORIZED', message: ADMIN_REQUIRED_MESSAGE };
  }
  const result = await withRepository(async (repository) => {
    const outcome = await setSellerCommissionPercent(repository, {
      sellerId: input?.sellerId,
      commissionPercent: input?.commissionPercent,
    });
    if (!outcome.ok) {
      return {
        ok: false as const,
        code: outcome.code,
        message: outcome.message,
        ...(outcome.field === undefined ? {} : { field: outcome.field }),
      };
    }
    return {
      ok: true as const,
      data: {
        sellerId: outcome.setting.sellerId,
        effectiveCommissionPercent: outcome.effectiveCommissionPercent,
      },
    };
  });
  if (result.ok) {
    revalidateFinance();
  }
  return result;
}

/**
 * Admin-only: clear one seller's individual override (stores NULL), so the
 * seller falls back to the global default (10%) for future generations.
 */
export async function clearSellerCommissionRateAction(
  sellerId: unknown,
): Promise<CommerceActionResult<{ sellerId: string; effectiveCommissionPercent: number }>> {
  const actor = await adminActor();
  if (actor === null) {
    return { ok: false, code: 'UNAUTHORIZED', message: ADMIN_REQUIRED_MESSAGE };
  }
  const result = await withRepository(async (repository) => {
    const outcome = await clearSellerCommissionPercent(repository, { sellerId });
    if (!outcome.ok) {
      return {
        ok: false as const,
        code: outcome.code,
        message: outcome.message,
        ...(outcome.field === undefined ? {} : { field: outcome.field }),
      };
    }
    return {
      ok: true as const,
      data: {
        sellerId: outcome.setting.sellerId,
        effectiveCommissionPercent: outcome.effectiveCommissionPercent,
      },
    };
  });
  if (result.ok) {
    revalidateFinance();
  }
  return result;
}
