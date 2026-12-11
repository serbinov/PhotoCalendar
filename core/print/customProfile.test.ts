import { describe, expect, it } from 'vitest';
import {
  CUSTOM_LIMITS,
  clampCustomSize,
  customProfileId,
  isCustomSizeValid,
  parseCustomProfileId,
} from './customProfile';
import { findProfile, getProfile, mediaSize } from './printProfiles';

describe('custom profile ids', () => {
  it('round-trips family and size', () => {
    const id = customProfileId('flip', { w: 240, h: 320 });
    expect(id).toBe('custom-flip-240x320');
    expect(parseCustomProfileId(id)).toEqual({ family: 'flip', size: { w: 240, h: 320 } });
  });

  it('rejects out-of-range, malformed and unknown ids', () => {
    expect(parseCustomProfileId('custom-flip-50x320')).toBeNull();
    expect(parseCustomProfileId('custom-desk-400x100')).toBeNull();
    expect(parseCustomProfileId('custom-book-200x200')).toBeNull();
    expect(parseCustomProfileId('flip-a4-portrait-wall')).toBeNull();
  });

  it('clamps and rounds sizes to the family limits', () => {
    expect(clampCustomSize('desk', { w: 1000, h: 10 })).toEqual({
      w: CUSTOM_LIMITS.desk.maxW,
      h: CUSTOM_LIMITS.desk.minH,
    });
    expect(clampCustomSize('flip', { w: 210.4, h: Number.NaN })).toEqual({
      w: 210,
      h: CUSTOM_LIMITS.flip.minH,
    });
    expect(isCustomSizeValid('poster', { w: 500.5, h: 700 })).toBe(false);
  });
});

describe('custom profiles', () => {
  it.each([
    ['flip', 240, 320],
    ['desk', 200, 140],
    ['poster', 500, 700],
  ] as const)('builds a printable %s profile', (family, w, h) => {
    const id = customProfileId(family, { w, h });
    const profile = getProfile(id);
    expect(findProfile(id)).toBeDefined();
    expect(profile.id).toBe(id);
    expect(profile.family).toBe(family);
    expect(profile.pageTrimMm).toEqual({ w, h });
    expect(profile.nameKey).toBe('print.profile.custom');
    expect(mediaSize(profile)).toEqual({
      w: w + profile.bleedMm * 2,
      h: h + profile.bleedMm * 2,
    });
    expect(profile.safeMm).toBeGreaterThan(0);
    for (const component of profile.components.filter((item) => item.kind !== 'backing')) {
      expect(component.trimMm).toEqual({ w, h });
    }
  });

  it('keeps poster and flip block shape of their base families', () => {
    expect(getProfile('custom-poster-500x700').block.months).toBe(12);
    expect(getProfile('custom-poster-500x700').components).toHaveLength(1);
    expect(getProfile('custom-flip-240x320').block.hasCover).toBe(true);
  });

  it('still throws for unknown profile ids', () => {
    expect(() => getProfile('custom-flip-5x5')).toThrow();
    expect(findProfile('nope')).toBeUndefined();
  });
});
