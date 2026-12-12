/**
 * B7 local mock publishing (D-195) — the staged publication for one operator.
 *
 * Same rules as `copy-brief-session.ts`: memory only, server-side, keyed by the
 * verified admin name, short TTL, capped entries. The record holds only what is
 * needed to re-stage the SAME publication (slot, ratio, selected media), so the
 * browser cannot choose the approved text or the slot.
 *
 * Lost-response recovery does NOT depend on this record: the status action
 * reads the canonical ledger by product id. A process restart only means the
 * merchant stages again, which is idempotent for the same inputs.
 */

import type { SocialAspectRatio } from './social-publish';

export const SOCIAL_PUBLISH_TTL_MS = 30 * 60 * 1000;
export const SOCIAL_PUBLISH_MAX_ENTRIES = 32;

export interface StagedPublication {
  productId: string;
  bundleId: string;
  bundleKey: string;
  slot: string;
  aspectRatio: SocialAspectRatio;
  imageIds: string[];
  stagedAt: number;
}

const REGISTRY_KEY = Symbol.for('commerce.socialPublishRegistry.v1');

function registry(): Map<string, StagedPublication> {
  const holder = globalThis as unknown as Record<
    symbol,
    Map<string, StagedPublication> | undefined
  >;
  let store = holder[REGISTRY_KEY];
  if (store === undefined) {
    store = new Map<string, StagedPublication>();
    holder[REGISTRY_KEY] = store;
  }
  return store;
}

function prune(store: Map<string, StagedPublication>, now: number): void {
  for (const [key, entry] of store) {
    if (now - entry.stagedAt >= SOCIAL_PUBLISH_TTL_MS) {
      store.delete(key);
    }
  }
  while (store.size > SOCIAL_PUBLISH_MAX_ENTRIES) {
    const oldest = store.keys().next();
    if (oldest.done === true) {
      break;
    }
    store.delete(oldest.value);
  }
}

export function rememberStagedPublication(
  username: string,
  entry: Omit<StagedPublication, 'stagedAt'>,
): void {
  const store = registry();
  const now = Date.now();
  store.set(username, { ...entry, stagedAt: now });
  prune(store, now);
}

export function readStagedPublication(username: string): StagedPublication | null {
  const store = registry();
  const now = Date.now();
  const entry = store.get(username);
  if (entry === undefined) {
    return null;
  }
  if (now - entry.stagedAt >= SOCIAL_PUBLISH_TTL_MS) {
    store.delete(username);
    return null;
  }
  return { ...entry };
}
