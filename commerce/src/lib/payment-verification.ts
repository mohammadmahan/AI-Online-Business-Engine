import type { OrderPaymentMethod, OrderStatus } from '@/db/schema';
import { canTransition } from '@/lib/order-rules';

/**
 * D-198 Milestone 2 — shared payment-verification policy.
 *
 * Both payment callback transports — ZarinPal's browser return and the signed
 * async webhook — must reach the SAME verdict for the same facts. This module
 * is the one pure, deterministic decision: it has no repository, network,
 * clock or environment dependency, so every route can apply it before any
 * write and every rule is testable without a database.
 *
 * The policy checks, in order:
 *   1. the provider's verification result, when one was obtained;
 *   2. provider, authority, order correlation and requested amount against the
 *      persisted authorisation record (for redirect returns) and any fields a
 *      signed webhook explicitly asserts;
 *   3. order existence and payment-route state;
 *   4. reference consistency with an already recorded payment reference;
 *   5. replay/duplicate callbacks as success that writes no second transition,
 *      filling a missing reference at most once;
 *   6. lifecycle legality via the SAME one-way map as `order-rules`.
 *
 * The caller still owns transport checks (signature, signature missing,
 * malformed JSON) and the repository read/write. A failure is final and
 * fail-closed: no status, reference or audit row is written.
 */

export type PaymentVerificationSource = 'BROWSER_RETURN' | 'SIGNED_WEBHOOK';

export type PaymentVerificationFailureCode =
  | 'PROVIDER_MISMATCH'
  | 'AUTHORITY_MISMATCH'
  | 'UNKNOWN_AUTHORITY'
  | 'AMOUNT_MISMATCH'
  | 'REFERENCE_MISMATCH'
  | 'ORDER_NOT_FOUND'
  | 'ILLEGAL_TRANSITION'
  | 'ILLEGAL_STATE'
  | 'VERIFY_UNAVAILABLE'
  | 'VERIFICATION_FAILED';

export interface PaymentVerificationClaim {
  orderId: string;
  status: 'PAID' | 'CANCELLED';
  reference: string | null;
  /** Asserted provider, when the transport carries one. */
  provider?: string | null;
  /** Asserted provider authority, when the transport carries one. */
  authority?: string | null;
  /** Asserted amount in Toman, when the transport carries one. */
  amount?: number | null;
}

export interface PaymentVerificationOrder {
  status: OrderStatus;
  paymentRefId: string | null;
  paymentMethod: OrderPaymentMethod;
  totalAmount: number;
}

export interface PaymentVerificationAuthorization {
  orderId: string;
  provider: string;
  authority: string;
  amount: number;
}

export interface PaymentVerificationProviderResult {
  status: 'AUTHORIZED' | 'DECLINED' | 'UNAVAILABLE';
  reference: string | null;
}

export interface PaymentVerificationInput {
  source: PaymentVerificationSource;
  claim: PaymentVerificationClaim;
  order: PaymentVerificationOrder | null;
  authorization?: PaymentVerificationAuthorization | null;
  providerResult?: PaymentVerificationProviderResult | null;
}

export type PaymentVerificationDecision =
  | {
      ok: true;
      action: 'APPLY' | 'DUPLICATE';
      orderId: string;
      status: 'PAID' | 'CANCELLED';
      reference: string | null;
      /** True only when a missing reference must be filled (never overwritten). */
      writeReference: boolean;
    }
  | {
      ok: false;
      code: PaymentVerificationFailureCode;
      message: string;
    };

const MESSAGES = {
  providerMismatch:
    'ارائه‌دهندهٔ پرداخت با پرداخت ثبت‌شده برای این سفارش هم‌خوان نیست؛ هیچ تغییری اعمال نشد.',
  authorityMismatch:
    'شناسهٔ پرداخت با سفارش یا پرداخت ثبت‌شده هم‌خوان نیست؛ هیچ تغییری اعمال نشد.',
  unknownAuthority:
    'این شناسهٔ پرداخت برای هیچ سفارشی در این فروشگاه ثبت نشده است؛ پرداخت تأیید نشد و سفارش تغییر نکرد.',
  amountMismatch:
    'مبلغ درخواستی پرداخت با مبلغ سفارش یا پرداخت ثبت‌شده هم‌خوان نیست؛ پرداخت تأیید نشد و سفارش تغییر نکرد.',
  referenceMismatch:
    'کد مرجع پرداخت با مرجع ثبت‌شدهٔ این سفارش هم‌خوان نیست؛ سفارش تغییر نکرد.',
  orderNotFound: 'سفارشی با این شناسه ثبت نشده است.',
  illegalState:
    'وضعیت سفارش یا مسیر پرداخت آن برای این بازگشت مجاز نیست؛ سفارش تغییر نکرد.',
  verifyUnavailable:
    'ارتباط با درگاه پرداخت برای تأیید پرداخت برقرار نشد؛ سفارش تغییر نکرد و تأیید دوباره ممکن است.',
  verificationFailed: 'درگاه پرداخت پرداخت را تأیید نکرد؛ سفارش تغییر نکرد.',
} as const;

function fail(code: PaymentVerificationFailureCode, message: string): PaymentVerificationDecision {
  return { ok: false, code, message };
}

function validAmount(value: number | null | undefined): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value > 0;
}

export function evaluatePaymentVerification(
  input: PaymentVerificationInput,
): PaymentVerificationDecision {
  const { claim, order, authorization = null, providerResult = null } = input;

  // 1. The provider's own verification result, when a redirect return asked it.
  if (providerResult !== null) {
    if (providerResult.status === 'UNAVAILABLE') {
      return fail('VERIFY_UNAVAILABLE', MESSAGES.verifyUnavailable);
    }
    if (providerResult.status === 'DECLINED') {
      return fail('VERIFICATION_FAILED', MESSAGES.verificationFailed);
    }
  }

  // 2. Provider / authority / order correlation / requested amount.
  if (authorization === null) {
    if (
      input.source === 'BROWSER_RETURN' ||
      (claim.provider !== undefined && claim.provider !== null) ||
      (claim.authority !== undefined && claim.authority !== null)
    ) {
      return fail('UNKNOWN_AUTHORITY', MESSAGES.unknownAuthority);
    }
  } else {
    if (claim.provider !== undefined && claim.provider !== null) {
      if (claim.provider !== authorization.provider) {
        return fail('PROVIDER_MISMATCH', MESSAGES.providerMismatch);
      }
    } else if (input.source === 'BROWSER_RETURN') {
      return fail('PROVIDER_MISMATCH', MESSAGES.providerMismatch);
    }

    if (
      claim.authority !== undefined &&
      claim.authority !== null &&
      claim.authority !== authorization.authority
    ) {
      return fail('AUTHORITY_MISMATCH', MESSAGES.authorityMismatch);
    }
    if (claim.orderId !== authorization.orderId) {
      return fail('AUTHORITY_MISMATCH', MESSAGES.authorityMismatch);
    }
    if (!validAmount(authorization.amount)) {
      return fail('AMOUNT_MISMATCH', MESSAGES.amountMismatch);
    }
    if (claim.amount !== undefined && claim.amount !== null) {
      if (!validAmount(claim.amount) || claim.amount !== authorization.amount) {
        return fail('AMOUNT_MISMATCH', MESSAGES.amountMismatch);
      }
    }
  }

  if (claim.amount !== undefined && claim.amount !== null && !validAmount(claim.amount)) {
    return fail('AMOUNT_MISMATCH', MESSAGES.amountMismatch);
  }

  // 3. The order must exist, and its payment route must accept this claim.
  if (order === null) {
    return fail('ORDER_NOT_FOUND', MESSAGES.orderNotFound);
  }

  if (authorization !== null && authorization.amount !== order.totalAmount) {
    return fail('AMOUNT_MISMATCH', MESSAGES.amountMismatch);
  }
  if (
    claim.amount !== undefined &&
    claim.amount !== null &&
    validAmount(claim.amount) &&
    claim.amount !== order.totalAmount
  ) {
    return fail('AMOUNT_MISMATCH', MESSAGES.amountMismatch);
  }
  if (claim.status === 'PAID' && order.paymentMethod !== 'ONLINE') {
    return fail('ILLEGAL_STATE', MESSAGES.illegalState);
  }

  // 4. Reference consistency: a callback may fill a missing reference, but it
  // can never silently replace a reference already recorded for this order.
  if (
    claim.reference !== null &&
    order.paymentRefId !== null &&
    order.paymentRefId !== claim.reference
  ) {
    return fail('REFERENCE_MISMATCH', MESSAGES.referenceMismatch);
  }

  // 5. Replay/duplicate: already at the target is a success that writes no
  // second transition. Only a missing reference may be filled, once.
  if (order.status === claim.status) {
    return {
      ok: true,
      action: 'DUPLICATE',
      orderId: claim.orderId,
      status: claim.status,
      reference: claim.reference,
      writeReference:
        claim.status === 'PAID' &&
        claim.reference !== null &&
        order.paymentRefId === null,
    };
  }

  // 6. Lifecycle legality comes from the one map the merchant panel reads.
  if (!canTransition(order.status, claim.status)) {
    return fail(
      'ILLEGAL_TRANSITION',
      `تغییر وضعیت از «${order.status}» به «${claim.status}» مجاز نیست.`,
    );
  }

  return {
    ok: true,
    action: 'APPLY',
    orderId: claim.orderId,
    status: claim.status,
    reference: claim.reference,
    writeReference: claim.status === 'PAID' && claim.reference !== null,
  };
}
