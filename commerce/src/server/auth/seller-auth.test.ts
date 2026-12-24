import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  ADMIN_SESSION_COOKIE,
  ADMIN_SESSION_TTL_MS,
  createAdminSessionToken,
  decideAdminAccess,
  hashAdminPassword,
  verifyAdminSessionToken,
  type AdminAuthConfig,
} from '@/server/auth/admin-auth';
import {
  SELLER_HOME_PATH,
  SELLER_LOGIN_PATH,
  SELLER_SESSION_COOKIE,
  SELLER_SESSION_TTL_MS,
  SELLER_SESSION_SECRET_VAR,
  SELLER_DEV_LOGIN_ENABLED_VAR,
  SELLER_DEV_LOGIN_ID_VAR,
  decideSellerAccess,
  isLocalHarnessDatabaseUrl,
  readSellerDevLoginState,
  createSellerSessionToken,
  hashSellerPassword,
  isSellerPath,
  normalizeSellerLoginPhone,
  readSellerAuthState,
  safeSellerRedirect,
  sellerAuthProblemMessage,
  verifySellerPassword,
  verifySellerSessionToken,
  type SellerAccessSeller,
  type SellerAuthConfig,
} from '@/server/auth/seller-auth';

/**
 * D-205 Phase 0 — the seller guard's whole rule surface, offline.
 *
 * The properties that matter for Phase 0 are stated as tests: the guard is
 * fail-closed (absent/short secret refuses), the session is its OWN cookie,
 * expiry and secret (never the admin's), only an ACTIVE `SELLER` row passes,
 * and the two panels' sessions do not cross: an admin session is refused at
 * `/seller/**` and a seller session is refused at `/admin/**`.
 */

const SELLER_ID = '11111111-1111-4111-8111-111111111111';
const OTHER_SELLER_ID = '22222222-2222-4222-8222-222222222222';
const USER_ID = '33333333-3333-4333-8333-333333333333';
const OTHER_USER_ID = '44444444-4444-4444-8444-444444444444';
const SECRET = 's'.repeat(48);
const ADMIN_SECRET = 'a'.repeat(48);

function sellerConfig(overrides: Partial<SellerAuthConfig> = {}): SellerAuthConfig {
  return { sessionSecret: SECRET, ...overrides };
}

function adminConfig(overrides: Partial<AdminAuthConfig> = {}): AdminAuthConfig {
  return {
    username: 'owner',
    passwordHash: hashAdminPassword('owner-password', Buffer.from('00112233445566778899aabbccddeeff', 'hex')),
    sessionSecret: ADMIN_SECRET,
    ...overrides,
  };
}

function env(values: Record<string, string | undefined>): NodeJS.ProcessEnv {
  return values as NodeJS.ProcessEnv;
}

const ACTIVE_SELLER: SellerAccessSeller = {
  sellerId: SELLER_ID,
  userId: USER_ID,
  status: 'ACTIVE',
  role: 'SELLER',
};

describe('D-205 seller auth — configuration is fail-closed', () => {
  it('reports ABSENT when SELLER_SESSION_SECRET is missing or blank', () => {
    assert.deepEqual(readSellerAuthState(env({})), { configured: false, problem: 'ABSENT' });
    assert.deepEqual(readSellerAuthState(env({ SELLER_SESSION_SECRET: '   ' })), {
      configured: false,
      problem: 'ABSENT',
    });
    // The admin secret alone is NOT a seller secret: separate sessions.
    assert.deepEqual(readSellerAuthState(env({ ADMIN_SESSION_SECRET: ADMIN_SECRET })), {
      configured: false,
      problem: 'ABSENT',
    });
  });

  it('reports INVALID for a short secret and accepts a long one, trimmed', () => {
    assert.deepEqual(readSellerAuthState(env({ SELLER_SESSION_SECRET: 'short' })), {
      configured: false,
      problem: 'INVALID',
    });
    const state = readSellerAuthState(env({ SELLER_SESSION_SECRET: `  ${SECRET}  ` }));
    assert.equal(state.configured, true);
    assert.equal(state.configured ? state.config.sessionSecret : null, SECRET);
  });

  it('names the variable to set but never echoes the secret', () => {
    const absent = sellerAuthProblemMessage('ABSENT');
    assert.match(absent, /SELLER_SESSION_SECRET/);
    assert.match(absent, /تنظیم نشده/);
    assert.doesNotMatch(absent, new RegExp(SECRET));
    assert.doesNotMatch(sellerAuthProblemMessage('INVALID'), new RegExp(SECRET));
  });
});

describe('D-205 seller auth — separate identity from the admin session', () => {
  it('uses its own cookie name, expiry and secret', () => {
    assert.equal(SELLER_SESSION_COOKIE, 'commerce_seller_session');
    assert.notEqual(SELLER_SESSION_COOKIE, ADMIN_SESSION_COOKIE);
    assert.equal(SELLER_SESSION_TTL_MS, 7 * 24 * 60 * 60 * 1000);
    assert.notEqual(SELLER_SESSION_TTL_MS, ADMIN_SESSION_TTL_MS);
    assert.equal(SELLER_SESSION_SECRET_VAR, 'SELLER_SESSION_SECRET');
  });

  it('accepts the admin scrypt hash format (one hash, one verifier)', () => {
    const hash = hashSellerPassword('a seller password');
    assert.equal(verifySellerPassword('a seller password', hash), true);
    assert.equal(verifySellerPassword('another password', hash), false);
    assert.equal(verifySellerPassword('x', hashAdminPassword('x')), true);
  });
});

describe('D-205 seller auth — signed seller session token', () => {
  it('round-trips the claims and expires at the 7-day TTL', () => {
    const config = sellerConfig();
    const now = 1_700_000_000_000;
    const { token, expiresAt } = createSellerSessionToken(
      config,
      { sellerId: SELLER_ID, userId: USER_ID },
      { now },
    );
    assert.equal(expiresAt, now + SELLER_SESSION_TTL_MS);
    assert.deepEqual(verifySellerSessionToken(token, config, now), {
      sellerId: SELLER_ID,
      userId: USER_ID,
    });
    assert.deepEqual(verifySellerSessionToken(token, config, expiresAt - 1), {
      sellerId: SELLER_ID,
      userId: USER_ID,
    });
    assert.equal(verifySellerSessionToken(token, config, expiresAt), null);
  });

  it('rejects tampering, a foreign secret and different claims', () => {
    const config = sellerConfig();
    const now = 1_700_000_000_000;
    const { token } = createSellerSessionToken(
      config,
      { sellerId: SELLER_ID, userId: USER_ID },
      { now },
    );
    const [expiry, sellerRaw, userRaw, signature] = token.split('.') as [
      string,
      string,
      string,
      string,
    ];

    assert.equal(
      verifySellerSessionToken(`${expiry}.${sellerRaw}.${userRaw}.${signature.slice(0, -2)}aa`, config),
      null,
    );
    assert.equal(
      verifySellerSessionToken(`${Number(expiry) + 1}.${sellerRaw}.${userRaw}.${signature}`, config),
      null,
    );
    assert.equal(
      verifySellerSessionToken(token, { sessionSecret: 'z'.repeat(48) }),
      null,
    );
    // Moving the token to another seller/user breaks the signed claims.
    const otherSeller = Buffer.from(OTHER_SELLER_ID, 'utf8').toString('base64url');
    assert.equal(
      verifySellerSessionToken(`${expiry}.${otherSeller}.${userRaw}.${signature}`, config),
      null,
    );
    const otherUser = Buffer.from(OTHER_USER_ID, 'utf8').toString('base64url');
    assert.equal(
      verifySellerSessionToken(`${expiry}.${sellerRaw}.${otherUser}.${signature}`, config),
      null,
    );
    // The admin secret does not verify a seller token (separate secrets).
    assert.equal(verifySellerSessionToken(token, { sessionSecret: ADMIN_SECRET }), null);
  });

  it('rejects structurally invalid tokens without throwing', () => {
    const config = sellerConfig();
    for (const value of [
      undefined,
      null,
      '',
      'x',
      'a.b.c',
      '123.a.b.c.d',
      'notanumber.a.b.c',
      `${Date.now() + 1000}.${Buffer.from('not-a-uuid').toString('base64url')}.${Buffer.from(USER_ID).toString('base64url')}.sig`,
      42,
    ]) {
      assert.equal(verifySellerSessionToken(value, config), null, String(value));
    }
  });

  it('is NOT accepted by the admin verifier (the token shapes differ)', () => {
    const seller = createSellerSessionToken(
      sellerConfig(),
      { sellerId: SELLER_ID, userId: USER_ID },
      { now: 1_700_000_000_000 },
    );
    const admin = adminConfig();
    assert.equal(verifyAdminSessionToken(seller.token, admin), false);
  });
});

describe('D-205 seller auth — access decisions', () => {
  const configured = { configured: true as const, config: sellerConfig() };
  const absent = { configured: false as const, problem: 'ABSENT' as const };
  const now = 1_700_000_000_000;
  const token = createSellerSessionToken(
    sellerConfig(),
    { sellerId: SELLER_ID, userId: USER_ID },
    { now },
  ).token;

  it('governs only /seller/** (and a future /api/seller/**)', () => {
    for (const pathname of [
      '/',
      '/catalog',
      '/checkout',
      '/products/x',
      '/admin',
      '/admin/orders',
      '/api/admin/media',
    ]) {
      assert.deepEqual(decideSellerAccess({ pathname, state: absent }), { action: 'allow' });
      assert.equal(isSellerPath(pathname), false, pathname);
    }
    for (const pathname of [
      '/seller',
      '/seller/login',
      '/seller/products',
      '/seller/orders',
      '/seller/orders/abc',
      '/seller/social',
      '/api/seller/x',
    ]) {
      assert.equal(isSellerPath(pathname), true, pathname);
    }
    assert.equal(isSellerPath('/seller-foo'), false);
    assert.equal(isSellerPath('/admin/sellers'), false);
  });

  it('leaves the login screen alone even when unconfigured', () => {
    assert.deepEqual(decideSellerAccess({ pathname: SELLER_LOGIN_PATH, state: absent }), {
      action: 'allow',
    });
  });

  it('redirects an anonymous page request to the seller login and remembers the destination', () => {
    assert.deepEqual(
      decideSellerAccess({ pathname: '/seller', state: configured }),
      { action: 'login', next: '/seller', reason: 'signed_out' },
    );
    assert.deepEqual(
      decideSellerAccess({ pathname: '/seller/products', search: '?page=2', state: configured }),
      { action: 'login', next: '/seller/products?page=2', reason: 'signed_out' },
    );
    // The Phase 3 order pages are guarded like every other seller page.
    assert.deepEqual(
      decideSellerAccess({ pathname: '/seller/orders', state: configured }),
      { action: 'login', next: '/seller/orders', reason: 'signed_out' },
    );
    assert.deepEqual(
      decideSellerAccess({
        pathname: '/seller/orders/00000000-0000-4000-8000-000000000000',
        state: configured,
      }),
      {
        action: 'login',
        next: '/seller/orders/00000000-0000-4000-8000-000000000000',
        reason: 'signed_out',
      },
    );
  });

  it('answers unauthorized for a seller API route', () => {
    assert.deepEqual(decideSellerAccess({ pathname: '/api/seller/products', state: configured }), {
      action: 'unauthorized',
      reason: 'signed_out',
    });
    assert.deepEqual(
      decideSellerAccess({ pathname: '/api/seller/products', state: absent }),
      { action: 'misconfigured', problem: 'ABSENT' },
    );
  });

  it('states the configuration problem instead of showing a form', () => {
    assert.deepEqual(decideSellerAccess({ pathname: '/seller', state: absent }), {
      action: 'misconfigured',
      problem: 'ABSENT',
    });
  });

  it('allows ONLY an ACTIVE SELLER row with the signed claims', () => {
    assert.deepEqual(
      decideSellerAccess({
        pathname: '/seller',
        sessionToken: token,
        state: configured,
        now,
        seller: ACTIVE_SELLER,
      }),
      { action: 'allow' },
    );
    assert.deepEqual(
      decideSellerAccess({
        pathname: '/seller/products',
        search: '?page=2',
        sessionToken: token,
        state: configured,
        now,
        seller: ACTIVE_SELLER,
      }),
      { action: 'allow' },
    );
  });

  it('refuses a PENDING, SUSPENDED, vanished or mismatched seller as inactive', () => {
    for (const seller of [
      { ...ACTIVE_SELLER, status: 'PENDING' as const },
      { ...ACTIVE_SELLER, status: 'SUSPENDED' as const },
      null,
      undefined,
      { ...ACTIVE_SELLER, userId: OTHER_USER_ID },
      { ...ACTIVE_SELLER, sellerId: OTHER_SELLER_ID },
      { ...ACTIVE_SELLER, role: 'ADMIN' as unknown as SellerAccessSeller['role'] },
    ]) {
      assert.deepEqual(
        decideSellerAccess({
          pathname: '/seller',
          sessionToken: token,
          state: configured,
          now,
          seller,
        }),
        { action: 'login', next: '/seller', reason: 'inactive' },
        JSON.stringify(seller),
      );
    }
    assert.deepEqual(
      decideSellerAccess({
        pathname: '/api/seller/orders',
        sessionToken: token,
        state: configured,
        now,
        seller: { ...ACTIVE_SELLER, status: 'SUSPENDED' },
      }),
      { action: 'unauthorized', reason: 'inactive' },
    );
  });

  it('refuses an expired token even for an ACTIVE seller', () => {
    assert.deepEqual(
      decideSellerAccess({
        pathname: '/seller',
        sessionToken: token,
        state: configured,
        now: now + SELLER_SESSION_TTL_MS,
        seller: ACTIVE_SELLER,
      }),
      { action: 'login', next: '/seller', reason: 'signed_out' },
    );
  });

  it('refuses an ADMIN session at /seller/** (admin cookie is never read here)', () => {
    const admin = adminConfig();
    const adminToken = createAdminSessionToken(admin, { now }).token;
    // Even handed in as if it were the seller cookie, the admin token is not a
    // seller token (different shape AND different secret).
    assert.deepEqual(
      decideSellerAccess({
        pathname: '/seller',
        sessionToken: adminToken,
        state: configured,
        now,
        seller: ACTIVE_SELLER,
      }),
      { action: 'login', next: '/seller', reason: 'signed_out' },
    );
    // And the proxy's seller branch reads ONLY the seller cookie, so an admin
    // cookie alone leaves the request with no seller token at all.
    assert.deepEqual(
      decideSellerAccess({
        pathname: '/seller',
        sessionToken: undefined,
        state: configured,
        now,
        seller: ACTIVE_SELLER,
      }),
      { action: 'login', next: '/seller', reason: 'signed_out' },
    );
    // The Phase 2 product routes, the Phase 3 order routes and the Phase 4
    // social route are seller paths: an admin session is refused on them too.
    for (const pathname of [
      '/seller/products',
      '/seller/products/new',
      '/seller/products/abc',
      '/seller/orders',
      '/seller/orders/abc',
      '/seller/social',
    ]) {
      assert.equal(isSellerPath(pathname), true, pathname);
      assert.deepEqual(
        decideSellerAccess({
          pathname,
          sessionToken: adminToken,
          state: configured,
          now,
          seller: ACTIVE_SELLER,
        }),
        { action: 'login', next: pathname, reason: 'signed_out' },
        pathname,
      );
    }
  });

  it('refuses a SELLER session at /admin/** (the admin rule never reads it)', () => {
    const admin = adminConfig();
    const adminState = { configured: true as const, config: admin };
    const sellerToken = createSellerSessionToken(
      sellerConfig(),
      { sellerId: SELLER_ID, userId: USER_ID },
      { now },
    ).token;
    // Handed in as the admin cookie, a seller token still fails the admin rule.
    assert.deepEqual(
      decideAdminAccess({
        pathname: '/admin',
        sessionToken: sellerToken,
        state: adminState,
        now,
      }),
      { action: 'login', next: '/admin' },
    );
    // And the admin branch reads only the admin cookie: a seller cookie alone
    // leaves the request with no admin token.
    assert.deepEqual(
      decideAdminAccess({
        pathname: '/admin/orders',
        sessionToken: undefined,
        state: adminState,
        now,
      }),
      { action: 'login', next: '/admin/orders' },
    );
    // /admin/approvals and /admin/social are admin paths like any other: a
    // seller session is refused there too.
    for (const pathname of ['/admin/approvals', '/admin/social']) {
      assert.deepEqual(
        decideAdminAccess({
          pathname,
          sessionToken: sellerToken,
          state: adminState,
          now,
        }),
        { action: 'login', next: pathname },
        pathname,
      );
      assert.deepEqual(
        decideAdminAccess({
          pathname,
          sessionToken: undefined,
          state: adminState,
          now,
        }),
        { action: 'login', next: pathname },
        pathname,
      );
    }
  });
});

describe('D-205 seller auth — post-login redirect is never open', () => {
  it('keeps only same-site /seller paths (never /admin)', () => {
    assert.equal(safeSellerRedirect('/seller'), '/seller');
    assert.equal(safeSellerRedirect('/seller/products'), '/seller/products');
    assert.equal(safeSellerRedirect('/seller/orders?page=2'), '/seller/orders?page=2');
    assert.equal(safeSellerRedirect(SELLER_HOME_PATH), '/seller');
    assert.equal(safeSellerRedirect('//evil.test'), SELLER_HOME_PATH);
    assert.equal(safeSellerRedirect('https://evil.test/seller'), SELLER_HOME_PATH);
    assert.equal(safeSellerRedirect('/\\evil.test'), SELLER_HOME_PATH);
    assert.equal(safeSellerRedirect(SELLER_LOGIN_PATH), SELLER_HOME_PATH);
    assert.equal(safeSellerRedirect(`${SELLER_LOGIN_PATH}?next=/seller`), SELLER_HOME_PATH);
    assert.equal(safeSellerRedirect('/admin'), SELLER_HOME_PATH);
    assert.equal(safeSellerRedirect('/admin/orders'), SELLER_HOME_PATH);
    assert.equal(safeSellerRedirect('/catalog'), SELLER_HOME_PATH);
    assert.equal(safeSellerRedirect('/sellerfoo'), SELLER_HOME_PATH);
    assert.equal(safeSellerRedirect(undefined), SELLER_HOME_PATH);
    assert.equal(safeSellerRedirect(7), SELLER_HOME_PATH);
  });

  it('normalises the login phone to the stored 09… identity', () => {
    assert.equal(normalizeSellerLoginPhone('09120000001'), '09120000001');
    assert.equal(normalizeSellerLoginPhone('۰۹۱۲۳۴۵۶۷۸۹'), '09123456789');
    assert.equal(normalizeSellerLoginPhone('+98 912 345 6789'), '09123456789');
    assert.equal(normalizeSellerLoginPhone('0098 912 345 6789'), '09123456789');
    assert.equal(normalizeSellerLoginPhone('989123456789'), '09123456789');
    assert.equal(normalizeSellerLoginPhone('9123456789'), '09123456789');
    assert.equal(normalizeSellerLoginPhone('0912-000-0001'), '09120000001');
    assert.equal(normalizeSellerLoginPhone('12345'), null);
    assert.equal(normalizeSellerLoginPhone('08120000001'), null);
    assert.equal(normalizeSellerLoginPhone(undefined), null);
    assert.equal(normalizeSellerLoginPhone(42), null);
  });
});

describe('D-205 Phase 1 — seller dev quick-login gates (local development only)', () => {
  const DEV_SELLER_ID = SELLER_ID;
  const HARNESS_URL =
    'postgresql://commerce_smoke:commerce_smoke_local_only@127.0.0.1:55431/commerce_smoke';

  function devEnv(overrides: Record<string, string | undefined> = {}): NodeJS.ProcessEnv {
    return env({
      NODE_ENV: 'development',
      SELLER_DEV_LOGIN_ENABLED: 'true',
      DATABASE_URL: HARNESS_URL,
      SELLER_DEV_LOGIN_ID: DEV_SELLER_ID,
      ...overrides,
    });
  }

  it('names its two variables', () => {
    assert.equal(SELLER_DEV_LOGIN_ENABLED_VAR, 'SELLER_DEV_LOGIN_ENABLED');
    assert.equal(SELLER_DEV_LOGIN_ID_VAR, 'SELLER_DEV_LOGIN_ID');
  });

  it('is available only when ALL four gates pass', () => {
    assert.deepEqual(readSellerDevLoginState(devEnv()), {
      available: true,
      sellerId: DEV_SELLER_ID,
    });
    // A trimmed flag and id still count; a trimmed id is what is returned.
    assert.deepEqual(
      readSellerDevLoginState(devEnv({ SELLER_DEV_LOGIN_ENABLED: ' true ', SELLER_DEV_LOGIN_ID: ` ${DEV_SELLER_ID} ` })),
      { available: true, sellerId: DEV_SELLER_ID },
    );
    assert.deepEqual(
      readSellerDevLoginState({} as NodeJS.ProcessEnv),
      {
        available: false,
        problems: ['NOT_DEVELOPMENT', 'FLAG_OFF', 'NOT_LOCAL_HARNESS', 'BAD_SELLER_ID'],
      },
    );
  });

  it('is NOT available outside NODE_ENV=development (production, preview, test)', () => {
    for (const NODE_ENV of ['production', 'test', 'Development', undefined]) {
      const state = readSellerDevLoginState(devEnv({ NODE_ENV }));
      assert.equal(state.available, false, String(NODE_ENV));
      assert.ok(!state.available && state.problems.includes('NOT_DEVELOPMENT'));
    }
  });

  it('is NOT available unless SELLER_DEV_LOGIN_ENABLED is exactly "true"', () => {
    for (const flag of [undefined, '', 'false', '1', 'TRUE', 'True', 'yes']) {
      const state = readSellerDevLoginState(devEnv({ SELLER_DEV_LOGIN_ENABLED: flag }));
      assert.equal(state.available, false, String(flag));
      assert.ok(!state.available && state.problems.includes('FLAG_OFF'));
    }
  });

  it('is NOT available for any database but 127.0.0.1:55431/commerce_smoke', () => {
    for (const url of [
      undefined,
      '',
      'not-a-url',
      'postgresql://u:p@localhost:55431/commerce_smoke',
      'postgresql://u:p@127.0.0.1:55433/commerce_smoke',
      'postgresql://u:p@127.0.0.1:55431/other_db',
      'postgresql://u:p@db.example.test:55431/commerce_smoke',
      'mysql://u:p@127.0.0.1:55431/commerce_smoke',
      `${HARNESS_URL}?sslmode=disable`,
      `${HARNESS_URL}#frag`,
    ]) {
      const state = readSellerDevLoginState(devEnv({ DATABASE_URL: url }));
      assert.equal(state.available, false, String(url));
      assert.ok(!state.available && state.problems.includes('NOT_LOCAL_HARNESS'), String(url));
    }
    // Both postgres URL schemes are accepted for the exact harness target.
    assert.equal(isLocalHarnessDatabaseUrl(HARNESS_URL), true);
    assert.equal(
      isLocalHarnessDatabaseUrl(
        'postgres://commerce_smoke:commerce_smoke_local_only@127.0.0.1:55431/commerce_smoke',
      ),
      true,
    );
  });

  it('is NOT available without a UUID SELLER_DEV_LOGIN_ID', () => {
    for (const id of [undefined, '', 'first-seller', '123', OTHER_SELLER_ID.slice(0, -1), '  ']) {
      const state = readSellerDevLoginState(devEnv({ SELLER_DEV_LOGIN_ID: id }));
      assert.equal(state.available, false, String(id));
      assert.ok(!state.available && state.problems.includes('BAD_SELLER_ID'), String(id));
    }
  });
});
