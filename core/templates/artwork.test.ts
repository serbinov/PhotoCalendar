import { describe, expect, it } from 'vitest';
import { getProfile } from '@/core/print/printProfiles';
import type { PhotoRef } from '@/types';
import { buildStyledPages, styleCalendarLayout } from './styles';

const ref = (id: string, width: number, height: number) => ({ id, width, height }) as PhotoRef;
const photos = Array.from({ length: 12 }, (_, month) =>
  month === 3 ? ref(`p${month}`, 900, 1200) : ref(`p${month}`, 1380, 1000),
);

function pagesFor(profileId: string, extra: Partial<Parameters<typeof buildStyledPages>[0]> = {}) {
  return buildStyledPages({
    profile: getProfile(profileId),
    styleId: 'artwork',
    year: 2027,
    firstMonth: 0,
    weekStartsOn: 1,
    locale: 'ru',
    title: 'Томск глазами детей',
    slotPhotos: { cover: ref('cover', 1000, 1400), months: photos },
    calendarLayout: styleCalendarLayout('artwork'),
    ...extra,
  });
}

describe('artwork style', () => {
  it('ends a wall calendar with the whole year', () => {
    const pages = pagesFor('flip-a3-portrait-wall');
    expect(pages).toHaveLength(14);
    const last = pages.at(-1)!;
    expect(last.role).toBe('final');
    expect(last.objects.filter((node) => node.kind === 'calendar')).toHaveLength(12);
    expect(last.objects.flatMap((node) => (node.kind === 'photo' ? [node.photoId] : []))).toEqual(
      photos.map((photo) => photo.id),
    );
  });

  it('keeps an upright drawing whole between white margins', () => {
    const pages = pagesFor('flip-a3-portrait-wall');
    const frame = (month: number) =>
      pages[month + 1]!.objects.find((node) => node.kind === 'photo')!.transform;
    expect(frame(0).w).toBe(297);
    expect(frame(3).w / frame(3).h).toBeCloseTo(0.75, 5);
    expect(frame(3).x + frame(3).w / 2).toBeCloseTo(148.5, 5);
  });

  it('centres a wide drawing beside the calendar on landscape sheets', () => {
    const { bindingSafeMm = 0, safeMm } = getProfile('flip-a4-landscape-wall');
    const page = pagesFor('flip-a4-landscape-wall')[1]!;
    const { y, h } = page.objects.find((node) => node.kind === 'photo')!.transform;
    expect(y + h / 2).toBeCloseTo((bindingSafeMm + 210 - safeMm) / 2, 5);
  });

  it('signs the drawing with the first caption and leaves the rest in the notes', () => {
    const captions = [
      { month: 0, text: 'Художник: Максим' },
      { month: 0, text: 'Каникулы' },
    ];
    const pages = pagesFor('flip-a3-portrait-wall', { captions });
    const texts = (index: number, name: string) =>
      pages[index]!.objects.flatMap((node) =>
        node.kind === 'text' && node.name === name ? [node.text] : [],
      );
    expect(texts(1, 'month-caption')).toEqual(['Художник: Максим']);
    expect(texts(1, 'month-note')).toEqual(['Каникулы']);
    expect(texts(2, 'month-caption')).toEqual(['Художник: Имя Фамилия']);
    const signed = pages.at(-1)!.objects.filter((node) => node.cell?.slot === 'caption');
    expect(signed).toHaveLength(1);
  });

  it('keeps an emptied caption empty', () => {
    const page = pagesFor('flip-a3-portrait-wall', { captions: [{ month: 0, text: '' }] })[1]!;
    const node = page.objects.find((item) => item.name === 'month-caption');
    expect(node?.kind === 'text' && node.text).toBe('');
  });

  it('leaves no stroke for a caption that was not entered', () => {
    const cover = pagesFor('flip-a3-portrait-wall', { title: undefined })[0]!;
    expect(cover.objects.filter((node) => node.kind === 'decor')).toHaveLength(1);
    expect(cover.objects.filter((node) => node.kind === 'text')).toHaveLength(1);
  });

  it('keeps every object on the sheet in all sizes', () => {
    const captions = photos.map((_, month) => ({ month, text: 'Художник: Кузниченко Максим' }));
    for (const id of [
      'flip-a3-portrait-wall',
      'flip-a4-landscape-wall',
      'flip-desk-115x160',
      'flip-desk-a5-210x148',
      'flip-desk-euro-210x99',
      'poster-a3-year',
    ]) {
      const profile = getProfile(id);
      for (const page of pagesFor(id, { captions })) {
        const size =
          profile.components.find((component) => component.kind === page.components.kind)?.trimMm ??
          profile.pageTrimMm;
        for (const { transform, name } of page.objects) {
          const where = `${id} ${page.role} ${name}`;
          expect(transform.x, where).toBeGreaterThanOrEqual(0);
          expect(transform.y, where).toBeGreaterThanOrEqual(0);
          expect(transform.x + transform.w, where).toBeLessThanOrEqual(size.w + 0.001);
          expect(transform.y + transform.h, where).toBeLessThanOrEqual(size.h + 0.001);
          expect(Math.min(transform.w, transform.h), where).toBeGreaterThan(0);
        }
      }
    }
  });
});
