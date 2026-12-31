import type { BadgeStyle, CalendarLayout } from '@/types/calendar';
import type { PrintProfile } from '@/types/print';
import { clamp } from '@/lib/utils';
import { CALENDAR_STYLES, styleCalendarLayout, type StyleDef, type StyleId } from './styles';

export interface DesignRequest {
  profile: PrintProfile;
  seed: number;
  /** Share of landscape photos in the project, 0..1. */
  landscapePhotoShare?: number;
  photoCount?: number;
}

export interface GeneratedDesign {
  styleId: StyleId;
  calendarLayout: CalendarLayout;
  recipeId: string;
  seed: number;
}

interface DesignRecipe {
  id: string;
  styles: StyleId[];
  badgeStyles: BadgeStyle[];
  fonts: string[];
  layout: Partial<CalendarLayout>;
  photoBias?: 'portrait' | 'landscape';
  pageBias?: 'portrait' | 'landscape';
}

const SERIF = "'PCS Playfair', 'Times New Roman', serif";
const LORA = "'PCS Lora', Georgia, serif";
const SANS = "Nunito, 'Segoe UI', Arial, sans-serif";
const GROTESK = "'PCS Montserrat', sans-serif";
const ROUND = "'PCS Rubik', sans-serif";
const HAND = "'PCS Caveat', 'Comic Sans MS', 'PCS Emoji', cursive";

const RECIPES: DesignRecipe[] = [
  {
    id: 'editorial-airy',
    styles: ['classic', 'mono'],
    badgeStyles: ['underline', 'bar', 'pill', 'slant', 'cut', 'markerHighlight'],
    fonts: [SERIF, LORA, SANS],
    layout: { fontScale: 1.02, showGridLines: false, rowGapMm: 1 },
    pageBias: 'portrait',
  },
  {
    id: 'sunny-collage',
    styles: ['warm', 'bold'],
    badgeStyles: ['brush', 'brushRough', 'brushRound', 'brushSplash', 'markerScribble', 'tag'],
    fonts: [SANS, ROUND],
    layout: { fontScale: 1.06, showGridLines: false, rowGapMm: 1.2 },
    photoBias: 'landscape',
  },
  {
    id: 'botanical-calm',
    styles: ['botanical', 'pastel'],
    badgeStyles: ['outline', 'brushWatercolor', 'leaf', 'wave', 'underline'],
    fonts: [LORA, SERIF],
    layout: { fontScale: 0.98, showGridLines: true, rowGapMm: 0.8 },
    photoBias: 'portrait',
  },
  {
    id: 'family-scrapbook',
    styles: ['family', 'warm'],
    badgeStyles: ['tag', 'torn', 'stamp', 'ticket', 'banner', 'markerBox'],
    fonts: [LORA, HAND],
    layout: {
      fontScale: 1.02,
      showGridLines: true,
      outlineEvents: true,
      notesFontFamily: HAND,
    },
  },
  {
    id: 'mono-poster',
    styles: ['mono', 'classic'],
    badgeStyles: ['bar', 'hexagon', 'arrow', 'slant', 'markerTwo'],
    fonts: [GROTESK, SANS, SERIF],
    layout: { fontScale: 1.08, showGridLines: true, fontBold: true },
    pageBias: 'landscape',
  },
  {
    id: 'bold-type',
    styles: ['bold', 'mono'],
    badgeStyles: ['brushDry', 'brushDouble', 'bar', 'flag', 'markerLoop'],
    fonts: [GROTESK, ROUND, SANS],
    layout: {
      fontScale: 1.12,
      showGridLines: false,
      fontBold: true,
      badgeBold: true,
    },
    photoBias: 'landscape',
  },
  {
    id: 'soft-pastel',
    styles: ['pastel', 'botanical'],
    badgeStyles: ['rounded', 'pill', 'brushWatercolor', 'bubble', 'wave'],
    fonts: [ROUND, SANS, LORA],
    layout: { fontScale: 1, showGridLines: false, rowGapMm: 0.6 },
    photoBias: 'portrait',
  },
  {
    id: 'classic-minimal',
    styles: ['classic', 'mono', 'pastel'],
    badgeStyles: ['shadow', 'underline', 'ribbon', 'double', 'cut'],
    fonts: [SERIF, LORA],
    layout: { fontScale: 0.96, showGridLines: false },
    pageBias: 'portrait',
  },
];

function random(seed: number): () => number {
  let state = Math.abs(Math.floor(seed)) % 2147483647;
  if (state <= 0) state += 2147483646;
  return () => {
    state = (state * 16807) % 2147483647;
    return (state - 1) / 2147483646;
  };
}

function preferredStyles(photoBias: 'portrait' | 'landscape' | 'none'): StyleId[] {
  if (photoBias === 'landscape') return ['warm', 'bold', 'classic'];
  if (photoBias === 'portrait') return ['botanical', 'family', 'pastel'];
  return ['mono', 'classic', 'pastel'];
}

function photoBiasOf(request: DesignRequest): 'portrait' | 'landscape' | 'none' {
  if (!request.photoCount || request.landscapePhotoShare === undefined) return 'none';
  return request.landscapePhotoShare >= 0.55 ? 'landscape' : 'portrait';
}

export function generateDesign(request: DesignRequest): GeneratedDesign {
  const seed = Math.abs(Math.floor(request.seed)) || 1;
  const rng = random(seed);
  const photoBias = photoBiasOf(request);
  const preferred = preferredStyles(photoBias);
  const portraitPage = request.profile.pageTrimMm.h >= request.profile.pageTrimMm.w;
  const pageBias = portraitPage ? 'portrait' : 'landscape';

  const scored = RECIPES.map((recipe) => {
    let score = rng() * 1.4;
    if (recipe.styles.some((style) => preferred.includes(style))) score += 2.2;
    if (!recipe.photoBias || recipe.photoBias === photoBias) score += 0.8;
    if (!recipe.pageBias || recipe.pageBias === pageBias) score += 0.9;
    if (request.photoCount === 0 && recipe.styles.includes('mono')) score += 0.4;
    return { recipe, score };
  }).sort((a, b) => b.score - a.score);

  const recipe = scored[0]!.recipe;
  const styleChoice =
    recipe.styles.find((style) => preferred.includes(style)) ??
    recipe.styles[Math.floor(rng() * recipe.styles.length)] ??
    'classic';
  const style: StyleDef =
    CALENDAR_STYLES.find((item) => item.id === styleChoice) ?? CALENDAR_STYLES[0]!;
  const base = styleCalendarLayout(style.id);
  const jitter = (range: number) => (rng() * 2 - 1) * range;
  const badgeStyle =
    recipe.badgeStyles[Math.floor(rng() * recipe.badgeStyles.length)] ?? base.badgeStyle;

  const calendarLayout: CalendarLayout = {
    ...base,
    ...recipe.layout,
    scaleX: clamp(base.scaleX + jitter(0.04), 0.4, 3),
    scaleY: clamp(base.scaleY + jitter(0.04), 0.4, 3),
    offsetX: clamp((recipe.layout.offsetX ?? base.offsetX) + jitter(0.012), -1, 1),
    offsetY: clamp((recipe.layout.offsetY ?? base.offsetY) + jitter(0.012), -1, 1),
    fontFamily: recipe.fonts[Math.floor(rng() * recipe.fonts.length)] ?? base.fontFamily,
    badgeStyle,
    badgeOffsetX: clamp((base.badgeOffsetX ?? 0) + jitter(0.01), -1, 1),
    badgeOffsetY: clamp((base.badgeOffsetY ?? 0) + jitter(0.01), -1, 1),
    offsetLimited: false,
    fullPage: false,
  };

  return { styleId: style.id, calendarLayout, recipeId: recipe.id, seed };
}
