import type { PrintProfile } from '@/types/print';
import type { PhotoAnalysis } from '@/core/photo-analysis/photoAnalyzer';
import { computeCrop } from './cropEngine';
import { generateCandidates, slotSizeMm } from './layoutGenerator';
import { scoreCandidate, toVariant } from './layoutScorer';
import type { LayoutCandidate, LayoutPagePlan, LayoutVariant } from './templateTypes';

export interface VariantInput {
  analyses: PhotoAnalysis[];
  profile: PrintProfile;
  firstMonth: number;
  seed: number;
  candidateCount?: number;
  top?: number;
}

function cloneCandidate(candidate: LayoutCandidate): LayoutCandidate {
  return {
    seed: candidate.seed,
    pages: candidate.pages.map((page) => ({
      ...page,
      slots: page.slots.map((slot) => ({
        ...slot,
        slot: { ...slot.slot },
        focus: { ...slot.focus },
        crop: { ...slot.crop, rect: { ...slot.crop.rect } },
      })),
    })),
  };
}

function signature(candidate: LayoutCandidate): string {
  return candidate.pages
    .map(
      (page) =>
        `${page.role}:${page.month ?? ''}:${page.templateId}:${page.slots
          .map((slot) => slot.photoId)
          .join(',')}`,
    )
    .join('|');
}

function recomputeSlot(
  page: LayoutPagePlan,
  analyses: PhotoAnalysis[],
  profile: PrintProfile,
  ribbon: boolean,
) {
  const slot = page.slots[0];
  if (!slot) return;
  const analysis = analyses.find((item) => item.id === slot.photoId);
  if (!analysis) return;
  const size = slotSizeMm(profile, slot.slot, ribbon);
  slot.focus = analysis.focus;
  slot.crop = computeCrop({
    photo: analysis,
    frameAspect: size.w / size.h,
    frameWidthMm: size.w,
    frameHeightMm: size.h,
    focus: slot.focus,
  });
}

function monthPageIndexes(candidate: LayoutCandidate): number[] {
  return candidate.pages
    .map((page, index) => ({ page, index }))
    .filter(({ page }) => page.role === 'month' || page.role === 'ribbon')
    .map(({ index }) => index);
}

function hillClimb(
  start: LayoutCandidate,
  analyses: PhotoAnalysis[],
  profile: PrintProfile,
  iterations = 220,
): LayoutCandidate {
  let best = cloneCandidate(start);
  let bestScore = scoreCandidate(best, analyses, profile).score;
  const monthIndexes = monthPageIndexes(best);
  const ribbon = best.pages.some((page) => page.role === 'ribbon');
  let random = start.seed >>> 0;
  const next = () => {
    random = (random * 1664525 + 1013904223) >>> 0;
    return random / 4294967296;
  };

  for (let step = 0; step < iterations; step += 1) {
    if (monthIndexes.length < 2) break;
    const candidate = cloneCandidate(best);
    const a = monthIndexes[Math.floor(next() * monthIndexes.length)]!;
    const b = monthIndexes[Math.floor(next() * monthIndexes.length)]!;
    if (a === b) continue;
    const pageA = candidate.pages[a]!;
    const pageB = candidate.pages[b]!;
    const slotA = pageA.slots[0];
    const slotB = pageB.slots[0];
    if (!slotA || !slotB) continue;

    const photoA = slotA.photoId;
    slotA.photoId = slotB.photoId;
    slotB.photoId = photoA;

    recomputeSlot(pageA, analyses, profile, ribbon);
    recomputeSlot(pageB, analyses, profile, ribbon);

    const score = scoreCandidate(candidate, analyses, profile).score;
    if (score > bestScore + 1e-6) {
      best = candidate;
      bestScore = score;
    }
  }

  return best;
}

/**
 * Generates candidates, refines the strongest ones and returns the best
 * distinct variants for the user to choose from.
 */
export function generateLayoutVariants(input: VariantInput): LayoutVariant[] {
  if (!input.analyses.length) return [];
  const candidates = generateCandidates({
    analyses: input.analyses,
    profile: input.profile,
    firstMonth: input.firstMonth,
    seed: input.seed,
    candidateCount: input.candidateCount ?? 12,
  });

  const scored = candidates
    .map((candidate, index) => toVariant(candidate, input.analyses, input.profile, index))
    .sort((a, b) => b.score - a.score);

  const refined = scored
    .slice(0, 3)
    .map((variant, index) =>
      toVariant(
        hillClimb(variant.candidate, input.analyses, input.profile),
        input.analyses,
        input.profile,
        scored.length + index,
      ),
    );

  const pool = [...refined, ...scored].sort((a, b) => b.score - a.score);
  const seen = new Set<string>();
  const result: LayoutVariant[] = [];
  for (const variant of pool) {
    const key = signature(variant.candidate);
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(variant);
    if (result.length >= (input.top ?? 4)) break;
  }
  return result;
}
