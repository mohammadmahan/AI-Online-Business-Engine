'use server';

import { revalidatePath } from 'next/cache';

import { getAdminSession } from '../auth/admin-request';
import type { CommerceActionFailureCode, CommerceActionResult } from '../db-context';
import { withRepository } from '../db-context';
import { approveApproval, rejectApproval } from '../services/seller-products';

/**
 * D-205 Phase 2 — the owner's approval actions (`/admin/approvals`).
 *
 * ADMIN ONLY: the session comes from the ADMIN cookie (`getAdminSession`), and
 * a seller session cannot produce it (separate cookie, separate secret). The
 * reviewer name (`reviewed_by`) is ALWAYS the verified admin username — never
 * an argument from the browser.
 *
 * Approve/Reject are idempotent at the storage layer: a retry on an already
 * decided request changes nothing and reports `already: true`.
 */

const ADMIN_REQUIRED = 'برای بررسی درخواست‌ها ابتدا وارد پنل مدیریت شوید.';

function mapCode(reason: string): CommerceActionFailureCode {
  switch (reason) {
    case 'NOT_FOUND':
      return 'NOT_FOUND';
    case 'NOT_PENDING':
    case 'NOT_APPLICABLE':
    case 'PRODUCT_MISSING':
      return 'ILLEGAL_STATE';
    case 'NOT_SELLER_PRODUCT':
    case 'INVALID_PAYLOAD':
    case 'INVALID_REASON':
      return 'VALIDATION_ERROR';
    default:
      return 'CONFLICT';
  }
}

function revalidateAfterDecision(): void {
  revalidatePath('/admin/approvals');
  revalidatePath('/admin/products');
  revalidatePath('/admin');
  revalidatePath('/admin/inventory');
  revalidatePath('/seller');
  revalidatePath('/seller/products');
  revalidatePath('/catalog');
  revalidatePath('/products/[slug]', 'page');
}

export async function approveProductApprovalAction(
  approvalId: string,
): Promise<CommerceActionResult<{ approvalId: string; already: boolean }>> {
  const session = await getAdminSession();
  if (session === null) {
    return { ok: false, code: 'UNAUTHORIZED', message: ADMIN_REQUIRED };
  }
  const result = await withRepository(async (repository) => {
    if (typeof approvalId !== 'string') {
      return { ok: false as const, code: 'VALIDATION_ERROR' as const, message: 'شناسهٔ درخواست معتبر نیست.' };
    }
    const outcome = await approveApproval(repository, approvalId, session.username);
    if (!outcome.ok) {
      return {
        ok: false as const,
        code: mapCode(outcome.code),
        message: outcome.message,
      };
    }
    return { ok: true as const, data: { approvalId, already: outcome.already } };
  });
  if (result.ok) {
    revalidateAfterDecision();
  }
  return result;
}

export async function rejectProductApprovalAction(input: {
  approvalId: string;
  reason: unknown;
}): Promise<CommerceActionResult<{ approvalId: string; already: boolean }>> {
  const session = await getAdminSession();
  if (session === null) {
    return { ok: false, code: 'UNAUTHORIZED', message: ADMIN_REQUIRED };
  }
  const result = await withRepository(async (repository) => {
    if (typeof input?.approvalId !== 'string') {
      return { ok: false as const, code: 'VALIDATION_ERROR' as const, message: 'شناسهٔ درخواست معتبر نیست.' };
    }
    const outcome = await rejectApproval(repository, input.approvalId, session.username, input.reason);
    if (!outcome.ok) {
      return {
        ok: false as const,
        code: mapCode(outcome.code),
        message: outcome.message,
      };
    }
    return { ok: true as const, data: { approvalId: input.approvalId, already: outcome.already } };
  });
  if (result.ok) {
    revalidateAfterDecision();
  }
  return result;
}
