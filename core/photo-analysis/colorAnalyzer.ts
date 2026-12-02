export interface ColorSwatch {
  hex: string;
  weight: number;
}

export interface Rgb {
  r: number;
  g: number;
  b: number;
}

export function hexToRgb(hex: string): Rgb {
  const value = hex.replace('#', '');
  const full =
    value.length === 3
      ? value
          .split('')
          .map((char) => char + char)
          .join('')
      : value.padEnd(6, '0').slice(0, 6);
  return {
    r: parseInt(full.slice(0, 2), 16),
    g: parseInt(full.slice(2, 4), 16),
    b: parseInt(full.slice(4, 6), 16),
  };
}

export function rgbToHex(r: number, g: number, b: number): string {
  const clamp = (value: number) => Math.max(0, Math.min(255, Math.round(value)));
  return `#${[clamp(r), clamp(g), clamp(b)]
    .map((value) => value.toString(16).padStart(2, '0'))
    .join('')}`;
}

/** Perceptual-ish RGB distance, 0 (same) .. 1 (opposite). */
export function colorDistance(a: Rgb, b: Rgb): number {
  const dr = (a.r - b.r) / 255;
  const dg = (a.g - b.g) / 255;
  const db = (a.b - b.b) / 255;
  return Math.min(1, Math.sqrt(2 * dr * dr + 4 * dg * dg + 3 * db * db) / 2.4);
}

/** Distance between two photo palettes using the closest swatch pair. */
export function paletteDistance(a: string[], b: string[]): number {
  if (!a.length || !b.length) return 0.5;
  let best = 1;
  for (const hexA of a) {
    const rgbA = hexToRgb(hexA);
    for (const hexB of b) {
      best = Math.min(best, colorDistance(rgbA, hexToRgb(hexB)));
    }
  }
  return best;
}

/**
 * Dominant colors via coarse 5-bit quantization and greedy merging of close
 * buckets. Returns up to `maxColors` swatches, normalised weights sum to 1.
 */
export function extractDominantColors(
  data: Uint8ClampedArray | number[],
  maxColors = 4,
): ColorSwatch[] {
  const buckets = new Map<number, { r: number; g: number; b: number; count: number }>();
  const step = Math.max(1, Math.floor(data.length / 4 / 20000));
  const pixelCount = Math.floor(data.length / 4);

  for (let pixel = 0; pixel < pixelCount; pixel += step) {
    const i = pixel * 4;
    const a = Number(data[i + 3] ?? 255);
    if (a < 32) continue;
    const r = Number(data[i] ?? 0);
    const g = Number(data[i + 1] ?? 0);
    const b = Number(data[i + 2] ?? 0);
    const qr = r >> 3;
    const qg = g >> 3;
    const qb = b >> 3;
    const key = (qr << 10) | (qg << 5) | qb;
    const bucket = buckets.get(key);
    if (bucket) {
      bucket.r += r;
      bucket.g += g;
      bucket.b += b;
      bucket.count += 1;
    } else {
      buckets.set(key, { r, g, b, count: 1 });
    }
  }

  const sorted = [...buckets.values()]
    .sort((a, b) => b.count - a.count)
    .map((bucket) => ({
      r: bucket.r / bucket.count,
      g: bucket.g / bucket.count,
      b: bucket.b / bucket.count,
      count: bucket.count,
    }));

  const merged: Array<{ r: number; g: number; b: number; count: number }> = [];
  for (const bucket of sorted) {
    const duplicate = merged.find((item) => colorDistance(item, bucket) < 0.08);
    if (duplicate) {
      const total = duplicate.count + bucket.count;
      duplicate.r = (duplicate.r * duplicate.count + bucket.r * bucket.count) / total;
      duplicate.g = (duplicate.g * duplicate.count + bucket.g * bucket.count) / total;
      duplicate.b = (duplicate.b * duplicate.count + bucket.b * bucket.count) / total;
      duplicate.count = total;
    } else {
      merged.push({ ...bucket });
    }
    if (merged.length >= maxColors * 2) break;
  }

  const top = merged.slice(0, maxColors);
  const total = top.reduce((sum, item) => sum + item.count, 0) || 1;
  return top.map((item) => ({
    hex: rgbToHex(item.r, item.g, item.b),
    weight: item.count / total,
  }));
}
