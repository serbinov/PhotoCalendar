import type { Entitlement } from '@/types';

const STORAGE_KEY = 'pcs.entitlement';

export interface StoredEntitlement extends Entitlement {
  /** Optional sku recorded for the local test build. */
  sku: string;
}

function readAll(): StoredEntitlement[] {
  if (typeof localStorage === 'undefined') return [];
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as StoredEntitlement[]) : [];
  } catch {
    return [];
  }
}

function writeAll(items: StoredEntitlement[]): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
  } catch {
    /* quota */
  }
}

export function listEntitlements(): StoredEntitlement[] {
  return readAll();
}

export function getEntitlement(sku: string): StoredEntitlement | null {
  const now = Math.floor(Date.now() / 1000);
  return (
    readAll().find((item) => item.sku === sku && (!item.expiresAt || item.expiresAt > now)) ?? null
  );
}

export function hasEntitlement(sku: string): boolean {
  return Boolean(getEntitlement(sku));
}

export function grantEntitlement(entitlement: Entitlement, sku: string): void {
  const items = readAll().filter((item) => item.sku !== sku);
  items.push({ ...entitlement, sku });
  writeAll(items);
}

export function revokeEntitlement(sku: string): void {
  writeAll(readAll().filter((item) => item.sku !== sku));
}
