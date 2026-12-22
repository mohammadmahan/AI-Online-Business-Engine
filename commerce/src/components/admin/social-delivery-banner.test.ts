import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, it } from 'node:test';

import {
  DeliveryBanner,
  deliveryBannerText,
  deliveryModeSummary,
} from '@/components/admin/social-delivery-banner';

/**
 * D-197 Phase 3 — the workspace never leaves the delivery mode to guesswork.
 *
 * The summary is computed from the same gates the bridge reads, so "live" here can
 * only appear when a channel really would reach a provider. The banner prints the
 * mode and nothing else: no token, no chat id, no URL.
 */

describe('deliveryModeSummary', () => {
  it('is mock when both flags are closed, even with credentials present', () => {
    const summary = deliveryModeSummary({
      TELEGRAM_LIVE_ENABLED: 'false',
      TELEGRAM_BOT_TOKEN: 'present-but-closed',
      INSTAGRAM_LIVE_ENABLED: 'false',
      INSTAGRAM_ACCESS_TOKEN: 'present',
      INSTAGRAM_ACCOUNT_ID: 'present',
    });
    assert.deepEqual(summary, { live: false, telegramLive: false, instagramLive: false });
  });

  it('is mock when a flag is open but the credential is missing', () => {
    const summary = deliveryModeSummary({
      TELEGRAM_LIVE_ENABLED: 'true',
      TELEGRAM_BOT_TOKEN: '',
    });
    assert.equal(summary.telegramLive, false);
    assert.equal(summary.live, false);
  });

  it('reports live per channel only when flag AND credential are set', () => {
    const summary = deliveryModeSummary({
      TELEGRAM_LIVE_ENABLED: 'true',
      TELEGRAM_BOT_TOKEN: 'token-value',
      INSTAGRAM_LIVE_ENABLED: 'false',
    });
    assert.equal(summary.telegramLive, true);
    assert.equal(summary.instagramLive, false);
    assert.equal(summary.live, true);
  });

  it('treats an unset environment as mock', () => {
    assert.equal(deliveryModeSummary({}).live, false);
  });
});

describe('DeliveryBanner', () => {
  it('says plainly that nothing is sent when the mode is mock', () => {
    const html = renderToStaticMarkup(
      createElement(DeliveryBanner, {
        summary: { live: false, telegramLive: false, instagramLive: false },
      }),
    );
    assert.match(html, /data-delivery-banner="mock"/);
    assert.match(html, /ارسال آزمایشی/);
    assert.match(html, /هیچ پیامی به تلگرام یا اینستاگرام فرستاده نمی‌شود/);
    assert.equal(html.includes('ارسال واقعی'), false);
  });

  it('names the live channels, and no credential or chat id', () => {
    const html = renderToStaticMarkup(
      createElement(DeliveryBanner, {
        summary: { live: true, telegramLive: true, instagramLive: false },
      }),
    );
    assert.match(html, /data-delivery-banner="live"/);
    assert.match(html, /ارسال واقعی/);
    assert.match(html, /تلگرام/);
    // Nothing secret can appear: the component only ever received booleans.
    assert.equal(/@|\d{6,}:/.test(html.replace(/<[^>]+>/g, ' ')), false);
  });

  it('formats the sentence per channel combination', () => {
    assert.match(
      deliveryBannerText({ live: true, telegramLive: true, instagramLive: true }),
      /تلگرام و اینستاگرام/,
    );
  });
});
