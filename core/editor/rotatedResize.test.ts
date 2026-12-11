import { describe, expect, it } from 'vitest';
import { resizeRotatedBox } from './rotatedResize';

const size = { w: 100, h: 100 };
const box = { x: 0.4, y: 0.45, w: 0.2, h: 0.1 };

function close(actual: { x: number; y: number; w: number; h: number }, expected: typeof actual) {
  expect(actual.x).toBeCloseTo(expected.x, 6);
  expect(actual.y).toBeCloseTo(expected.y, 6);
  expect(actual.w).toBeCloseTo(expected.w, 6);
  expect(actual.h).toBeCloseTo(expected.h, 6);
}

describe('rotated resize', () => {
  it('matches a plain resize without rotation', () => {
    close(resizeRotatedBox(box, 'e', { x: 10, y: 0 }, size, 0, 0.01), {
      x: 0.4,
      y: 0.45,
      w: 0.3,
      h: 0.1,
    });
    close(resizeRotatedBox(box, 'nw', { x: -5, y: -5 }, size, 0, 0.01), {
      x: 0.35,
      y: 0.4,
      w: 0.25,
      h: 0.15,
    });
  });

  it('grows along the rotated axis when rotated by 90 degrees', () => {
    const result = resizeRotatedBox(box, 'e', { x: 0, y: 10 }, size, 90, 0.01);
    expect(result.w).toBeCloseTo(0.3, 6);
    expect(result.h).toBeCloseTo(0.1, 6);
    expect(result.x + result.w / 2).toBeCloseTo(0.5, 6);
    expect(result.y + result.h / 2).toBeCloseTo(0.55, 6);
  });

  it('ignores movement across the rotated axis', () => {
    const result = resizeRotatedBox(box, 'e', { x: 10, y: 0 }, size, 90, 0.01);
    close(result, box);
  });

  it('keeps the minimum size', () => {
    const result = resizeRotatedBox(box, 'w', { x: 50, y: 0 }, size, 0, 0.01);
    expect(result.w).toBeCloseTo(0.01, 6);
    expect(result.x + result.w).toBeCloseTo(0.6, 6);
  });
});
