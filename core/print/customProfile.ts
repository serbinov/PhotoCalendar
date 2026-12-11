import type { PrintFamily, SizeMm } from '@/types/print';

export interface CustomLimits {
  minW: number;
  maxW: number;
  minH: number;
  maxH: number;
}

export const CUSTOM_LIMITS: Record<PrintFamily, CustomLimits> = {
  flip: { minW: 100, maxW: 600, minH: 100, maxH: 600 },
  desk: { minW: 100, maxW: 300, minH: 70, maxH: 200 },
  poster: { minW: 200, maxW: 1500, minH: 200, maxH: 1500 },
};

export const CUSTOM_DEFAULTS: Record<PrintFamily, SizeMm> = {
  flip: { w: 240, h: 320 },
  desk: { w: 200, h: 140 },
  poster: { w: 500, h: 700 },
};

const CUSTOM_ID = /^custom-(flip|desk|poster)-(\d{2,4})x(\d{2,4})$/;

export function clampCustomSize(family: PrintFamily, size: SizeMm): SizeMm {
  const limits = CUSTOM_LIMITS[family];
  const clamp = (value: number, min: number, max: number) =>
    Math.min(max, Math.max(min, Number.isFinite(value) ? Math.round(value) : min));
  return {
    w: clamp(size.w, limits.minW, limits.maxW),
    h: clamp(size.h, limits.minH, limits.maxH),
  };
}

export function isCustomSizeValid(family: PrintFamily, size: SizeMm): boolean {
  const limits = CUSTOM_LIMITS[family];
  return (
    Number.isInteger(size.w) &&
    Number.isInteger(size.h) &&
    size.w >= limits.minW &&
    size.w <= limits.maxW &&
    size.h >= limits.minH &&
    size.h <= limits.maxH
  );
}

export function customProfileId(family: PrintFamily, size: SizeMm): string {
  const clamped = clampCustomSize(family, size);
  return `custom-${family}-${clamped.w}x${clamped.h}`;
}

export function parseCustomProfileId(id: string): { family: PrintFamily; size: SizeMm } | null {
  const match = CUSTOM_ID.exec(id);
  if (!match) return null;
  const family = match[1] as PrintFamily;
  const size = { w: Number(match[2]), h: Number(match[3]) };
  return isCustomSizeValid(family, size) ? { family, size } : null;
}

export function isCustomProfileId(id: string): boolean {
  return parseCustomProfileId(id) !== null;
}
