import { describe, expect, it } from 'vitest';
import type { PhotoRef } from '@/types';
import type { PrintProfile } from '@/types/print';
import { CALENDAR_STYLES, buildStyledPages, photoSlotCount } from './styles';
import { PRINT_PROFILES } from '@/core/print/printProfiles';

const flip = PRINT_PROFILES.find(
  (profile) => profile.id === 'flip-a4-portrait-wall',
) as PrintProfile;
const poster = PRINT_PROFILES.find((profile) => profile.id === 'poster-a3-year') as PrintProfile;
const desk = PRINT_PROFILES.find((profile) => profile.id === 'pyramid-base-ribbon') as PrintProfile;

function photo(id: string): PhotoRef {
  return {
    id,
    fileName: `${id}.jpg`,
    mimeType: 'image/jpeg',
    width: 1200,
    height: 900,
    size: 1000,
    createdAt: '2026-01-01T00:00:00.000Z',
  };
}

function build(profile: PrintProfile, styleId: string, photos: PhotoRef[] = []) {
  return buildStyledPages({
    profile,
    styleId,
    year: 2027,
    firstMonth: 0,
    weekStartsOn: 1,
    locale: 'ru',
    photos,
    title: 'Тест',
  });
}

function photoNodes(pages: ReturnType<typeof build>) {
  return pages.flatMap((page) => page.objects.filter((object) => object.kind === 'photo'));
}

describe('styled calendar templates', () => {
  it('builds cover, 12 months and a final page for flip calendars', () => {
    for (const style of CALENDAR_STYLES) {
      const pages = build(flip, style.id);
      expect(pages.map((page) => page.role)).toEqual([
        'cover',
        ...Array.from({ length: 12 }, () => 'month'),
        'final',
      ]);
      expect(new Set(pages.map((page) => page.id)).size).toBe(pages.length);
      expect(pages.filter((page) => page.role === 'month').map((page) => page.month)).toEqual([
        0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11,
      ]);
    }
  });

  it('builds a single poster page with twelve photo cells', () => {
    for (const style of CALENDAR_STYLES) {
      const pages = build(poster, style.id, [photo('a'), photo('b')]);
      expect(pages).toHaveLength(1);
      expect(pages[0]!.role).toBe('poster');
      expect(photoNodes(pages)).toHaveLength(12);
      expect(photoSlotCount(poster)).toBe(12);
    }
  });

  it('supports base + ribbon desk calendars without photo slots', () => {
    const pages = build(desk, 'warm', [photo('a')]);
    expect(pages[0]!.role).toBe('base');
    expect(pages.filter((page) => page.role === 'ribbon')).toHaveLength(12);
    expect(photoNodes(pages)).toHaveLength(0);
    expect(photoSlotCount(desk)).toBe(12);
  });

  it('keeps the design and replaces only photo ids when user photos change', () => {
    const withDemo = build(flip, 'warm', [photo('demo-1'), photo('demo-2'), photo('demo-3')]);
    const withOwn = build(flip, 'warm', [photo('own-1')]);

    const demoNodes = photoNodes(withDemo);
    const ownNodes = photoNodes(withOwn);
    expect(demoNodes).toHaveLength(photoSlotCount(flip));
    expect(ownNodes).toHaveLength(photoSlotCount(flip));

    expect(demoNodes.map((node) => node.transform)).toEqual(ownNodes.map((node) => node.transform));
    expect(new Set(demoNodes.map((node) => node.photoId)).size).toBe(3);
    expect(new Set(ownNodes.map((node) => node.photoId))).toEqual(new Set(['own-1']));
    expect(demoNodes.map((node) => node.z)).toEqual(ownNodes.map((node) => node.z));
  });

  it('falls back to styled placeholders when no photos are provided', () => {
    const pages = build(flip, 'bold');
    expect(photoNodes(pages)).toHaveLength(0);
    const decorated = pages.flatMap((page) =>
      page.objects.filter((object) => object.kind === 'decor'),
    );
    expect(decorated.length).toBeGreaterThan(12);
  });

  it('rotates months from the selected first month', () => {
    const pages = buildStyledPages({
      profile: flip,
      styleId: 'botanical',
      year: 2027,
      firstMonth: 6,
      weekStartsOn: 1,
      locale: 'en',
      photos: [],
    });
    expect(pages.filter((page) => page.role === 'month').map((page) => page.month)).toEqual([
      6, 7, 8, 9, 10, 11, 0, 1, 2, 3, 4, 5,
    ]);
  });

  it('maps 12 month photos plus a dedicated cover photo', () => {
    const thirteen = Array.from({ length: 13 }, (_, index) => photo(`p${index}`));
    const withCover = build(flip, 'classic', thirteen);
    const nodes = photoNodes(withCover);
    expect(nodes).toHaveLength(13);
    expect(new Set(nodes.map((node) => node.photoId)).size).toBe(13);

    const cover = withCover[0]!.objects.find((object) => object.kind === 'photo');
    expect(cover && cover.kind === 'photo' ? cover.photoId : '').toBe('p12');
    const january = withCover.find((page) => page.month === 0)!;
    const januaryPhoto = january.objects.find((object) => object.kind === 'photo');
    expect(januaryPhoto && januaryPhoto.kind === 'photo' ? januaryPhoto.photoId : '').toBe('p0');

    const twelve = build(flip, 'classic', thirteen.slice(0, 12));
    const monthIds = twelve
      .filter((page) => page.role === 'month')
      .map((page) => page.objects.find((object) => object.kind === 'photo'))
      .map((object) => (object && object.kind === 'photo' ? object.photoId : ''));
    expect(new Set(monthIds).size).toBe(12);
    const coverTwelve = twelve[0]!.objects.find((object) => object.kind === 'photo');
    expect(coverTwelve && coverTwelve.kind === 'photo' ? coverTwelve.photoId : '').toBe('p11');
  });

  it('renders birthdays and captions on the matching month only', () => {
    const pages = buildStyledPages({
      profile: flip,
      styleId: 'warm',
      year: 2027,
      firstMonth: 0,
      weekStartsOn: 1,
      locale: 'ru',
      photos: [photo('p0')],
      events: [
        {
          id: 'e1',
          kind: 'birthday',
          person: 'Мама',
          date: { month: 2, day: 8 },
          repeatYearly: true,
          display: 'label',
        },
      ],
      captions: [{ text: 'Поездка к морю', month: 2 }],
    });

    const monthTexts = (month: number): string[] =>
      pages
        .filter((page) => page.role === 'month' && page.month === month)
        .flatMap((page) => page.objects)
        .filter((object) => object.kind === 'text')
        .map((object) => (object.kind === 'text' ? object.text : ''));

    expect(monthTexts(2).some((text) => text.includes('Мама') && text.includes('8'))).toBe(true);
    expect(monthTexts(2)).toContain('Поездка к морю');
    expect(monthTexts(3).some((text) => text.includes('Мама'))).toBe(false);
  });

  it('offers A6, A5, A4, A3 wall profiles', () => {
    const sizes = ['flip-a6-portrait-wall', 'flip-a5-portrait-wall', 'flip-a4-portrait-wall'].map(
      (id) => PRINT_PROFILES.find((profile) => profile.id === id)?.pageTrimMm,
    );
    expect(sizes).toEqual([
      { w: 105, h: 148 },
      { w: 148, h: 210 },
      { w: 210, h: 297 },
    ]);
  });

  it('lists birthdays and captions in the poster footer', () => {
    const pages = buildStyledPages({
      profile: poster,
      styleId: 'mono',
      year: 2027,
      firstMonth: 0,
      weekStartsOn: 1,
      locale: 'ru',
      photos: [],
      events: [
        {
          id: 'e1',
          kind: 'birthday',
          person: 'Мама',
          date: { month: 0, day: 12 },
          repeatYearly: true,
          display: 'label',
        },
      ],
      captions: [{ text: 'Год вместе', month: 5 }],
    });
    const texts = pages[0]!.objects.flatMap((object) =>
      object.kind === 'text' ? [object.text] : [],
    );
    expect(texts.some((text) => text.includes('Мама') && text.includes('12'))).toBe(true);
    expect(texts).toContain('Год вместе');
  });

  it('places explicit per-slot photos without shifting month order', () => {
    const months = Array.from({ length: 12 }, (_, index) => photo(`slot-${index}`));
    const pages = buildStyledPages({
      profile: flip,
      styleId: 'warm',
      year: 2027,
      firstMonth: 0,
      weekStartsOn: 1,
      locale: 'ru',
      photos: [],
      slotPhotos: { cover: photo('slot-cover'), months },
    });
    const monthIds = pages
      .filter((page) => page.role === 'month')
      .map((page) => page.objects.find((object) => object.kind === 'photo'))
      .map((object) => (object && object.kind === 'photo' ? object.photoId : ''));
    expect(monthIds).toEqual(months.map((item) => item.id));
    const cover = pages[0]!.objects.find((object) => object.kind === 'photo');
    expect(cover && cover.kind === 'photo' ? cover.photoId : '').toBe('slot-cover');
  });

  it('adds photos to ribbon segments', () => {
    const months = Array.from({ length: 12 }, (_, index) => photo(`ribbon-${index}`));
    const pages = buildStyledPages({
      profile: desk,
      styleId: 'bold',
      year: 2027,
      firstMonth: 0,
      weekStartsOn: 1,
      locale: 'ru',
      photos: [],
      slotPhotos: { months },
    });
    const ribbons = pages.filter((page) => page.role === 'ribbon');
    expect(ribbons).toHaveLength(12);
    expect(ribbons.every((page) => page.objects.some((object) => object.kind === 'photo'))).toBe(
      true,
    );
  });
});
