'use server';

import { revalidatePath } from 'next/cache';

import type { SellerSocialRequestStatus } from '@/lib/seller-social';

import { ADMIN_REQUIRED_MESSAGE } from '../auth/admin-auth';
import { getAdminSession } from '../auth/admin-request';
import { withAdminRepository } from '../auth/with-admin';
import { withSellerRepository } from '../auth/with-seller';
import type { CommerceActionFailure, CommerceActionResult } from '../db-context';
import {
  approveSellerSocialRequest,
  createSellerSocialRequest,
  rejectSellerSocialRequest,
  type SellerSocialFailureCode,
} from '../services/social-requests';

/**
 * D-205 Phase 4 — the seller social-publish request actions.
 *
 *  - `createSellerSocialRequestAction` is a SELLER action: it runs inside
 *    `withSellerRepository`, so the seller id ALWAYS comes from the verified
 *    seller session and an anonymous call answers UNAUTHORIZED before anything
 *    is validated or read. The channel is FIXED to TELEGRAM server-side — any
 *    channel a client sends is ignored (Instagram has no seller path here).
 *  - `approveSellerSocialRequestAction` / `rejectSellerSocialRequestAction` are
 *    ADMIN actions: the admin session is required BEFORE validation, and the
 *    reviewer is the verified admin username. Approval creates/reuses only the
 *    existing TELEGRAM draft; nothing is scheduled or dispatched.
 *
 * The service owns the rules; these actions check the argument SHAPE, map a
 * refusal to the serializable result and revalidate the two surfaces that show
 * the request: `/seller/social` and `/admin/social`.
 */

function mapCode(code: SellerSocialFailureCode): CommerceActionFailure['code'] {
  switch (code) {
    case 'VALIDATION_ERROR':
      return 'VALIDATION_ERROR';
    case 'NOT_FOUND':
      return 'NOT_FOUND';
    case 'ILLEGAL_STATE':
      return 'ILLEGAL_STATE';
    case 'CONFLICT':
      return 'CONFLICT';
    default:
      return 'UNEXPECTED';
  }
}

function revalidateSellerSocial(): void {
  revalidatePath('/seller/social');
  revalidatePath('/admin/social');
}

/** Seller asks for a Telegram post on ONE of their own PUBLISHED products. */
export async function createSellerSocialRequestAction(input: unknown): Promise<
  CommerceActionResult<{ requestId: string; status: SellerSocialRequestStatus; channel: 'TELEGRAM' }>
> {
  return withSellerRepository<{
    requestId: string;
    status: SellerSocialRequestStatus;
    channel: 'TELEGRAM';
  }>(
    async (repository, session) => {
      const body =
        typeof input === 'object' && input !== null ? (input as Record<string, unknown>) : {};
      // Only `productId` is read: `channel` is fixed to TELEGRAM in the service.
      const result = await createSellerSocialRequest(repository, session.sellerId, {
        productId: body.productId,
      });
      if (!result.ok) {
        return { ok: false as const, code: mapCode(result.code), message: result.message };
      }
      revalidateSellerSocial();
      return {
        ok: true as const,
        data: {
          requestId: result.request.id,
          status: result.request.status,
          channel: result.request.channel,
        },
      };
    },
  );
}

export async function approveSellerSocialRequestAction(
  requestId: unknown,
): Promise<
  CommerceActionResult<{ requestId: string; already: boolean; draftId: string | null; draftCreated: boolean }>
> {
  const session = await getAdminSession();
  if (session === null) {
    return { ok: false, code: 'UNAUTHORIZED', message: ADMIN_REQUIRED_MESSAGE };
  }
  return withAdminRepository<{
    requestId: string;
    already: boolean;
    draftId: string | null;
    draftCreated: boolean;
  }>(async (repository) => {
    if (typeof requestId !== 'string' || requestId.trim() === '') {
      return {
        ok: false as const,
        code: 'VALIDATION_ERROR' as const,
        message: 'شناسهٔ درخواست معتبر نیست.',
      };
    }
    const result = await approveSellerSocialRequest(repository, {
      requestId,
      reviewer: session.username,
    });
    if (!result.ok) {
      return { ok: false as const, code: mapCode(result.code), message: result.message };
    }
    revalidateSellerSocial();
    return {
      ok: true as const,
      data: {
        requestId: result.requestId,
        already: result.already,
        draftId: result.draftId,
        draftCreated: result.draftCreated,
      },
    };
  });
}

export async function rejectSellerSocialRequestAction(input: {
  requestId?: unknown;
  reason?: unknown;
}): Promise<CommerceActionResult<{ requestId: string; already: boolean }>> {
  const session = await getAdminSession();
  if (session === null) {
    return { ok: false, code: 'UNAUTHORIZED', message: ADMIN_REQUIRED_MESSAGE };
  }
  return withAdminRepository<{ requestId: string; already: boolean }>(async (repository) => {
    const body = typeof input === 'object' && input !== null ? input : {};
    if (typeof body.requestId !== 'string' || body.requestId.trim() === '') {
      return {
        ok: false as const,
        code: 'VALIDATION_ERROR' as const,
        message: 'شناسهٔ درخواست معتبر نیست.',
      };
    }
    const result = await rejectSellerSocialRequest(repository, {
      requestId: body.requestId,
      reason: body.reason,
      reviewer: session.username,
    });
    if (!result.ok) {
      return { ok: false as const, code: mapCode(result.code), message: result.message };
    }
    revalidateSellerSocial();
    return { ok: true as const, data: { requestId: result.requestId, already: result.already } };
  });
}
