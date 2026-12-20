import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, it } from 'node:test';

import { PackingSlip } from '@/components/admin/packing-slip';
import type { OrderDetail } from '@/server/repository';

const ORDER: OrderDetail = {
  id: '11111111-1111-4111-8111-111111111111',
  customerName: 'مشتری آزمایشی',
  customerPhone: '09120000000',
  status: 'PAID',
  paymentMethod: 'ONLINE',
  totalAmount: 1_000_000,
  discountAmount: 0,
  shippingAmount: 50_000,
  carrierId: 'POST_PISHTAZ',
  carrierName: 'پست ایران (پیشتاز)',
  trackingCode: null,
  itemCount: 1,
  createdAt: new Date('2026-12-20T09:00:00.000Z'),
  shippingAddress: 'تهران، خیابان آزمایشی',
  postalCode: '1234567890',
  paymentRefId: null,
  items: [
    {
      id: 'item-1',
      sku: 'SKU-1',
      productTitle: 'مانتو کتان',
      size: 'M',
      colorName: 'مشکی',
      quantity: 1,
      unitPrice: 950_000,
    },
  ],
};

describe('packing slip — heading hierarchy', () => {
  it('renders exactly one h1 for the slip document', () => {
    const markup = renderToStaticMarkup(createElement(PackingSlip, { order: ORDER }));

    assert.equal((markup.match(/<h1\b/g) ?? []).length, 1);
    assert.match(markup, /<h1[^>]*>فاکتور بسته‌بندی<\/h1>/);
    assert.equal((markup.match(/<h2\b/g) ?? []).length, 2);
  });
});
