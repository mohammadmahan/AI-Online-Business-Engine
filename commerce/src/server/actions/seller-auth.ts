'use server';

import type { Route } from 'next';
import { redirect } from 'next/navigation';

import {
  SELLER_HOME_PATH,
  SELLER_LOGIN_PATH,
  SELLER_LOGIN_THROTTLED_MESSAGE,
  SELLER_PHONE_PASSWORD_REQUIRED_MESSAGE,
  createSellerLoginThrottle,
  createSellerSessionToken,
  normalizeSellerLoginPhone,
  readSellerAuthState,
  safeSellerRedirect,
  sellerAuthProblemMessage,
} from '../auth/seller-auth';
import { clearSellerSessionCookie, setSellerSessionCookie } from '../auth/seller-request';
import { DB_NOT_CONFIGURED_MESSAGE, getRepository } from '../db-context';
import { authenticateDevSeller, authenticateSeller } from '../services/sellers';

/**
 * D-205 Phase 0 — sign in / sign out for the seller panel.
 *
 * The credentials are checked HERE (server side) against the seller account
 * rows and the only thing that leaves is the seller's own HttpOnly signed
 * cookie (`commerce_seller_session`, 7 days) — never the admin cookie. The
 * failure counter is per process and memory-only, separate from the admin
 * form's own counter.
 *
 * OTP is Phase 2 of the plan: in Phase 0 the seller signs in with mobile
 * number + password (`docs/roadmap/SELLER_PANEL_PLAN.md` §3, "/seller/login").
 */

export interface SellerLoginInput {
  phone: unknown;
  password: unknown;
  /** Where the proxy was taking the seller before it asked for a sign-in. */
  next?: unknown;
}

export type SellerLoginResult = { ok: true } | { ok: false; message: string };

const throttle = createSellerLoginThrottle();

export async function sellerLoginAction(input: SellerLoginInput): Promise<SellerLoginResult> {
  const state = readSellerAuthState();
  if (!state.configured) {
    return { ok: false, message: sellerAuthProblemMessage(state.problem) };
  }
  if (throttle.isBlocked()) {
    return { ok: false, message: SELLER_LOGIN_THROTTLED_MESSAGE };
  }

  const phone = normalizeSellerLoginPhone(input.phone);
  const password = typeof input.password === 'string' ? input.password : '';
  if (phone === null || password.length === 0) {
    return { ok: false, message: SELLER_PHONE_PASSWORD_REQUIRED_MESSAGE };
  }

  const repository = getRepository();
  if (repository === null) {
    return { ok: false, message: DB_NOT_CONFIGURED_MESSAGE };
  }

  const outcome = await authenticateSeller(repository, { phone, password });
  if (!outcome.ok) {
    // Only a wrong phone/password counts toward the brute-force window: an
    // unapproved or suspended account is not a guess, and throttling it would
    // lock a legitimate owner out of their own explanation.
    if (outcome.reason !== 'PENDING' && outcome.reason !== 'SUSPENDED') {
      throttle.recordFailure();
    }
    return { ok: false, message: outcome.message };
  }

  throttle.reset();
  const { token, expiresAt } = createSellerSessionToken(state.config, {
    sellerId: outcome.sellerId,
    userId: outcome.userId,
  });
  await setSellerSessionCookie(token, expiresAt);
  // Validated to be a same-site /seller path (see `safeSellerRedirect`); the
  // cast only satisfies Next's generated route union, which cannot know a
  // runtime value.
  redirect(safeSellerRedirect(input.next) as Route);
}

export async function sellerLogoutAction(): Promise<void> {
  await clearSellerSessionCookie();
  redirect(SELLER_LOGIN_PATH as Route);
}

/**
 * D-205 Phase 1 — LOCAL DEVELOPMENT ONLY quick login (no arguments).
 *
 * A server action, so the browser cannot pass a seller id: the action re-reads
 * every gate from the server environment and reads the ONE configured
 * `SELLER_DEV_LOGIN_ID` seller. When any gate is missing (not development,
 * flag off, not the local harness database, no valid id) or the configured
 * seller is missing / not `SELLER` / not `ACTIVE`, it returns a refusal and
 * sets NO cookie. On success it issues the NORMAL signed seller cookie
 * through the same `createSellerSessionToken` + `setSellerSessionCookie` path
 * as the password login — never a client-side session, never the admin cookie.
 */
export async function sellerDevLoginAction(): Promise<SellerLoginResult> {
  const auth = readSellerAuthState();
  if (!auth.configured) {
    return { ok: false, message: sellerAuthProblemMessage(auth.problem) };
  }
  const repository = getRepository();
  if (repository === null) {
    return { ok: false, message: DB_NOT_CONFIGURED_MESSAGE };
  }
  const outcome = await authenticateDevSeller(repository, process.env);
  if (!outcome.ok) {
    return { ok: false, message: outcome.message };
  }
  const { token, expiresAt } = createSellerSessionToken(auth.config, {
    sellerId: outcome.sellerId,
    userId: outcome.userId,
  });
  await setSellerSessionCookie(token, expiresAt);
  redirect(SELLER_HOME_PATH as Route);
}
