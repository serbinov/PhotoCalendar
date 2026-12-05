export interface ContentRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface ContentDetectionOptions {
  /** Maximum share of each side that may be trimmed, 0..0.45. Default 0.25. */
  maxTrim?: number;
  /** Pixels brighter than this count as a blank border. Default 238. */
  whiteThreshold?: number;
  /** Pixels darker than this count as a blank border. Default 20. */
  blackThreshold?: number;
}

const FULL: ContentRect = { x: 0, y: 0, w: 1, h: 1 };

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function luminance(data: Uint8ClampedArray | number[], index: number): number {
  return (
    0.2126 * (data[index] ?? 0) + 0.7152 * (data[index + 1] ?? 0) + 0.0722 * (data[index + 2] ?? 0)
  );
}

interface StripStats {
  blank: boolean;
}

function stripStats(
  data: Uint8ClampedArray | number[],
  width: number,
  height: number,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  white: number,
  black: number,
): StripStats {
  let count = 0;
  let sum = 0;
  let sumSq = 0;
  let border = 0;
  for (let y = y0; y < y1; y += 2) {
    for (let x = x0; x < x1; x += 2) {
      const value = luminance(data, (y * width + x) * 4);
      count += 1;
      sum += value;
      sumSq += value * value;
      if (value >= white || value <= black) border += 1;
    }
  }
  if (!count) return { blank: false };
  const mean = sum / count;
  const variance = Math.max(0, sumSq / count - mean * mean);
  const borderShare = border / count;
  return { blank: borderShare >= 0.97 && Math.sqrt(variance) < 14 };
}

/**
 * Finds the usable part of a photo, trimming uniform white/black borders such
 * as scan edges, letterbox bars or uncropped frame lines. Colourful areas are
 * never trimmed, so a blue sky or a coloured wall stays in the frame.
 */
export function detectContentRect(
  width: number,
  height: number,
  data: Uint8ClampedArray | number[],
  options: ContentDetectionOptions = {},
): ContentRect {
  const w = Math.round(width);
  const h = Math.round(height);
  if (w < 4 || h < 4 || !data || data.length < w * h * 4) return { ...FULL };
  const maxTrim = clamp(options.maxTrim ?? 0.25, 0, 0.45);
  const white = options.whiteThreshold ?? 238;
  const black = options.blackThreshold ?? 20;

  let left = 0;
  let right = w;
  let top = 0;
  let bottom = h;
  const maxTrimX = Math.floor(w * maxTrim);
  const maxTrimY = Math.floor(h * maxTrim);
  const stepX = Math.max(1, Math.round(w * 0.01));
  const stepY = Math.max(1, Math.round(h * 0.01));

  while (left + stepX < maxTrimX) {
    if (!stripStats(data, w, h, left, top, left + stepX, bottom, white, black).blank) break;
    left += stepX;
  }
  while (w - right + stepX < maxTrimX) {
    if (!stripStats(data, w, h, right - stepX, top, right, bottom, white, black).blank) break;
    right -= stepX;
  }
  while (top + stepY < maxTrimY) {
    if (!stripStats(data, w, h, left, top, right, top + stepY, white, black).blank) break;
    top += stepY;
  }
  while (h - bottom + stepY < maxTrimY) {
    if (!stripStats(data, w, h, left, bottom - stepY, right, bottom, white, black).blank) break;
    bottom -= stepY;
  }

  if (right - left < w * 0.2 || bottom - top < h * 0.2) return { ...FULL };
  return {
    x: left / w,
    y: top / h,
    w: (right - left) / w,
    h: (bottom - top) / h,
  };
}
