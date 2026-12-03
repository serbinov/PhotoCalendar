import { beforeEach, describe, expect, it } from 'vitest';
import {
  getEntitlement,
  grantEntitlement,
  hasEntitlement,
  listEntitlements,
  revokeEntitlement,
} from './entitlement';
import { EXPORT_SKU, createCheckout } from './index';

describe('entitlement store', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('grants, reads and revokes an entitlement', () => {
    const now = Math.floor(Date.now() / 1000);
    grantEntitlement({ orderId: 'o1', sku: EXPORT_SKU, issuedAt: now }, EXPORT_SKU);
    expect(hasEntitlement(EXPORT_SKU)).toBe(true);
    expect(getEntitlement(EXPORT_SKU)?.orderId).toBe('o1');
    revokeEntitlement(EXPORT_SKU);
    expect(hasEntitlement(EXPORT_SKU)).toBe(false);
  });

  it('ignores expired entitlements', () => {
    const past = Math.floor(Date.now() / 1000) - 10;
    grantEntitlement(
      { orderId: 'o2', sku: EXPORT_SKU, issuedAt: past - 100, expiresAt: past },
      EXPORT_SKU,
    );
    expect(hasEntitlement(EXPORT_SKU)).toBe(false);
  });

  it('replaces the existing entitlement for the same sku', () => {
    const now = Math.floor(Date.now() / 1000);
    grantEntitlement({ orderId: 'a', sku: EXPORT_SKU, issuedAt: now }, EXPORT_SKU);
    grantEntitlement({ orderId: 'b', sku: EXPORT_SKU, issuedAt: now }, EXPORT_SKU);
    expect(listEntitlements()).toHaveLength(1);
    expect(getEntitlement(EXPORT_SKU)?.orderId).toBe('b');
  });
});

describe('payment provider (flag off)', () => {
  it('reports disabled while NEXT_PUBLIC_PAYMENTS_ENABLED is not true', async () => {
    const result = await createCheckout('project-1');
    expect(result.status).toBe('unavailable');
    expect(result.message).toBe('payments-disabled');
  });
});
