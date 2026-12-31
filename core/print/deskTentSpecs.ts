import type { PrintComponent, SizeMm } from '@/types/print';

/**
 * Desk flip calendars on a folded cardboard stand (wire-o along the ridge).
 * The stand is printed as one strip: front face, bottom, back face. The back face
 * is the front one turned by 180°, so it reads upright once the strip is folded.
 */
export interface DeskTentSpec {
  id: string;
  /** Page of the flip block. */
  blockMm: SizeMm;
  /** One face of the stand. */
  frontMm: SizeMm;
  /** Bottom panel between the faces, also the depth of the standing calendar. */
  depthMm: number;
}

/** Print shop reference: page 115×160, stand 130×(175 + 98 + 175). */
const REFERENCE = {
  blockMm: { w: 115, h: 160 },
  frontMm: { w: 130, h: 175 },
  depthMm: 98,
} as const;

export const DESK_TENT_RULES = {
  bleedMm: 3,
  springMm: 15,
  safeMm: 5,
  /** Stand left visible below the block. */
  lipMm: REFERENCE.frontMm.h - REFERENCE.blockMm.h,
  /** Stand left visible on the left and on the right of the block. */
  sideMm: (REFERENCE.frontMm.w - REFERENCE.blockMm.w) / 2,
  depthRatio: REFERENCE.depthMm / REFERENCE.frontMm.h,
  sheets: 13,
  backingPaperGsm: [300, 350],
  blockPaperGsm: [130, 170],
  colorMode: 'CMYK',
  colorProfile: 'Coated FOGRA39',
  rasterDpi: 300,
  textToOutlines: true,
} as const;

/** Applies the margins and the depth of the reference stand to any page size. */
export function deskTentSpec(id: string, blockMm: SizeMm): DeskTentSpec {
  const frontMm = {
    w: blockMm.w + DESK_TENT_RULES.sideMm * 2,
    h: blockMm.h + DESK_TENT_RULES.lipMm,
  };
  return {
    id,
    blockMm,
    frontMm,
    depthMm: Math.round(frontMm.h * DESK_TENT_RULES.depthRatio),
  };
}

export const DESK_TENT_SPECS: DeskTentSpec[] = [
  deskTentSpec('flip-desk-115x160', { w: 115, h: 160 }),
  deskTentSpec('flip-desk-a5-210x148', { w: 210, h: 148 }),
  deskTentSpec('flip-desk-euro-210x99', { w: 210, h: 99 }),
  deskTentSpec('flip-desk-a6-148x105', { w: 148, h: 105 }),
  deskTentSpec('flip-desk-a4-210x110', { w: 210, h: 110 }),
  deskTentSpec('flip-desk-classic-210x120', { w: 210, h: 120 }),
];

export function deskTentSpecById(id: string): DeskTentSpec | undefined {
  return DESK_TENT_SPECS.find((spec) => spec.id === id);
}

export interface UnfoldedStand {
  /** Trim size of the flat strip. */
  trimMm: SizeMm;
  /** Crease lines, measured from the top trim edge. */
  creasesMm: [number, number];
}

/** Flat strip of a folded component; undefined for ordinary sheets. */
export function unfoldedStand(component: PrintComponent | undefined): UnfoldedStand | undefined {
  if (!component?.foldBottomMm) return undefined;
  const { w, h } = component.trimMm;
  const bottom = component.foldBottomMm;
  return { trimMm: { w, h: h * 2 + bottom }, creasesMm: [h, h + bottom] };
}
