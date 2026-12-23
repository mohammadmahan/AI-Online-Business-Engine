import { NextResponse, type NextRequest } from 'next/server';

import {
  ADMIN_LOGIN_PATH,
  ADMIN_REQUIRED_MESSAGE,
  ADMIN_SESSION_COOKIE,
  adminAuthProblemMessage,
  decideAdminAccess,
  readAdminAuthState,
} from '@/server/auth/admin-auth';
import {
  SELLER_LOGIN_PATH,
  SELLER_REQUIRED_MESSAGE,
  SELLER_SESSION_COOKIE,
  decideSellerAccess,
  isSellerPath,
  readSellerAuthState,
  sellerAuthProblemMessage,
  verifySellerSessionToken,
  type SellerAccessSeller,
} from '@/server/auth/seller-auth';
import { getRepository } from '@/server/db-context';

/**
 * D-172 Phase 4 — the merchant panel's gate.
 *
 * Next 16 calls this file `proxy.ts` (its predecessor was `middleware.ts`) and
 * runs it on the Node.js runtime, which is why the guard can use Node's crypto
 * directly. The RULES live in `@/server/auth/admin-auth` so they are unit tested
 * independently; this file only turns a decision into a response.
 *
 * It covers BOTH surfaces the panel exposes:
 *  - `/admin/**` pages (including the printable packing slip) → redirect to login;
 *  - `/admin/**` API routes such as the local media upload edge → 401 JSON, so a
 *    script fails loudly instead of receiving an HTML login page.
 *
 * When the guard itself is not configured the answer is a refusal, never an open
 * door (D-171 §2.2): pages land on the login screen with the configuration
 * problem stated, APIs answer 503.
 *
 * D-205 Phase 0 adds the seller panel's OWN gate, completely separate from the
 * admin one: `/seller/**` (and a future `/api/seller/**`) is governed by
 * `decideSellerAccess`, which reads ONLY the seller cookie
 * (`commerce_seller_session`) and re-reads the live seller row from the
 * database so only an ACTIVE `SELLER` passes. The admin branch reads ONLY the
 * admin cookie, so:
 *  - an admin session does NOT grant `/seller/**` (the seller branch never
 *    looks at the admin cookie);
 *  - a seller session NEVER reaches `/admin/**` (the admin branch never looks
 *    at the seller cookie, and the seller token is a 4-part token the admin
 *    verifier refuses).
 * The two path sets do not overlap (`isSellerPath` is checked first).
 */

function adminResponse(request: NextRequest): NextResponse {
  const { pathname, search } = request.nextUrl;
  const state = readAdminAuthState();
  const decision = decideAdminAccess({
    pathname,
    search,
    sessionToken: request.cookies.get(ADMIN_SESSION_COOKIE)?.value,
    state,
  });

  switch (decision.action) {
    case 'allow':
      return NextResponse.next();

    case 'login': {
      const url = request.nextUrl.clone();
      url.pathname = ADMIN_LOGIN_PATH;
      url.search = '';
      url.searchParams.set('next', decision.next);
      return NextResponse.redirect(url);
    }

    case 'misconfigured': {
      if (pathname.startsWith('/api/')) {
        return NextResponse.json(
          {
            ok: false,
            code: decision.problem === 'ABSENT' ? 'ADMIN_NOT_CONFIGURED' : 'ADMIN_CONFIG_INVALID',
            message: adminAuthProblemMessage(decision.problem),
          },
          { status: 503 },
        );
      }
      const url = request.nextUrl.clone();
      url.pathname = ADMIN_LOGIN_PATH;
      url.search = '';
      return NextResponse.redirect(url);
    }

    case 'unauthorized':
      return NextResponse.json(
        { ok: false, code: 'ADMIN_UNAUTHORIZED', message: ADMIN_REQUIRED_MESSAGE },
        { status: 401 },
      );
  }
}

async function sellerResponse(request: NextRequest): Promise<NextResponse> {
  const { pathname, search } = request.nextUrl;
  const state = readSellerAuthState();
  const token = request.cookies.get(SELLER_SESSION_COOKIE)?.value;

  // The live seller row is read AFTER the token verifies (it needs the seller
  // id the token signed). A missing database, a vanished row or a failed query
  // leaves `seller = null` — and the rule fails CLOSED to `inactive`.
  let seller: SellerAccessSeller | null = null;
  if (state.configured && pathname !== SELLER_LOGIN_PATH) {
    const claims = verifySellerSessionToken(token, state.config);
    if (claims !== null) {
      const repository = getRepository();
      if (repository !== null) {
        try {
          const record = await repository.getSellerSessionRecord(claims.sellerId);
          if (record !== null) {
            seller = {
              sellerId: record.sellerId,
              userId: record.userId,
              status: record.status,
              role: record.role,
            };
          }
        } catch {
          seller = null;
        }
      }
    }
  }

  const decision = decideSellerAccess({
    pathname,
    search,
    sessionToken: token,
    state,
    seller,
  });

  switch (decision.action) {
    case 'allow':
      return NextResponse.next();

    case 'login': {
      const url = request.nextUrl.clone();
      url.pathname = SELLER_LOGIN_PATH;
      url.search = '';
      url.searchParams.set('next', decision.next);
      if (decision.reason === 'inactive') {
        url.searchParams.set('reason', 'inactive');
      }
      return NextResponse.redirect(url);
    }

    case 'misconfigured': {
      if (pathname.startsWith('/api/')) {
        return NextResponse.json(
          {
            ok: false,
            code: decision.problem === 'ABSENT' ? 'SELLER_NOT_CONFIGURED' : 'SELLER_CONFIG_INVALID',
            message: sellerAuthProblemMessage(decision.problem),
          },
          { status: 503 },
        );
      }
      const url = request.nextUrl.clone();
      url.pathname = SELLER_LOGIN_PATH;
      url.search = '';
      return NextResponse.redirect(url);
    }

    case 'unauthorized':
      return NextResponse.json(
        {
          ok: false,
          code: decision.reason === 'inactive' ? 'SELLER_INACTIVE' : 'SELLER_UNAUTHORIZED',
          message: SELLER_REQUIRED_MESSAGE,
        },
        { status: 401 },
      );
  }
}

export default async function proxy(request: NextRequest): Promise<NextResponse> {
  if (isSellerPath(request.nextUrl.pathname)) {
    return sellerResponse(request);
  }
  return adminResponse(request);
}

export const config = {
  matcher: [
    '/admin',
    '/admin/:path*',
    '/api/admin',
    '/api/admin/:path*',
    '/seller',
    '/seller/:path*',
    '/api/seller',
    '/api/seller/:path*',
  ],
};
