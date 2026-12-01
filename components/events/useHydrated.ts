'use client';

import { useSyncExternalStore } from 'react';

export const noopSubscribe = () => () => {};

/** Stable no-op store for the server snapshot; returning a new value would break `useSyncExternalStore`. */
export const getFalse = () => false;

/**
 * Persisted zustand stores can only be read after the client rehydrates. This keeps the
 * first client render identical to the server render (avoids hydration mismatches).
 */
export function useHydrated(): boolean {
  return useSyncExternalStore(noopSubscribe, () => true, getFalse);
}
