import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { landingPicture, LANDING_PHOTOS } from '@/lib/landingPhotos';
import { LOCALES } from '@/lib/locales';
import { DEFAULT_FORMAT, FORMAT_CATALOG, FORMAT_FAMILIES } from './formatCatalog';
import { paperName } from './formats';
import { getProfile } from './printProfiles';

describe('format catalog', () => {
  it('offers the three sizes shown in the photo of each type', () => {
    const sizes = (family: keyof typeof FORMAT_CATALOG) =>
      FORMAT_CATALOG[family].map((id) => {
        const { w, h } = getProfile(id).pageTrimMm;
        return [w, h];
      });
    expect(sizes('flip')).toEqual([
      [420, 594],
      [297, 420],
      [210, 297],
    ]);
    expect(sizes('desk')).toEqual([
      [210, 148],
      [210, 99],
      [115, 160],
    ]);
    expect(sizes('poster')).toEqual([
      [841, 1189],
      [594, 841],
      [420, 594],
    ]);
  });

  it('only lists existing profiles of the matching family', () => {
    for (const family of FORMAT_FAMILIES) {
      for (const id of FORMAT_CATALOG[family]) expect(getProfile(id).family).toBe(family);
      expect(FORMAT_CATALOG[family]).toContain(DEFAULT_FORMAT[family]);
    }
  });

  it('names upright ISO sheets only', () => {
    expect(paperName({ w: 420, h: 594 })).toBe('A2');
    expect(paperName({ w: 210, h: 148 })).toBeNull();
    expect(paperName({ w: 250, h: 350 })).toBeNull();
  });

  it('has every interior photo in both languages', () => {
    for (const photo of Object.values(LANDING_PHOTOS))
      for (const locale of LOCALES)
        for (const { src } of landingPicture(photo, locale).sources)
          expect(existsSync(`public${src}`), src).toBe(true);
  });
});
