import type { PrintProfile } from '@/types/print';
import { paletteDistance } from '@/core/photo-analysis/colorAnalyzer';
import type { PhotoAnalysis } from '@/core/photo-analysis/photoAnalyzer';
import { resolutionScore } from './cropEngine';
import type {
  LayoutCandidate,
  LayoutPagePlan,
  LayoutVariant,
  ScoreBreakdown,
} from './templateTypes';

const clamp01 = (value: number) => Math.max(0, Math.min(1, value));

function templateVariety(pages: LayoutPagePlan[]): number {
  const monthLike = pages.filter((page) => page.role === 'month' || page.role === 'ribbon');
  if (!monthLike.length) return 1;
  const unique = new Set(monthLike.map((page) => page.templateId)).size;
  let runs = 0;
  for (let i = 1; i < monthLike.length; i += 1) {
    if (monthLike[i]!.templateId === monthLike[i - 1]!.templateId) runs += 1;
  }
  const distinct = clamp01(unique / Math.min(6, monthLike.length));
  const runPenalty = Math.min(0.3, runs * 0.04);
  return clamp01(distinct * 0.8 + 0.2 - runPenalty);
}

export function scoreCandidate(
  candidate: LayoutCandidate,
  analyses: PhotoAnalysis[],
  _profile: PrintProfile,
): { score: number; breakdown: ScoreBreakdown } {
  const byId = new Map(analyses.map((analysis) => [analysis.id, analysis]));
  const placements = candidate.pages.flatMap((page) => page.slots.map((slot) => ({ page, slot })));

  if (!placements.length) {
    return {
      score: 0,
      breakdown: {
        orientation: 0,
        resolution: 0,
        colorDiversity: 0,
        brightnessBalance: 0,
        templateVariety: templateVariety(candidate.pages),
        photoUsage: 0,
      },
    };
  }

  let orientationSum = 0;
  let resolutionSum = 0;
  let usedForDiversity = 0;
  let colorSum = 0;
  let previousColors: string[] | null = null;
  let previousBrightness: number | null = null;
  let exposureSum = 0;
  let jarringSum = 0;
  let brightnessPairs = 0;
  let darkRuns = 0;

  for (const page of candidate.pages) {
    for (const slot of page.slots) {
      const analysis = byId.get(slot.photoId);
      if (!analysis) continue;
      orientationSum += slot.crop.orientationFit;
      resolutionSum += resolutionScore(slot.crop.effectivePpi);
      exposureSum += clamp01(1 - Math.abs(analysis.brightness - 0.55) * 1.6);

      if (page.role === 'month' || page.role === 'ribbon') {
        if (previousColors) {
          colorSum += paletteDistance(previousColors, analysis.dominantColors);
          usedForDiversity += 1;
        }
        previousColors = analysis.dominantColors;

        if (previousBrightness !== null) {
          const delta = Math.abs(previousBrightness - analysis.brightness);
          jarringSum += clamp01((delta - 0.45) / 0.55);
          if (previousBrightness < 0.25 && analysis.brightness < 0.25) darkRuns += 1;
          if (previousBrightness > 0.82 && analysis.brightness > 0.82) darkRuns += 1;
          brightnessPairs += 1;
        }
        previousBrightness = analysis.brightness;
      }
    }
  }

  const orientation = clamp01(orientationSum / placements.length);
  const resolution = clamp01(resolutionSum / placements.length);
  const colorDiversity = usedForDiversity ? clamp01((colorSum / usedForDiversity) * 2.2) : 0.6;
  const exposure = clamp01(exposureSum / placements.length);
  const jarring = brightnessPairs ? clamp01(jarringSum / brightnessPairs) : 0;
  const brightnessBalance = clamp01(
    0.7 * exposure + 0.3 * (1 - jarring) - Math.min(0.2, darkRuns * 0.03),
  );
  const variety = templateVariety(candidate.pages);

  const usedPhotos = new Set(placements.map((placement) => placement.slot.photoId)).size;
  const primarySlots = candidate.pages
    .filter((page) => page.role === 'month' || page.role === 'ribbon' || page.role === 'cover')
    .reduce((count, page) => count + page.slots.length, 0);
  const targetPhotos = Math.max(1, Math.min(analyses.length, primarySlots));
  const photoUsage = clamp01(usedPhotos / targetPhotos);

  const breakdown: ScoreBreakdown = {
    orientation,
    resolution,
    colorDiversity,
    brightnessBalance,
    templateVariety: variety,
    photoUsage,
  };
  const score =
    0.3 * orientation +
    0.22 * resolution +
    0.18 * colorDiversity +
    0.12 * brightnessBalance +
    0.12 * variety +
    0.06 * photoUsage;

  return { score: clamp01(score), breakdown };
}

export function toVariant(
  candidate: LayoutCandidate,
  analyses: PhotoAnalysis[],
  profile: PrintProfile,
  index: number,
): LayoutVariant {
  const { score, breakdown } = scoreCandidate(candidate, analyses, profile);
  return { id: `layout-${index}`, candidate, score, breakdown };
}
