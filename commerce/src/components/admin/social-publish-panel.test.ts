import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, it } from 'node:test';

import { SocialPublishPanel } from '@/components/admin/social-publish-panel';

describe('social publish panel — image checkbox names', () => {
  it('names image choices by primary/order instead of exposing raw UUIDs', () => {
    const markup = renderToStaticMarkup(
      createElement(SocialPublishPanel, {
        productId: '11111111-1111-4111-8111-111111111111',
        images: [
          {
            id: '01c00147-f348-4177-afc2-36172ed6fbd7',
            publicUrl: '/media/first.jpg',
            isPrimary: true,
          },
          {
            id: '017280e1-9107-4788-9b86-01ac0e54fabf',
            publicUrl: '/media/second.jpg',
            isPrimary: false,
          },
        ],
      }),
    );

    assert.ok(markup.includes('aria-label="انتخاب تصویر اصلی"'));
    assert.ok(markup.includes('aria-label="انتخاب تصویر ۲"'));
    assert.ok(!markup.includes('aria-label="انتخاب تصویر 01c00147-f348-4177-afc2-36172ed6fbd7"'));
    assert.ok(!markup.includes('aria-label="انتخاب تصویر 017280e1-9107-4788-9b86-01ac0e54fabf"'));
    assert.ok(markup.includes('data-select-image="01c00147-f348-4177-afc2-36172ed6fbd7"'));
  });
});
