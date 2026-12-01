import { describe, expect, it } from 'vitest';
import { getProfile } from '@/core/print/printProfiles';
import {
  buildKrasochnoCoverPage,
  buildKrasochnoMonthPage,
  buildKrasochnoPages,
  buildKrasochnoPosterPage,
  KRASOCHNO_ORANGE,
} from './krasochno';
import type { PhotoRef } from '@/types';

const photo = (id: string): PhotoRef => ({
  id,
  fileName: `${id}.jpg`,
  mimeType: 'image/jpeg',
  width: 3000,
  height: 4000,
  size: 2000,
  createdAt: '2026-01-01T00:00:00Z',
});

const flip = {
  profile: getProfile('flip-a4-portrait-wall'),
  year: 2027,
  weekStartsOn: 1 as const,
  locale: 'ru' as const,
  photos: [photo('a'), photo('b'), photo('c')],
  studio: 'КРАСОЧНО',
  author: 'Художник Клименко Макар',
};

const poster = { ...flip, profile: getProfile('poster-a3-year') };

describe('krasochno cover', () => {
  it('places a full-bleed photo and an orange year badge', () => {
    const page = buildKrasochnoCoverPage(flip);
    expect(page.role).toBe('cover');
    const image = page.objects.find((o) => o.kind === 'photo');
    expect(image?.kind === 'photo' ? image.transform : null).toMatchObject({ x: 0, y: 0 });
    const brush = page.objects.find((o) => o.kind === 'decor' && o.shape === 'brush');
    expect(brush?.kind === 'decor' ? brush.fill : null).toBe(KRASOCHNO_ORANGE);
    const year = page.objects.find((o) => o.kind === 'text' && o.text === '2027');
    expect(year).toBeTruthy();
  });
});

describe('krasochno month page', () => {
  it('has a photo, a brush month tag and a minimal calendar', () => {
    const page = buildKrasochnoMonthPage(flip, 0, 0);
    expect(page.month).toBe(0);
    expect(page.objects.some((o) => o.kind === 'photo')).toBe(true);
    const brush = page.objects.filter((o) => o.kind === 'decor' && o.shape === 'brush');
    expect(brush).toHaveLength(1);
    expect(page.objects.some((o) => o.kind === 'text' && o.text === 'Январь')).toBe(true);
    const calendar = page.objects.find((o) => o.kind === 'calendar');
    expect(calendar?.kind === 'calendar' ? calendar.style : null).toBe('minimal');
    expect(calendar?.kind === 'calendar' ? calendar.hideHeader : null).toBe(true);
    expect(calendar?.kind === 'calendar' ? calendar.headerRule : null).toBe(true);
    expect(calendar?.kind === 'calendar' ? calendar.numberAlign : null).toBe('center');
    expect(calendar?.kind === 'calendar' ? calendar.showAdjacentDays : null).toBe(false);
  });
});

describe('krasochno poster', () => {
  it('lays out 12 month blocks with photos, brush tags and real QR footer', () => {
    const page = buildKrasochnoPosterPage(poster);
    expect(page.role).toBe('poster');
    const calendars = page.objects.filter((o) => o.kind === 'calendar');
    expect(calendars).toHaveLength(12);
    expect(calendars.every((c) => c.kind === 'calendar' && c.style === 'minimal')).toBe(true);
    expect(page.objects.filter((o) => o.kind === 'photo')).toHaveLength(12);
    expect(page.objects.filter((o) => o.kind === 'decor' && o.shape === 'brush')).toHaveLength(12);
    const qr = page.objects.filter((o) => o.kind === 'qr');
    expect(qr).toHaveLength(3);
    expect(qr.every((o) => o.kind === 'qr' && o.value.startsWith('https://'))).toBe(true);
    const title = page.objects.find((o) => o.kind === 'text' && o.fontSizePt > 20);
    expect(title).toBeTruthy();
  });
});

describe('buildKrasochnoPages', () => {
  it('builds cover + 12 months + final for a flip profile', () => {
    const pages = buildKrasochnoPages(flip);
    expect(pages.filter((p) => p.role === 'cover')).toHaveLength(1);
    expect(pages.filter((p) => p.role === 'month')).toHaveLength(12);
    expect(pages.filter((p) => p.role === 'final')).toHaveLength(1);
  });

  it('builds a single poster page for a poster profile', () => {
    const pages = buildKrasochnoPages(poster);
    expect(pages).toHaveLength(1);
    expect(pages[0]?.role).toBe('poster');
  });

  it('works without photos', () => {
    const pages = buildKrasochnoPages({ ...flip, photos: [] });
    expect(pages.filter((p) => p.role === 'month')).toHaveLength(12);
  });
});
