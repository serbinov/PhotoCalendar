import { describe, expect, it } from 'vitest';
import { detectContentRect } from './autoCrop';

function makeImage(
  width: number,
  height: number,
  pixel: (x: number, y: number) => [number, number, number],
): Uint8ClampedArray {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const [r, g, b] = pixel(x, y);
      const index = (y * width + x) * 4;
      data[index] = r;
      data[index + 1] = g;
      data[index + 2] = b;
      data[index + 3] = 255;
    }
  }
  return data;
}

function textured(x: number, y: number): [number, number, number] {
  return [(x * 7) % 256, (y * 11) % 256, (x * y) % 256];
}

describe('detectContentRect', () => {
  it('trims a uniform white scan border', () => {
    const width = 100;
    const height = 80;
    const data = makeImage(width, height, (x, y) => {
      const inside = x >= 10 && x < 90 && y >= 8 && y < 72;
      return inside ? textured(x, y) : [255, 255, 255];
    });
    const rect = detectContentRect(width, height, data);
    expect(rect.x).toBeCloseTo(0.1, 1);
    expect(rect.y).toBeCloseTo(0.1, 1);
    expect(rect.w).toBeCloseTo(0.8, 1);
    expect(rect.h).toBeCloseTo(0.8, 1);
  });

  it('removes black letterbox bars', () => {
    const width = 120;
    const height = 100;
    const data = makeImage(width, height, (x, y) => {
      const inside = y >= 15 && y < 85;
      return inside ? textured(x, y) : [0, 0, 0];
    });
    const rect = detectContentRect(width, height, data);
    expect(rect.y).toBeCloseTo(0.15, 1);
    expect(rect.h).toBeCloseTo(0.7, 1);
    expect(rect.x).toBe(0);
    expect(rect.w).toBe(1);
  });

  it('keeps a colourful sky without borders', () => {
    const width = 100;
    const height = 100;
    const data = makeImage(width, height, (x, y) => (y < 40 ? [90, 140, 210] : textured(x, y)));
    expect(detectContentRect(width, height, data)).toEqual({ x: 0, y: 0, w: 1, h: 1 });
  });

  it('never trims more than the configured share of a blank photo', () => {
    const width = 100;
    const height = 100;
    const data = makeImage(width, height, () => [255, 255, 255]);
    const rect = detectContentRect(width, height, data, { maxTrim: 0.25 });
    expect(rect.w).toBeCloseTo(0.5, 1);
    expect(rect.h).toBeCloseTo(0.5, 1);
    expect(rect.x).toBeCloseTo(0.25, 1);
    expect(rect.y).toBeCloseTo(0.25, 1);
  });

  it('returns the full rect for a normal photo and hostile input', () => {
    const data = makeImage(50, 40, textured);
    expect(detectContentRect(50, 40, data)).toEqual({ x: 0, y: 0, w: 1, h: 1 });
    expect(detectContentRect(0, 0, new Uint8ClampedArray(0))).toEqual({ x: 0, y: 0, w: 1, h: 1 });
  });
});
