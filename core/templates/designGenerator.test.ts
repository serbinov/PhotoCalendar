import { describe, expect, it } from 'vitest';
import { CALENDAR_STYLES, findStyle } from '@/core/templates/presets';
import { getProfile } from '@/core/print/printProfiles';
import { generateDesign } from './designGenerator';

const profile = getProfile('flip-a4-portrait-wall');

describe('generateDesign', () => {
  it('is deterministic for the same request', () => {
    const request = {
      profile,
      seed: 42,
      landscapePhotoShare: 0.7,
      photoCount: 10,
    };
    expect(generateDesign(request)).toEqual(generateDesign(request));
  });

  it('returns an existing style and valid layout ranges', () => {
    for (let seed = 1; seed <= 40; seed += 1) {
      const design = generateDesign({
        profile,
        seed,
        landscapePhotoShare: seed % 3 === 0 ? 0.1 : 0.8,
        photoCount: 8,
      });
      expect(CALENDAR_STYLES.some((style) => style.id === design.styleId)).toBe(true);
      expect(findStyle(design.styleId).id).toBe(design.styleId);
      expect(design.calendarLayout.scaleX).toBeGreaterThanOrEqual(0.4);
      expect(design.calendarLayout.scaleY).toBeLessThanOrEqual(3);
      expect(design.calendarLayout.offsetX).toBeGreaterThanOrEqual(-1);
      expect(design.calendarLayout.offsetY).toBeLessThanOrEqual(1);
      expect(design.calendarLayout.fontFamily).toBeTruthy();
      expect(design.calendarLayout.offsetLimited).toBe(false);
    }
  });

  it('varies styles and recipes across seeds', () => {
    const recipes = new Set<string>();
    const styles = new Set<string>();
    for (let seed = 1; seed <= 30; seed += 1) {
      const design = generateDesign({
        profile,
        seed,
        landscapePhotoShare: 0.5,
        photoCount: 6,
      });
      recipes.add(design.recipeId);
      styles.add(design.styleId);
    }
    expect(recipes.size).toBeGreaterThanOrEqual(3);
    expect(styles.size).toBeGreaterThanOrEqual(3);
  });

  it('supports a project without photos', () => {
    const design = generateDesign({ profile, seed: 7, photoCount: 0 });
    expect(design.calendarLayout.scaleX).toBeGreaterThanOrEqual(0.4);
    expect(design.seed).toBe(7);
  });
});
