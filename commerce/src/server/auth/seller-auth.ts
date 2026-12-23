import { createHmac, timingSafeEqual } from 'node:crypto';

import type { SellerStatus, UserRole } from '@/db/schema';
import { normalizeDigits } from '@/lib/validation';

import { hashAdminPassword, verifyAdminPassword, type LoginThrottle, createLoginThrottle } from './admin-auth';

/**
 * D-205 Phase 0 — the seller panel's OWN session guard.
 *
 * Separate from the admin guard on purpose, and separated where it matters:
 *  - its own cookie (`commerce_seller_session`, never the admin cookie name);
 *  - its own expiry (7 days; the admin session is 8 hours);
 *  - its own secret (`SELLER_SESSION_SECRET`, never `ADMIN_SESSION_SECRET`), so
 *    a seller cookie cannot be verified by the admin guard even if it were
 *    pasted into the admin cookie name;
 *  - its own signed token shape (`expires.sellerId.userId.hmac`, covering the
 *    role `SELLER`), a 4-part token the admin verifier (3 parts) refuses;
 *  - its own access rule (below), which reads ONLY the seller cookie: an admin
 *    session therefore does not grant `/seller/**`, and the admin rule reads
 *    ONLY the admin cookie, so a seller session never reaches `/admin/**`.
 *
 * The role is checked in TWO places: the signed token binds `SELLER` (so a
 * token minted for another role cannot pass), and the caller supplies the
 * live seller row the proxy read from the database — the row must be
 * `ACTIVE` and carry `role = SELLER` and the same `userId` the token signed.
 * Omitted/absent row FAILS CLOSED: only an active SELLER enters `/seller/**`.
 *
 * Password verification reuses the admin scrypt format (`hashSellerPassword`
 * is the same function as `hashAdminPassword`): one hash format, one verifier,
 * so a seller hash and an admin hash cannot drift apart. The admin *session*
 * (its cookie, secret, expiry and access rule) is not reused.
 *
 * This module is pure (no Next.js imports, no I/O beyond Node crypto) so the
 * whole guard is unit tested offline: `seller-auth.test.ts`.
 */

/* ------------------------------------------------------------------ config */

export const SELLER_SESSION_SECRET_VAR = 'SELLER_SESSION_SECRET';

/** Cookie name. Different from `commerce_admin_session` by construction. */
export const SELLER_SESSION_COOKIE = 'commerce_seller_session';

/** Seven days: a shop owner's phone stays signed in for a week, then again. */
export const SELLER_SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

/** A session secret shorter than this is refused rather than accepted. */
export const SELLER_SESSION_SECRET_MIN_LENGTH = 32;

/** The one role a seller session carries (the `users.role` enum value). */
export const SELLER_ROLE = 'SELLER' as const;

export const SELLER_LOGIN_PATH = '/seller/login';
export const SELLER_HOME_PATH = '/seller';

const SELLER_MOBILE_RE = /^09\d{9}$/;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface SellerAuthConfig {
  sessionSecret: string;
}

export type SellerAuthProblem = 'ABSENT' | 'INVALID';

export type SellerAuthState =
  | { configured: true; config: SellerAuthConfig }
  | { configured: false; problem: SellerAuthProblem };

export const SELLER_NOT_CONFIGURED_MESSAGE =
  'ورود به پنل فروشنده تنظیم نشده است: SELLER_SESSION_SECRET باید تنظیم شود (دست‌کم ۳۲ نویسه). تا آن زمان پنل فروشنده هیچ درخواستی را نمی‌پذیرد.';

export const SELLER_INVALID_CONFIG_MESSAGE =
  'تنظیمات نشست پنل فروشنده معتبر نیست (SELLER_SESSION_SECRET کوتاه است). پنل تا اصلاح آن هیچ درخواستی را نمی‌پذیرد.';

/**
 * Reads `SELLER_SESSION_SECRET` and decides whether the guard can run at all.
 * `ABSENT` (nothing set) and `INVALID` (set, but too short) stay separate so
 * the operator knows whether to configure or to fix.
 */
export function readSellerAuthState(
  env: NodeJS.ProcessEnv = process.env,
): SellerAuthState {
  const sessionSecret = env[SELLER_SESSION_SECRET_VAR]?.trim() ?? '';
  if (sessionSecret === '') {
    return { configured: false, problem: 'ABSENT' };
  }
  if (sessionSecret.length < SELLER_SESSION_SECRET_MIN_LENGTH) {
    return { configured: false, problem: 'INVALID' };
  }
  return { configured: true, config: { sessionSecret } };
}

export function sellerAuthProblemMessage(problem: SellerAuthProblem): string {
  return problem === 'ABSENT'
    ? SELLER_NOT_CONFIGURED_MESSAGE
    : SELLER_INVALID_CONFIG_MESSAGE;
}

/* -------------------------------------------------------------- passwords */

/**
 * One scrypt hash format for both panels: a seller hash is written and
 * verified by the same functions the admin hash uses, so the two cannot drift.
 */
export const hashSellerPassword = hashAdminPassword;
export const verifySellerPassword = verifyAdminPassword;

/** The same in-process throttle as the admin login, used for the seller form. */
export function createSellerLoginThrottle(
  options: { maxFailures?: number; windowMs?: number } = {},
): LoginThrottle {
  return createLoginThrottle(options);
}

/** The login phone, normalised to the `09…` identity the database stores. */
export function normalizeSellerLoginPhone(raw: unknown): string | null {
  if (typeof raw !== 'string') {
    return null;
  }
  let digits = normalizeDigits(raw).replace(/[\s\-()]/g, '');
  if (digits.startsWith('+98')) {
    digits = `0${digits.slice(3)}`;
  } else if (digits.startsWith('0098')) {
    digits = `0${digits.slice(4)}`;
  } else if (digits.startsWith('98') && digits.length === 12) {
    digits = `0${digits.slice(2)}`;
  } else if (digits.length === 10 && digits.startsWith('9')) {
    digits = `0${digits}`;
  }
  return SELLER_MOBILE_RE.test(digits) ? digits : null;
}

/* --------------------------------------------------------------- sessions */

export interface SellerSessionClaims {
  sellerId: string;
  userId: string;
}

function signSessionPayload(secret: string, payload: string): string {
  return createHmac('sha256', secret).update(payload).digest('base64url');
}

/**
 * `expiresAt.sellerId.userId.hmac` where the HMAC covers the version, the
 * role, the expiry, the seller id AND the user id.
 *
 * Binding the seller id and the user id means a token cannot be moved to
 * another shop or another login account; binding `SELLER` means a token minted
 * for any other role cannot verify as a seller session.
 */
export function createSellerSessionToken(
  config: SellerAuthConfig,
  claims: SellerSessionClaims,
  options: { now?: number; ttlMs?: number } = {},
): { token: string; expiresAt: number } {
  const now = options.now ?? Date.now();
  const expiresAt = now + (options.ttlMs ?? SELLER_SESSION_TTL_MS);
  const payload = `v1|${SELLER_ROLE}|${expiresAt}|${claims.sellerId}|${claims.userId}`;
  const token = [
    String(expiresAt),
    Buffer.from(claims.sellerId, 'utf8').toString('base64url'),
    Buffer.from(claims.userId, 'utf8').toString('base64url'),
    signSessionPayload(config.sessionSecret, payload),
  ].join('.');
  return { token, expiresAt };
}

function safeEqualText(left: string, right: string): boolean {
  const leftBuffer = Buffer.from(left, 'utf8');
  const rightBuffer = Buffer.from(right, 'utf8');
  return (
    leftBuffer.length === rightBuffer.length && timingSafeEqual(leftBuffer, rightBuffer)
  );
}

/**
 * Verifies a seller token. ANY malformed, expired, foreign or wrong-role
 * token answers `null` — never an exception, never a pass.
 */
export function verifySellerSessionToken(
  token: unknown,
  config: SellerAuthConfig,
  now = Date.now(),
): SellerSessionClaims | null {
  if (typeof token !== 'string' || token.length === 0 || token.length > 4096) {
    return null;
  }
  const parts = token.split('.');
  if (parts.length !== 4) {
    return null;
  }
  const [expiresRaw, sellerRaw, userRaw, signatureRaw] = parts as [
    string,
    string,
    string,
    string,
  ];
  if (!/^\d{1,16}$/.test(expiresRaw)) {
    return null;
  }
  const expiresAt = Number(expiresRaw);
  if (!Number.isFinite(expiresAt) || expiresAt <= now) {
    return null;
  }
  let sellerId: string;
  let userId: string;
  try {
    sellerId = Buffer.from(sellerRaw, 'base64url').toString('utf8');
    userId = Buffer.from(userRaw, 'base64url').toString('utf8');
  } catch {
    return null;
  }
  // The strict UUIDs are what the database can hold, AND the canonical
  // base64url re-encoding refuses trailing junk a loose decoder ignores.
  if (!UUID_RE.test(sellerId) || !UUID_RE.test(userId)) {
    return null;
  }
  if (
    Buffer.from(sellerId, 'utf8').toString('base64url') !== sellerRaw ||
    Buffer.from(userId, 'utf8').toString('base64url') !== userRaw
  ) {
    return null;
  }
  const expected = signSessionPayload(
    config.sessionSecret,
    `v1|${SELLER_ROLE}|${expiresAt}|${sellerId}|${userId}`,
  );
  if (!safeEqualText(expected, signatureRaw)) {
    return null;
  }
  return { sellerId, userId };
}

/* ------------------------------------------------------------------ access */

export type SellerLoginReason = 'signed_out' | 'inactive';

export type SellerAccessDecision =
  | { action: 'allow' }
  | { action: 'login'; next: string; reason: SellerLoginReason }
  | { action: 'unauthorized'; reason: SellerLoginReason }
  | { action: 'misconfigured'; problem: SellerAuthProblem };

export const SELLER_REQUIRED_MESSAGE = 'برای دسترسی به پنل فروشنده ابتدا وارد شوید.';
export const SELLER_INACTIVE_SESSION_MESSAGE =
  'حساب فروشنده فعال نیست یا از دسترسی خارج شده است؛ دوباره وارد شوید.';

export function isSellerPath(pathname: string): boolean {
  return (
    pathname === '/seller' ||
    pathname.startsWith('/seller/') ||
    pathname === '/api/seller' ||
    pathname.startsWith('/api/seller/')
  );
}

/** The live seller row the proxy read for the token's claims. */
export interface SellerAccessSeller {
  sellerId: string;
  userId: string;
  status: SellerStatus;
  role: UserRole;
}

/**
 * The ONE seller access rule, shared by the proxy (which enforces it) and the
 * tests (which state it).
 *
 *  - Only `/seller/**` (and a future `/api/seller/**`) is governed here; any
 *    other path is allowed untouched, so the admin guard keeps `/admin/**`.
 *  - `/seller/login` is the one path that must work BEFORE a session exists.
 *  - A misconfigured guard refuses (pages land on the login screen, APIs 503) —
 *    never an open door.
 *  - The session is the SELLER cookie only; an admin session is invisible here.
 *  - `seller` is the live row read for the token's claims. When it is absent
 *    (`null`/omitted), or not `ACTIVE`, or its role is not `SELLER`, or its
 *    ids do not match the signed claims, the decision is `inactive` — so a
 *    PENDING or SUSPENDED seller, or a row that vanished, loses access before
 *    the cookie's own expiry. Only an ACTIVE `SELLER` row is allowed.
 */
export function decideSellerAccess(input: {
  pathname: string;
  search?: string;
  sessionToken?: string | undefined;
  state: SellerAuthState;
  now?: number;
  seller?: SellerAccessSeller | null;
}): SellerAccessDecision {
  const pathname = input.pathname;
  if (!isSellerPath(pathname)) {
    return { action: 'allow' };
  }
  if (pathname === SELLER_LOGIN_PATH) {
    return { action: 'allow' };
  }

  const isApi = pathname.startsWith('/api/');
  if (!input.state.configured) {
    return { action: 'misconfigured', problem: input.state.problem };
  }

  const refused = (reason: SellerLoginReason): SellerAccessDecision => {
    if (isApi) {
      return { action: 'unauthorized', reason };
    }
    const search = input.search !== undefined && input.search !== '' ? input.search : '';
    return { action: 'login', next: `${pathname}${search}`, reason };
  };

  const claims = verifySellerSessionToken(
    input.sessionToken,
    input.state.config,
    input.now ?? Date.now(),
  );
  if (claims === null) {
    return refused('signed_out');
  }

  const seller = input.seller ?? null;
  if (
    seller === null ||
    seller.sellerId !== claims.sellerId ||
    seller.userId !== claims.userId ||
    seller.role !== SELLER_ROLE ||
    seller.status !== 'ACTIVE'
  ) {
    return refused('inactive');
  }
  return { action: 'allow' };
}

/**
 * Only same-site `/seller` paths are accepted as a post-login destination.
 * `//evil.test` and `https://evil.test` are refused, and so is anything
 * outside the seller panel (a seller login can never bounce into `/admin`).
 */
export function safeSellerRedirect(next: unknown): string {
  if (typeof next !== 'string') {
    return SELLER_HOME_PATH;
  }
  const value = next.trim();
  if (!value.startsWith('/') || value.startsWith('//') || value.startsWith('/\\')) {
    return SELLER_HOME_PATH;
  }
  if (value === SELLER_LOGIN_PATH || value.startsWith(`${SELLER_LOGIN_PATH}?`)) {
    return SELLER_HOME_PATH;
  }
  const inPanel =
    value === '/seller' ||
    value.startsWith('/seller/') ||
    value === '/api/seller' ||
    value.startsWith('/api/seller/');
  if (!inPanel) {
    return SELLER_HOME_PATH;
  }
  return value;
}

/* ---------------------------------------------------------------- messages */

/** The one answer for a wrong phone AND a wrong password (no enumeration). */
export const INVALID_SELLER_CREDENTIALS_MESSAGE =
  'شمارهٔ موبایل یا گذرواژهٔ فروشنده نادرست است.';

export const SELLER_PHONE_PASSWORD_REQUIRED_MESSAGE =
  'شمارهٔ موبایل و گذرواژه را وارد کنید.';

export const SELLER_PENDING_MESSAGE =
  'حساب فروشنده هنوز توسط فروشگاه تأیید نشده است؛ پس از تأیید می‌توانید وارد شوید.';

export const SELLER_SUSPENDED_MESSAGE =
  'حساب فروشنده معلق شده است؛ برای پیگیری با فروشگاه تماس بگیرید.';

export const SELLER_LOGIN_THROTTLED_MESSAGE =
  'تلاش‌های ناموفق زیاد بوده است؛ چند دقیقه بعد دوباره امتحان کنید.';

/* -------------------------------------------------------- dev quick login */

/**
 * D-205 Phase 1 — LOCAL DEVELOPMENT ONLY seller quick-login gates.
 *
 * NOT a production login method and NOT an authentication bypass. The button is
 * absent AND the server action refuses unless ALL FOUR gates pass:
 *
 *  1. `NODE_ENV === 'development'` — a production build or a preview never
 *     shows or accepts it;
 *  2. `SELLER_DEV_LOGIN_ENABLED=true` — explicit opt-in; anything else (unset,
 *     `false`, `1`, `TRUE`) is OFF;
 *  3. `DATABASE_URL` names EXACTLY the local harness
 *     `postgresql://…@127.0.0.1:55431/commerce_smoke` — another host, port or
 *     database (the demo DB on 55433, staging, production) is refused;
 *  4. `SELLER_DEV_LOGIN_ID` is a UUID — the ONE configured test seller. It is
 *     never "the first seller in the database", and the click never creates or
 *     activates a seller.
 *
 * The configured seller must still exist, carry role `SELLER` and be `ACTIVE`
 * when the action runs — the same rule the normal login applies — otherwise
 * the request is refused safely and no cookie is set.
 */

export const SELLER_DEV_LOGIN_ENABLED_VAR = 'SELLER_DEV_LOGIN_ENABLED';
export const SELLER_DEV_LOGIN_ID_VAR = 'SELLER_DEV_LOGIN_ID';

/** The ONE database URL the shortcut is allowed to run against. */
export const SELLER_DEV_LOGIN_DB_HOST = '127.0.0.1';
export const SELLER_DEV_LOGIN_DB_PORT = '55431';
export const SELLER_DEV_LOGIN_DB_NAME = 'commerce_smoke';

export type SellerDevLoginProblem =
  | 'NOT_DEVELOPMENT'
  | 'FLAG_OFF'
  | 'NOT_LOCAL_HARNESS'
  | 'BAD_SELLER_ID';

export type SellerDevLoginAvailability =
  | { available: true; sellerId: string }
  | { available: false; problems: SellerDevLoginProblem[] };

/**
 * True ONLY for the exact local harness database URL: protocol `postgres(ql):`,
 * host `127.0.0.1`, port `55431`, database `commerce_smoke`. `localhost`,
 * another port, another database, a query string or a non-URL refuses.
 */
export function isLocalHarnessDatabaseUrl(raw: string | undefined): boolean {
  const value = raw?.trim() ?? '';
  if (value === '') {
    return false;
  }
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return false;
  }
  if (url.protocol !== 'postgresql:' && url.protocol !== 'postgres:') {
    return false;
  }
  return (
    url.hostname === SELLER_DEV_LOGIN_DB_HOST &&
    url.port === SELLER_DEV_LOGIN_DB_PORT &&
    url.pathname === `/${SELLER_DEV_LOGIN_DB_NAME}` &&
    url.search === '' &&
    url.hash === ''
  );
}

/** All four gates, read from the environment. Any missing gate = unavailable. */
export function readSellerDevLoginState(
  env: NodeJS.ProcessEnv = process.env,
): SellerDevLoginAvailability {
  const problems: SellerDevLoginProblem[] = [];
  if (env.NODE_ENV !== 'development') {
    problems.push('NOT_DEVELOPMENT');
  }
  if (env[SELLER_DEV_LOGIN_ENABLED_VAR]?.trim() !== 'true') {
    problems.push('FLAG_OFF');
  }
  if (!isLocalHarnessDatabaseUrl(env.DATABASE_URL)) {
    problems.push('NOT_LOCAL_HARNESS');
  }
  const sellerId = env[SELLER_DEV_LOGIN_ID_VAR]?.trim() ?? '';
  if (!UUID_RE.test(sellerId)) {
    problems.push('BAD_SELLER_ID');
  }
  if (problems.length > 0) {
    return { available: false, problems };
  }
  return { available: true, sellerId };
}

export const SELLER_DEV_LOGIN_DISABLED_MESSAGE =
  'ورود سریع فقط در محیط توسعهٔ محلی (NODE_ENV=development، SELLER_DEV_LOGIN_ENABLED=true، پایگاه‌دادهٔ 127.0.0.1:55431/commerce_smoke و SELLER_DEV_LOGIN_ID) فعال است.';
export const SELLER_DEV_LOGIN_MISSING_SELLER_MESSAGE =
  'فروشندهٔ آزمایشی تنظیم‌شده در پایگاه داده پیدا نشد یا حساب آزمایشی معتبری نیست.';
export const SELLER_DEV_LOGIN_NOT_ACTIVE_MESSAGE =
  'فروشندهٔ آزمایشی تنظیم‌شده فعال نیست؛ حساب باید ACTIVE باشد.';
