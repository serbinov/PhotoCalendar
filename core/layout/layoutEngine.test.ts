import { describe, expect, it } from 'vitest';
import type { PhotoRef } from '@/types';
import type { PrintProfile } from '@/types/print';
import { PRINT_PROFILES } from '@/core/print/printProfiles';
import type { PhotoAnalysis } from '@/core/photo-analysis/photoAnalyzer';
import { analyzeDimensions } from '@/core/photo-analysis/photoAnalyzer';
import { buildCandidate, generateCandidates } from './layoutGenerator';
import { generateLayoutVariants } from './layoutOptimizer';
import { scoreCandidate } from './layoutScorer';
import { composeFlipCalendar } from '@/core/print/flipCalendar';
import { composePyramidCalendar } from '@/core/print/pyramidCalendar';

const flip = PRINT_PROFILES.find(
  (profile) => profile.id === 'flip-a4-portrait-wall',
) as PrintProfile;
const pyramid = PRINT_PROFILES.find(
  (profile) => profile.id === 'pyramid-base-ribbon',
) as PrintProfile;

const PALETTES = [
  ['#d94f2b', '#f2a65a'],
  ['#2b6fd9', '#8ecae6'],
  ['#3f7a4f', '#b7d7a8'],
  ['#6b5bd2', '#c9b8f0'],
  ['#1f1f1f', '#8a8a8a'],
  ['#f08fb0', '#ffe0ea'],
];

function analysis(index: number): PhotoAnalysis {
  const aspect = [1.6, 0.66, 1, 1.4, 0.8][index % 5]!;
  const base = analyzeDimensions(`p${index}`, Math.round(3000 * aspect), 3000);
  return {
    ...base,
    brightness: [0.2, 0.5, 0.8, 0.35, 0.65][index % 5]!,
    qualityScore: 0.5 + ((index * 7) % 50) / 100,
    dominantColors: PALETTES[index % PALETTES.length]!,
    focus: { x: 0.5, y: 0.5 },
  };
}

const ANALYSES = Array.from({ length: 60 }, (_, index) => analysis(index));
const PHOTO_REFS: PhotoRef[] = ANALYSES.map((item) => ({
  id: item.id,
  fileName: `${item.id}.jpg`,
  mimeType: 'image/jpeg',
  width: item.width,
  height: item.height,
  size: 1000,
  createdAt: '2026-01-01T00:00:00.000Z',
}));

describe('layout generator and optimizer', () => {
  it('builds a flip candidate with cover, twelve months and final page', () => {
    const candidate = buildCandidate(ANALYSES.slice(0, 20), flip, 0, 11);
    const roles = candidate.pages.map((page) => page.role);
    expect(roles[0]).toBe('cover');
    expect(roles.filter((role) => role === 'month')).toHaveLength(12);
    expect(roles[roles.length - 1]).toBe('final');
    expect(
      candidate.pages.filter((page) => page.role === 'month').map((page) => page.month),
    ).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
  });

  it('does not repeat photos across months when there are enough', () => {
    const candidate = buildCandidate(ANALYSES.slice(0, 40), flip, 0, 7);
    const monthIds = candidate.pages
      .filter((page) => page.role === 'month')
      .map((page) => page.slots[0]?.photoId)
      .filter(Boolean);
    expect(monthIds).toHaveLength(12);
    expect(new Set(monthIds).size).toBe(12);
  });

  it('varies month templates instead of cloning one composition', () => {
    const candidate = buildCandidate(ANALYSES, flip, 0, 3);
    const templates = new Set(
      candidate.pages.filter((page) => page.role === 'month').map((page) => page.templateId),
    );
    expect(templates.size).toBeGreaterThanOrEqual(3);
  });

  it('returns top distinct variants sorted by score', () => {
    const variants = generateLayoutVariants({
      analyses: ANALYSES,
      profile: flip,
      firstMonth: 0,
      seed: 5,
      candidateCount: 14,
      top: 4,
    });
    expect(variants).toHaveLength(4);
    for (let index = 1; index < variants.length; index += 1) {
      expect(variants[index - 1]!.score).toBeGreaterThanOrEqual(variants[index]!.score);
    }
    const signatures = variants.map((variant) =>
      variant.candidate.pages
        .map((page) => `${page.templateId}:${page.slots[0]?.photoId ?? ''}`)
        .join('|'),
    );
    expect(new Set(signatures).size).toBe(variants.length);
  });

  it('scores orientation and resolution contributions', () => {
    const candidate = buildCandidate(ANALYSES.slice(0, 15), flip, 0, 1);
    const { score, breakdown } = scoreCandidate(candidate, ANALYSES.slice(0, 15), flip);
    expect(score).toBeGreaterThan(0);
    expect(score).toBeLessThanOrEqual(1);
    expect(breakdown.orientation).toBeGreaterThan(0);
    expect(breakdown.resolution).toBeGreaterThan(0);
    expect(breakdown.photoUsage).toBe(1);
  });

  it('generates pyramid candidates as base plus twelve ribbon segments', () => {
    const candidates = generateCandidates({
      analyses: ANALYSES,
      profile: pyramid,
      firstMonth: 5,
      seed: 2,
      candidateCount: 3,
    });
    const roles = candidates[0]!.pages.map((page) => page.role);
    expect(roles[0]).toBe('base');
    expect(roles.filter((role) => role === 'ribbon')).toHaveLength(12);
    expect(candidates[0]!.pages.slice(1).map((page) => page.month)).toEqual([
      5, 6, 7, 8, 9, 10, 11, 0, 1, 2, 3, 4,
    ]);
  });
});

describe('page composer', () => {
  it('composes print pages with photos, calendars and captions', () => {
    const candidate = buildCandidate(ANALYSES.slice(0, 20), flip, 0, 9);
    const pages = composeFlipCalendar({
      candidate,
      profile: flip,
      styleId: 'warm',
      year: 2027,
      firstMonth: 0,
      weekStartsOn: 1,
      locale: 'ru',
      photos: PHOTO_REFS.slice(0, 20),
      title: 'Семья',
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
      captions: [{ text: 'Поездка', month: 2 }],
    });

    expect(pages).toHaveLength(14);
    const march = pages.find((page) => page.role === 'month' && page.month === 2)!;
    expect(march.objects.some((object) => object.kind === 'photo')).toBe(true);
    expect(march.objects.some((object) => object.kind === 'calendar')).toBe(true);
    const marchText = march.objects.flatMap((object) =>
      object.kind === 'text' ? [object.text] : [],
    );
    expect(marchText.some((value) => value.includes('Мама'))).toBe(true);
    expect(marchText).toContain('Поездка');
    expect(marchText.some((value) => value.includes('Март'))).toBe(true);

    const photoNode = march.objects.find((object) => object.kind === 'photo');
    const plan = candidate.pages.find((page) => page.role === 'month' && page.month === 2)!;
    expect(photoNode && photoNode.kind === 'photo' ? photoNode.panX : 0).toBe(
      plan.slots[0]!.crop.panX,
    );
  });

  it('composes pyramid pages and validates the segment count', () => {
    const candidate = buildCandidate(ANALYSES.slice(0, 15), pyramid, 0, 4);
    const pages = composePyramidCalendar({
      candidate,
      profile: pyramid,
      styleId: 'botanical',
      year: 2027,
      firstMonth: 0,
      weekStartsOn: 1,
      locale: 'ru',
      photos: PHOTO_REFS.slice(0, 15),
    });
    expect(pages).toHaveLength(13);
    expect(pages[0]!.role).toBe('base');
    expect(pages.filter((page) => page.role === 'ribbon')).toHaveLength(12);
  });

  it('falls back to styled pages when no photos are analysed', () => {
    const variants = generateLayoutVariants({
      analyses: [],
      profile: flip,
      firstMonth: 0,
      seed: 1,
    });
    expect(variants).toEqual([]);
  });
});
