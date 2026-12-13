/**
 * D-196 — Admin publish panel wording and Telegram button preview.
 *
 * The panel cannot know the live flag in the browser, so the wording must be
 * neutral. The button is shown beside the caption, never inside it.
 */

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { renderToStaticMarkup } from 'react-dom/server';

import {
  SOCIAL_PUBLISH_NOTICES,
  SocialChannelPreview,
  snapshotButtons,
} from '@/components/admin/social-publish-preview';

const SNAPSHOT = {
  text: '✨ هودی اسپرت\n\n💰 قیمت: 485,000 تومان\n\n#پوشاک',
  chars: 48,
  scheduled_slot: '2030-01-01T09:00:00Z',
};

const BUTTON = {
  text: 'مشاهده و خرید محصول',
  url: 'https://shoplifske.ir/p/sample-hoodie',
};

describe('D-196 Admin publish wording', () => {
  it('warns that a real message may be sent', () => {
    assert.match(SOCIAL_PUBLISH_NOTICES.header, /ممکن است پیام واقعی/);
    assert.equal(SOCIAL_PUBLISH_NOTICES.header.includes('هیچ پیامی'), false);
    assert.equal(SOCIAL_PUBLISH_NOTICES.header.includes('آزمایشی'), false);
  });

  it('does not call every publish a trial send', () => {
    assert.equal(SOCIAL_PUBLISH_NOTICES.publish.includes('آزمایشی'), false);
    assert.equal(SOCIAL_PUBLISH_NOTICES.publishing.includes('آزمایشی'), false);
    assert.equal(SOCIAL_PUBLISH_NOTICES.result.includes('آزمایشی'), false);
  });
});

describe('D-196 Telegram button preview', () => {
  it('shows the label and URL beside the caption', () => {
    const html = renderToStaticMarkup(
      SocialChannelPreview({
        channel: 'telegram',
        label: 'تلگرام',
        snapshot: { ...SNAPSHOT, inline_keyboard: [[BUTTON]] },
      }),
    );
    assert.match(html, /data-snapshot-button="true"/);
    assert.equal(html.includes(BUTTON.text), true);
    assert.equal(html.includes(BUTTON.url), true);
    assert.match(html, /data-snapshot-button-text/);
    assert.match(html, /data-snapshot-button-url/);
    // The caption is still shown, and the note says the button is not part of it.
    assert.match(html, /data-snapshot-text="telegram"/);
    assert.equal(html.includes(SOCIAL_PUBLISH_NOTICES.buttonNote), true);
    assert.equal(html.includes(SOCIAL_PUBLISH_NOTICES.noButton), false);
  });

  it('flattens the staged rows in order', () => {
    assert.deepEqual(
      snapshotButtons({ ...SNAPSHOT, inline_keyboard: [[BUTTON], [BUTTON]] }),
      [BUTTON, BUTTON],
    );
  });

  it('states that no button is configured when the snapshot has none', () => {
    const html = renderToStaticMarkup(
      SocialChannelPreview({
        channel: 'telegram',
        label: 'تلگرام',
        snapshot: SNAPSHOT,
      }),
    );
    assert.equal(html.includes('data-snapshot-button'), false);
    assert.equal(html.includes(SOCIAL_PUBLISH_NOTICES.noButton), true);
    assert.match(html, /data-snapshot-text="telegram"/);
  });

  it('never shows the Telegram button block on Instagram', () => {
    const html = renderToStaticMarkup(
      SocialChannelPreview({
        channel: 'instagram',
        label: 'اینستاگرام',
        snapshot: { ...SNAPSHOT, inline_keyboard: [[BUTTON]] },
      }),
    );
    assert.equal(html.includes(BUTTON.text), false);
    assert.equal(html.includes('data-snapshot-button'), false);
  });
});
