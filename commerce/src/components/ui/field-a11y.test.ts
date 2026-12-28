/* eslint-disable react/no-children-prop */
import assert from 'node:assert/strict';
import { createElement, type ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, it } from 'node:test';

import { Field } from '@/components/ui/primitives';

/**
 * F-07 — the shared Field owns the accessible wiring: required/aria-required
 * on mandatory controls, hint ids linked with aria-describedby, and error text
 * with a matching id, aria-invalid and role="alert".
 */

function render(field: ReactNode): string {
  return renderToStaticMarkup(field);
}

describe('F-07 — Field accessible semantics', () => {
  it('wires required, hint and error to the control', () => {
    const html = render(
      createElement(Field, {
        label: 'عنوان محصول',
        htmlFor: 'product-title',
        required: true,
        hint: 'نام کامل محصول',
        error: 'عنوان الزامی است.',
        children: createElement('input', { id: 'product-title' }),
      }),
    );
    const input = html.match(/<input\b[^>]*id="product-title"[^>]*>/)?.[0] ?? '';
    assert.ok(input, 'input rendered');
    assert.match(input, /\brequired=""/);
    assert.match(input, /\baria-required="true"/);
    assert.match(input, /\baria-invalid="true"/);
    assert.match(input, /aria-describedby="product-title-hint product-title-error"/);
    assert.match(html, /<label[^>]*for="product-title"/);
    assert.match(html, /<p id="product-title-hint"/);
    assert.match(html, /<p id="product-title-error"[^>]*role="alert"/);
    assert.equal(html.includes('عنوان الزامی است.'), true);
    assert.equal(html.includes('نام کامل محصول'), true);
    assert.equal(html.includes('aria-hidden="true"'), true, 'the visual asterisk stays decorative');
  });

  it('merges an existing aria-describedby instead of dropping it', () => {
    const html = render(
      createElement(Field, {
        label: 'نشانی',
        htmlFor: 'slug',
        required: true,
        hint: 'حروف کوچک لاتین',
        error: 'نشانی تکراری است.',
        errorId: 'slug-error',
        children: createElement('input', {
          id: 'slug',
          'aria-describedby': 'slug-error',
        }),
      }),
    );
    const input = html.match(/<input\b[^>]*id="slug"[^>]*>/)?.[0] ?? '';
    assert.match(input, /aria-describedby="slug-error slug-hint"/);
    assert.match(html, /<p id="slug-hint"/);
    assert.match(html, /<p id="slug-error"[^>]*role="alert"/);
  });

  it('reaches a control wrapped beside another element (e.g. suggest button)', () => {
    const html = render(
      createElement(Field, {
        label: 'نشانی',
        htmlFor: 'slug',
        required: true,
        hint: 'لاتین',
        children: createElement(
          'span',
          { className: 'flex gap-2' },
          createElement('input', { id: 'slug' }),
          createElement('button', { type: 'button' }, 'پیشنهاد'),
        ),
      }),
    );
    const input = html.match(/<input\b[^>]*id="slug"[^>]*>/)?.[0] ?? '';
    const button = html.match(/<button\b[^>]*>/)?.[0] ?? '';
    assert.match(input, /\brequired=""/);
    assert.match(input, /\baria-required="true"/);
    assert.match(input, /aria-describedby="slug-hint"/);
    assert.equal(/\brequired=""/.test(button), false, 'the sibling button is untouched');
  });

  it('leaves an optional field without required/aria-describedby attributes', () => {
    const html = render(
      createElement(Field, {
        label: 'توضیح',
        htmlFor: 'note',
        children: createElement('textarea', { id: 'note' }),
      }),
    );
    const control = html.match(/<textarea\b[^>]*id="note"[^>]*>/)?.[0] ?? '';
    assert.equal(/\brequired=""/.test(control), false);
    assert.equal(control.includes('aria-required'), false);
    assert.equal(control.includes('aria-describedby'), false);
    assert.equal(control.includes('aria-invalid'), false);
  });
});
