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
