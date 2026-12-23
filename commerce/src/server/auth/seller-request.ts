import { cookies } from 'next/headers';

import { getRepository } from '../db-context';
import {
  SELLER_SESSION_COOKIE,
  readSellerAuthState,
  verifySellerSessionToken,
} from './seller-auth';

/**
 * D-205 Phase 0 — request-side glue for the seller guard.
 *
 * The rules live in `./seller-auth` (pure, unit tested); this module is the
 * only place that touches Next.js request/response state for the seller
 * panel. The cookie name, expiry and secret are the seller's own — nothing
 * here reads the admin cookie, so an admin session cannot leak in.
 */

export interface SellerSession {
  sellerId: string;
  userId: string;
  shopName: string;
}

/**
 * The ACTIVE seller for THIS request, or `null`.
 *
 * Never trusts the cookie blindly: the signed token is verified, then the
 * seller row is re-read from the database and must still be `ACTIVE` with
 * role `SELLER` and the same login account the token signed. A suspended,
 * pending or vanished seller therefore has no session, even with an
 * unexpired cookie. An absent database is an absence of session. `null`.
 */
export async function getSellerSession(): Promise<SellerSession | null> {
  const state = readSellerAuthState();
  if (!state.configured) {
    return null;
  }
  let token: string | undefined;
  try {
    token = (await cookies()).get(SELLER_SESSION_COOKIE)?.value;
  } catch {
    // No request scope (a CLI call, or a unit test): there is no cookie jar, so
    // there is no session. This is an absence, not a hidden failure.
    return null;
  }
  const claims = verifySellerSessionToken(token, state.config);
  if (claims === null) {
    return null;
  }
  const repository = getRepository();
  if (repository === null) {
    return null;
  }
  let record;
  try {
    record = await repository.getSellerSessionRecord(claims.sellerId);
  } catch {
    return null;
  }
  if (
    record === null ||
    record.userId !== claims.userId ||
    record.role !== 'SELLER' ||
    record.status !== 'ACTIVE'
  ) {
    return null;
  }
  return {
    sellerId: record.sellerId,
    userId: record.userId,
    shopName: record.shopName,
  };
}

/** Sets the signed seller cookie. Only callable from a Server Action / Route Handler. */
export async function setSellerSessionCookie(token: string, expiresAt: number): Promise<void> {
  const store = await cookies();
  store.set(SELLER_SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    // Local runs are plain HTTP on loopback; a Secure cookie would never be
    // sent there. A production deployment terminates TLS, so the flag is on.
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    expires: new Date(expiresAt),
  });
}

export async function clearSellerSessionCookie(): Promise<void> {
  const store = await cookies();
  store.set(SELLER_SESSION_COOKIE, '', {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 0,
  });
}
