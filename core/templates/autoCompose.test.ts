import { describe, expect, it } from 'vitest';
import { getProfile } from '@/core/print/printProfiles';
import { buildPagesForProfile, buildCoverPage, buildMonthPage } from './templateEngine';
import { autoCompose, mulberry32 } from './autoCompose';
import type { PhotoRef } from '@/types';

const photo = (id: string): PhotoRef => ({
  id,
  fileName: `${id}.jpg`,
  mimeType: 'image/jpeg',
  width: 3000,
  height: 2000,
  size: 1000,
  createdAt: '2026-01-01T00:00:00Z',
});

describe('templateEngine', () => {
  it('builds cover + 12 months + final for a flip profile', () => {
    const profile = getProfile('flip-a4-portrait-wall');
    const { pages } = buildPagesForProfile({
      profile,
      year: 2027,
      firstMonth: 0,
      weekStartsOn: 1,
      locale: 'ru',
    });
    expect(pages.filter((p) => p.role === 'cover')).toHaveLength(1);
    expect(pages.filter((p) => p.role === 'month')).toHaveLength(12);
    expect(pages.filter((p) => p.role === 'final')).toHaveLength(1);
    expect(pages.map((p) => p.month).filter((m) => m !== undefined)).toEqual([
      0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11,
    ]);
  });

  it('builds base + 12 ribbon pages for the pyramid profile', () => {
    const profile = getProfile('pyramid-base-ribbon');
    const { pages } = buildPagesForProfile({
      profile,
      year: 2027,
      firstMonth: 0,
      weekStartsOn: 1,
      locale: 'ru',
    });
    expect(pages.filter((p) => p.role === 'base')).toHaveLength(1);
    expect(pages.filter((p) => p.role === 'ribbon')).toHaveLength(12);
  });

  it('builds a single poster page', () => {
    const profile = getProfile('poster-a3-year');
    const { pages } = buildPagesForProfile({
      profile,
      year: 2027,
      firstMonth: 0,
      weekStartsOn: 1,
      locale: 'ru',
    });
    expect(pages).toHaveLength(1);
    expect(pages[0]?.role).toBe('poster');
    const calendar = pages[0]?.objects.find((o) => o.kind === 'calendar');
    expect(calendar && calendar.kind === 'calendar' ? calendar.layout : null).toBe('year');
  });

  it('cover includes the target year as a text object', () => {
    const pageData = buildCoverPage({
      profile: getProfile('flip-a4-portrait-wall'),
      year: 2027,
      firstMonth: 0,
      weekStartsOn: 1,
      locale: 'ru',
      author: 'Миша',
    });
    const texts = pageData.objects.filter((o) => o.kind === 'text');
    expect(texts.some((t) => t.kind === 'text' && t.text.includes('2027'))).toBe(true);
  });

  it('month page places the month calendar and honours photo frame', () => {
    const withPhoto = buildMonthPage(
      {
        profile: getProfile('flip-a4-portrait-wall'),
        year: 2027,
        firstMonth: 0,
        weekStartsOn: 1,
        locale: 'ru',
        monthPhotoFrame: true,
      },
      4,
    );
    expect(withPhoto.month).toBe(4);
    expect(withPhoto.objects.some((o) => o.kind === 'calendar')).toBe(true);
    expect(withPhoto.objects.length).toBeGreaterThan(1);
  });
});

describe('autoCompose', () => {
  const base = {
    profile: getProfile('flip-a4-portrait-wall'),
    year: 2027,
    locale: 'ru' as const,
    photos: [photo('a'), photo('b'), photo('c')],
  };

  it('is reproducible for the same seed', () => {
    const first = autoCompose({ ...base, seed: 42 });
    const second = autoCompose({ ...base, seed: 42 });
    expect(first.seed).toBe(42);
    expect(second.pages.map((p) => p.objects.length)).toEqual(
      first.pages.map((p) => p.objects.length),
    );
    expect(second.usedPhotoIds).toEqual(first.usedPhotoIds);
    expect(second.themeId).toBe(first.themeId);
  });

  it('differs for different seeds (at least the distribution)', () => {
    const a = autoCompose({ ...base, seed: 1 });
    const b = autoCompose({ ...base, seed: 999 });
    expect(a.usedPhotoIds.join(',')).not.toBe(b.usedPhotoIds.join(','));
  });

  it('places photos on month pages when photos are provided', () => {
    const result = autoCompose({ ...base, seed: 7 });
    const monthPages = result.pages.filter((p) => p.role === 'month');
    expect(monthPages.every((p) => p.objects.some((o) => o.kind === 'photo'))).toBe(true);
    expect(result.usedPhotoIds.length).toBe(12);
  });

  it('works without photos', () => {
    const result = autoCompose({ ...base, photos: [], seed: 3 });
    expect(result.pages.length).toBeGreaterThan(12);
    expect(result.usedPhotoIds).toHaveLength(0);
  });

  it('mulberry32 is deterministic in range', () => {
    const rand = mulberry32(123);
    const values = [rand(), rand(), rand()];
    expect(values.every((v) => v >= 0 && v < 1)).toBe(true);
    const rand2 = mulberry32(123);
    expect([rand2(), rand2(), rand2()]).toEqual(values);
  });
});
