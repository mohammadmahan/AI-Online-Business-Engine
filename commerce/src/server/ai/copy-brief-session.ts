/**
 * B7 Step 2 — the CURRENT product brief, held server-side per admin session.
 *
 * The copy-preview action must never read the brief from the browser: a Server
 * Action id is a global URL, so any client could POST its own product facts. The
 * brief is therefore remembered HERE, during the server render of the product's
 * own edit page, and read back later from the verified session's operator name.
 *
 * Scope and limits (deliberate):
 *  - one brief per operator (the pilot has exactly one merchant);
 *  - memory only — no database row, no file, no cookie carrying product data;
 *  - short TTL, so a stale page cannot preview an old product indefinitely;
 *  - capped entry count, so a long-running process cannot grow without bound;
 *  - registered on `globalThis` because Next.js compiles the RSC render and the
 *    Server Action into separate module graphs: a module-level `Map` would not
 *    necessarily be the same instance in both. The symbol is process-wide.
 */

import type { CopyPreviewBrief, CopyPreviewTone } from './copy-preview';

export const COPY_BRIEF_TTL_MS = 30 * 60 * 1000;
export const COPY_BRIEF_MAX_ENTRIES = 32;

interface CopyBriefEntry {
  brief: CopyPreviewBrief;
  storedAt: number;
}

const REGISTRY_KEY = Symbol.for('commerce.copyBriefRegistry.v1');

function registry(): Map<string, CopyBriefEntry> {
  const holder = globalThis as unknown as Record<symbol, Map<string, CopyBriefEntry> | undefined>;
  let store = holder[REGISTRY_KEY];
  if (store === undefined) {
    store = new Map<string, CopyBriefEntry>();
    holder[REGISTRY_KEY] = store;
  }
  return store;
}

function prune(store: Map<string, CopyBriefEntry>, now: number): void {
  for (const [key, entry] of store) {
    if (now - entry.storedAt >= COPY_BRIEF_TTL_MS) {
      store.delete(key);
    }
  }
  while (store.size > COPY_BRIEF_MAX_ENTRIES) {
    const oldest = store.keys().next();
    if (oldest.done === true) {
      break;
    }
    store.delete(oldest.value);
  }
}

/** Called by the product page's server render; the operator comes from the session. */
export function rememberCurrentCopyBrief(username: string, brief: CopyPreviewBrief): void {
  const store = registry();
  const now = Date.now();
  store.set(username, { brief, storedAt: now });
  prune(store, now);
}

/**
 * Changes ONLY the tone of the session's stored brief.
 *
 * The panel's tone selector must not be able to supply product facts: title,
 * fabric, season and product id stay as the server render stored them. Returns
 * `false` when the session has no live brief (the caller then reports NO_BRIEF).
 */
export function updateCurrentCopyBriefTone(username: string, tone: CopyPreviewTone): boolean {
  const store = registry();
  const now = Date.now();
  const entry = store.get(username);
  if (entry === undefined || now - entry.storedAt >= COPY_BRIEF_TTL_MS) {
    store.delete(username);
    return false;
  }
  store.set(username, { brief: { ...entry.brief, tone }, storedAt: entry.storedAt });
  return true;
}

/** The brief the SESSION last opened, or `null` (never a guessed default). */
export function readCurrentCopyBrief(username: string): CopyPreviewBrief | null {
  const store = registry();
  const now = Date.now();
  const entry = store.get(username);
  if (entry === undefined) {
    return null;
  }
  if (now - entry.storedAt >= COPY_BRIEF_TTL_MS) {
    store.delete(username);
    return null;
  }
  return { ...entry.brief };
}
