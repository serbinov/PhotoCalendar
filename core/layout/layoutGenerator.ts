import type { PrintProfile } from '@/types/print';
import type { FocusPoint, PhotoAnalysis } from '@/core/photo-analysis/photoAnalyzer';
import { computeCrop, orientationFit, resolutionScore } from './cropEngine';
import { templatesForRole } from './templateLibrary';
import { contentRect } from '@/core/print/printGeometry';
import type {
  LayoutCandidate,
  LayoutPagePlan,
  LayoutTemplate,
  NormBox,
  SlotPlacement,
} from './templateTypes';

export interface GenerateInput {
  analyses: PhotoAnalysis[];
  profile: PrintProfile;
  firstMonth: number;
  seed: number;
  candidateCount?: number;
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle<T>(items: T[], random: () => number): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [copy[i], copy[j]] = [copy[j]!, copy[i]!];
  }
  return copy;
}

export function slotSizeMm(
  profile: PrintProfile,
  box: NormBox,
  ribbon = false,
): { w: number; h: number } {
  const content = contentRect(profile, ribbon ? 'ribbon' : 'month');
  return { w: box.w * content.w, h: box.h * content.h };
}

function photoForBox(
  analyses: PhotoAnalysis[],
  box: NormBox,
  profile: PrintProfile,
  random: () => number,
  used: Set<string>,
  ribbon = false,
): PhotoAnalysis | undefined {
  if (!analyses.length) return undefined;
  const size = slotSizeMm(profile, box, ribbon);
  const frameAspect = size.w / size.h;
  const available = analyses.filter((analysis) => !used.has(analysis.id));
  const pool = available.length ? available : analyses;
  const ranked = pool
    .map((analysis) => {
      const fit = orientationFit(analysis.aspect, frameAspect);
      const ppi = resolutionScore(analysis.width / (size.w / 25.4));
      const quality = analysis.qualityScore;
      const exposure = 1 - Math.abs(analysis.brightness - 0.55) * 1.5;
      return { analysis, score: 0.45 * fit + 0.25 * ppi + 0.2 * quality + 0.1 * exposure };
    })
    .sort((a, b) => b.score - a.score);

  const top = ranked.slice(0, 3);
  const roll = random();
  const picked = roll < 0.55 ? top[0] : roll < 0.85 ? (top[1] ?? top[0]) : (top[2] ?? top[0]);
  return picked?.analysis;
}

function placementFor(
  analysis: PhotoAnalysis,
  box: NormBox,
  profile: PrintProfile,
  ribbon: boolean,
  focusOverride?: FocusPoint,
): SlotPlacement {
  const size = slotSizeMm(profile, box, ribbon);
  const focus = focusOverride ?? analysis.focus;
  const crop = computeCrop({
    photo: analysis,
    frameAspect: size.w / size.h,
    frameWidthMm: size.w,
    frameHeightMm: size.h,
    focus,
  });
  return {
    photoId: analysis.id,
    slot: box,
    focus,
    crop,
  };
}

function chooseTemplate(
  templates: LayoutTemplate[],
  recent: string[],
  random: () => number,
): LayoutTemplate {
  const fresh = templates.filter(
    (template) =>
      template.id !== recent[recent.length - 1] &&
      !(
        recent.length >= 2 &&
        recent[recent.length - 1] === recent[recent.length - 2] &&
        template.id === recent[recent.length - 1]
      ),
  );
  const pool = fresh.length ? fresh : templates;
  return pool[Math.floor(random() * pool.length)] as LayoutTemplate;
}

interface BuildContext {
  analyses: PhotoAnalysis[];
  profile: PrintProfile;
  firstMonth: number;
  random: () => number;
  focusById: Map<string, FocusPoint>;
}

function buildMonthPages(
  ctx: BuildContext,
  role: 'month' | 'ribbon',
  exclude: Set<string> = new Set(),
): LayoutPagePlan[] {
  const aspect = role === 'ribbon' ? 2 : ctx.profile.pageTrimMm.w / ctx.profile.pageTrimMm.h;
  const templates = templatesForRole(role, aspect);
  const used = new Set(exclude);
  const pages: LayoutPagePlan[] = [];
  const recent: string[] = [];

  for (let index = 0; index < 12; index += 1) {
    const template = chooseTemplate(templates, recent, ctx.random);
    recent.push(template.id);
    const box = template.slots[0]!;
    const analysis = photoForBox(
      ctx.analyses,
      box,
      ctx.profile,
      ctx.random,
      used,
      role === 'ribbon',
    );
    if (!analysis) {
      pages.push({
        role,
        month: (ctx.firstMonth + index) % 12,
        templateId: template.id,
        slots: [],
      });
      continue;
    }
    used.add(analysis.id);
    pages.push({
      role,
      month: (ctx.firstMonth + index) % 12,
      templateId: template.id,
      slots: [
        placementFor(analysis, box, ctx.profile, role === 'ribbon', ctx.focusById.get(analysis.id)),
      ],
    });
  }
  return pages;
}

function buildCoverPage(ctx: BuildContext): LayoutPagePlan {
  const templates = templatesForRole('cover', ctx.profile.pageTrimMm.w / ctx.profile.pageTrimMm.h);
  const template = templates[Math.floor(ctx.random() * templates.length)] as LayoutTemplate;
  const box = template.slots[0]!;
  const reserved = new Set<string>();
  const coverPool = ctx.analyses;
  const cover = photoForBox(coverPool, box, ctx.profile, () => 0.1, reserved);
  return {
    role: 'cover',
    templateId: template.id,
    slots: cover ? [placementFor(cover, box, ctx.profile, false, ctx.focusById.get(cover.id))] : [],
  };
}

function buildFinalPage(ctx: BuildContext, exclude: Set<string>): LayoutPagePlan {
  const template = templatesForRole('final', 0.7)[0]!;
  const box = template.slots[0]!;
  const analysis = photoForBox(ctx.analyses, box, ctx.profile, () => 0.4, exclude);
  return {
    role: 'final',
    templateId: template.id,
    slots: analysis
      ? [placementFor(analysis, box, ctx.profile, false, ctx.focusById.get(analysis.id))]
      : [],
  };
}

export function buildCandidate(
  analyses: PhotoAnalysis[],
  profile: PrintProfile,
  firstMonth: number,
  seed: number,
  focusById: Map<string, FocusPoint> = new Map(),
): LayoutCandidate {
  const random = mulberry32(seed);
  const ctx: BuildContext = {
    analyses: shuffle(analyses, random),
    profile,
    firstMonth,
    random,
    focusById,
  };
  const kinds = new Set(profile.components.map((component) => component.kind));
  const pages: LayoutPagePlan[] = [];

  if (kinds.has('base') && kinds.has('ribbon')) {
    const base = templatesForRole('base', 1)[0]!;
    pages.push({ role: 'base', templateId: base.id, slots: [] });
    pages.push(...buildMonthPages(ctx, 'ribbon'));
    return { pages, seed };
  }

  const cover = profile.block.hasCover ? buildCoverPage(ctx) : undefined;
  const coverIds = new Set(cover ? cover.slots.map((slot) => slot.photoId) : []);
  const monthPages = buildMonthPages(ctx, 'month', coverIds);
  const monthPhotoIds = new Set(
    monthPages.flatMap((page) => page.slots.map((slot) => slot.photoId)),
  );

  if (cover) pages.push(cover);
  pages.push(...monthPages);
  if (profile.block.hasFinal) pages.push(buildFinalPage(ctx, monthPhotoIds));
  return { pages, seed };
}

/** Generates several deterministic candidates with different seeds. */
export function generateCandidates(input: GenerateInput): LayoutCandidate[] {
  const count = input.candidateCount ?? 12;
  return Array.from({ length: count }, (_, index) =>
    buildCandidate(input.analyses, input.profile, input.firstMonth, input.seed + index * 7919),
  );
}
