import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, it } from 'node:test';

import {
  SocialDraftCreateForm,
  draftOptionState,
  firstAvailableProduct,
  type SocialDraftProductOption,
} from '@/components/admin/social-draft-create-form';

/**
 * D-197 Phase 3 — the create selector shows the one-per-product/per-channel rule.
 *
 * The database enforces it either way; the merchant used to discover it only as a
 * refusal after submitting. The rule is per CHANNEL, so a product with a Telegram
 * draft must still be startable on Instagram.
 */

const FIRST: SocialDraftProductOption = {
  id: '11111111-1111-4111-8111-111111111111',
  title: 'مانتو کتان',
  slug: 'manto',
};
const SECOND: SocialDraftProductOption = {
  id: '22222222-2222-4222-8222-222222222222',
  title: 'شومیز ابریشم',
  slug: 'shirt',
};
const PRODUCTS: SocialDraftProductOption[] = [FIRST, SECOND];

describe('draftOptionState', () => {
  it('marks the pair, not the whole product', () => {
    const taken = { [FIRST.id]: ['TELEGRAM'] };
    assert.deepEqual(draftOptionState(FIRST.id, 'TELEGRAM', taken), {
      taken: true,
      takenChannels: ['TELEGRAM'],
    });
    assert.equal(draftOptionState(FIRST.id, 'INSTAGRAM', taken).taken, false);
    assert.equal(draftOptionState(SECOND.id, 'TELEGRAM', taken).taken, false);
  });

  it('treats an unknown product as free', () => {
    assert.equal(draftOptionState('unknown-id', 'TELEGRAM', {}).taken, false);
  });
});

describe('firstAvailableProduct', () => {
  it('skips the products already taken for that channel', () => {
    const taken = { [FIRST.id]: ['TELEGRAM'] };
    assert.equal(firstAvailableProduct(PRODUCTS, 'TELEGRAM', taken), SECOND.id);
  });

  it('falls back to the first product when every one is taken', () => {
    const taken = { [FIRST.id]: ['TELEGRAM'], [SECOND.id]: ['TELEGRAM'] };
    assert.equal(firstAvailableProduct(PRODUCTS, 'TELEGRAM', taken), FIRST.id);
  });
});

describe('SocialDraftCreateForm markup', () => {
  it('labels a taken product in the list and disables the pair', () => {
    const html = renderToStaticMarkup(
      createElement(SocialDraftCreateForm, {
        products: PRODUCTS,
        takenChannels: { [FIRST.id]: ['TELEGRAM'] },
      }),
    );
    assert.match(html, /پیش‌نویس تلگرام دارد/);
    assert.match(html, /data-draft-option-taken="true"/);
    assert.match(html, /data-draft-option-taken="false"/);
    // The form starts on the free product, so the button is usable immediately.
    assert.match(html, /data-draft-create-submit/);
  });

  it('says nothing about drafts when the workspace is empty', () => {
    const html = renderToStaticMarkup(
      createElement(SocialDraftCreateForm, { products: PRODUCTS, takenChannels: {} }),
    );
    assert.equal(html.includes('پیش‌نویس تلگرام دارد'), false);
    assert.equal(html.includes('data-draft-create-taken'), false);
  });

  it('shows the specific reason when the selected pair is already taken', () => {
    const html = renderToStaticMarkup(
      createElement(SocialDraftCreateForm, {
        products: [FIRST],
        takenChannels: { [FIRST.id]: ['TELEGRAM'] },
      }),
    );
    assert.match(html, /برای این محصول در تلگرام از قبل پیش‌نویس دارید/);
    // React renders `disabled` before the data attribute, so match the element.
    const submit = html.slice(html.indexOf('data-draft-create-submit') - 400, html.indexOf('data-draft-create-submit'));
    assert.match(submit, /disabled=""/);
  });
});
