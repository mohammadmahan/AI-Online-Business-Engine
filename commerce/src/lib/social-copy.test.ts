import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  INSTAGRAM_CAPTION_MAX_CHARS,
  TELEGRAM_MESSAGE_MAX_CHARS,
  buildSocialPosts,
  composeInstagramCaption,
  composeTelegramMessage,
  fitSocialContent,
  normalizeHashtags,
  type SocialCopyInput,
} from '@/lib/social-copy';

/**
 * B7 social publishing — the pure formatters.
 *
 * These tests pin the exact text a publisher would send and the provenance
 * stored beside it: hashtags appear once, the engine's own Telegram body wins
 * over a re-composition, empty channels produce no post, and both caps hold.
 */

const COPY: SocialCopyInput = {
  instagram_caption: {
    schemaId: 'caption_proposal.v1',
    templateId: 'instagram/promo',
    draft: {
      caption_fa: 'شومیز ابریشمی با یقهٔ گرد؛ مناسب مهمانی‌های عصرانه.',
      alt_text: 'شومیز ابریشمی کرم روی پس‌زمینهٔ روشن',
      hashtags: ['#پاییز', '#شومیزابریشمی'],
    },
  },
  telegram_announcement: {
    schemaId: 'telegram_announcement.v1',
    templateId: 'telegram/promo',
    draft: {
      announcement_fa: 'شومیز ابریشمی تازه رسید.',
      cta_fa: 'برای خرید به فروشگاه بروید.',
      hashtags: ['#پاییز'],
    },
    renderedText: 'شومیز ابریشمی تازه رسید.\n\nبرای خرید به فروشگاه بروید.\n\n#پاییز',
  },
};

describe('social copy — Instagram caption', () => {
  it('joins the caption and its hashtags with one blank line', () => {
    const content = composeInstagramCaption('متن کپشن', ['#پاییز', '#شومیز']);
    assert.equal(content, 'متن کپشن\n\n#پاییز #شومیز');
  });

  it('does not append a hashtag the caption already contains as a word', () => {
    const content = composeInstagramCaption('کپشن با #پاییز در متن', ['#پاییز', '#مد']);
    assert.equal(content, 'کپشن با #پاییز در متن\n\n#مد');
  });

  it('drops invalid and duplicate tags and removes inner whitespace', () => {
    assert.deepEqual(normalizeHashtags(['#پاییز', 'پاییز', '#', '# پاییز', '#پاییز']), [
      '#پاییز',
    ]);
    assert.deepEqual(normalizeHashtags('not-an-array'), []);
  });

  it('caps the caption at the Instagram limit without cutting a word', () => {
    const long = 'واژه '.repeat(800);
    const content = composeInstagramCaption(long, ['#پاییز']);
    assert.ok(content.length <= INSTAGRAM_CAPTION_MAX_CHARS);
    assert.ok(!content.endsWith(' '));
    const [body] = content.split('\n\n');
    assert.ok(body?.endsWith('واژه'), 'the last word must be complete');
    assert.match(content, /#پاییز$/);
    assert.equal(fitSocialContent('کوتاه', INSTAGRAM_CAPTION_MAX_CHARS), 'کوتاه');
  });
});

describe('social copy — Telegram message', () => {
  it('uses the engine rendered body when it is present', () => {
    assert.equal(
      composeTelegramMessage(COPY.telegram_announcement, ['#پاییز']),
      'شومیز ابریشمی تازه رسید.\n\nبرای خرید به فروشگاه بروید.\n\n#پاییز',
    );
  });

  it('composes announcement, CTA and hashtags when no rendered body exists', () => {
    const content = composeTelegramMessage(
      {
        draft: {
          announcement_fa: 'خبر تازه',
          cta_fa: 'همین حالا ببینید',
          hashtags: ['#پاییز'],
        },
      },
      ['#پاییز'],
    );
    assert.equal(content, 'خبر تازه\n\nهمین حالا ببینید\n\n#پاییز');
  });

  it('drops empty blocks instead of leaving a double gap', () => {
    const content = composeTelegramMessage(
      { draft: { announcement_fa: 'خبر', cta_fa: '   ' } },
      [],
    );
    assert.equal(content, 'خبر');
  });

  it('caps the message at the Telegram limit', () => {
    const content = composeTelegramMessage(
      { draft: {}, renderedText: 'متن '.repeat(2_000) },
      [],
    );
    assert.ok(content.length <= TELEGRAM_MESSAGE_MAX_CHARS);
  });
});

describe('social copy — ready-to-queue posts', () => {
  it('emits one post per channel, Instagram first, with non-secret provenance', () => {
    const posts = buildSocialPosts(COPY);
    assert.deepEqual(
      posts.map((post) => post.channel),
      ['INSTAGRAM', 'TELEGRAM'],
    );
    const instagram = posts[0];
    const telegram = posts[1];
    assert.ok(instagram && telegram);
    assert.match(instagram.content, /#پاییز #شومیزابریشمی$/);
    assert.equal(instagram.payload.source, 'instagram_caption');
    assert.equal(instagram.payload.schemaId, 'caption_proposal.v1');
    assert.equal(instagram.payload.templateId, 'instagram/promo');
    assert.equal(instagram.payload.altText, 'شومیز ابریشمی کرم روی پس‌زمینهٔ روشن');
    assert.equal(instagram.payload.chars, instagram.content.length);
    assert.equal(instagram.payload.delivery, 'mock');
    assert.equal(telegram.payload.source, 'telegram_announcement');
    assert.deepEqual(telegram.payload.hashtags, ['#پاییز']);
  });

  it('skips a channel with no usable text and returns no post for it', () => {
    const instagramOnly = buildSocialPosts({
      ...COPY,
      telegram_announcement: { draft: {} },
    });
    assert.deepEqual(
      instagramOnly.map((post) => post.channel),
      ['INSTAGRAM'],
    );
    const telegramOnly = buildSocialPosts({
      ...COPY,
      instagram_caption: { draft: { caption_fa: '   ' } },
    });
    assert.deepEqual(
      telegramOnly.map((post) => post.channel),
      ['TELEGRAM'],
    );
    assert.deepEqual(
      buildSocialPosts({ instagram_caption: { draft: {} }, telegram_announcement: { draft: {} } }),
      [],
    );
  });

  it('is deterministic: the same copy produces the same posts', () => {
    assert.deepEqual(buildSocialPosts(COPY), buildSocialPosts(COPY));
  });

  it('normalises CRLF and control characters in every field', () => {
    const posts = buildSocialPosts({
      instagram_caption: {
        draft: { caption_fa: '  خط اول\r\nخط دوم\u0000 ', hashtags: ['#تست'] },
      },
      telegram_announcement: { draft: {} },
    });
    assert.equal(posts[0]?.content, 'خط اول\nخط دوم\n\n#تست');
  });
});
