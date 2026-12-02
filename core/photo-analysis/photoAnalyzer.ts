import { extractDominantColors } from './colorAnalyzer';
import { computeImageStats, exposureScore } from './imageQuality';

export type PhotoOrientation = 'landscape' | 'portrait' | 'square';

export interface FocusPoint {
  /** Normalised horizontal focus, 0 (left) .. 1 (right). */
  x: number;
  /** Normalised vertical focus, 0 (top) .. 1 (bottom). */
  y: number;
}

export interface PhotoAnalysis {
  id: string;
  width: number;
  height: number;
  aspect: number;
  megapixels: number;
  orientation: PhotoOrientation;
  brightness: number;
  contrast: number;
  saturation: number;
  sharpness: number;
  dominantColors: string[];
  qualityScore: number;
  focus: FocusPoint;
}

export const CENTER_FOCUS: FocusPoint = { x: 0.5, y: 0.5 };

export function orientationOf(width: number, height: number): PhotoOrientation {
  if (!width || !height) return 'square';
  const ratio = width / height;
  if (ratio >= 1.15) return 'landscape';
  if (ratio <= 0.87) return 'portrait';
  return 'square';
}

function resolutionScore(megapixels: number): number {
  return Math.max(0, Math.min(1, megapixels / 8));
}

function qualityFrom(
  megapixels: number,
  stats: { brightness: number; contrast: number; sharpness: number },
): number {
  const score =
    0.45 * stats.sharpness +
    0.18 * Math.min(1, stats.contrast * 1.4) +
    0.22 * exposureScore(stats.brightness) +
    0.15 * resolutionScore(megapixels);
  return Math.max(0, Math.min(1, score));
}

/** Analyzes raw RGBA pixels (already downscaled by the caller if huge). */
export function analyzePixels(
  id: string,
  width: number,
  height: number,
  data: Uint8ClampedArray | number[],
  focus: FocusPoint = CENTER_FOCUS,
): PhotoAnalysis {
  const safeWidth = Math.max(1, Math.round(width));
  const safeHeight = Math.max(1, Math.round(height));
  const megapixels = (safeWidth * safeHeight) / 1_000_000;
  const stats = computeImageStats(safeWidth, safeHeight, data);
  const colors = extractDominantColors(data).map((swatch) => swatch.hex);
  return {
    id,
    width: safeWidth,
    height: safeHeight,
    aspect: safeWidth / safeHeight,
    megapixels,
    orientation: orientationOf(safeWidth, safeHeight),
    brightness: stats.brightness,
    contrast: stats.contrast,
    saturation: stats.saturation,
    sharpness: stats.sharpness,
    dominantColors: colors.length ? colors : ['#808080'],
    qualityScore: qualityFrom(megapixels, stats),
    focus,
  };
}

/** Dimension-only fallback used before pixels are available. */
export function analyzeDimensions(
  id: string,
  width: number,
  height: number,
  focus: FocusPoint = CENTER_FOCUS,
): PhotoAnalysis {
  const safeWidth = Math.max(1, Math.round(width));
  const safeHeight = Math.max(1, Math.round(height));
  const megapixels = (safeWidth * safeHeight) / 1_000_000;
  return {
    id,
    width: safeWidth,
    height: safeHeight,
    aspect: safeWidth / safeHeight,
    megapixels,
    orientation: orientationOf(safeWidth, safeHeight),
    brightness: 0.5,
    contrast: 0.4,
    saturation: 0.4,
    sharpness: 0.5,
    dominantColors: ['#808080'],
    qualityScore: 0.35 + 0.35 * resolutionScore(megapixels),
    focus,
  };
}

export function withFocus(analysis: PhotoAnalysis, focus: FocusPoint): PhotoAnalysis {
  return {
    ...analysis,
    focus: {
      x: Math.max(0, Math.min(1, focus.x)),
      y: Math.max(0, Math.min(1, focus.y)),
    },
  };
}
