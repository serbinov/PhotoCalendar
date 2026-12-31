export interface SizeMm {
  w: number;
  h: number;
}

export const PAGE_FORMATS = {
  'a6-portrait': { w: 105, h: 148 },
  'a6-landscape': { w: 148, h: 105 },
  'a5-portrait': { w: 148, h: 210 },
  'a5-landscape': { w: 210, h: 148 },
  'a4-portrait': { w: 210, h: 297 },
  'a4-landscape': { w: 297, h: 210 },
  'a3-portrait': { w: 297, h: 420 },
  'a0-portrait': { w: 841, h: 1189 },
  'a1-portrait': { w: 594, h: 841 },
  'a3-landscape': { w: 420, h: 297 },
  'a2-portrait': { w: 420, h: 594 },
  'square-200': { w: 200, h: 200 },
  'square-300': { w: 300, h: 300 },
  'slim-297x102': { w: 297, h: 102 },
  'desk-210x99': { w: 210, h: 99 },
  'tetra-147x127': { w: 147, h: 127 },
  'tetra-150x130': { w: 150, h: 130 },
  'house-200x100': { w: 200, h: 100 },
  'house-210x135': { w: 210, h: 135 },
} satisfies Record<string, SizeMm>;

export type PageFormatKey = keyof typeof PAGE_FORMATS;

function trimZero(value: number): string {
  return Number.isInteger(value) ? String(value) : value.toFixed(1);
}

export const MULT = '\u00d7';

export function formatLabel(size: SizeMm): string {
  return [trimZero(size.w), trimZero(size.h)].join(MULT);
}

export function orientation(size: SizeMm): 'portrait' | 'landscape' | 'square' {
  if (size.w === size.h) return 'square';
  return size.w > size.h ? 'landscape' : 'portrait';
}

export function rotateSize(size: SizeMm): SizeMm {
  return { w: size.h, h: size.w };
}

/** Name of an upright ISO sheet, such as A2, or null for any other size. */
export function paperName(size: SizeMm): string | null {
  const key = (Object.keys(PAGE_FORMATS) as PageFormatKey[]).find(
    (id) =>
      /^a\d-portrait$/.test(id) && PAGE_FORMATS[id].w === size.w && PAGE_FORMATS[id].h === size.h,
  );
  return key ? key.slice(0, 2).toUpperCase() : null;
}
