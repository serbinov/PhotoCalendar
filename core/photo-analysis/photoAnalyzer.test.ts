import { describe, expect, it } from 'vitest';
import { extractDominantColors, colorDistance, hexToRgb, paletteDistance } from './colorAnalyzer';
import { computeImageStats } from './imageQuality';
import { analyzeDimensions, analyzePixels, orientationOf, withFocus } from './photoAnalyzer';

function solid(width: number, height: number, r: number, g: number, b: number): Uint8ClampedArray {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < data.length; i += 4) {
    data[i] = r;
    data[i + 1] = g;
    data[i + 2] = b;
    data[i + 3] = 255;
  }
  return data;
}

describe('image quality', () => {
  it('measures brightness, contrast and saturation', () => {
    const gray = computeImageStats(32, 32, solid(32, 32, 128, 128, 128));
    expect(gray.brightness).toBeGreaterThan(0.45);
    expect(gray.brightness).toBeLessThan(0.55);
    expect(gray.contrast).toBeLessThan(0.05);
    expect(gray.saturation).toBeLessThan(0.05);

    const red = computeImageStats(32, 32, solid(32, 32, 255, 0, 0));
    expect(red.saturation).toBeGreaterThan(0.9);
    expect(red.brightness).toBeLessThan(0.4);
  });

  it('reports higher contrast for a split black/white image', () => {
    const width = 32;
    const data = new Uint8ClampedArray(width * 32 * 4);
    for (let y = 0; y < 32; y += 1) {
      for (let x = 0; x < width; x += 1) {
        const value = x < width / 2 ? 0 : 255;
        const i = (y * width + x) * 4;
        data[i] = value;
        data[i + 1] = value;
        data[i + 2] = value;
        data[i + 3] = 255;
      }
    }
    const stats = computeImageStats(width, 32, data);
    expect(stats.contrast).toBeGreaterThan(0.5);
    expect(stats.sharpness).toBeGreaterThan(0);
  });
});

describe('color analysis', () => {
  it('extracts dominant colors', () => {
    const data = new Uint8ClampedArray(16 * 16 * 4);
    for (let i = 0; i < data.length; i += 4) {
      const half = i / 4 < 128;
      data[i] = half ? 240 : 20;
      data[i + 1] = half ? 30 : 30;
      data[i + 2] = half ? 20 : 220;
      data[i + 3] = 255;
    }
    const colors = extractDominantColors(data, 2);
    expect(colors).toHaveLength(2);
    expect(colors[0]!.hex).toMatch(/^#[0-9a-f]{6}$/);
  });

  it('compares palettes', () => {
    expect(colorDistance(hexToRgb('#000000'), hexToRgb('#000000'))).toBe(0);
    expect(paletteDistance(['#ff0000'], ['#0000ff'])).toBeGreaterThan(0.2);
    expect(paletteDistance(['#ff0000'], ['#ff0101'])).toBeLessThan(0.1);
  });
});

describe('photo analyzer', () => {
  it('derives orientation, megapixels and quality from pixels', () => {
    const width = 1200;
    const height = 800;
    const data = solid(width, height, 120, 140, 160);
    const analysis = analyzePixels('a', width, height, data);
    expect(analysis.orientation).toBe('landscape');
    expect(analysis.megapixels).toBeCloseTo(0.96, 1);
    expect(analysis.qualityScore).toBeGreaterThan(0);
    expect(analysis.qualityScore).toBeLessThanOrEqual(1);
    expect(analysis.dominantColors.length).toBeGreaterThan(0);
  });

  it('classifies orientations and clamps focus', () => {
    expect(orientationOf(1000, 500)).toBe('landscape');
    expect(orientationOf(500, 1000)).toBe('portrait');
    expect(orientationOf(700, 700)).toBe('square');
    const analysis = analyzeDimensions('b', 1000, 1000);
    expect(withFocus(analysis, { x: 2, y: -1 }).focus).toEqual({ x: 1, y: 0 });
  });
});
