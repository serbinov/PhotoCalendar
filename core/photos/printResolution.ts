import type { PhotoNode } from '@/types';
import { windowFromRect } from './cropModel';

export const LOW_DPI = 100;

const MM_PER_INCH = 25.4;

export function photoPrintDpi(
  node: Pick<PhotoNode, 'transform' | 'crop' | 'cropRect' | 'contentRotation'>,
  photo: { width: number; height: number },
): number {
  const frameW = node.transform.w;
  const frameH = node.transform.h;
  if (frameW <= 0 || frameH <= 0 || photo.width <= 0 || photo.height <= 0) return Infinity;
  const rotation = Math.round((node.contentRotation ?? 0) / 90) * 90;
  const source = windowFromRect(
    node.cropRect ?? { x: 0, y: 0, w: 1, h: 1 },
    { w: photo.width, h: photo.height },
    node.cropRect ? (node.contentRotation ?? 0) : rotation,
  );
  const dpiW = (source.w * MM_PER_INCH) / frameW;
  const dpiH = (source.h * MM_PER_INCH) / frameH;
  return node.crop === 'contain' ? Math.max(dpiW, dpiH) : Math.min(dpiW, dpiH);
}

export function isLowResolution(dpi: number): boolean {
  return dpi < LOW_DPI;
}
