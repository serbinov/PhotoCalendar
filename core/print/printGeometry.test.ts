import { describe, expect, it } from 'vitest';
import { DEFAULT_PROFILE_ID, PRINT_PROFILES, getProfile } from './printProfiles';
import { boxToMm, componentSize, contentRect, dominantAspect } from './printGeometry';

const KINDS = ['cover', 'month', 'final', 'ribbon', 'base', 'poster'] as const;

describe('print geometry', () => {
  it('keeps safe content inside every component', () => {
    for (const profile of PRINT_PROFILES) {
      for (const kind of KINDS) {
        const size = componentSize(profile, kind);
        const rect = contentRect(profile, kind);
        expect(rect.x).toBeGreaterThanOrEqual(0);
        expect(rect.y).toBeGreaterThanOrEqual(0);
        expect(rect.w).toBeGreaterThan(0);
        expect(rect.h).toBeGreaterThan(0);
        expect(rect.x + rect.w).toBeLessThanOrEqual(size.w + 1e-9);
        expect(rect.y + rect.h).toBeLessThanOrEqual(size.h + 1e-9);
      }
    }
  });

  it('maps normalized boxes into the safe content area', () => {
    const profile = getProfile(DEFAULT_PROFILE_ID);
    const size = componentSize(profile, 'month');
    const content = contentRect(profile, 'month');
    const box = boxToMm(profile, { x: 0.1, y: 0.2, w: 0.3, h: 0.4 }, 'month');
    expect(box.x).toBeCloseTo(content.x + content.w * 0.1, 6);
    expect(box.y).toBeCloseTo(content.y + content.h * 0.2, 6);
    expect(box.w).toBeCloseTo(content.w * 0.3, 6);
    expect(box.h).toBeCloseTo(content.h * 0.4, 6);
    expect(box.x + box.w).toBeLessThanOrEqual(size.w);
    expect(box.y + box.h).toBeLessThanOrEqual(size.h);
  });

  it('maps full-bleed boxes to the whole component', () => {
    const profile = getProfile(DEFAULT_PROFILE_ID);
    const size = componentSize(profile, 'cover');
    const box = boxToMm(profile, { x: 0, y: 0, w: 1, h: 1 }, 'cover', true);
    expect(box).toEqual({ x: 0, y: 0, w: size.w, h: size.h });
  });

  it('computes the dominant page aspect', () => {
    const profile = getProfile(DEFAULT_PROFILE_ID);
    expect(dominantAspect(profile)).toBeCloseTo(profile.pageTrimMm.w / profile.pageTrimMm.h, 6);
  });
});
