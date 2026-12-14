'use client';

import { useSyncExternalStore } from 'react';

/**
 * D-177 Step 5 — the saved-pieces list.
 *
 * The same external-store shape as the cart (`@/lib/cart-store`): storage is not
 * React state, so it is read through `useSyncExternalStore` with a frozen server
 * snapshot. That keeps the server markup and the first client render identical —
 * the heart starts unselected and only fills once the stored list is adopted.
 *
 * Only product ids are stored. Nothing here reaches the server, and a blocked or
 * full storage degrades to an in-memory list instead of an error.
 */
const KEY = 'sf-wishlist';
const EMPTY: readonly string[] = Object.freeze([]);

let cached: readonly string[] = EMPTY;
let adopted = false;
const listeners = new Set<() => void>();

function read(): readonly string[] {
  try {
    const parsed: unknown = JSON.parse(window.localStorage.getItem(KEY) ?? '[]');
    if (!Array.isArray(parsed)) {
      return EMPTY;
    }
    return parsed.filter((entry): entry is string => typeof entry === 'string');
  } catch {
    return EMPTY;
  }
}

function adopt(): void {
  adopted = true;
  cached = read();
}

function subscribe(listener: () => void): () => void {
  if (!adopted) {
    adopt();
  }
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function getSnapshot(): readonly string[] {
  if (!adopted) {
    adopt();
  }
  return cached;
}

function getServerSnapshot(): readonly string[] {
  return EMPTY;
}

/** Saved product ids. Stable between changes, or React re-renders forever. */
export function useWishlist(): readonly string[] {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}

/** Adds or removes one product and reports the new state. */
export function toggleWishlist(productId: string): boolean {
  if (!adopted) {
    adopt();
  }
  const saved = !cached.includes(productId);
  cached = saved ? [...cached, productId] : cached.filter((entry) => entry !== productId);
  try {
    window.localStorage.setItem(KEY, JSON.stringify(cached));
  } catch {
    // Storage unavailable: the list still works for this page view.
  }
  for (const listener of listeners) {
    listener();
  }
  return saved;
}
