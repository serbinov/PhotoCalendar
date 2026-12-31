import { describe, expect, it } from 'vitest';
import { DESK_TENT_SPECS } from '@/core/print/deskTentSpecs';
import { getProfile } from '@/core/print/printProfiles';
import type { PhotoRef } from '@/types';
import { CALENDAR_STYLES } from './presets';
import { buildStyledPages } from './styles';

const photos = Array.from(
  { length: 13 },
  (_, index) => ({ id: `p${index}`, width: 1600, height: 1200 }) as PhotoRef,
);

function pagesFor(profileId: string, styleId = 'warm') {
  return buildStyledPages({
    profile: getProfile(profileId),
    styleId,
    year: 2027,
    firstMonth: 0,
    weekStartsOn: 1,
    locale: 'ru',
    title: 'Семья',
    slotPhotos: { cover: photos[12], months: photos.slice(0, 12) },
  });
}

describe('desk stand page', () => {
  it('closes the desk calendar with all twelve months and their photos', () => {
    const pages = pagesFor('flip-desk-115x160');
    expect(pages.map((page) => page.role)).toEqual([
      'cover',
      ...Array.from({ length: 12 }, () => 'month'),
      'backing',
    ]);
    const stand = pages.at(-1)!;
    const shown = stand.objects.flatMap((node) => (node.kind === 'photo' ? [node.photoId] : []));
    expect(shown).toEqual(photos.slice(0, 12).map((photo) => photo.id));
    const months = stand.objects.flatMap((node) => (node.kind === 'calendar' ? [node.month] : []));
    expect(months).toEqual(Array.from({ length: 12 }, (_, month) => month));
    expect(stand.objects.some((node) => node.kind === 'text' && node.text === 'Семья')).toBe(true);
  });

  it('is added to desk tents only', () => {
    expect(pagesFor('flip-a4-portrait-wall').some((page) => page.role === 'backing')).toBe(false);
  });

  it('keeps every object clear of the spring and the trim edges', () => {
    for (const { id, frontMm } of DESK_TENT_SPECS) {
      const { safeMm, bindingSafeMm = 0 } = getProfile(id);
      for (const style of CALENDAR_STYLES) {
        for (const { transform } of pagesFor(id, style.id).at(-1)!.objects) {
          const where = `${id} ${style.id}`;
          expect(transform.x, where).toBeGreaterThanOrEqual(safeMm - 0.01);
          expect(transform.y, where).toBeGreaterThanOrEqual(bindingSafeMm - 0.01);
          expect(transform.x + transform.w, where).toBeLessThanOrEqual(frontMm.w - safeMm + 0.01);
          expect(transform.y + transform.h, where).toBeLessThanOrEqual(frontMm.h - safeMm + 0.01);
          expect(transform.h, where).toBeGreaterThan(0);
        }
      }
    }
  });
});
