import type { PhotoNode } from '@/types';

export const LOW_DPI = 100;

const MM_PER_INCH = 25.4;

export function photoPrintDpi(
  node: Pick<PhotoNode, 'transform' | 'crop' | 'cropRect'>,
  photo: { width: number; height: number },
): number {
  const frameW = node.transform.w;
  const frameH = node.transform.h;
  if (frameW <= 0 || frameH <= 0 || photo.width <= 0 || photo.height <= 0) return Infinity;
  const crop = node.cropRect ?? { x: 0, y: 0, w: 1, h: 1 };
  const sourceW = photo.width * crop.w;
  const sourceH = photo.height * crop.h;
  const dpiW = (sourceW * MM_PER_INCH) / frameW;
  const dpiH = (sourceH * MM_PER_INCH) / frameH;
  if (node.cropRect) return Math.min(dpiW, dpiH);
  return node.crop === 'contain' ? Math.max(dpiW, dpiH) : Math.min(dpiW, dpiH);
}

export function isLowResolution(dpi: number): boolean {
  return dpi < LOW_DPI;
}
