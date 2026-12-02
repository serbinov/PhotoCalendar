import type { FocusPoint, PhotoAnalysis } from '@/core/photo-analysis/photoAnalyzer';

export interface CropRequest {
  photo: Pick<PhotoAnalysis, 'width' | 'height' | 'aspect' | 'focus' | 'orientation'>;
  /** Frame aspect ratio (width / height) in millimetres. */
  frameAspect: number;
  /** Frame width in millimetres, used for print resolution estimation. */
  frameWidthMm: number;
  /** Frame height in millimetres. */
  frameHeightMm: number;
  focus?: FocusPoint;
}

export interface CropResult {
  /** Pan values in the photo node convention (-1..1 of the overflow). */
  panX: number;
  panY: number;
  zoom: number;
  /** Normalised crop rectangle inside the source image. */
  rect: { x: number; y: number; w: number; h: number };
  /** Effective print resolution of the cropped area, pixels per inch. */
  effectivePpi: number;
  /** 0..1, how well the photo orientation matches the frame. */
  orientationFit: number;
  /** 0..1, focus stay inside the crop. */
  focusRetention: number;
}

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));

export function orientationFit(photoAspect: number, frameAspect: number, targetPpi = 150): number {
  const sameSide = photoAspect >= 1 === frameAspect >= 1;
  const ratio = Math.min(photoAspect, frameAspect) / Math.max(photoAspect, frameAspect);
  const closeness = Math.pow(clamp(ratio, 0, 1), 0.35);
  const base = sameSide ? 0.68 + 0.32 * closeness : 0.28 + 0.22 * closeness;
  return clamp(base * (targetPpi > 0 ? 1 : 1), 0, 1);
}

/**
 * Solves the cover crop for a frame, keeping the user focus point visible.
 * Mirrors the renderer math (draw the image centred, then shift by panX/panY).
 */
export function computeCrop(request: CropRequest): CropResult {
  const { photo, frameAspect, frameWidthMm, frameHeightMm } = request;
  const focus = request.focus ?? photo.focus;
  const imageAspect = photo.aspect || photo.width / photo.height;

  const overflowsWidth = imageAspect > frameAspect;
  const cropW = overflowsWidth ? frameAspect / imageAspect : 1;
  const cropH = overflowsWidth ? 1 : imageAspect / frameAspect;

  let panX = 0;
  let panY = 0;
  let rectX = 0;
  let rectY = 0;

  if (overflowsWidth) {
    const ratio = imageAspect / frameAspect; // dw / w
    const desired = ratio * (1 - 2 * clamp(focus.x, 0, 1));
    panX = clamp(desired, -1, 1);
    const center = (1 - panX / ratio) / 2;
    rectX = clamp(center - cropW / 2, 0, 1 - cropW);
    panX = clamp(ratio * (1 - 2 * (rectX + cropW / 2)), -1, 1);
  } else {
    const ratio = frameAspect / imageAspect; // dh / h
    const desired = ratio * (1 - 2 * clamp(focus.y, 0, 1));
    panY = clamp(desired, -1, 1);
    const center = (1 - panY / ratio) / 2;
    rectY = clamp(center - cropH / 2, 0, 1 - cropH);
    panY = clamp(ratio * (1 - 2 * (rectY + cropH / 2)), -1, 1);
  }

  const visibleWidthPx = photo.width * cropW;
  const visibleHeightPx = photo.height * cropH;
  const ppiX = frameWidthMm > 0 ? (visibleWidthPx / frameWidthMm) * 25.4 : 0;
  const ppiY = frameHeightMm > 0 ? (visibleHeightPx / frameHeightMm) * 25.4 : 0;
  const effectivePpi = Math.min(ppiX, ppiY);

  const focusInside =
    focus.x >= rectX - 0.001 &&
    focus.x <= rectX + cropW + 0.001 &&
    focus.y >= rectY - 0.001 &&
    focus.y <= rectY + cropH + 0.001;

  return {
    panX,
    panY,
    zoom: 1,
    rect: { x: rectX, y: rectY, w: cropW, h: cropH },
    effectivePpi,
    orientationFit: orientationFit(imageAspect, frameAspect),
    focusRetention: focusInside ? 1 : 0,
  };
}

/** Resolution adequacy for print, 1 at ≥ targetPpi. */
export function resolutionScore(effectivePpi: number, targetPpi = 150): number {
  if (effectivePpi <= 0) return 0;
  return clamp(effectivePpi / targetPpi, 0, 1);
}
