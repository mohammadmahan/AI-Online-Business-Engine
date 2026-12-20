import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import { isActive } from '@/components/admin/admin-nav';

/**
 * D-198 Milestone 3 (E-10) — every admin page names its section.
 *
 * Before this table, `/admin/products/[id]/edit` and `/admin/products/[id]/images`
 * matched no item at all, so the panel showed no current section while the
 * merchant was editing a product. `aria-current="page"` is the only signal a
 * screen reader gets, so the mapping is pinned here.
 */

describe('admin navigation — current section', () => {
  it('marks the exact destination', () => {
    assert.equal(isActive('/admin', '/admin'), true);
    assert.equal(isActive('/admin/orders', '/admin/orders'), true);
    assert.equal(isActive('/admin/products/new', '/admin/products/new'), true);
  });

  it('marks the catalog list for product sub-pages (edit and gallery)', () => {
    // Since the catalog list exists, editing a product IS the list's job; the
    // creation form is a destination, not a section a merchant stays inside.
    assert.equal(isActive('/admin/products/abc/edit', '/admin/products'), true);
    assert.equal(isActive('/admin/products/abc/images', '/admin/products'), true);
    assert.equal(isActive('/admin/products/abc/edit', '/admin/products/new'), false);
  });

  it('keeps the creation form exact', () => {
    assert.equal(isActive('/admin/products/new', '/admin/products/new'), true);
    assert.equal(isActive('/admin/products/new', '/admin/products'), true);
  });

  it('keeps the dashboard exact, so a sub-page is not "نمای کلی"', () => {
    assert.equal(isActive('/admin/orders', '/admin'), false);
    assert.equal(isActive('/admin/products/new', '/admin'), false);
  });

  it('marks a section for its own sub-pages only', () => {
    assert.equal(isActive('/admin/orders/123/slip', '/admin/orders'), true);
    assert.equal(isActive('/admin/inventory', '/admin/orders'), false);
    assert.equal(isActive('/admin/products/new', '/admin/orders'), false);
  });

  it('does not mark the product item on an unrelated page', () => {
    assert.equal(isActive('/admin/categories', '/admin/products/new'), false);
    assert.equal(isActive('/admin/assistant', '/admin/products/new'), false);
    assert.equal(isActive('/admin/categories', '/admin/products'), false);
  });
});
