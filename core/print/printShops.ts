import type { PrintProfile } from '@/types/print';

/**
 * Keep-out zones that satisfy every print shop we compared: Prodigi asks for 10 mm
 * from the edges, Russian shops for up to 15 mm under the spring.
 */
export const CALENDAR_MINIMUMS = { safeMm: 10, bindingSafeMm: 15 } as const;

/** `cmyk`: converted to FOGRA39; `x4`: PDF/X-4 with RGB and a FOGRA39 output intent. */
export type PdfColor = 'rgb' | 'cmyk' | 'x4';

/** What each shop expects; a null bleed keeps the bleed of the print profile. */
const SHOPS = {
  bleed: { bleedMm: null, color: 'rgb' },
  none: { bleedMm: 0, color: 'rgb' },
  prodigi: { bleedMm: 0, color: 'x4' },
  gelato: { bleedMm: 4, color: 'x4' },
  infolio: { bleedMm: 3, color: 'cmyk' },
  kopirka: { bleedMm: 3, color: 'cmyk' },
  printful: { bleedMm: null, color: 'rgb' },
  printify: { bleedMm: 3.2, color: 'rgb' },
} as const satisfies Record<string, { bleedMm: number | null; color: PdfColor }>;

export type PrintTarget = keyof typeof SHOPS;

export const PRINT_TARGETS = Object.keys(SHOPS) as PrintTarget[];

export function isPrintTarget(value: unknown): value is PrintTarget {
  return typeof value === 'string' && Object.hasOwn(SHOPS, value);
}

export function targetBleedMm(target: PrintTarget, profile: PrintProfile): number {
  return SHOPS[target].bleedMm ?? profile.bleedMm;
}

export function targetColor(target: PrintTarget): PdfColor {
  return SHOPS[target].color;
}

export function withCalendarMinimums(profile: PrintProfile): PrintProfile {
  if (profile.family === 'poster') return profile;
  return {
    ...profile,
    safeMm: Math.max(profile.safeMm, CALENDAR_MINIMUMS.safeMm),
    bindingSafeMm: Math.max(profile.bindingSafeMm ?? 0, CALENDAR_MINIMUMS.bindingSafeMm),
  };
}
