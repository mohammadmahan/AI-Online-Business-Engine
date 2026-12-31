import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

import {
  OFFLINE_AI_DEFAULT_MODEL,
  OFFLINE_AI_DEFAULT_URL,
  OFFLINE_AI_MODEL_ENV,
  OFFLINE_AI_URL_ENV,
  extractNumberTokens,
  preservedFacts,
  rephraseWithOfflineAi,
  type RendererOutput,
} from '@/server/ai-offline/rephrase';

const RENDERER: RendererOutput = {
  text: 'شال پشمی — قیمت 1,600,000 تومان — موجودی 5 عدد — کد SKU-123',
  productNames: ['شال پشمی'],
};

const VALID_REPLY = 'شال پشمی؛ قیمت 1,600,000 تومان و موجودی 5 عدد (کد SKU-123) — لحنی تازه و صمیمی.';

function fakeFetch(body: unknown, status = 200) {
  const calls: Array<{ url: string; init: RequestInit }> = [];
  const fetchImpl = (async (url: string | URL | Request, init?: RequestInit) => {
    calls.push({ url: String(url), init: init ?? {} });
    return new Response(JSON.stringify(body), {
      status,
      headers: { 'content-type': 'application/json' },
    });
  }) as typeof fetch;
  return { calls, fetchImpl };
}

function chatBody(content: string) {
  return { model: OFFLINE_AI_DEFAULT_MODEL, message: { role: 'assistant', content } };
}

describe('offline AI rephrase — gate and fact extraction', () => {
  it('returns the renderer text unchanged when AI_LIVE_ENABLED is off (no fetch)', async () => {
    const { calls, fetchImpl } = fakeFetch(chatBody(VALID_REPLY));
    const result = await rephraseWithOfflineAi(RENDERER, {
      env: { AI_LIVE_ENABLED: 'false' },
      fetch: fetchImpl,
    });
    assert.deepEqual(result, { text: RENDERER.text, mode: 'deterministic' });
    assert.equal(calls.length, 0);
  });

  it('extracts a number token and every product name as required facts', () => {
    assert.deepEqual(extractNumberTokens(RENDERER.text), ['1,600,000', '5', '123']);
    assert.equal(preservedFacts(RENDERER, VALID_REPLY), true);
  });
});

describe('offline AI rephrase — availability and validation', () => {
  it('returns the renderer text unchanged when Ollama is unreachable', async () => {
    const fetchImpl = (async () => {
      throw new TypeError('fetch failed');
    }) as typeof fetch;
    const result = await rephraseWithOfflineAi(RENDERER, {
      env: { AI_LIVE_ENABLED: 'true' },
      fetch: fetchImpl,
    });
    assert.deepEqual(result, { text: RENDERER.text, mode: 'deterministic' });
  });

  it('returns deterministic when Ollama answers non-2xx', async () => {
    const { calls, fetchImpl } = fakeFetch({ error: 'not found' }, 404);
    const result = await rephraseWithOfflineAi(RENDERER, {
      env: { AI_LIVE_ENABLED: 'true' },
      fetch: fetchImpl,
    });
    assert.deepEqual(result, { text: RENDERER.text, mode: 'deterministic' });
    assert.equal(calls.length, 1);
  });

  it('falls back when the AI reply alters a price', async () => {
    const altered = 'شال پشمی؛ قیمت 1,700,000 تومان و موجودی 5 عدد — لحنی تازه.';
    const { fetchImpl } = fakeFetch(chatBody(altered));
    const result = await rephraseWithOfflineAi(RENDERER, {
      env: { AI_LIVE_ENABLED: 'true' },
      fetch: fetchImpl,
    });
    assert.deepEqual(result, { text: RENDERER.text, mode: 'fallback' });
  });

  it('falls back when the AI reply drops the product name', async () => {
    const dropped = 'این محصول؛ قیمت 1,600,000 تومان و موجودی 5 عدد (کد SKU-123).';
    const { fetchImpl } = fakeFetch(chatBody(dropped));
    const result = await rephraseWithOfflineAi(RENDERER, {
      env: { AI_LIVE_ENABLED: 'true' },
      fetch: fetchImpl,
    });
    assert.deepEqual(result, { text: RENDERER.text, mode: 'fallback' });
  });

  it('returns ai mode and the rephrased text when every fact survives verbatim', async () => {
    const { calls, fetchImpl } = fakeFetch(chatBody(`  ${VALID_REPLY}  `));
    const result = await rephraseWithOfflineAi(RENDERER, {
      env: { AI_LIVE_ENABLED: 'true' },
      fetch: fetchImpl,
    });
    assert.deepEqual(result, { text: VALID_REPLY, mode: 'ai' });
    assert.equal(calls.length, 1);
    const call = calls[0];
    assert.ok(call);
    assert.equal(call.url, `${OFFLINE_AI_DEFAULT_URL}/api/chat`);
    assert.equal(call.init.method, 'POST');
    const sent = JSON.parse(String(call.init.body)) as {
      model: string;
      stream: boolean;
      messages: Array<{ role: string; content: string }>;
    };
    assert.equal(sent.model, OFFLINE_AI_DEFAULT_MODEL);
    assert.equal(sent.stream, false);
    assert.deepEqual(sent.messages.map((message) => message.role), ['system', 'user']);
    assert.equal(sent.messages[1]?.content, RENDERER.text);
  });

  it('honours AI_OFFLINE_URL and AI_OFFLINE_MODEL overrides', async () => {
    const { calls, fetchImpl } = fakeFetch(chatBody(VALID_REPLY));
    await rephraseWithOfflineAi(RENDERER, {
      env: {
        AI_LIVE_ENABLED: 'true',
        [OFFLINE_AI_URL_ENV]: 'http://127.0.0.1:11435/',
        [OFFLINE_AI_MODEL_ENV]: 'qwen2.5',
      },
      fetch: fetchImpl,
    });
    assert.equal(calls.length, 1);
    const call = calls[0];
    assert.ok(call);
    assert.equal(call.url, 'http://127.0.0.1:11435/api/chat');
    assert.equal((JSON.parse(String(call.init.body)) as { model: string }).model, 'qwen2.5');
  });
});
