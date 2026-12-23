import {
  INVALID_SELLER_CREDENTIALS_MESSAGE,
  SELLER_PENDING_MESSAGE,
  SELLER_SUSPENDED_MESSAGE,
  normalizeSellerLoginPhone,
  verifySellerPassword,
} from '../auth/seller-auth';
import type { CommerceRepository } from '../repository';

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
