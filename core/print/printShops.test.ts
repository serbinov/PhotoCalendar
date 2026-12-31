import { describe, expect, it } from 'vitest';
import { PRINT_PROFILES, getProfile } from './printProfiles';
import { PRINT_TARGETS, targetBleedMm } from './printShops';

describe('print shops', () => {
  it('keeps every calendar inside the strictest keep-out zones', () => {
    for (const profile of PRINT_PROFILES.filter((item) => item.family !== 'poster')) {
      expect(profile.safeMm, profile.id).toBeGreaterThanOrEqual(10);
      expect(profile.bindingSafeMm, profile.id).toBeGreaterThanOrEqual(15);
    }
    expect(getProfile('custom-flip-240x320').bindingSafeMm).toBeGreaterThanOrEqual(15);
  });

  it('gives each shop its own bleed', () => {
    const profile = getProfile('flip-a4-portrait-wall');
    const bleeds = Object.fromEntries(
      PRINT_TARGETS.map((target) => [target, targetBleedMm(target, profile)]),
    );
    expect(bleeds).toEqual({
      bleed: 3,
      none: 0,
      prodigi: 0,
      gelato: 4,
      infolio: 3,
      kopirka: 3,
      printful: 3,
      printify: 3.2,
    });
  });
});
