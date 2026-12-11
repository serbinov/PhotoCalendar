import type { SizeMm } from '@/types/print';

/**
 * Desk flip calendars on a triangular stand (wire-o at the top).
 * The block is the page the user designs; the stand front is block + lip.
 */
export interface DeskTentSpec {
  id: string;
  blockMm: SizeMm;
  frontMm: SizeMm;
  depthMm: number;
}

export const DESK_TENT_RULES = {
  bleedMm: 3,
  springMm: 15,
  safeMm: 5,
  lipMm: 25,
  sheets: 13,
  backingPaperGsm: [300, 350],
  blockPaperGsm: [130, 170],
  colorMode: 'CMYK',
  colorProfile: 'Coated FOGRA39',
  rasterDpi: 300,
  textToOutlines: true,
} as const;

export const DESK_TENT_SPECS: DeskTentSpec[] = [
  {
    id: 'flip-desk-a5-210x148',
    blockMm: { w: 210, h: 148 },
    frontMm: { w: 210, h: 173 },
    depthMm: 100,
  },
  {
    id: 'flip-desk-euro-210x99',
    blockMm: { w: 210, h: 99 },
    frontMm: { w: 210, h: 124 },
    depthMm: 80,
  },
  {
    id: 'flip-desk-a6-148x105',
    blockMm: { w: 148, h: 105 },
    frontMm: { w: 148, h: 130 },
    depthMm: 80,
  },
  {
    id: 'flip-desk-a4-210x110',
    blockMm: { w: 210, h: 110 },
    frontMm: { w: 210, h: 135 },
    depthMm: 100,
  },
  {
    id: 'flip-desk-classic-210x120',
    blockMm: { w: 210, h: 120 },
    frontMm: { w: 210, h: 145 },
    depthMm: 100,
  },
];

export function deskTentSpecById(id: string): DeskTentSpec | undefined {
  return DESK_TENT_SPECS.find((spec) => spec.id === id);
}
