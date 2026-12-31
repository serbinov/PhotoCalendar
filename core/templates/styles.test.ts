import {
  BRUSH_SHAPES,
  FIGURE_SHAPES,
  LABEL_SHAPES,
  MARKER_SHAPES,
} from '@/core/editor/drawnShapes';
import { describe, expect, it } from 'vitest';
import type { ObjNode, PhotoRef } from '@/types';
import type { CalendarLayout } from '@/types/calendar';
import type { PrintProfile } from '@/types/print';
import {
  CALENDAR_STYLES,
  badgeTextColor,
  buildStyledPages,
  findStyle,
  photoSlotCount,
  styleCalendarLayout,
} from './styles';
import { PRINT_PROFILES } from '@/core/print/printProfiles';
import { applyPosterOffsetsToPage } from './posterEdits';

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

function build(
  profile: PrintProfile,
  styleId: string,
  photos: PhotoRef[] = [],
  calendarLayout?: CalendarLayout,
) {
  return buildStyledPages({
    profile,
    styleId,
    year: 2027,
    firstMonth: 0,
    weekStartsOn: 1,
    locale: 'ru',
    photos,
    title: 'Тест',
    calendarLayout,
  });
}

function photoNodes(pages: ReturnType<typeof build>) {
  return pages.flatMap((page) => page.objects.filter((object) => object.kind === 'photo'));
}

describe('styled calendar templates', () => {
  it('applies a complete layout preset for every style', () => {
    const classic = styleCalendarLayout('classic');
    const warm = styleCalendarLayout('warm');
    const bold = styleCalendarLayout('bold');
    expect(classic.badgeFontFamily).not.toBe(warm.badgeFontFamily);
    expect(warm.badgeStyle).toBe('plain');
    expect(bold.badgeStyle).toBe('bar');
    expect(bold.fontBold).toBe(true);
    expect(warm.textColor).toBe(findStyle('warm').palette.ink);
    expect(warm.badgeColor).toBe(findStyle('warm').palette.accent);
    expect(warm.badgeOffsetX).toBe(0);
    expect(warm.badgeOffsetY).toBe(0);
    for (const item of CALENDAR_STYLES) {
      const layout = styleCalendarLayout(item.id);
      expect(layout.scaleX).toBeGreaterThan(0);
      expect(layout.fontFamily).toBeTruthy();
      expect(layout.badgeColor).toBe(item.palette.accent);
    }
  });

  it('moves and scales the notes and photo blocks', () => {
    const events = [
      {
        id: 'e1',
        kind: 'birthday' as const,
        person: 'Мама',
        date: { month: 0, day: 8 },
        repeatYearly: true,
        display: 'label' as const,
      },
    ];
    const base = buildStyledPages({
      profile: flip,
      styleId: 'warm',
      year: 2027,
      firstMonth: 0,
      weekStartsOn: 1,
      locale: 'ru',
      photos: [photo('p0')],
      events,
      calendarLayout: styleCalendarLayout('warm'),
    });
    const moved = buildStyledPages({
      profile: flip,
      styleId: 'warm',
      year: 2027,
      firstMonth: 0,
      weekStartsOn: 1,
      locale: 'ru',
      photos: [photo('p0')],
      events,
      calendarLayout: {
        ...styleCalendarLayout('warm'),
        notesOffsetX: 0.1,
        notesScaleX: 1.2,
        notesScaleY: 1.1,
        photoOffsetX: 0.2,
        photoScaleX: 1.2,
        photoScaleY: 1.1,
      },
    });
    const note = (pages: typeof base) => {
      const page = pages.find((item) => item.role === 'month' && item.month === 0)!;
      return page.objects.find((object) => object.name === 'month-note')!;
    };
    const photoBlock = (pages: typeof base) => {
      const page = pages.find((item) => item.role === 'month' && item.month === 0)!;
      return page.objects.find((object) => object.name === 'month-photo')!;
    };
    expect(note(moved).transform.x).toBeGreaterThan(note(base).transform.x);
    expect(note(moved).transform.w).toBeGreaterThan(note(base).transform.w);
    expect(photoBlock(moved).transform.x).toBeGreaterThan(photoBlock(base).transform.x);
    expect(photoBlock(moved).transform.w).toBeGreaterThan(photoBlock(base).transform.w);
  });

  it('applies the page background color and can turn it off', () => {
    const colored = buildStyledPages({
      profile: poster,
      styleId: 'warm',
      year: 2027,
      firstMonth: 0,
      weekStartsOn: 1,
      locale: 'ru',
      photos: [photo('poster')],
      calendarLayout: {
        ...styleCalendarLayout('warm'),
        backgroundColor: '#123456',
        backgroundVisible: true,
      },
    });
    expect(colored[0]!.background).toBe('#123456');

    const off = buildStyledPages({
      profile: poster,
      styleId: 'warm',
      year: 2027,
      firstMonth: 0,
      weekStartsOn: 1,
      locale: 'ru',
      photos: [photo('poster')],
      calendarLayout: {
        ...styleCalendarLayout('warm'),
        backgroundColor: '#123456',
        backgroundVisible: false,
      },
    });
    expect(off[0]!.background).toBe('#ffffff');
  });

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

  it('builds the family style with note cards and editable blocks', () => {
    const coverPages = build(flip, 'family');
    const cover = coverPages.find((page) => page.role === 'cover')!;
    const coverTexts = cover.objects.flatMap((object) =>
      object.kind === 'text' ? [object.text] : [],
    );
    expect(coverTexts).toContain('Тест');
    expect(coverTexts).toContain('2027');

    const pages = buildStyledPages({
      profile: flip,
      styleId: 'family',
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
          date: { month: 0, day: 8 },
          repeatYearly: true,
          display: 'label',
        },
        {
          id: 'e2',
          kind: 'holiday',
          label: 'Новый год',
          date: { month: 0, day: 1 },
          repeatYearly: true,
          display: 'label',
        },
      ],
      captions: [{ text: 'Поездка', month: 0 }],
    });
    const month = pages.find((page) => page.role === 'month' && page.month === 0)!;
    expect(month.objects.some((object) => object.kind === 'calendar')).toBe(true);
    expect(month.objects.some((object) => object.kind === 'photo')).toBe(true);
    const notes = month.objects.flatMap((object) =>
      object.kind === 'text' && object.name === 'month-note' ? [object.text] : [],
    );
    expect(notes.some((text) => text.includes('Мама'))).toBe(true);
    expect(notes).toContain('Поездка');
    const holidayNotes = month.objects.flatMap((object) =>
      object.kind === 'text' && object.name === 'month-holiday-note' ? [object.text] : [],
    );
    expect(holidayNotes.some((text) => text.includes('Новый год'))).toBe(true);
    const calendarLabels = month.objects.flatMap((object) =>
      object.kind === 'calendar' ? (object.events ?? []).map((event) => event.label) : [],
    );
    expect(calendarLabels).toContain('Новый год');
    expect(
      month.objects.some(
        (object) => object.kind === 'decor' && object.name === 'month-holiday-note',
      ),
    ).toBe(true);
    const badge = month.objects.find((object) => object.name === 'month-badge-text');
    expect(badge && 'text' in badge ? badge.text : '').toBe('Январь');
    expect(month.objects.some((object) => object.name === 'family-subtitle')).toBe(true);
  });

  it('moves and scales the family subtitle on its own', () => {
    const base = buildStyledPages({
      profile: flip,
      styleId: 'family',
      year: 2027,
      firstMonth: 0,
      weekStartsOn: 1,
      locale: 'ru',
      photos: [photo('p0')],
      calendarLayout: styleCalendarLayout('family'),
    });
    const moved = buildStyledPages({
      profile: flip,
      styleId: 'family',
      year: 2027,
      firstMonth: 0,
      weekStartsOn: 1,
      locale: 'ru',
      photos: [photo('p0')],
      calendarLayout: {
        ...styleCalendarLayout('family'),
        familyBlocks: {
          'family-subtitle': { offsetX: 0.1, scaleY: 1.5, color: '#123456' },
        },
      },
    });
    const node = (pages: typeof base, name: string) => {
      const page = pages.find((item) => item.role === 'month' && item.month === 0)!;
      const found = page.objects.find((object) => object.kind === 'text' && object.name === name);
      return found && found.kind === 'text' ? found : null;
    };
    const baseSubtitle = node(base, 'family-subtitle');
    const movedSubtitle = node(moved, 'family-subtitle');
    expect(baseSubtitle && movedSubtitle).toBeTruthy();
    if (!baseSubtitle || !movedSubtitle) return;
    expect(movedSubtitle.transform.x).toBeGreaterThan(baseSubtitle.transform.x);
    expect(movedSubtitle.fontSizePt).toBeGreaterThan(baseSubtitle.fontSizePt);
    expect(movedSubtitle.color).toBe('#123456');
  });

  it('builds a poster with one large photo and twelve months without photos', () => {
    for (const profile of PRINT_PROFILES.filter((item) => item.family === 'poster')) {
      for (const size of [
        profile.pageTrimMm,
        { w: profile.pageTrimMm.h, h: profile.pageTrimMm.w },
      ]) {
        for (const style of CALENDAR_STYLES) {
          const [page] = buildStyledPages({
            profile: { ...profile, pageTrimMm: size },
            styleId: style.id,
            year: 2027,
            firstMonth: 0,
            weekStartsOn: 1,
            locale: 'ru',
            photos: [photo('a'), photo('b')],
            contacts: 'example.com',
            title: 'Семья Ивановых',
            captions: [
              { text: 'Художник: Аня', month: 0 },
              { text: 'Отпуск', month: 6 },
            ],
            calendarLayout: { ...styleCalendarLayout(style.id), posterLayout: 'single' },
          });
          const photos = page!.objects.filter((node) => node.kind === 'photo');
          const months = page!.objects.filter((node) => node.kind === 'calendar');
          expect(photos).toHaveLength(1);
          expect(months).toHaveLength(12);
          const { x, y, w, h } = photos[0]!.transform;
          expect((w * h) / (size.w * size.h)).toBeGreaterThan(0.2);
          for (const node of page!.objects) {
            const frame = node.transform;
            expect(frame.x).toBeGreaterThanOrEqual(-0.01);
            expect(frame.x + frame.w).toBeLessThanOrEqual(size.w + 0.01);
            expect(frame.y + frame.h).toBeLessThanOrEqual(size.h + 0.01);
            if (node === photos[0]) continue;
            const apart = frame.y >= y + h - 0.01 || frame.x >= x + w - 0.01;
            expect(apart).toBe(true);
          }
        }
      }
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

  it('lines month names up with their grid on posters and ribbons', () => {
    for (const style of CALENDAR_STYLES) {
      for (const profile of [poster, desk]) {
        for (const page of build(profile, style.id, [photo('a')])) {
          for (const grid of page.objects) {
            if (grid.kind !== 'calendar' || grid.layout !== 'month') continue;
            const label = page.objects.find((node) =>
              page.role === 'ribbon'
                ? node.kind === 'text'
                : node.cell?.slot === 'label' && node.cell.index === grid.cell?.index,
            );
            if (label?.kind !== 'text') throw new Error('no month name');
            if (style.id === 'artwork' ? page.role === 'poster' : style.type.align === 'left') {
              expect(label.align).toBe('left');
              expect(label.transform.x).toBeCloseTo(grid.transform.x, 5);
              continue;
            }
            expect(label.align).toBe('center');
            expect(label.transform.x + label.transform.w / 2).toBeCloseTo(
              grid.transform.x + grid.transform.w / 2,
              5,
            );
          }
        }
      }
    }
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

  it('prints poster notes under the grid of their own month', () => {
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
    const objects = pages[0]!.objects;
    const calendars = objects.filter((object) => object.kind === 'calendar');
    for (const [part, month] of [
      ['12 · Мама', 0],
      ['Год вместе', 5],
    ] as const) {
      const note = objects.find((object) => object.kind === 'text' && object.text.includes(part))!;
      const grid = calendars[month]!.transform;
      expect(note.cell?.index).toBe(month);
      expect(note.transform.x).toBeCloseTo(grid.x, 1);
      expect(note.transform.y).toBeGreaterThanOrEqual(grid.y + grid.h - 0.01);
      expect(note.transform.y - grid.y - grid.h).toBeLessThan(5);
    }
    expect(new Set(calendars.map((object) => object.transform.h.toFixed(3))).size).toBe(1);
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

  it('applies one calendar layout to all months and keeps the photo independent', () => {
    const months = Array.from({ length: 12 }, (_, index) => photo(`layout-${index}`));
    const layout: CalendarLayout = {
      scaleX: 1.35,
      scaleY: 1.35,
      offsetX: 0.12,
      offsetY: 0.08,
      fullPage: false,
    };
    const pages = build(flip, 'warm', months, layout);
    const monthPages = pages.filter((page) => page.role === 'month');
    const calendars = monthPages.map((page) => {
      const node = page.objects.find((object) => object.kind === 'calendar');
      if (!node || node.kind !== 'calendar') throw new Error('calendar node is missing');
      return node;
    });
    const basePage = build(flip, 'warm', months).find((page) => page.role === 'month')!;
    const baseCalendar = basePage.objects.find((object) => object.kind === 'calendar');
    if (!baseCalendar || baseCalendar.kind !== 'calendar')
      throw new Error('calendar node is missing');

    expect(new Set(calendars.map((node) => `${node.transform.x}:${node.transform.y}`)).size).toBe(
      1,
    );
    expect(calendars[0]!.transform.w).toBeGreaterThan(baseCalendar.transform.w);
    expect(calendars[0]!.transform.x).not.toBe(baseCalendar.transform.x);

    const photos = monthPages.map((page) => {
      const node = page.objects.find((object) => object.kind === 'photo');
      if (!node || node.kind !== 'photo') throw new Error('photo node is missing');
      expect(node.visible).toBe(true);
      return node.transform;
    });
    expect(new Set(photos.map((item) => `${item.x}:${item.y}:${item.w}:${item.h}`)).size).toBe(1);
    const defaultPhoto = basePage.objects.find((object) => object.kind === 'photo');
    if (!defaultPhoto || defaultPhoto.kind !== 'photo') throw new Error('photo node is missing');
    expect(photos[0]).toEqual(defaultPhoto.transform);
  });

  it('places the photo behind the calendar when requested', () => {
    const months = Array.from({ length: 12 }, (_, index) => photo(`under-${index}`));
    const pages = build(flip, 'warm', months, {
      scaleX: 1,
      scaleY: 1,
      offsetX: 0,
      offsetY: 0,
      fullPage: false,
      photoUnderCalendar: true,
    });
    const monthPage = pages.find((page) => page.role === 'month')!;
    const photoNode = monthPage.objects.find((object) => object.kind === 'photo');
    if (!photoNode || photoNode.kind !== 'photo') throw new Error('photo node is missing');
    expect(photoNode.transform).toMatchObject({
      x: 0,
      y: 0,
      w: flip.pageTrimMm.w,
      h: flip.pageTrimMm.h,
    });
  });

  it('lets the calendar fill the page and gives it all the space', () => {
    const months = Array.from({ length: 12 }, (_, index) => photo(`full-${index}`));
    const pages = build(flip, 'bold', months, {
      scaleX: 1,
      scaleY: 1,
      offsetX: 0,
      offsetY: 0,
      fullPage: true,
    });
    const monthPage = pages.find((page) => page.role === 'month')!;
    const calendar = monthPage.objects.find((object) => object.kind === 'calendar');
    if (!calendar || calendar.kind !== 'calendar') throw new Error('calendar node is missing');
    expect(calendar.transform).toMatchObject({
      x: 0,
      y: 0,
      w: flip.pageTrimMm.w,
      h: flip.pageTrimMm.h,
    });
    const photos = monthPage.objects.filter((object) => object.kind === 'photo');
    expect(photos.every((node) => node.visible === false)).toBe(true);
  });

  it('uses the same layout for every mini-calendar on a poster', () => {
    const months = Array.from({ length: 12 }, (_, index) => photo(`poster-${index}`));
    const pages = build(poster, 'warm', months, {
      scaleX: 1.25,
      scaleY: 1.25,
      offsetX: 0.05,
      offsetY: 0.05,
      fullPage: false,
    });
    const calendars = pages[0]!.objects.filter((object) => object.kind === 'calendar');
    expect(calendars).toHaveLength(12);
    expect(new Set(calendars.map((node) => Math.round(node.transform.w))).size).toBe(1);
    expect(new Set(calendars.map((node) => Math.round(node.transform.h))).size).toBe(1);
    const photos = pages[0]!.objects.filter((object) => object.kind === 'photo');
    expect(photos).toHaveLength(12);
    expect(photos.every((node) => node.visible)).toBe(true);
  });

  it('fills months without notes instead of reserving empty space', () => {
    const months = Array.from({ length: 12 }, (_, index) => photo(`notes-${index}`));
    const pages = buildStyledPages({
      profile: flip,
      styleId: 'warm',
      year: 2027,
      firstMonth: 0,
      weekStartsOn: 1,
      locale: 'ru',
      photos: months,
      calendarLayout: {
        scaleX: 1.2,
        scaleY: 1.2,
        offsetX: 0.05,
        offsetY: 0.05,
        fullPage: false,
      },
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
    });
    const monthPages = pages.filter((page) => page.role === 'month');
    const heights = monthPages.map((page) => {
      const calendar = page.objects.find((object) => object.kind === 'calendar')!;
      return calendar.transform.h;
    });
    const noted = monthPages.findIndex((page) => page.month === 2);
    const plain = monthPages.findIndex((page) => page.month === 0);
    expect(new Set(heights.map((height) => Math.round(height))).size).toBeGreaterThan(1);
    expect(heights[plain]!).toBeGreaterThan(heights[noted]!);
  });

  it('applies calendar appearance settings and event outlines', () => {
    const pages = buildStyledPages({
      profile: flip,
      styleId: 'warm',
      year: 2027,
      firstMonth: 0,
      weekStartsOn: 1,
      locale: 'ru',
      photos: [photo('p0')],
      calendarLayout: {
        scaleX: 1,
        scaleY: 1,
        offsetX: 0,
        offsetY: 0,
        fullPage: false,
        textColor: '#123456',
        weekendColor: '#abcdef',
        fontScale: 1.3,
        fontFamily: 'Georgia, serif',
        rowGapMm: 2,
        columnGapMm: 1,
        outlineEvents: true,
        eventColor: '#ff0000',
        emoji: '🎂',
      },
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
    });
    const february = pages.find((page) => page.role === 'month' && page.month === 2)!;
    const calendar = february.objects.find((object) => object.kind === 'calendar');
    if (!calendar || calendar.kind !== 'calendar') throw new Error('calendar node is missing');
    expect(calendar.color).toBe('#123456');
    expect(calendar.weekendColor).toBe('#abcdef');
    expect(calendar.fontFamily).toContain('Georgia');
    expect(calendar.rowGapMm).toBe(2);
    expect(calendar.columnGapMm).toBe(1);
    expect(calendar.highlightDays).toEqual([8]);
    expect(calendar.highlightColor).toBe('#ff0000');
    expect(
      february.objects.some((object) => object.kind === 'text' && object.text.includes('🎂')),
    ).toBe(true);
  });

  it('puts the photo on top when the layer order asks for it', () => {
    const pages = build(flip, 'warm', [photo('p0')], {
      scaleX: 1,
      scaleY: 1,
      offsetX: 0,
      offsetY: 0,
      fullPage: false,
      photoUnderCalendar: true,
      layerOrder: 'photo-front',
    });
    const page = pages.find((item) => item.role === 'month')!;
    const photoNode = page.objects.find((object) => object.kind === 'photo');
    const calendar = page.objects.find((object) => object.kind === 'calendar');
    expect(photoNode?.z).toBe(2);
    expect(calendar?.z).toBe(1);
  });

  it('scales weekday labels together with the day numbers', () => {
    const weekdaySize = (fontScale: number) => {
      const pages = build(flip, 'warm', [photo('weekday')], {
        ...styleCalendarLayout('warm'),
        fontScale,
      });
      const page = pages.find((item) => item.role === 'month')!;
      const calendar = page.objects.find((object) => object.kind === 'calendar');
      if (!calendar || calendar.kind !== 'calendar') throw new Error('calendar node is missing');
      return calendar.weekdaySizePt ?? 0;
    };
    const small = weekdaySize(1);
    const large = weekdaySize(2);
    expect(small).toBeGreaterThan(0);
    expect(large).toBeGreaterThan(small);
  });

  it('moves and restyles the month badge', () => {
    const pages = build(flip, 'warm', [photo('p0')], {
      scaleX: 1,
      scaleY: 1,
      offsetX: 0,
      offsetY: 0,
      fullPage: false,
      badgeScaleX: 1.4,
      badgeScaleY: 1.2,
      badgeOffsetX: 0.1,
      badgeOffsetY: 0.05,
      badgeStyle: 'bar',
      badgeColor: '#123456',
      badgeTextColor: '#654321',
    });
    const page = pages.find((item) => item.role === 'month')!;
    const badge = page.objects.find(
      (object) => object.kind === 'decor' && object.fill === '#123456',
    );
    const label = page.objects.find(
      (object) => object.kind === 'text' && object.color === '#654321',
    );
    expect(badge).toBeTruthy();
    expect(label).toBeTruthy();
    expect(badge?.kind === 'decor' ? badge.shape : '').toBe('rect');
  });

  it('builds a cover page for every profile with a cover component', () => {
    for (const profile of PRINT_PROFILES.filter((item) =>
      item.components.some((component) => component.kind === 'cover'),
    )) {
      const pages = buildStyledPages({
        profile,
        styleId: 'warm',
        year: 2027,
        firstMonth: 0,
        weekStartsOn: 1,
        locale: 'ru',
        photos: [photo('cover')],
      });
      expect(pages.some((page) => page.role === 'cover')).toBe(true);
    }
  });
});

describe('badge and block outline options', () => {
  it('renders every badge variant without an emoji', () => {
    const variants = [
      'pill',
      'bar',
      'rounded',
      'outline',
      'oval',
      ...BRUSH_SHAPES,
      ...MARKER_SHAPES,
      ...FIGURE_SHAPES,
      ...LABEL_SHAPES,
    ] as const;
    for (const badgeStyle of variants) {
      const pages = build(flip, 'warm', [], { ...styleCalendarLayout('warm'), badgeStyle });
      const month = pages.find((page) => page.role === 'month');
      expect(month, badgeStyle).toBeTruthy();
      const badge = month!.objects.filter((object) => object.name === 'month-badge-fill');
      expect(badge, badgeStyle).toHaveLength(1);
      const text = month!.objects.find((object) => object.name === 'month-badge-text');
      expect(text, badgeStyle).toBeTruthy();
      if (text?.kind === 'text') expect(text.text).toBe('Январь');
      const middle = (node: ObjNode) => node.transform.x + node.transform.w / 2;
      expect(middle(text!), badgeStyle).toBeCloseTo(middle(badge[0]!), 3);
    }
  });

  it('keeps the month title readable on its plate', () => {
    const color = (styleId: string, patch: Partial<CalendarLayout>) => {
      const style = CALENDAR_STYLES.find((item) => item.id === styleId)!;
      return badgeTextColor(style, { ...styleCalendarLayout(styleId), ...patch });
    };
    for (const style of CALENDAR_STYLES) {
      const { accent, onAccent, bg } = style.palette;
      expect(
        color(style.id, { badgeStyle: 'brushDry', badgeTextColor: accent }),
        style.id,
      ).not.toBe(accent);
      expect(color(style.id, { badgeStyle: 'markerLoop', badgeTextColor: bg }), style.id).not.toBe(
        bg,
      );
      expect(color(style.id, { badgeStyle: 'pill', badgeTextColor: onAccent })).toBe(onAccent);
    }
    expect(color('warm', { badgeColor: '#ffffff', badgeTextColor: '#ffffff' })).not.toBe('#ffffff');
  });

  it('hides every badge object when the badge is switched off', () => {
    const pages = build(flip, 'warm', [], { ...styleCalendarLayout('warm'), badgeHidden: true });
    const badges = pages.flatMap((page) =>
      page.objects.filter((object) => object.name?.startsWith('month-badge-')),
    );
    expect(badges.length).toBeGreaterThan(0);
    expect(badges.every((object) => object.visible === false)).toBe(true);
  });

  it('outlines all blocks and borders the photo when block outline is on', () => {
    const pages = build(flip, 'warm', [photo('a')], {
      ...styleCalendarLayout('warm'),
      blockOutline: true,
      blockOutlineColor: '#e00000',
      blockOutlineWidthMm: 1,
    });
    const month = pages.find((page) => page.role === 'month');
    const outlines = month!.objects.filter((object) => object.name === 'block-outline');
    expect(outlines.length).toBeGreaterThanOrEqual(2);
    const photoNode = month!.objects.find((object) => object.kind === 'photo');
    expect(photoNode?.kind === 'photo' ? photoNode.border : undefined).toMatchObject({
      color: '#e00000',
      widthMm: 1,
    });
  });

  it('makes weekday labels the same size as the numbers by default', () => {
    const pages = build(flip, 'warm');
    const calendar = pages
      .find((page) => page.role === 'month')!
      .objects.find((object) => object.kind === 'calendar');
    expect(calendar?.kind === 'calendar' ? calendar.weekdaySizePt : undefined).toBe(
      calendar?.kind === 'calendar' ? calendar.daySizePt : undefined,
    );
  });
});

describe('single font size for numbers and weekdays', () => {
  it('keeps weekday labels equal to numbers at large font scales', () => {
    const pages = build(flip, 'warm', [], {
      ...styleCalendarLayout('warm'),
      fontScale: 2.5,
    });
    const calendar = pages
      .find((page) => page.role === 'month')!
      .objects.find((object) => object.kind === 'calendar');
    expect(calendar?.kind === 'calendar' ? calendar.weekdaySizePt : undefined).toBe(
      calendar?.kind === 'calendar' ? calendar.daySizePt : undefined,
    );
  });
});

describe('poster element offsets', () => {
  it('shifts photos and calendars by stored offsets', () => {
    const pages = build(poster, 'warm', [photo('a')]);
    const page = pages.find((item) => item.role === 'poster')!;
    const beforePhotos = page.objects.filter((object) => object.kind === 'photo');
    const beforeCalendars = page.objects.filter((object) => object.kind === 'calendar');
    const shifted = applyPosterOffsetsToPage(page, {
      'photo-0': { dx: 5, dy: 6 },
      'calendar-0': { dx: -3, dy: 4 },
    });
    const photos = shifted.objects.filter((object) => object.kind === 'photo');
    const calendars = shifted.objects.filter((object) => object.kind === 'calendar');
    expect(photos[0]!.transform.x).toBeCloseTo(beforePhotos[0]!.transform.x + 5, 5);
    expect(photos[0]!.transform.y).toBeCloseTo(beforePhotos[0]!.transform.y + 6, 5);
    expect(calendars[0]!.transform.x).toBeCloseTo(beforeCalendars[0]!.transform.x - 3, 5);
    expect(calendars[0]!.transform.y).toBeCloseTo(beforeCalendars[0]!.transform.y + 4, 5);
  });
});

describe('month badge placement', () => {
  it('never covers the calendar grid on flip month pages', () => {
    const photos = Array.from({ length: 13 }, (_, index) => photo(`p${index}`));
    for (const style of CALENDAR_STYLES) {
      const months = build(flip, style.id, photos).filter((item) => item.role === 'month');
      for (const monthPage of months) {
        const badge = monthPage.objects.find((object) => object.name === 'month-badge-fill');
        const calendar = monthPage.objects.find((object) => object.kind === 'calendar');
        if (!badge || !calendar) continue;
        const badgeBottom = badge.transform.y + badge.transform.h;
        const overlapsX =
          badge.transform.x < calendar.transform.x + calendar.transform.w &&
          calendar.transform.x < badge.transform.x + badge.transform.w;
        if (overlapsX) {
          expect(badgeBottom, `${style.id} month ${monthPage.month}`).toBeLessThanOrEqual(
            calendar.transform.y + 0.01,
          );
        }
      }
    }
  });
});

describe('binding zone', () => {
  it('keeps text and calendars below the binding holes', () => {
    const photos = Array.from({ length: 13 }, (_, index) => photo(`p${index}`));
    const bound = PRINT_PROFILES.filter((profile) => (profile.bindingSafeMm ?? 0) > 0);
    expect(bound.length).toBeGreaterThan(0);
    const tooHigh: string[] = [];
    for (const profile of bound) {
      const limit = Math.max(profile.safeMm, profile.bindingSafeMm ?? 0) - 0.01;
      for (const style of CALENDAR_STYLES) {
        for (const item of build(profile, style.id, photos)) {
          for (const object of item.objects) {
            if (object.kind !== 'text' && object.kind !== 'calendar') continue;
            if (object.visible === false) continue;
            if (object.transform.y < limit)
              tooHigh.push(`${profile.id} ${style.id} ${item.role} ${object.name ?? object.kind}`);
          }
        }
      }
    }
    expect(tooHigh).toEqual([]);
  });
});

describe('component sizes', () => {
  it('lays out each page inside the trim of its own component', () => {
    const house = PRINT_PROFILES.find((profile) => profile.id === 'flip-desk-house-210x135')!;
    const monthTrim = house.components.find((component) => component.kind === 'month')!.trimMm;
    expect(monthTrim.h).toBeLessThan(house.pageTrimMm.h);
    const photos = Array.from({ length: 13 }, (_, index) => photo(`p${index}`));
    for (const style of CALENDAR_STYLES) {
      for (const item of build(house, style.id, photos)) {
        const trim = house.components.find(
          (component) => component.kind === item.components.kind,
        )!.trimMm;
        for (const object of item.objects) {
          if (object.kind !== 'calendar' && object.kind !== 'text') continue;
          if (object.visible === false) continue;
          expect(
            object.transform.y + object.transform.h,
            `${style.id} ${item.role} ${object.name ?? object.kind}`,
          ).toBeLessThanOrEqual(trim.h + 0.01);
        }
      }
    }
  });
});

describe('style readability', () => {
  const light = (hex: string) => {
    const channel = (from: number) => Number.parseInt(hex.slice(from, from + 2), 16) / 255;
    const linear = (value: number) =>
      value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
    return 0.2126 * linear(channel(1)) + 0.7152 * linear(channel(3)) + 0.0722 * linear(channel(5));
  };
  const contrast = (a: string, b: string) => {
    const [high, low] = [light(a), light(b)].sort((x, y) => y - x);
    return (high! + 0.05) / (low! + 0.05);
  };

  it.each(CALENDAR_STYLES.map((style) => style.id))(
    'keeps %s calendar text readable on its page, even with the background switched off',
    (styleId) => {
      for (const profile of [flip, poster]) {
        for (const layout of [
          styleCalendarLayout(styleId),
          { ...styleCalendarLayout(styleId), backgroundVisible: false },
        ]) {
          for (const page of build(profile, styleId, [], layout)) {
            expect(contrast(layout.textColor!, page.background!)).toBeGreaterThan(3);
          }
        }
      }
    },
  );
});

describe('events on the month page', () => {
  it.each(CALENDAR_STYLES.map((style) => style.id))(
    '%s prints birthdays and holidays',
    (styleId) => {
      const pages = buildStyledPages({
        profile: flip,
        styleId,
        year: 2027,
        firstMonth: 0,
        weekStartsOn: 1,
        locale: 'ru',
        photos: [],
        events: [
          {
            id: 'e1',
            kind: 'birthday',
            person: 'Аня',
            date: { month: 5, day: 15 },
            repeatYearly: true,
            display: 'label',
          },
          {
            id: 'e2',
            kind: 'holiday',
            label: 'Юбилей',
            date: { month: 5, day: 1 },
            repeatYearly: true,
            display: 'label',
          },
        ],
      });
      const texts = pages
        .find((item) => item.month === 5)!
        .objects.flatMap((node) => (node.kind === 'text' ? [node.text] : []));
      expect(texts.some((text) => text.includes('Аня'))).toBe(true);
      expect(texts.some((text) => text.includes('Юбилей'))).toBe(true);
    },
  );
});

describe('month name plaque', () => {
  it.each(CALENDAR_STYLES.map((style) => style.id))('%s fits the month names in', (styleId) => {
    for (const profile of PRINT_PROFILES.filter((item) => item.family !== 'poster')) {
      for (const locale of ['ru', 'en'] as const) {
        const pages = buildStyledPages({
          profile,
          styleId,
          year: 2027,
          firstMonth: 0,
          weekStartsOn: 1,
          locale,
          photos: [],
          calendarLayout: styleCalendarLayout(styleId),
        });
        for (const node of pages.flatMap((item) => item.objects)) {
          if (node.kind !== 'text' || node.name !== 'month-badge-text') continue;
          const fontMm = (node.fontSizePt * 25.4) / 72;
          const where = `${profile.id} ${node.text}`;
          const ems =
            styleId === 'artwork' ? node.text.length * 0.4 + 0.45 : node.text.length * 0.62;
          expect(ems * fontMm, where).toBeLessThanOrEqual(node.transform.w);
          expect(fontMm, where).toBeLessThanOrEqual(node.transform.h);
        }
      }
    }
  });
});
