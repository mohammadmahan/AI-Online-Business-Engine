import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  evaluatePaymentVerification,
  type PaymentVerificationAuthorization,
  type PaymentVerificationClaim,
  type PaymentVerificationInput,
  type PaymentVerificationOrder,
  type PaymentVerificationProviderResult,
} from '@/lib/payment-verification';

/**
 * D-198 Milestone 2 — shared payment-verification policy.
 *
 * These cases exercise the pure decision both callback paths call. No
 * repository, provider, clock or environment is involved: each fact is explicit
 * in the input, so a refusal is a deterministic property of the policy.
 */

const ORDER_ID = '11111111-1111-4111-8111-111111111111';
const PROVIDER = 'zarinpal';
const AUTHORITY = 'A000000000000000000000000000test';
const REFERENCE = 'ZP-REF-9001';
const AMOUNT = 2_500_000;

function order(overrides: Partial<PaymentVerificationOrder> = {}): PaymentVerificationOrder {
  return {
    status: 'PENDING',
    paymentRefId: null,
    paymentMethod: 'ONLINE',
    totalAmount: AMOUNT,
    ...overrides,
  };
}

function authorization(
  overrides: Partial<PaymentVerificationAuthorization> = {},
): PaymentVerificationAuthorization {
  return {
    orderId: ORDER_ID,
    provider: PROVIDER,
    authority: AUTHORITY,
    amount: AMOUNT,
    ...overrides,
  };
}

function claim(overrides: Partial<PaymentVerificationClaim> = {}): PaymentVerificationClaim {
  return {
    orderId: ORDER_ID,
    status: 'PAID',
    reference: REFERENCE,
    provider: PROVIDER,
    authority: AUTHORITY,
    amount: null,
    ...overrides,
  };
}

function providerResult(
  status: PaymentVerificationProviderResult['status'],
): PaymentVerificationProviderResult {
  return { status, reference: status === 'AUTHORIZED' ? REFERENCE : null };
}

function input(overrides: Partial<PaymentVerificationInput> = {}): PaymentVerificationInput {
  return {
    source: 'BROWSER_RETURN',
    claim: claim(),
    order: order(),
    authorization: authorization(),
    providerResult: providerResult('AUTHORIZED'),
    ...overrides,
  };
}

describe('payment-verification policy — valid verification', () => {
  it('accepts a browser return whose provider, authority and amount match the order', () => {
    assert.deepEqual(evaluatePaymentVerification(input()), {
      ok: true,
      action: 'APPLY',
      orderId: ORDER_ID,
      status: 'PAID',
      reference: REFERENCE,
      writeReference: true,
    });
  });

  it('accepts a signed webhook that asserts no provider/authority/amount record', () => {
    assert.deepEqual(
      evaluatePaymentVerification({
        source: 'SIGNED_WEBHOOK',
        claim: claim({ provider: null, authority: null, amount: null }),
        order: order(),
        authorization: null,
        providerResult: null,
      }),
      {
        ok: true,
        action: 'APPLY',
        orderId: ORDER_ID,
        status: 'PAID',
        reference: REFERENCE,
        writeReference: true,
      },
    );
  });

  it('accepts a signed webhook whose asserted provider, authority and amount match', () => {
    assert.deepEqual(
      evaluatePaymentVerification({
        source: 'SIGNED_WEBHOOK',
        claim: claim({ amount: AMOUNT }),
        order: order(),
        authorization: authorization(),
        providerResult: null,
      }),
      {
        ok: true,
        action: 'APPLY',
        orderId: ORDER_ID,
        status: 'PAID',
        reference: REFERENCE,
        writeReference: true,
      },
    );
  });

  it('is deterministic when the same callback is evaluated repeatedly', () => {
    const facts = input();
    const first = evaluatePaymentVerification(facts);
    const second = evaluatePaymentVerification(facts);
    const third = evaluatePaymentVerification(facts);
    assert.deepEqual(first, second);
    assert.deepEqual(second, third);
  });
});

describe('payment-verification policy — amount and identity checks', () => {
  it('refuses an asserted amount that differs from the requested amount', () => {
    const decision = evaluatePaymentVerification(input({ claim: claim({ amount: AMOUNT - 1 }) }));
    assert.equal(decision.ok, false);
    assert.equal(!decision.ok ? decision.code : null, 'AMOUNT_MISMATCH');
  });

  it('refuses a persisted requested amount that disagrees with the order total', () => {
    const decision = evaluatePaymentVerification(
      input({ authorization: authorization({ amount: AMOUNT - 45_000 }) }),
    );
    assert.equal(decision.ok, false);
    assert.equal(!decision.ok ? decision.code : null, 'AMOUNT_MISMATCH');
  });

  it('refuses an invalid requested amount', () => {
    for (const amount of [0, -1, Number.NaN, 1.5]) {
      const decision = evaluatePaymentVerification(
        input({ authorization: authorization({ amount }), claim: claim({ amount: null }) }),
      );
      assert.equal(decision.ok, false, String(amount));
      assert.equal(!decision.ok ? decision.code : null, 'AMOUNT_MISMATCH');
    }
  });

  it('refuses a provider that differs from the persisted authorisation', () => {
    const decision = evaluatePaymentVerification(
      input({ authorization: authorization({ provider: 'zibal' }) }),
    );
    assert.equal(decision.ok, false);
    assert.equal(!decision.ok ? decision.code : null, 'PROVIDER_MISMATCH');
  });

  it('refuses a mismatched authority or an authority bound to another order', () => {
    const wrongAuthority = evaluatePaymentVerification(
      input({ claim: claim({ authority: 'A-other' }) }),
    );
    assert.equal(!wrongAuthority.ok ? wrongAuthority.code : null, 'AUTHORITY_MISMATCH');

    const wrongOrder = evaluatePaymentVerification(
      input({ claim: claim({ orderId: '22222222-2222-4222-8222-222222222222' }) }),
    );
    assert.equal(!wrongOrder.ok ? wrongOrder.code : null, 'AUTHORITY_MISMATCH');
  });

  it('refuses an unknown authority for a redirect return and for an asserted webhook pair', () => {
    const browserReturn = evaluatePaymentVerification(
      input({ authorization: null, providerResult: null }),
    );
    assert.equal(!browserReturn.ok ? browserReturn.code : null, 'UNKNOWN_AUTHORITY');

    const webhook = evaluatePaymentVerification({
      source: 'SIGNED_WEBHOOK',
      claim: claim({ authority: AUTHORITY }),
      order: order(),
      authorization: null,
      providerResult: null,
    });
    assert.equal(!webhook.ok ? webhook.code : null, 'UNKNOWN_AUTHORITY');
  });
});

describe('payment-verification policy — replay, late and unavailable callbacks', () => {
  it('treats an already-paid callback as a duplicate without overwriting its reference', () => {
    const decision = evaluatePaymentVerification(
      input({ order: order({ status: 'PAID', paymentRefId: REFERENCE }) }),
    );
    assert.deepEqual(decision, {
      ok: true,
      action: 'DUPLICATE',
      orderId: ORDER_ID,
      status: 'PAID',
      reference: REFERENCE,
      writeReference: false,
    });
  });

  it('fills a missing reference once on a duplicate callback', () => {
    const decision = evaluatePaymentVerification(
      input({ order: order({ status: 'PAID', paymentRefId: null }) }),
    );
    assert.equal(decision.ok, true);
    assert.equal(decision.ok ? decision.action : null, 'DUPLICATE');
    assert.equal(decision.ok ? decision.writeReference : null, true);
  });

  it('refuses a duplicate callback carrying a conflicting reference', () => {
    const decision = evaluatePaymentVerification(
      input({
        order: order({ status: 'PAID', paymentRefId: REFERENCE }),
        claim: claim({ reference: 'ZP-REF-OTHER' }),
      }),
    );
    assert.equal(decision.ok, false);
    assert.equal(!decision.ok ? decision.code : null, 'REFERENCE_MISMATCH');
  });

  it('treats a repeated cancellation as a duplicate', () => {
    const decision = evaluatePaymentVerification(
      input({
        claim: claim({ status: 'CANCELLED', reference: null }),
        order: order({ status: 'CANCELLED' }),
        providerResult: null,
      }),
    );
    assert.equal(decision.ok, true);
    assert.equal(decision.ok ? decision.action : null, 'DUPLICATE');
    assert.equal(decision.ok ? decision.writeReference : null, false);
  });

  it('refuses a late PAID on a SHIPPED order as an illegal transition', () => {
    const decision = evaluatePaymentVerification(input({ order: order({ status: 'SHIPPED' }) }));
    assert.equal(decision.ok, false);
    assert.equal(!decision.ok ? decision.code : null, 'ILLEGAL_TRANSITION');
  });

  it('refuses an unavailable or declined provider without writing', () => {
    const unavailable = evaluatePaymentVerification(
      input({ providerResult: providerResult('UNAVAILABLE') }),
    );
    assert.equal(!unavailable.ok ? unavailable.code : null, 'VERIFY_UNAVAILABLE');

    const declined = evaluatePaymentVerification(
      input({ providerResult: providerResult('DECLINED') }),
    );
    assert.equal(!declined.ok ? declined.code : null, 'VERIFICATION_FAILED');
  });

  it('refuses a PAID callback for a cash-on-delivery order as an illegal state', () => {
    const decision = evaluatePaymentVerification(
      input({ order: order({ paymentMethod: 'CASH_ON_DELIVERY' }) }),
    );
    assert.equal(decision.ok, false);
    assert.equal(!decision.ok ? decision.code : null, 'ILLEGAL_STATE');
  });
});
