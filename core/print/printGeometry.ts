import type { PrintProfile, SizeMm } from '@/types/print';
import type { NormBox } from '@/core/layout/templateTypes';

export interface MmBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

export function componentSize(
  profile: PrintProfile,
  kind: 'cover' | 'month' | 'final' | 'ribbon' | 'base' | 'poster',
): SizeMm {
  const component = profile.components.find((item) => item.kind === kind);
  return component?.trimMm ?? profile.pageTrimMm;
}

/** Safe content rectangle in millimetres for a page role. */
export function contentRect(
  profile: PrintProfile,
  kind: 'cover' | 'month' | 'final' | 'ribbon' | 'base' | 'poster',
): MmBox {
  const size = componentSize(profile, kind);
  const safe = Math.min(profile.safeMm, Math.min(size.w, size.h) * 0.12);
  return { x: safe, y: safe, w: size.w - safe * 2, h: size.h - safe * 2 };
}

export function boxToMm(
  profile: PrintProfile,
  box: NormBox,
  kind: 'cover' | 'month' | 'final' | 'ribbon' | 'base' | 'poster',
  fullBleed = false,
): MmBox {
  const size = componentSize(profile, kind);
  if (fullBleed) {
    return { x: box.x * size.w, y: box.y * size.h, w: box.w * size.w, h: box.h * size.h };
  }
  const content = contentRect(profile, kind);
  return {
    x: content.x + box.x * content.w,
    y: content.y + box.y * content.h,
    w: box.w * content.w,
    h: box.h * content.h,
  };
}

export function dominantAspect(profile: PrintProfile): number {
  return profile.pageTrimMm.w / profile.pageTrimMm.h;
}
