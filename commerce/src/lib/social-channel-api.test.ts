import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  BOT_API_SPECS,
  CHANNEL_CAPTION_MAX_CHARS,
  buildChannelRequest,
  composeChannelCaption,
  isBotApiChannel,
  isSafeActionUrl,
  mapBotApiResponse,
  normaliseActionLinks,
} from '@/lib/social-channel-api';

/**
 * D-198 A6 — the Bale and Eitaa request builders.
 *
 * The two providers do not share one shape, so each rule is pinned here:
 *  - Bale is Telegram-compatible: token in the path, `photo` + `caption`, and
 *    `reply_markup.inline_keyboard` for an action button;
 *  - Eitaa goes through Eitaayar: token in the BODY, file field `file`, and no
 *    inline keyboard — the button becomes a trailing link line instead;
 *  - every caption honours the channel cap and every button must be https.
 */

const LINK = { text: 'مشاهده و خرید', url: 'https://shop.example/products/manto' };
const LONG = 'متن کپشن '.repeat(400);

describe('D-198 A6 — channel specs', () => {
  it('knows exactly three bot API channels', () => {
    assert.equal(isBotApiChannel('BALE'), true);
    assert.equal(isBotApiChannel('EITAA'), true);
    assert.equal(isBotApiChannel('telegram'), false);
    assert.equal(isBotApiChannel('INSTAGRAM'), false);
  });

  it('puts the Bale token in the path and the Eitaa token in the body', () => {
    assert.equal(BOT_API_SPECS.BALE.tokenPlacement, 'path');
    assert.equal(BOT_API_SPECS.BALE.inlineKeyboard, true);
    assert.equal(BOT_API_SPECS.BALE.host, 'https://tapi.bale.ai');
    assert.equal(BOT_API_SPECS.EITAA.tokenPlacement, 'body');
    assert.equal(BOT_API_SPECS.EITAA.inlineKeyboard, false);
    assert.equal(BOT_API_SPECS.EITAA.photoField, 'file');
    assert.ok(CHANNEL_CAPTION_MAX_CHARS.EITAA <= CHANNEL_CAPTION_MAX_CHARS.BALE);
  });
});

describe('D-198 A6 — the Bale payload', () => {
  it('builds a sendPhoto with the caption, the photo URL and the inline button', () => {
    const request = buildChannelRequest({
      channel: 'BALE',
      text: 'مانتو کتان تازه رسید.',
      photo: { kind: 'url', value: 'https://cdn.example/manto.jpg' },
      links: [LINK],
      chatId: '12345',
    });

    assert.equal(request.method, 'sendPhoto');
    assert.equal(request.endpoint, 'https://tapi.bale.ai/bot{token}/sendPhoto');
    assert.equal(request.tokenPlacement, 'path');
    assert.equal(request.multipart, false);
    assert.equal(request.fields.chat_id, '12345');
    assert.equal(request.fields.photo, 'https://cdn.example/manto.jpg');
    assert.equal(request.fields.caption, 'مانتو کتان تازه رسید.');
    assert.equal(request.fields.token, undefined, 'the token is never in the body');
    assert.deepEqual(request.inlineKeyboard, [[LINK]]);
    assert.deepEqual(JSON.parse(request.fields.reply_markup ?? '{}'), {
      inline_keyboard: [[LINK]],
    });
  });

  it('uses sendMessage when there is no photo, and marks an upload as multipart', () => {
    const plain = buildChannelRequest({ channel: 'BALE', text: 'سلام' });
    assert.equal(plain.method, 'sendMessage');
    assert.equal(plain.endpoint, 'https://tapi.bale.ai/bot{token}/sendMessage');
    assert.equal(plain.fields.text, 'سلام');

    const upload = buildChannelRequest({
      channel: 'BALE',
      text: 'سلام',
      photo: { kind: 'upload', value: '/tmp/manto.jpg' },
    });
    assert.equal(upload.method, 'sendPhoto');
    assert.equal(upload.multipart, true);
    assert.equal(upload.fields.photo, '/tmp/manto.jpg');
  });

  it('holds the caption cap at a word boundary', () => {
    const request = buildChannelRequest({ channel: 'BALE', text: LONG });
    const text = request.fields.text ?? '';
    assert.ok(text.length <= BOT_API_SPECS.BALE.messageMaxChars);
    assert.equal(text.endsWith(' '), false, 'no dangling space after the cut');
    assert.equal(request.chars, text.length);
  });
});

describe('D-198 A6 — the Eitaa payload', () => {
  it('builds an Eitaayar body with a body token and no inline keyboard', () => {
    const request = buildChannelRequest({
      channel: 'EITAA',
      text: 'شال ترمه تازه رسید.',
      photo: { kind: 'url', value: 'https://cdn.example/shal.jpg' },
      links: [LINK],
      chatId: 'eitaa-channel',
    });

    assert.equal(request.method, 'sendPhoto');
    assert.equal(request.endpoint, 'https://eitaayar.ir/api/app/sendFile');
    assert.equal(request.tokenPlacement, 'body');
    assert.equal(request.fields.token, '{token}');
    assert.equal(request.fields.chat_id, 'eitaa-channel');
    assert.equal(request.fields.file, 'https://cdn.example/shal.jpg');
    assert.equal(request.fields.reply_markup, undefined);
    assert.equal(request.inlineKeyboard, null);
    // The button is not dropped: it becomes a readable trailing line.
    assert.match(request.fields.caption ?? '', /مشاهده و خرید: https:\/\/shop\.example/);
  });

  it('sends a plain message through sendMessage and caps at the Eitaa limit', () => {
    const request = buildChannelRequest({ channel: 'EITAA', text: LONG });
    assert.equal(request.endpoint, 'https://eitaayar.ir/api/app/sendMessage');
    assert.ok((request.fields.text ?? '').length <= BOT_API_SPECS.EITAA.messageMaxChars);
  });
});

describe('D-198 A6 — links and responses', () => {
  it('keeps https links only and drops a script or relative target', () => {
    assert.equal(isSafeActionUrl('https://shop.example/x'), true);
    assert.equal(isSafeActionUrl('http://shop.example/x'), false);
    assert.equal(isSafeActionUrl('javascript:alert(1)'), false);
    assert.equal(isSafeActionUrl('/products/x'), false);

    const links = normaliseActionLinks([
      { text: 'خرید', url: 'https://shop.example/x' },
      { text: 'بد', url: 'javascript:alert(1)' },
      { text: '   ', url: 'https://shop.example/y' },
    ]);
    assert.deepEqual(links, [{ text: 'خرید', url: 'https://shop.example/x' }]);
  });

  it('caps the button label at 64 characters', () => {
    const [link] = normaliseActionLinks([
      { text: 'ا'.repeat(90), url: 'https://shop.example/x' },
    ]);
    assert.equal(link?.text.length, 64);
  });

  it('maps a delivered answer to its message id and a refusal to a reason', () => {
    assert.deepEqual(mapBotApiResponse(200, { ok: true, result: { message_id: 42 } }), {
      ok: true,
      messageId: '42',
    });
    assert.equal(mapBotApiResponse(200, { ok: true, result: {} }).ok, false);
    assert.deepEqual(mapBotApiResponse(401, { ok: false, description: 'Unauthorized' }), {
      ok: false,
      reason: 'Unauthorized',
    });
    assert.deepEqual(mapBotApiResponse(502, null), { ok: false, reason: 'HTTP 502' });
  });

  it('composes the caption with hashtags and the Eitaa link line', () => {
    const bale = composeChannelCaption('BALE', 'مانتو کتان', ['#مد', 'مد'], [LINK]);
    assert.equal(bale, 'مانتو کتان\n\n#مد');
    const eitaa = composeChannelCaption('EITAA', 'مانتو کتان', [], [LINK]);
    assert.match(eitaa, /مشاهده و خرید: https:\/\/shop\.example/);
  });
});
