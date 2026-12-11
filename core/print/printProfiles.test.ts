import { describe, expect, it } from 'vitest';
import {
  DEFAULT_PROFILE_ID,
  PRINT_PROFILES,
  findProfile,
  getProfile,
  largestTrimEdge,
  mediaSize,
  popularProfiles,
  profilesByFamily,
  round2,
} from './printProfiles';

describe('print profiles', () => {
  it('has unique ids and a valid default', () => {
    const ids = PRINT_PROFILES.map((profile) => profile.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(getProfile(DEFAULT_PROFILE_ID).id).toBe(DEFAULT_PROFILE_ID);
    expect(findProfile('missing-profile')).toBeUndefined();
    expect(() => getProfile('missing-profile')).toThrow();
  });

  it('keeps media size equal to trim + 2x bleed', () => {
    for (const profile of PRINT_PROFILES) {
      expect(mediaSize(profile)).toEqual({
        w: round2(profile.pageTrimMm.w + profile.bleedMm * 2),
        h: round2(profile.pageTrimMm.h + profile.bleedMm * 2),
      });
    }
  });

  it('keeps component and binding dimensions consistent', () => {
    for (const profile of PRINT_PROFILES) {
      expect(profile.pageTrimMm.w).toBeGreaterThan(0);
      expect(profile.pageTrimMm.h).toBeGreaterThan(0);
      expect(profile.bleedMm).toBeGreaterThanOrEqual(0);
      expect(profile.safeMm).toBeGreaterThan(0);
      for (const component of profile.components) {
        expect(component.trimMm.w).toBeGreaterThan(0);
        expect(component.trimMm.h).toBeGreaterThan(0);
      }
      if (profile.bindingEdgeMm !== undefined && profile.bindingSafeMm !== undefined) {
        expect(profile.bindingSafeMm).toBeGreaterThanOrEqual(profile.bindingEdgeMm);
      }
    }
  });

  it('finds the largest printed edge', () => {
    for (const profile of PRINT_PROFILES) {
      const expected = Math.max(
        ...profile.components.map((component) => Math.max(component.trimMm.w, component.trimMm.h)),
      );
      expect(largestTrimEdge(profile)).toBe(expected);
      expect(largestTrimEdge(profile)).toBeGreaterThan(0);
    }
  });

  it('filters and sorts profiles', () => {
    for (const family of ['flip', 'desk', 'poster'] as const) {
      expect(profilesByFamily(family).every((profile) => profile.family === family)).toBe(true);
    }
    const popular = popularProfiles(3);
    expect(popular).toHaveLength(3);
    expect(popular[0]!.popularity).toBeGreaterThanOrEqual(popular[1]!.popularity);
    expect(popular[1]!.popularity).toBeGreaterThanOrEqual(popular[2]!.popularity);
  });
});

describe('wall flip components', () => {
  it('keep the cover in the same orientation as the month pages', () => {
    const wall = PRINT_PROFILES.filter((profile) => profile.construction.startsWith('wall'));
    expect(wall.length).toBeGreaterThan(0);
    for (const profile of wall) {
      const cover = profile.components.find((component) => component.kind === 'cover');
      if (!cover) continue;
      expect(cover.trimMm, profile.id).toEqual(profile.pageTrimMm);
    }
  });
});
