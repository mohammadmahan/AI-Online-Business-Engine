import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  PUBLIC_SITE_INVALID_WARNING,
  PUBLIC_SITE_MISSING_WARNING,
  TELEGRAM_ADMIN_INVALID_WARNING,
  TELEGRAM_ADMIN_MISSING_WARNING,
  TELEGRAM_ORDER_BUTTON_LABEL,
  WEBSITE_BUTTON_LABEL,
  buildProductUrl,
  buildTelegramAdminUrl,
  buildTelegramInlineKeyboard,
  normalizePublicSiteUrl,
  normalizeTelegramAdminUsername,
  telegramButtonsConfig,
  telegramButtonsForProduct,
} from '@/lib/social-publish-buttons';

const SITE = 'https://shop.example.com';
const ADMIN = 'shop_admin';
const PRODUCT_URL = `${SITE}/products/manto-katan`;
const ADMIN_URL = `https://t.me/${ADMIN}`;

describe('PUBLIC_SITE_URL rules', () => {
  it('accepts an HTTPS public domain and strips a trailing slash', () => {
    assert.deepEqual(normalizePublicSiteUrl(`${SITE}/`), { ok: true, baseUrl: SITE });
    assert.deepEqual(normalizePublicSiteUrl(SITE), { ok: true, baseUrl: SITE });
  });

  it('keeps a path prefix while stripping only the trailing slash', () => {
    assert.deepEqual(normalizePublicSiteUrl('https://shop.example.com/shop/'), {
      ok: true,
      baseUrl: 'https://shop.example.com/shop',
    });
    assert.equal(
      buildProductUrl('https://shop.example.com/shop/', 'manto-katan'),
      'https://shop.example.com/shop/products/manto-katan',
    );
  });

  it('rejects missing, localhost, loopback and private-IP targets', () => {
    for (const value of [
      '',
      'https://localhost/',
      'https://127.0.0.1/',
      'https://[::1]/',
      'https://10.0.0.5/',
      'https://172.16.0.4/',
      'https://192.168.1.8/',
    ]) {
      const result = normalizePublicSiteUrl(value);
      assert.equal(result.ok, false, value);
      if (!result.ok) {
        assert.equal(result.reason, value === '' ? 'MISSING' : 'INVALID');
      }
    }
  });

  it('requires HTTPS and a real public domain, not http or a bare host', () => {
    for (const value of ['http://shop.example.com', 'https://shop', 'https://shop.local']) {
      const result = normalizePublicSiteUrl(value);
      assert.equal(result.ok, false, value);
      if (!result.ok) assert.equal(result.reason, 'INVALID');
    }
  });

  it('builds the exact per-product route with an encoded slug', () => {
    assert.equal(buildProductUrl(SITE, 'manto-katan'), PRODUCT_URL);
    assert.equal(
      buildProductUrl(SITE, 'manto with space'),
      `${SITE}/products/manto%20with%20space`,
    );
    assert.equal(buildProductUrl('https://localhost', 'manto-katan'), null);
  });
});

describe('TELEGRAM_ADMIN_USERNAME rules', () => {
  it('normalizes leading @ and builds the direct chat URL', () => {
    assert.deepEqual(normalizeTelegramAdminUsername('@shop_admin'), {
      ok: true,
      username: ADMIN,
      url: ADMIN_URL,
    });
    assert.equal(buildTelegramAdminUrl('@@shop_admin'), ADMIN_URL);
  });

  it('rejects missing and invalid usernames', () => {
    for (const value of ['', 'ab', '1shopadmin', 'shop-admin', 'shop admin', '@']) {
      const result = normalizeTelegramAdminUsername(value);
      assert.equal(result.ok, false, value);
      if (!result.ok) {
        assert.equal(result.reason, value === '' ? 'MISSING' : 'INVALID');
      }
    }
    assert.equal(buildTelegramAdminUrl(''), null);
  });
});

describe('Telegram inline keyboard construction', () => {
  it('puts both buttons in one row, Website first and Telegram second', () => {
    assert.deepEqual(
      buildTelegramInlineKeyboard({ productUrl: PRODUCT_URL, adminUrl: ADMIN_URL }),
      [[
        { text: WEBSITE_BUTTON_LABEL, url: PRODUCT_URL },
        { text: TELEGRAM_ORDER_BUTTON_LABEL, url: ADMIN_URL },
      ]],
    );
  });

  it('renders only the configured destination', () => {
    assert.deepEqual(
      buildTelegramInlineKeyboard({ productUrl: PRODUCT_URL, adminUrl: null }),
      [[{ text: WEBSITE_BUTTON_LABEL, url: PRODUCT_URL }]],
    );
    assert.deepEqual(
      buildTelegramInlineKeyboard({ productUrl: null, adminUrl: ADMIN_URL }),
      [[{ text: TELEGRAM_ORDER_BUTTON_LABEL, url: ADMIN_URL }]],
    );
    assert.deepEqual(buildTelegramInlineKeyboard({ productUrl: null, adminUrl: null }), []);
  });

  it('omits a local/invalid destination rather than building a broken button', () => {
    assert.deepEqual(
      buildTelegramInlineKeyboard({
        productUrl: 'https://127.0.0.1/products/x',
        adminUrl: ADMIN_URL,
      }),
      [[{ text: TELEGRAM_ORDER_BUTTON_LABEL, url: ADMIN_URL }]],
    );
  });
});

describe('telegramButtonsConfig', () => {
  it('returns both buttons and no warnings when both variables are valid', () => {
    const config = telegramButtonsConfig({
      PUBLIC_SITE_URL: SITE,
      TELEGRAM_ADMIN_USERNAME: `@${ADMIN}`,
    });
    assert.equal(config.site.ok, true);
    assert.equal(config.admin.ok, true);
    assert.deepEqual(config.warnings, []);
    assert.deepEqual(
      telegramButtonsForProduct('manto-katan', {
        PUBLIC_SITE_URL: SITE,
        TELEGRAM_ADMIN_USERNAME: `@${ADMIN}`,
      }).keyboard,
      [[
        { text: WEBSITE_BUTTON_LABEL, url: PRODUCT_URL },
        { text: TELEGRAM_ORDER_BUTTON_LABEL, url: ADMIN_URL },
      ]],
    );
  });

  it('warns and omits only the website button when site config is missing', () => {
    const config = telegramButtonsConfig({ TELEGRAM_ADMIN_USERNAME: ADMIN });
    assert.deepEqual(config.warnings, [PUBLIC_SITE_MISSING_WARNING]);
    assert.deepEqual(
      telegramButtonsForProduct('manto-katan', { TELEGRAM_ADMIN_USERNAME: ADMIN }).keyboard,
      [[{ text: TELEGRAM_ORDER_BUTTON_LABEL, url: ADMIN_URL }]],
    );
  });

  it('warns and omits only the admin button when admin config is missing', () => {
    const config = telegramButtonsConfig({ PUBLIC_SITE_URL: SITE });
    assert.deepEqual(config.warnings, [TELEGRAM_ADMIN_MISSING_WARNING]);
    assert.deepEqual(
      telegramButtonsForProduct('manto-katan', { PUBLIC_SITE_URL: SITE }).keyboard,
      [[{ text: WEBSITE_BUTTON_LABEL, url: PRODUCT_URL }]],
    );
  });

  it('warns for invalid site/admin values and omits both when neither is configured', () => {
    const invalid = telegramButtonsConfig({
      PUBLIC_SITE_URL: 'https://localhost:3000',
      TELEGRAM_ADMIN_USERNAME: '-bad',
    });
    assert.deepEqual(invalid.warnings, [
      PUBLIC_SITE_INVALID_WARNING,
      TELEGRAM_ADMIN_INVALID_WARNING,
    ]);
    assert.deepEqual(telegramButtonsForProduct('manto-katan', {}).keyboard, []);
  });

  it('prefers PUBLIC_SITE_URL and validates the legacy SOCIAL_STORE_BASE_URL by the same rule', () => {
    assert.deepEqual(
      telegramButtonsForProduct('manto-katan', {
        PUBLIC_SITE_URL: 'https://public.example.com',
        SOCIAL_STORE_BASE_URL: 'http://localhost:3000',
      }).keyboard,
      [[{ text: WEBSITE_BUTTON_LABEL, url: 'https://public.example.com/products/manto-katan' }]],
    );
    assert.equal(
      telegramButtonsForProduct('manto-katan', {
        SOCIAL_STORE_BASE_URL: 'http://localhost:3000',
      }).productUrl,
      null,
    );
  });

  it('falls back to a valid legacy base only when PUBLIC_SITE_URL is empty', () => {
    const precision = telegramButtonsForProduct('manto-katan', {
      PUBLIC_SITE_URL: '',
      SOCIAL_STORE_BASE_URL: 'https://legacy.example.com/',
      TELEGRAM_ADMIN_USERNAME: `@${ADMIN}`,
    });
    assert.equal(precision.productUrl, 'https://legacy.example.com/products/manto-katan');
    assert.deepEqual(precision.keyboard, [[
      { text: WEBSITE_BUTTON_LABEL, url: 'https://legacy.example.com/products/manto-katan' },
      { text: TELEGRAM_ORDER_BUTTON_LABEL, url: ADMIN_URL },
    ]]);

    const invalidLegacy = telegramButtonsConfig({
      PUBLIC_SITE_URL: '',
      SOCIAL_STORE_BASE_URL: 'https://192.168.1.8/',
      TELEGRAM_ADMIN_USERNAME: ADMIN,
    });
    assert.equal(invalidLegacy.site.ok, false);
    assert.deepEqual(invalidLegacy.warnings, [PUBLIC_SITE_INVALID_WARNING]);
  });

  it('keeps the preferred value when both PUBLIC_SITE_URL and legacy are set', () => {
    const config = telegramButtonsConfig({
      PUBLIC_SITE_URL: 'https://preferred.example.com/',
      SOCIAL_STORE_BASE_URL: 'https://legacy.example.com',
    });
    assert.deepEqual(config.site, {
      ok: true,
      baseUrl: 'https://preferred.example.com',
    });
    assert.deepEqual(
      telegramButtonsForProduct('manto-katan', {
        PUBLIC_SITE_URL: 'https://preferred.example.com/',
        SOCIAL_STORE_BASE_URL: 'https://legacy.example.com',
        TELEGRAM_ADMIN_USERNAME: ADMIN,
      }).keyboard,
      [[
        { text: WEBSITE_BUTTON_LABEL, url: 'https://preferred.example.com/products/manto-katan' },
        { text: TELEGRAM_ORDER_BUTTON_LABEL, url: ADMIN_URL },
      ]],
    );
  });
});
