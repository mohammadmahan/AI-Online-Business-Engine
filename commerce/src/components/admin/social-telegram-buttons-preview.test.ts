import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, it } from 'node:test';

import {
  TelegramButtonsConfigWarnings,
  TelegramButtonsPreview,
} from '@/components/admin/social-telegram-buttons-preview';
import {
  PUBLIC_SITE_INVALID_WARNING,
  PUBLIC_SITE_MISSING_WARNING,
  TELEGRAM_ADMIN_INVALID_WARNING,
  TELEGRAM_ADMIN_MISSING_WARNING,
  TELEGRAM_ORDER_BUTTON_LABEL,
  WEBSITE_BUTTON_LABEL,
  telegramButtonsConfig,
  telegramButtonsForProduct,
} from '@/lib/social-publish-buttons';

/**
 * D-203 — the draft preview shows both buttons and their exact URLs, names
 * the delivery mode, and states the restaging requirement. A missing or
 * invalid config never renders a button; it renders the warning instead.
 */
describe('TelegramButtonsPreview', () => {
  const delivery = { live: false, telegramLive: false, instagramLive: false };

  it('shows both buttons and exact URLs in mock mode', () => {
    const preview = telegramButtonsForProduct('manto-katan', {
      PUBLIC_SITE_URL: 'https://shop.example.com',
      TELEGRAM_ADMIN_USERNAME: '@shop_admin',
    });
    const html = renderToStaticMarkup(
      createElement(TelegramButtonsPreview, { preview, delivery }),
    );
    assert.match(html, /data-telegram-buttons-preview/);
    assert.match(html, /data-telegram-buttons-delivery="mock"/);
    assert.match(html, new RegExp(WEBSITE_BUTTON_LABEL));
    assert.match(html, /https:\/\/shop\.example\.com\/products\/manto-katan/);
    assert.match(html, new RegExp(TELEGRAM_ORDER_BUTTON_LABEL));
    assert.match(html, /https:\/\/t\.me\/shop_admin/);
    assert.match(html, /data-telegram-button="website"/);
    assert.match(html, /data-telegram-button="telegram-order"/);
    assert.match(html, /data-telegram-buttons-restage/);
    assert.equal(html.includes('data-telegram-buttons-warning'), false);
    assert.equal(html.includes('data-telegram-buttons-empty'), false);
  });

  it('shows only the configured button and warns for missing config', () => {
    const preview = telegramButtonsForProduct('manto-katan', {
      PUBLIC_SITE_URL: 'https://shop.example.com',
    });
    const html = renderToStaticMarkup(
      createElement(TelegramButtonsPreview, { preview, delivery }),
    );
    assert.match(html, /https:\/\/shop\.example\.com\/products\/manto-katan/);
    assert.equal(html.includes('https://t.me/'), false);
    assert.match(html, /data-telegram-buttons-warning/);
    assert.equal(html.includes(TELEGRAM_ADMIN_MISSING_WARNING), true);
  });

  it('renders no button and both warnings when nothing is configured', () => {
    const preview = telegramButtonsForProduct('manto-katan', {});
    const html = renderToStaticMarkup(
      createElement(TelegramButtonsPreview, { preview, delivery }),
    );
    assert.match(html, /data-telegram-buttons-empty/);
    assert.equal(html.includes('data-telegram-buttons-list'), false);
    assert.equal(html.includes(PUBLIC_SITE_MISSING_WARNING), true);
    assert.equal(html.includes(TELEGRAM_ADMIN_MISSING_WARNING), true);
  });

  it('marks a live Telegram session and shows live mode wording', () => {
    const preview = telegramButtonsForProduct('manto-katan', {
      PUBLIC_SITE_URL: 'https://shop.example.com',
      TELEGRAM_ADMIN_USERNAME: '@shop_admin',
    });
    const html = renderToStaticMarkup(
      createElement(TelegramButtonsPreview, {
        preview,
        delivery: { live: true, telegramLive: true, instagramLive: false },
      }),
    );
    assert.match(html, /data-telegram-buttons-delivery="live"/);
    assert.match(html, /ارسال واقعی تلگرام/);
    assert.match(html, /reply_markup همراه همان پیام واقعی/);
  });

  it('shows invalid-config warnings for localhost and malformed usernames', () => {
    const config = telegramButtonsConfig({
      PUBLIC_SITE_URL: 'https://localhost:3000',
      TELEGRAM_ADMIN_USERNAME: '-bad',
    });
    const html = renderToStaticMarkup(
      createElement(TelegramButtonsConfigWarnings, { warnings: config.warnings }),
    );
    assert.equal(html.includes(PUBLIC_SITE_INVALID_WARNING), true);
    assert.equal(html.includes(TELEGRAM_ADMIN_INVALID_WARNING), true);
  });

  it('renders nothing for a config without warnings', () => {
    const html = renderToStaticMarkup(
      createElement(TelegramButtonsConfigWarnings, { warnings: [] }),
    );
    assert.equal(html, '');
  });
});
