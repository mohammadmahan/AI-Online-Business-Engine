import {
  INVALID_SELLER_CREDENTIALS_MESSAGE,
  SELLER_DEV_LOGIN_DISABLED_MESSAGE,
  SELLER_DEV_LOGIN_MISSING_SELLER_MESSAGE,
  SELLER_DEV_LOGIN_NOT_ACTIVE_MESSAGE,
  SELLER_PENDING_MESSAGE,
  SELLER_SUSPENDED_MESSAGE,
  normalizeSellerLoginPhone,
  readSellerDevLoginState,
  verifySellerPassword,
} from '../auth/seller-auth';
import type { MediaEnvironment } from '../media';
import type { CommerceRepository, SellerProfileRecord } from '../repository';
import {
  tehranDayWindow,
  type SellerDashboardSummary,
  type TehranDayWindow,
} from '@/lib/seller-dashboard';
import {
  validateSellerProfile,
  type SellerProfileInput,
  type SellerProfileIssue,
} from '@/lib/seller-profile';

/**
 * D-205 Phase 0 — the seller login rule, as one pure-of-request function of
 * the injected repository so it is unit tested with the in-memory double.
 *
 * Order of checks is deliberate:
 *  1. the phone must normalize to a real Iranian mobile and the password must
 *     be non-empty; malformed input gets the same answer as a wrong credential;
 *  2. the account must exist and carry the `SELLER` role;
 *  3. the PASSWORD is checked before the account STATUS — so an unapproved or
 *     suspended seller's status is only revealed to someone who knows the
 *     password;
 *  4. a wrong phone and a wrong password answer ONE message (no enumeration);
 *  5. only an `ACTIVE` seller signs in: `PENDING` (not yet approved) and
 *     `SUSPENDED` each get their own Persian explanation, and neither gets a
 *     session.
 */
export type SellerLoginOutcome =
  | { ok: true; sellerId: string; userId: string }
  | { ok: false; message: string; reason: 'MALFORMED' | 'INVALID' | 'PENDING' | 'SUSPENDED' };

export async function authenticateSeller(
  repository: CommerceRepository,
  input: { phone: unknown; password: unknown },
): Promise<SellerLoginOutcome> {
  const phone = normalizeSellerLoginPhone(input.phone);
  const password = typeof input.password === 'string' ? input.password : '';
  if (phone === null || password.length === 0) {
    return { ok: false, message: INVALID_SELLER_CREDENTIALS_MESSAGE, reason: 'MALFORMED' };
  }

  const record = await repository.findSellerLogin(phone);
  if (record === null || record.role !== 'SELLER') {
    return { ok: false, message: INVALID_SELLER_CREDENTIALS_MESSAGE, reason: 'INVALID' };
  }
  if (!verifySellerPassword(password, record.passwordHash)) {
    return { ok: false, message: INVALID_SELLER_CREDENTIALS_MESSAGE, reason: 'INVALID' };
  }
  if (record.status === 'PENDING') {
    return { ok: false, message: SELLER_PENDING_MESSAGE, reason: 'PENDING' };
  }
  if (record.status === 'SUSPENDED') {
    return { ok: false, message: SELLER_SUSPENDED_MESSAGE, reason: 'SUSPENDED' };
  }
  if (record.status !== 'ACTIVE') {
    return { ok: false, message: INVALID_SELLER_CREDENTIALS_MESSAGE, reason: 'INVALID' };
  }
  return { ok: true, sellerId: record.sellerId, userId: record.userId };
}

/* ------------------------------------------- D-205 Phase 1 — seller dashboard */

export const SELLER_DASHBOARD_READ_FAILED_MESSAGE =
  'خواندن آمار فروشگاه ممکن نشد؛ دوباره تلاش کنید.';

export type SellerDashboardRead =
  | { ok: true; stats: SellerDashboardSummary; window: TehranDayWindow }
  | { ok: false; message: string };

/**
 * The seller dashboard's three figures for ONE seller id (always derived from
 * the verified session by the caller — never from the request).
 *
 * The date window is the Tehran calendar day containing `now`; the repository
 * applies the three rules in SQL. A read failure returns a fixed sentence —
 * never the driver's message, which can echo a connection string
 * (D-114/D-124) — and the page shows it instead of fabricated zeros.
 */
export async function readSellerDashboard(
  repository: CommerceRepository,
  sellerId: string,
  now: Date = new Date(),
): Promise<SellerDashboardRead> {
  const window = tehranDayWindow(now);
  try {
    const stats = await repository.getSellerDashboardStats(sellerId, window);
    return { ok: true, stats, window };
  } catch {
    return { ok: false, message: SELLER_DASHBOARD_READ_FAILED_MESSAGE };
  }
}

/* ------------------------------------------- D-205 Phase 1 — shop profile */

export async function readSellerProfile(
  repository: CommerceRepository,
  sellerId: string,
): Promise<SellerProfileRecord | null> {
  return repository.getSellerProfile(sellerId);
}

export type SellerProfileSaveResult =
  | { ok: true }
  | {
      ok: false;
      code: 'VALIDATION_ERROR' | 'NOT_FOUND' | 'UNEXPECTED';
      message: string;
      issues?: SellerProfileIssue[];
    };

export const SELLER_PROFILE_SAVE_FAILED_MESSAGE =
  'ذخیرهٔ پروفایل فروشگاه انجام نشد؛ دوباره تلاش کنید.';

/**
 * Validates and saves the seller's OWN profile (the id comes from the verified
 * session). The pure validation owns every rule — including the stored-media
 * reference gate for the image — so the browser cannot write a slug, phone,
 * status or commission, and cannot point the image at a foreign URL.
 */
export async function saveSellerProfile(
  repository: CommerceRepository,
  sellerId: string,
  input: SellerProfileInput,
  env: MediaEnvironment = process.env,
): Promise<SellerProfileSaveResult> {
  const validation = validateSellerProfile(input, env);
  if (!validation.ok) {
    return {
      ok: false,
      code: 'VALIDATION_ERROR',
      message: validation.issues[0]?.message ?? SELLER_PROFILE_SAVE_FAILED_MESSAGE,
      issues: validation.issues,
    };
  }
  let updated: boolean;
  try {
    updated = await repository.updateSellerProfile(sellerId, validation.value);
  } catch {
    return { ok: false, code: 'UNEXPECTED', message: SELLER_PROFILE_SAVE_FAILED_MESSAGE };
  }
  if (!updated) {
    return { ok: false, code: 'NOT_FOUND', message: 'فروشگاه شما پیدا نشد.' };
  }
  return { ok: true };
}

/* ------------------------------------------- D-205 Phase 1 — dev quick login */

export type SellerDevLoginOutcome =
  | { ok: true; sellerId: string; userId: string }
  | { ok: false; message: string };

/**
 * LOCAL DEVELOPMENT ONLY — validates the configured test seller for the
 * quick-login button.
 *
 * Every gate is re-checked HERE from the server environment (never from a
 * browser argument): development mode, the explicit opt-in flag, the exact
 * local harness database (`127.0.0.1:55431/commerce_smoke`) and a configured
 * `SELLER_DEV_LOGIN_ID`. The seller is then read BY THAT ID and must exist,
 * carry role `SELLER` and be `ACTIVE` — it is never "the first seller", and
 * nothing is created or activated. The caller issues the NORMAL signed seller
 * cookie through the same session code as the password login.
 */
export async function authenticateDevSeller(
  repository: CommerceRepository,
  env: NodeJS.ProcessEnv = process.env,
): Promise<SellerDevLoginOutcome> {
  const state = readSellerDevLoginState(env);
  if (!state.available) {
    return { ok: false, message: SELLER_DEV_LOGIN_DISABLED_MESSAGE };
  }
  const record = await repository.getSellerSessionRecord(state.sellerId);
  if (record === null || record.role !== 'SELLER') {
    return { ok: false, message: SELLER_DEV_LOGIN_MISSING_SELLER_MESSAGE };
  }
  if (record.status !== 'ACTIVE') {
    return { ok: false, message: SELLER_DEV_LOGIN_NOT_ACTIVE_MESSAGE };
  }
  return { ok: true, sellerId: record.sellerId, userId: record.userId };
}
