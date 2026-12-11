import type { SizeMm } from '@/types/print';

/**
 * Typography requirements and cut/crease schemes for spring-bound desk flip
 * calendars with a folded backing. Values are millimetres, measured from the
 * top trim edge of the unfolded backing.
 */

export interface DeskFlipVariant {
  trimMm: SizeMm;
  mediaMm: SizeMm;
}

export interface DeskFlipAdField {
  /** How much shorter the block becomes when the ad field is used. */
  shortenMm: number;
  /** Ad field on the backing, from the top trim edge. */
  fromMm: number;
  toMm: number;
  /** Safe area for the logo/text inside the ad field. */
  safeFromMm: number;
  safeToMm: number;
}

export interface DeskFlipSpec {
  id: string;
  /** Finished face size (block variant A). */
  faceMm: SizeMm;
  backing: {
    trimMm: SizeMm;
    mediaMm: SizeMm;
    /** Crease lines from the top trim edge: 0 / back / fold / front / bottom. */
    creasesMm: readonly [number, number, number, number, number];
    dielineRef: string;
  };
  block: {
    full: DeskFlipVariant;
    withAdField: DeskFlipVariant;
  };
  adField: DeskFlipAdField;
}

export const DESK_FLIP_RULES = {
  bleedMm: 3,
  perforationMm: 15,
  safeMm: 5,
  sagMm: 3,
  blockMarginsMm: { top: 15, right: 5, bottom: 5, left: 5 },
  blockSheets: { min: 12, max: 13 },
  backingPaperGsm: [300, 350],
  blockPaperGsm: [130, 170],
  colorMode: 'CMYK',
  colorProfile: 'Coated FOGRA39',
  rasterDpi: 300,
  textToOutlines: true,
  creaseMarksOutsideTrim: true,
  backgroundThroughCreases: true,
} as const;

export const DESK_FLIP_SPECS: DeskFlipSpec[] = [
  {
    id: 'flip-desk-a5-210x148',
    faceMm: { w: 210, h: 148 },
    backing: {
      trimMm: { w: 210, h: 370 },
      mediaMm: { w: 216, h: 376 },
      creasesMm: [0, 148, 185, 222, 370],
      dielineRef: '/templates/dielines/desk-flip-a5-210x370.svg',
    },
    block: {
      full: { trimMm: { w: 210, h: 148 }, mediaMm: { w: 216, h: 154 } },
      withAdField: { trimMm: { w: 210, h: 118 }, mediaMm: { w: 216, h: 124 } },
    },
    adField: { shortenMm: 30, fromMm: 340, toMm: 370, safeFromMm: 343, safeToMm: 365 },
  },
  {
    id: 'flip-desk-euro-210x99',
    faceMm: { w: 210, h: 99 },
    backing: {
      trimMm: { w: 210, h: 268 },
      mediaMm: { w: 216, h: 274 },
      creasesMm: [0, 99, 134, 169, 268],
      dielineRef: '/templates/dielines/desk-flip-euro-210x268.svg',
    },
    block: {
      full: { trimMm: { w: 210, h: 99 }, mediaMm: { w: 216, h: 105 } },
      withAdField: { trimMm: { w: 210, h: 74 }, mediaMm: { w: 216, h: 80 } },
    },
    adField: { shortenMm: 25, fromMm: 243, toMm: 268, safeFromMm: 246, safeToMm: 263 },
  },
  {
    id: 'flip-desk-a6-148x105',
    faceMm: { w: 148, h: 105 },
    backing: {
      trimMm: { w: 148, h: 270 },
      mediaMm: { w: 154, h: 276 },
      creasesMm: [0, 105, 135, 165, 270],
      dielineRef: '/templates/dielines/desk-flip-a6-148x270.svg',
    },
    block: {
      full: { trimMm: { w: 148, h: 105 }, mediaMm: { w: 154, h: 111 } },
      withAdField: { trimMm: { w: 148, h: 80 }, mediaMm: { w: 154, h: 86 } },
    },
    adField: { shortenMm: 25, fromMm: 245, toMm: 270, safeFromMm: 248, safeToMm: 265 },
  },
  {
    id: 'flip-desk-a4-210x110',
    faceMm: { w: 210, h: 110 },
    backing: {
      trimMm: { w: 210, h: 297 },
      mediaMm: { w: 216, h: 303 },
      creasesMm: [0, 110, 148.5, 187, 297],
      dielineRef: '/templates/dielines/desk-flip-a4-210x297.svg',
    },
    block: {
      full: { trimMm: { w: 210, h: 110 }, mediaMm: { w: 216, h: 116 } },
      withAdField: { trimMm: { w: 210, h: 85 }, mediaMm: { w: 216, h: 91 } },
    },
    adField: { shortenMm: 25, fromMm: 272, toMm: 297, safeFromMm: 275, safeToMm: 292 },
  },
];

export function deskFlipSpecById(id: string): DeskFlipSpec | undefined {
  return DESK_FLIP_SPECS.find((spec) => spec.id === id);
}
