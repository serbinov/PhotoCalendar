import { PAGE_FORMATS } from './formats';
import { DESK_TENT_RULES, DESK_TENT_SPECS, deskTentSpec, type DeskTentSpec } from './deskTentSpecs';
import { withCalendarMinimums } from './printShops';
import type { PrintComponent, PrintFamily, PrintProfile, SizeMm } from '@/types/print';
import { clampCustomSize, customProfileId, parseCustomProfileId } from './customProfile';

function months(size: { w: number; h: number }): PrintComponent {
  return { kind: 'month', labelKey: 'print.component.month', trimMm: size, copies: 1 };
}

function cover(size: { w: number; h: number }): PrintComponent {
  return { kind: 'cover', labelKey: 'print.component.cover', trimMm: size, copies: 1 };
}

function final(size: { w: number; h: number }): PrintComponent {
  return { kind: 'final', labelKey: 'print.component.final', trimMm: size, copies: 1 };
}

function backing(size: { w: number; h: number }, dielineRef?: string): PrintComponent {
  return {
    kind: 'backing',
    labelKey: 'print.component.backing',
    trimMm: size,
    copies: 1,
    ...(dielineRef ? { dielineRef } : {}),
  };
}

const FLIP_BLOCK = {
  months: 12,
  sided: 1,
  hasCover: true,
  hasFinal: true,
  hasBacking: true,
} as const;
const POSTER_BLOCK = {
  months: 12,
  sided: 1,
  hasCover: false,
  hasFinal: false,
  hasBacking: false,
} as const;

const DESK_TENT_BLOCK = {
  months: 12,
  sided: 1,
  hasCover: true,
  hasFinal: false,
  hasBacking: true,
} as const;

function deskTentProfile(spec: DeskTentSpec): PrintProfile {
  return {
    id: spec.id,
    family: 'desk',
    nameKey: `print.profile.${spec.id}`,
    construction: 'desk-tent',
    components: [
      cover(spec.blockMm),
      months(spec.blockMm),
      {
        kind: 'backing',
        labelKey: 'print.component.base',
        trimMm: spec.frontMm,
        foldBottomMm: spec.depthMm,
        copies: 1,
      },
    ],
    pageTrimMm: spec.blockMm,
    bleedMm: DESK_TENT_RULES.bleedMm,
    safeMm: DESK_TENT_RULES.safeMm,
    bindingEdgeMm: DESK_TENT_RULES.springMm,
    bindingSafeMm: DESK_TENT_RULES.springMm,
    productMm: { w: spec.frontMm.w, h: spec.frontMm.h, d: spec.depthMm },
    padAreaMm: {
      w: spec.blockMm.w,
      h: spec.blockMm.h,
      x: DESK_TENT_RULES.sideMm,
      y: DESK_TENT_RULES.lipMm,
    },
    deskTentSpecId: spec.id,
    block: { ...DESK_TENT_BLOCK },
    colorMode: 'rgb-preview',
    previewRef: `/templates/previews/${spec.id}.svg`,
    mockup: 'wire-desk',
    popularity: 90,
    paperWeightGsm: [DESK_TENT_RULES.backingPaperGsm[0], DESK_TENT_RULES.backingPaperGsm[1]],
    mvp: true,
  };
}

const SHEET_PROFILES: PrintProfile[] = [
  {
    id: 'flip-a6-portrait-wall',
    family: 'flip',
    nameKey: 'print.profile.flip-a6-portrait-wall',
    construction: 'wall-rigel',
    components: [
      cover(PAGE_FORMATS['a6-portrait']),
      months(PAGE_FORMATS['a6-portrait']),
      final(PAGE_FORMATS['a6-portrait']),
      backing(PAGE_FORMATS['a6-portrait']),
    ],
    pageTrimMm: PAGE_FORMATS['a6-portrait'],
    bleedMm: 2,
    safeMm: 3,
    bindingEdgeMm: 8,
    bindingSafeMm: 8,
    backSheetExtraMm: 20,
    block: { ...FLIP_BLOCK },
    colorMode: 'rgb-preview',
    previewRef: '/templates/previews/flip-a6-portrait-wall.svg',
    mockup: 'wall-rigel',
    popularity: 72,
    paperWeightGsm: [250, 300],
    mvp: true,
  },
  {
    id: 'flip-a5-portrait-wall',
    family: 'flip',
    nameKey: 'print.profile.flip-a5-portrait-wall',
    construction: 'wall-rigel',
    components: [
      cover(PAGE_FORMATS['a5-portrait']),
      months(PAGE_FORMATS['a5-portrait']),
      final(PAGE_FORMATS['a5-portrait']),
      backing(PAGE_FORMATS['a5-portrait']),
    ],
    pageTrimMm: PAGE_FORMATS['a5-portrait'],
    bleedMm: 2,
    safeMm: 4,
    bindingEdgeMm: 10,
    bindingSafeMm: 10,
    backSheetExtraMm: 25,
    block: { ...FLIP_BLOCK },
    colorMode: 'rgb-preview',
    previewRef: '/templates/previews/flip-a5-portrait-wall.svg',
    mockup: 'wall-rigel',
    popularity: 94,
    paperWeightGsm: [250, 300],
    mvp: true,
  },
  {
    id: 'flip-a4-portrait-wall',
    family: 'flip',
    nameKey: 'print.profile.flip-a4-portrait-wall',
    construction: 'wall-rigel',
    components: [
      cover(PAGE_FORMATS['a4-portrait']),
      months(PAGE_FORMATS['a4-portrait']),
      final(PAGE_FORMATS['a4-portrait']),
      backing(PAGE_FORMATS['a4-portrait']),
    ],
    pageTrimMm: PAGE_FORMATS['a4-portrait'],
    bleedMm: 3,
    safeMm: 5,
    bindingEdgeMm: 12,
    bindingSafeMm: 12,
    backSheetExtraMm: 30,
    block: { ...FLIP_BLOCK },
    colorMode: 'rgb-preview',
    previewRef: '/templates/previews/flip-a4-portrait-wall.svg',
    mockup: 'wall-rigel',
    popularity: 100,
    paperWeightGsm: [250, 300],
    mvp: true,
  },
  {
    id: 'flip-a4-landscape-wall',
    family: 'flip',
    nameKey: 'print.profile.flip-a4-landscape-wall',
    construction: 'wall-rigel',
    components: [
      cover(PAGE_FORMATS['a4-landscape']),
      months(PAGE_FORMATS['a4-landscape']),
      final(PAGE_FORMATS['a4-landscape']),
      backing(PAGE_FORMATS['a4-landscape']),
    ],
    pageTrimMm: PAGE_FORMATS['a4-landscape'],
    bleedMm: 3,
    safeMm: 5,
    bindingEdgeMm: 12,
    bindingSafeMm: 12,
    backSheetExtraMm: 30,
    block: { ...FLIP_BLOCK },
    colorMode: 'rgb-preview',
    previewRef: '/templates/previews/flip-a4-landscape-wall.svg',
    mockup: 'wall-rigel',
    popularity: 95,
    paperWeightGsm: [250, 300],
    mvp: true,
  },
  {
    id: 'flip-a3-portrait-wall',
    family: 'flip',
    nameKey: 'print.profile.flip-a3-portrait-wall',
    construction: 'wall-rigel',
    components: [
      cover(PAGE_FORMATS['a3-portrait']),
      months(PAGE_FORMATS['a3-portrait']),
      final(PAGE_FORMATS['a3-portrait']),
      backing(PAGE_FORMATS['a3-portrait']),
    ],
    pageTrimMm: PAGE_FORMATS['a3-portrait'],
    bleedMm: 3,
    safeMm: 5,
    bindingEdgeMm: 14,
    bindingSafeMm: 14,
    backSheetExtraMm: 30,
    block: { ...FLIP_BLOCK },
    colorMode: 'rgb-preview',
    previewRef: '/templates/previews/flip-a3-portrait-wall.svg',
    mockup: 'wall-rigel',
    popularity: 90,
    paperWeightGsm: [200, 250],
    mvp: true,
  },
  {
    id: 'flip-a3-landscape-wall',
    family: 'flip',
    nameKey: 'print.profile.flip-a3-landscape-wall',
    construction: 'wall-rigel',
    components: [
      cover(PAGE_FORMATS['a3-landscape']),
      months(PAGE_FORMATS['a3-landscape']),
      final(PAGE_FORMATS['a3-landscape']),
      backing(PAGE_FORMATS['a3-landscape']),
    ],
    pageTrimMm: PAGE_FORMATS['a3-landscape'],
    bleedMm: 3,
    safeMm: 5,
    bindingEdgeMm: 14,
    bindingSafeMm: 14,
    backSheetExtraMm: 30,
    block: { ...FLIP_BLOCK },
    colorMode: 'rgb-preview',
    previewRef: '/templates/previews/flip-a3-landscape-wall.svg',
    mockup: 'wall-rigel',
    popularity: 85,
    paperWeightGsm: [200, 250],
    mvp: true,
  },
  {
    id: 'flip-square-200-wall',
    family: 'flip',
    nameKey: 'print.profile.flip-square-200-wall',
    construction: 'wall-rigel',
    components: [
      cover(PAGE_FORMATS['square-200']),
      months(PAGE_FORMATS['square-200']),
      final(PAGE_FORMATS['square-200']),
      backing(PAGE_FORMATS['square-200']),
    ],
    pageTrimMm: PAGE_FORMATS['square-200'],
    bleedMm: 3,
    safeMm: 5,
    bindingEdgeMm: 12,
    bindingSafeMm: 12,
    block: { ...FLIP_BLOCK },
    colorMode: 'rgb-preview',
    previewRef: '/templates/previews/flip-square-200-wall.svg',
    mockup: 'wall-rigel',
    popularity: 75,
    paperWeightGsm: [250, 300],
    mvp: true,
  },
  {
    id: 'flip-square-300-wall',
    family: 'flip',
    nameKey: 'print.profile.flip-square-300-wall',
    construction: 'wall-rigel',
    components: [
      cover(PAGE_FORMATS['square-300']),
      months(PAGE_FORMATS['square-300']),
      final(PAGE_FORMATS['square-300']),
      backing(PAGE_FORMATS['square-300']),
    ],
    pageTrimMm: PAGE_FORMATS['square-300'],
    bleedMm: 3,
    safeMm: 5,
    bindingEdgeMm: 13,
    bindingSafeMm: 13,
    block: { ...FLIP_BLOCK },
    colorMode: 'rgb-preview',
    previewRef: '/templates/previews/flip-square-300-wall.svg',
    mockup: 'wall-rigel',
    popularity: 72,
    paperWeightGsm: [250, 300],
    mvp: true,
  },
  {
    id: 'flip-a2-portrait-wall',
    family: 'flip',
    nameKey: 'print.profile.flip-a2-portrait-wall',
    construction: 'wall-rigel',
    components: [
      cover(PAGE_FORMATS['a2-portrait']),
      months(PAGE_FORMATS['a2-portrait']),
      final(PAGE_FORMATS['a2-portrait']),
      backing(PAGE_FORMATS['a2-portrait']),
    ],
    pageTrimMm: PAGE_FORMATS['a2-portrait'],
    bleedMm: 3,
    safeMm: 6,
    bindingEdgeMm: 16,
    bindingSafeMm: 16,
    backSheetExtraMm: 30,
    block: { ...FLIP_BLOCK },
    colorMode: 'rgb-preview',
    previewRef: '/templates/previews/flip-a2-portrait-wall.svg',
    mockup: 'wall-rigel',
    popularity: 65,
    paperWeightGsm: [200, 250],
    mvp: true,
  },
  {
    id: 'flip-desk-house-210x135',
    family: 'flip',
    nameKey: 'print.profile.flip-desk-house-210x135',
    construction: 'wire-desk',
    components: [
      cover(PAGE_FORMATS['house-210x135']),
      months(PAGE_FORMATS['desk-210x99']),
      final(PAGE_FORMATS['desk-210x99']),
      backing(PAGE_FORMATS['desk-210x99']),
    ],
    pageTrimMm: PAGE_FORMATS['house-210x135'],
    bleedMm: 3,
    safeMm: 4,
    bindingEdgeMm: 10,
    bindingSafeMm: 15,
    backSheetExtraMm: 30,
    productMm: { w: 210, h: 135, d: 80 },
    padAreaMm: { w: 210, h: 99, x: 0, y: 36 },
    block: { ...FLIP_BLOCK },
    colorMode: 'rgb-preview',
    previewRef: '/templates/previews/flip-desk-house-210x135.svg',
    mockup: 'wire-desk',
    popularity: 80,
    paperWeightGsm: [250, 300],
    mvp: true,
  },
  {
    id: 'flip-slim-desk-297x102',
    family: 'flip',
    nameKey: 'print.profile.flip-slim-desk-297x102',
    construction: 'wire-desk',
    components: [
      cover(PAGE_FORMATS['slim-297x102']),
      months(PAGE_FORMATS['slim-297x102']),
      final(PAGE_FORMATS['slim-297x102']),
      backing(PAGE_FORMATS['slim-297x102']),
    ],
    pageTrimMm: PAGE_FORMATS['slim-297x102'],
    bleedMm: 3,
    safeMm: 4,
    bindingEdgeMm: 10,
    bindingSafeMm: 15,
    backSheetExtraMm: 30,
    block: { ...FLIP_BLOCK },
    colorMode: 'rgb-preview',
    previewRef: '/templates/previews/flip-slim-desk-297x102.svg',
    mockup: 'wire-desk',
    popularity: 68,
    paperWeightGsm: [250, 300],
    mvp: true,
  },
  ...DESK_TENT_SPECS.map(deskTentProfile),
  {
    id: 'pyramid-base-ribbon',
    family: 'desk',
    nameKey: 'print.profile.pyramid-base-ribbon',
    construction: 'base-ribbon',
    components: [
      { kind: 'base', labelKey: 'print.component.base', trimMm: { w: 200, h: 100 }, copies: 1 },
      { kind: 'ribbon', labelKey: 'print.component.ribbon', trimMm: { w: 200, h: 100 }, copies: 1 },
    ],
    ribbonSequence: 'jan-dec',
    pageTrimMm: { w: 200, h: 100 },
    bleedMm: 3,
    safeMm: 3,
    bindingEdgeMm: 10,
    bindingSafeMm: 15,
    dielineRef: '/templates/dielines/pyramid-base.svg',
    block: { months: 12, sided: 1, hasCover: true, hasFinal: false, hasBacking: false },
    colorMode: 'rgb-preview',
    previewRef: '/templates/previews/pyramid-base-ribbon.svg',
    mockup: 'base-ribbon',
    popularity: 98,
    paperWeightGsm: [250, 350],
    mvp: true,
  },
  {
    id: 'pyramid-tetra-147x127',
    family: 'desk',
    nameKey: 'print.profile.pyramid-tetra-147x127',
    construction: 'tetra',
    components: [
      {
        kind: 'base',
        labelKey: 'print.component.base',
        trimMm: PAGE_FORMATS['tetra-147x127'],
        copies: 1,
      },
    ],
    ribbonSequence: 'quarters',
    pageTrimMm: PAGE_FORMATS['tetra-147x127'],
    bleedMm: 3,
    safeMm: 3,
    dielineRef: '/templates/dielines/tetra.svg',
    block: { months: 12, sided: 1, hasCover: false, hasFinal: false, hasBacking: false },
    colorMode: 'rgb-preview',
    previewRef: '/templates/previews/pyramid-tetra-147x127.svg',
    mockup: 'folded-tetra',
    popularity: 70,
    paperWeightGsm: [250, 350],
    mvp: true,
  },
  {
    id: 'pyramid-tetra-150x130',
    family: 'desk',
    nameKey: 'print.profile.pyramid-tetra-150x130',
    construction: 'tetra',
    components: [
      {
        kind: 'base',
        labelKey: 'print.component.base',
        trimMm: PAGE_FORMATS['tetra-150x130'],
        copies: 1,
      },
    ],
    ribbonSequence: 'quarters',
    pageTrimMm: PAGE_FORMATS['tetra-150x130'],
    bleedMm: 3,
    safeMm: 3,
    dielineRef: '/templates/dielines/tetra-egypt.svg',
    block: { months: 12, sided: 1, hasCover: false, hasFinal: false, hasBacking: false },
    colorMode: 'rgb-preview',
    previewRef: '/templates/previews/pyramid-tetra-150x130.svg',
    mockup: 'folded-tetra',
    popularity: 55,
    paperWeightGsm: [250, 350],
    mvp: true,
  },
  {
    id: 'pyramid-house-200x100',
    family: 'desk',
    nameKey: 'print.profile.pyramid-house-200x100',
    construction: 'tent-house',
    components: [
      {
        kind: 'base',
        labelKey: 'print.component.base',
        trimMm: PAGE_FORMATS['house-200x100'],
        copies: 1,
      },
    ],
    pageTrimMm: PAGE_FORMATS['house-200x100'],
    bleedMm: 3,
    safeMm: 3,
    productMm: { w: 200, h: 100, d: 70 },
    dielineRef: '/templates/dielines/tent-house.svg',
    block: { months: 12, sided: 1, hasCover: false, hasFinal: false, hasBacking: false },
    colorMode: 'rgb-preview',
    previewRef: '/templates/previews/pyramid-house-200x100.svg',
    mockup: 'tent-house',
    popularity: 60,
    paperWeightGsm: [250, 350],
    mvp: true,
  },
  {
    id: 'poster-a3-year',
    family: 'poster',
    nameKey: 'print.profile.poster-a3-year',
    construction: 'poster',
    components: [
      {
        kind: 'poster',
        labelKey: 'print.component.poster',
        trimMm: PAGE_FORMATS['a3-portrait'],
        copies: 1,
      },
    ],
    pageTrimMm: PAGE_FORMATS['a3-portrait'],
    bleedMm: 3,
    safeMm: 5,
    block: { ...POSTER_BLOCK },
    colorMode: 'rgb-preview',
    previewRef: '/templates/previews/poster-a3-year.svg',
    mockup: 'poster',
    popularity: 88,
    paperWeightGsm: [200, 250],
    mvp: true,
  },
  {
    id: 'poster-a0-year',
    family: 'poster',
    nameKey: 'print.profile.poster-a0-year',
    construction: 'poster',
    components: [
      {
        kind: 'poster',
        labelKey: 'print.component.poster',
        trimMm: PAGE_FORMATS['a0-portrait'],
        copies: 1,
      },
    ],
    pageTrimMm: PAGE_FORMATS['a0-portrait'],
    bleedMm: 3,
    safeMm: 8,
    block: { ...POSTER_BLOCK },
    colorMode: 'rgb-preview',
    previewRef: '/templates/previews/poster-a0-year.svg',
    mockup: 'poster',
    popularity: 52,
    paperWeightGsm: [200, 250],
    mvp: false,
  },
  {
    id: 'poster-a1-year',
    family: 'poster',
    nameKey: 'print.profile.poster-a1-year',
    construction: 'poster',
    components: [
      {
        kind: 'poster',
        labelKey: 'print.component.poster',
        trimMm: PAGE_FORMATS['a1-portrait'],
        copies: 1,
      },
    ],
    pageTrimMm: PAGE_FORMATS['a1-portrait'],
    bleedMm: 3,
    safeMm: 8,
    block: { ...POSTER_BLOCK },
    colorMode: 'rgb-preview',
    previewRef: '/templates/previews/poster-a1-year.svg',
    mockup: 'poster',
    popularity: 56,
    paperWeightGsm: [200, 250],
    mvp: false,
  },
  {
    id: 'poster-a2-year',
    family: 'poster',
    nameKey: 'print.profile.poster-a2-year',
    construction: 'poster',
    components: [
      {
        kind: 'poster',
        labelKey: 'print.component.poster',
        trimMm: PAGE_FORMATS['a2-portrait'],
        copies: 1,
      },
    ],
    pageTrimMm: PAGE_FORMATS['a2-portrait'],
    bleedMm: 3,
    safeMm: 6,
    block: { ...POSTER_BLOCK },
    colorMode: 'rgb-preview',
    previewRef: '/templates/previews/poster-a2-year.svg',
    mockup: 'poster',
    popularity: 60,
    paperWeightGsm: [200, 250],
    mvp: false,
  },
];

export const PRINT_PROFILES: PrintProfile[] = SHEET_PROFILES.map(withCalendarMinimums);

export const DEFAULT_PROFILE_ID = 'flip-a4-portrait-wall';

/** Trim size of the component a page belongs to; falls back to the page trim. */
export function componentTrimMm(profile: PrintProfile, kind: PrintComponent['kind']): SizeMm {
  return (
    profile.components.find((component) => component.kind === kind)?.trimMm ?? profile.pageTrimMm
  );
}

const customCache = new Map<string, PrintProfile>();

function baseProfile(id: string): PrintProfile {
  const base = PRINT_PROFILES.find((p) => p.id === id);
  if (!base) throw new Error(`Unknown print profile: ${id}`);
  return base;
}

export function buildCustomProfile(family: PrintFamily, requested: SizeMm): PrintProfile {
  const size = clampCustomSize(family, requested);
  const id = customProfileId(family, size);
  const cached = customCache.get(id);
  if (cached) return cached;
  let built: PrintProfile;
  if (family === 'desk') {
    const base = deskTentProfile(deskTentSpec(id, size));
    built = { ...base, nameKey: 'print.profile.custom', previewRef: base.previewRef };
  } else if (family === 'poster') {
    const base = baseProfile('poster-a3-year');
    built = {
      ...base,
      id,
      nameKey: 'print.profile.custom',
      components: base.components.map((component) => ({ ...component, trimMm: size })),
      pageTrimMm: size,
      safeMm: size.w > 600 || size.h > 600 ? 8 : base.safeMm,
      popularity: 0,
      mvp: false,
    };
  } else {
    const base = baseProfile('flip-a4-portrait-wall');
    built = {
      ...base,
      id,
      nameKey: 'print.profile.custom',
      components: base.components.map((component) => ({ ...component, trimMm: size })),
      pageTrimMm: size,
      popularity: 0,
      mvp: false,
    };
  }
  customCache.set(id, built);
  return built;
}

export function findProfile(id: string): PrintProfile | undefined {
  const known = PRINT_PROFILES.find((p) => p.id === id);
  if (known) return known;
  const custom = parseCustomProfileId(id);
  return custom ? buildCustomProfile(custom.family, custom.size) : undefined;
}

export function getProfile(id: string): PrintProfile {
  const profile = findProfile(id);
  if (!profile) throw new Error(`Unknown print profile: ${id}`);
  return profile;
}

export function popularProfiles(limit = 15): PrintProfile[] {
  return [...PRINT_PROFILES].sort((a, b) => b.popularity - a.popularity).slice(0, limit);
}

export function profilesByFamily(family: PrintProfile['family']): PrintProfile[] {
  return PRINT_PROFILES.filter((p) => p.family === family);
}

/** Trim + 2×bleed on each axis — never hardcode 424×301 etc. */
export function mediaSize(profile: PrintProfile): { w: number; h: number } {
  return {
    w: round2(profile.pageTrimMm.w + profile.bleedMm * 2),
    h: round2(profile.pageTrimMm.h + profile.bleedMm * 2),
  };
}

export function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

/** Longest printed edge in mm — used to pick rendering strategy. */
export function largestTrimEdge(profile: PrintProfile): number {
  return Math.max(...profile.components.map((c) => Math.max(c.trimMm.w, c.trimMm.h)), 0);
}
