import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { createMemoryRepository } from '@/server/repository-memory';
import { lookupOrderForTracking } from '@/server/services/orders';

/**
 * D-198 A4 — the public order lookup.
 *
 * The page accepts a short order number and a phone number, and BOTH must match
 * the same order. These tests pin that rule (including the negative cases) so a
 * future "just the number" shortcut cannot quietly turn the page into an
 * enumeration oracle.
 */

const ORDER_ID = '3f2a9c1b-8d4e-4a7f-9b2c-5e6d7f8a9b0c';
const PHONE = '09123456789';

function repository() {
  return createMemoryRepository({
    orders: [
      {
        id: ORDER_ID,
        customerName: 'زهرا محمدی',
        customerPhone: PHONE,
        postalCode: '1999999999',
        status: 'SHIPPED',
        totalAmount: 2_300_000,
        discountAmount: 0,
        shippingAmount: 45_000,
        carrierId: 'POST_PISHTAZ',
        carrierName: 'پست ایران (پیشتاز)',
        trackingCode: 'TRK-123',
        shippingAddress: 'تهران، خیابان ولیعصر',
        paymentRefId: null,
        createdAt: new Date('2026-10-01T10:00:00.000Z'),
        items: [
          {
            sku: 'TRACK-BLK-M',
            productTitle: 'مانتو کتان',
            size: 'M',
            colorName: 'مشکی',
            quantity: 2,
            unitPrice: 1_127_500,
          },
        ],
      },
    ],
  });
}

describe('public order tracking lookup (D-198 A4)', () => {
  it('finds the order by its short number and phone', async () => {
    const found = await lookupOrderForTracking(repository(), {
      orderNumber: '3f2a9c1b',
      phoneNumber: PHONE,
    });
    assert.ok(found);
    assert.equal(found.orderNumber, '3F2A9C1B');
    assert.equal(found.status, 'SHIPPED');
    assert.equal(found.trackingCode, 'TRK-123');
    assert.equal(found.carrierName, 'پست ایران (پیشتاز)');
    assert.equal(found.totalAmount, 2_300_000);
    assert.equal(found.itemCount, 2);
    assert.equal(found.paymentMethod, 'ONLINE');
  });

  it('accepts a formatted order number and a normalised phone number', async () => {
    const found = await lookupOrderForTracking(repository(), {
      orderNumber: ' 3F2A-9C1B ',
      phoneNumber: '+989123456789',
    });
    assert.ok(found, 'the lookup normalises both inputs');
  });

  it('returns null for the wrong phone, an unknown number or a short number', async () => {
    const repo = repository();
    assert.equal(
      await lookupOrderForTracking(repo, { orderNumber: '3F2A9C1B', phoneNumber: '09120000000' }),
      null,
    );
    assert.equal(
      await lookupOrderForTracking(repo, { orderNumber: 'DEADBEEF', phoneNumber: PHONE }),
      null,
    );
    assert.equal(
      await lookupOrderForTracking(repo, { orderNumber: '3F2A', phoneNumber: PHONE }),
      null,
    );
    assert.equal(await lookupOrderForTracking(repo, { orderNumber: '', phoneNumber: PHONE }), null);
  });
});
