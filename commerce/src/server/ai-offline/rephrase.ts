/**
 * Offline AI tone-rephrase prototype (Batch-1 Task 4).
 *
 * Contract: the deterministic B7 renderer output is the source of truth for
 * every fact (product name, price, stock, SKU digits). Local Ollama may only
 * rephrase the tone; every number token and product name from the renderer
 * output must appear verbatim in the model reply, otherwise the module falls
 * back to the renderer text.
 *
 * Gate: `AI_LIVE_ENABLED` must be exactly "true" (trimmed, case-insensitive)
 * and a loopback Ollama server must be reachable at `AI_OFFLINE_URL` (default
 * http://127.0.0.1:11434, timeout 10s). With the flag off, no network call is
 * made and the renderer text is returned unchanged with mode "deterministic".
 *
 * Library-only in Batch-1: no database, repository, route, action or UI
 * imports this module. It performs no writes and never logs the text.
 */

export const OFFLINE_AI_URL_ENV = 'AI_OFFLINE_URL';
export const OFFLINE_AI_MODEL_ENV = 'AI_OFFLINE_MODEL';
export const OFFLINE_AI_DEFAULT_URL = 'http://127.0.0.1:11434';
export const OFFLINE_AI_DEFAULT_MODEL = 'llama3.2';
export const OFFLINE_AI_TIMEOUT_MS = 10_000;

export type OfflineAiMode = 'deterministic' | 'ai' | 'fallback';

/** Renderer output: the deterministic text plus the product names it states. */
export interface RendererOutput {
  text: string;
  productNames: readonly string[];
}

export interface OfflineAiResult {
  text: string;
  mode: OfflineAiMode;
}

export interface OfflineAiDeps {
  env?: Record<string, string | undefined>;
  /** Injected for tests; defaults to global fetch. */
  fetch?: typeof fetch;
}

const NUMBER_TOKEN_RE = /[0-9۰-۹٠-٩]+(?:[.,٬][0-9۰-۹٠-٩]+)*/g;

const SYSTEM_PROMPT =
  'You are a Persian fashion-copy editor. Rephrase the user text to improve its tone only. ' +
  'Keep every number token and every product name exactly verbatim; do not add, remove, or ' +
  'change any fact, price, stock, SKU, size, colour, or name. Return only the rephrased text.';

interface OllamaChatBody {
  message?: { content?: unknown };
}

/** Every numeric token in the renderer text, verbatim, de-duplicated. */
export function extractNumberTokens(text: string): string[] {
  return [...new Set(text.match(NUMBER_TOKEN_RE) ?? [])];
}

/** Every fact the model reply must preserve verbatim. */
export function requiredFactTokens(renderer: RendererOutput): string[] {
  const names = renderer.productNames
    .map((name) => name.trim())
    .filter((name) => name.length > 0);
  return [...new Set([...names, ...extractNumberTokens(renderer.text)])];
}

export function preservedFacts(renderer: RendererOutput, reply: string): boolean {
  return requiredFactTokens(renderer).every((token) => reply.includes(token));
}

function flagEnabled(env: Record<string, string | undefined>): boolean {
  return (env.AI_LIVE_ENABLED ?? '').trim().toLowerCase() === 'true';
}

function chatEndpoint(env: Record<string, string | undefined>): string {
  const base = (env[OFFLINE_AI_URL_ENV] ?? '').trim() || OFFLINE_AI_DEFAULT_URL;
  return `${base.replace(/\/+$/, '')}/api/chat`;
}

function chatModel(env: Record<string, string | undefined>): string {
  return (env[OFFLINE_AI_MODEL_ENV] ?? '').trim() || OFFLINE_AI_DEFAULT_MODEL;
}

/**
 * Rephrase the renderer text through local Ollama when the live gate is open.
 *
 * Modes:
 *  - `deterministic`: flag off, empty renderer text, or Ollama unreachable
 *    (fetch error/timeout, non-2xx, or no usable reply content) — renderer text
 *    returned unchanged and no model text used.
 *  - `ai`: Ollama answered and every required number/name fact is preserved.
 *  - `fallback`: Ollama answered but the reply failed fact validation — the
 *    renderer text is returned unchanged.
 */
export async function rephraseWithOfflineAi(
  renderer: RendererOutput,
  deps: OfflineAiDeps = {},
): Promise<OfflineAiResult> {
  const env = deps.env ?? process.env;
  const deterministic: OfflineAiResult = { text: renderer.text, mode: 'deterministic' };
  if (!flagEnabled(env) || renderer.text.trim() === '') {
    return deterministic;
  }

  let content: string | null = null;
  try {
    const response = await (deps.fetch ?? fetch)(chatEndpoint(env), {
      method: 'POST',
      headers: { 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify({
        model: chatModel(env),
        stream: false,
        messages: [
          { role: 'system', content: SYSTEM_PROMPT },
          { role: 'user', content: renderer.text },
        ],
      }),
      cache: 'no-store',
      signal: AbortSignal.timeout(OFFLINE_AI_TIMEOUT_MS),
    });
    if (!response.ok) {
      return deterministic;
    }
    const body = (await response.json()) as OllamaChatBody;
    if (typeof body?.message?.content === 'string') {
      content = body.message.content.trim();
    }
  } catch {
    return deterministic;
  }

  if (content === null || content === '' || !preservedFacts(renderer, content)) {
    return { text: renderer.text, mode: 'fallback' };
  }
  return { text: content, mode: 'ai' };
}
