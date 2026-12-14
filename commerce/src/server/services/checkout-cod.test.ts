import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import type { ProductCreatePayload } from '@/contracts/catalog';
import type { CheckoutDraft } from '@/contracts/storefront';
import { DEFAULT_SHIPPING_METHOD_ID } from '@/lib/shipping';
import type { PaymentGateway } from '@/server/payments/gateway';
import { createMemoryRepository } from '@/server/repository-memory';
import { placeCheckoutOrder } from '@/server/services/checkout';
import { getOrder, listOrderStatusHistory } from '@/server/services/orders';
import { createProduct } from '@/server/services/products';

/**
 * D-198 A1 — cash-on-delivery checkout.
 *
 * A carrier that collects the money itself must never reach a payment gateway:
 * no authorisation, no reference and no redirect URL. The order is still written
 * as `PENDING`, because no money has arrived yet — what changed is that the rest
 * of the flow (and the carrier) is responsible for collecting it.
 */

const COD_SHIPPING_ID = 'TIPAX_PAY_ON_DELIVERY';

const PRODUCT_PAYLOAD: ProductCreatePayload = {
  categoryId: 'cat-1',
  title: 'شومیز ابریشمی',
  slug: 'shomiz-abrishami',
  basePrice: 1_800_000,
  discountPrice: null,
  descriptionRaw: 'شومیز ابریشمی با یقهٔ گرد.',
  descriptionHtml: '<p>شومیز ابریشمی</p>',
  fabricType: 'ابریشم',
  season: 'بهار',
  status: 'PUBLISHED',
  variants: [
    { sku: 'COD-BLK-M', colorName: 'مشکی', colorHex: '#111111', size: 'M', stockQuantity: 5 },
  ],
  images: [],
};

interface CountingGateway {
  gateway: PaymentGateway;
  calls: () => number;
}

/** Wraps the mock adapter so the test can prove the gateway was never asked. */
function countingGateway(): CountingGateway {
  let count = 0;
  const unavailable = () => ({
    status: 'UNAVAILABLE' as const,
    code: 'GATEWAY_NOT_CONFIGURED',
    message: 'درگاه پرداخت متصل نیست.',
    reference: null,
  });
  const gateway: PaymentGateway = {
    id: 'counting-gateway',
    authorize: async () => {
      count += 1;
      return unavailable();
    },
    verifyCallback: async () => unavailable(),
  };
  return { gateway, calls: () => count };
}

async function harness() {
  const repository = createMemoryRepository();
  const created = await createProduct(repository, PRODUCT_PAYLOAD);
  assert.ok(created.ok, `the fixture product must be written: ${JSON.stringify(created)}`);
  return { repository, variantId: created.variantIds[0] as string };
}

function draft(variantId: string, overrides: Partial<CheckoutDraft> = {}): CheckoutDraft {
  return {
    customer: {
      fullName: 'زهرا محمدی',
      phoneNumber: '09123456789',
      address: 'تهران، خیابان ولیعصر، پلاک ۱۲',
      postalCode: '1999999999',
    },
    couponCode: null,
    shippingMethodId: COD_SHIPPING_ID,
    lines: [{ variantId, quantity: 1 }],
    idempotencyKey: crypto.randomUUID(),
    ...overrides,
  };
}

describe('cash-on-delivery checkout (D-198 A1)', () => {
  it('places the order without calling the gateway or asking for a redirect', async () => {
    const { repository, variantId } = await harness();
    const { gateway, calls } = countingGateway();

    const placed = await placeCheckoutOrder(repository, gateway, draft(variantId));
    assert.ok(placed.ok, `the COD checkout must be accepted: ${JSON.stringify(placed)}`);

    assert.equal(calls(), 0, 'a COD order must never reach the gateway');
    assert.equal(placed.payment.status, 'CASH_ON_DELIVERY');
    assert.equal(placed.payment.reference, null);
    assert.equal(placed.payment.redirectUrl ?? null, null);
    assert.equal(placed.paymentMethod, 'CASH_ON_DELIVERY');
    assert.equal(placed.status, 'PENDING');

    const order = await getOrder(repository, placed.orderId);
    assert.equal(order?.paymentMethod, 'CASH_ON_DELIVERY');
    assert.equal(order?.paymentRefId, null, 'nothing was charged, so no reference exists');
    assert.equal(order?.carrierId, COD_SHIPPING_ID);

    const history = await listOrderStatusHistory(repository, placed.orderId);
    assert.equal(history.length, 1);
    assert.equal(history[0]?.toStatus, 'PENDING');
    assert.equal(history[0]?.source, 'STOREFRONT');
  });

  it('takes the stock but leaves the shipping charge to the carrier', async () => {
    const { repository, variantId } = await harness();
    const { gateway } = countingGateway();

    const placed = await placeCheckoutOrder(repository, gateway, draft(variantId));
    assert.ok(placed.ok);
    assert.equal(placed.totals.shipping, 0, 'COD shipping is collected on delivery');

    const stock = (await repository.listInventory()).find((row) => row.variantId === variantId);
    assert.equal(stock?.stockQuantity, 4);
  });

  it('replays a COD intent without calling the gateway again', async () => {
    const { repository, variantId } = await harness();
    const { gateway, calls } = countingGateway();
    const payload = draft(variantId);

    const first = await placeCheckoutOrder(repository, gateway, payload);
    assert.ok(first.ok);
    const replay = await placeCheckoutOrder(repository, gateway, payload);
    assert.ok(replay.ok);

    assert.equal(calls(), 0);
    assert.equal(replay.replayed, true);
    assert.equal(replay.orderId, first.orderId);
    assert.equal(replay.payment.status, 'CASH_ON_DELIVERY');
    assert.equal(replay.paymentMethod, 'CASH_ON_DELIVERY');
  });

  it('keeps the online path intact: a non-COD carrier still asks the gateway', async () => {
    const { repository, variantId } = await harness();
    const { gateway, calls } = countingGateway();

    const placed = await placeCheckoutOrder(
      repository,
      gateway,
      draft(variantId, { shippingMethodId: DEFAULT_SHIPPING_METHOD_ID }),
    );
    assert.ok(placed.ok);

    assert.equal(calls(), 1, 'an online order still asks the gateway once');
    assert.equal(placed.paymentMethod, 'ONLINE');
    assert.equal(placed.payment.status, 'UNAVAILABLE');
  });
});
