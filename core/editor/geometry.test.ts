import { describe, expect, it } from 'vitest';
import {
  clampSize,
  clampToPage,
  keepAspect,
  pointInRect,
  rectContains,
  rectsIntersect,
  rotatedBounds,
  snapRect,
  snapRotation,
} from './geometry';

describe('geometry', () => {
  it('detects intersections and containment', () => {
    const a = { x: 0, y: 0, w: 10, h: 10 };
    expect(rectsIntersect(a, { x: 5, y: 5, w: 10, h: 10 })).toBe(true);
    expect(rectsIntersect(a, { x: 11, y: 11, w: 2, h: 2 })).toBe(false);
    expect(rectContains(a, { x: 2, y: 2, w: 4, h: 4 })).toBe(true);
    expect(rectContains(a, { x: 9, y: 9, w: 4, h: 4 })).toBe(false);
    expect(pointInRect({ x: 3, y: 3 }, a)).toBe(true);
    expect(pointInRect({ x: 30, y: 3 }, a)).toBe(false);
  });

  it('computes rotated bounding boxes', () => {
    const bounds = rotatedBounds({ x: 0, y: 0, w: 10, h: 10, rotation: 45 });
    expect(bounds.w).toBeCloseTo(Math.SQRT2 * 10, 5);
    expect(bounds.h).toBeCloseTo(Math.SQRT2 * 10, 5);
    const unrotated = rotatedBounds({ x: 1, y: 2, w: 10, h: 10, rotation: 0 });
    expect(unrotated).toEqual({ x: 1, y: 2, w: 10, h: 10 });
  });

  it('snaps to page edges', () => {
    const result = snapRect({ x: 0.6, y: 100, w: 20, h: 20 }, { w: 210, h: 297 }, []);
    expect(result.x).toBe(0);
    expect(result.guides.some((g) => g.orientation === 'v' && g.position === 0)).toBe(true);
  });

  it('snaps to the page center and to other objects', () => {
    const result = snapRect(
      { x: 90, y: 130, w: 30, h: 30 },
      { w: 210, h: 297 },
      [{ rect: { x: 100, y: 200, w: 40, h: 10 }, excludeId: 'b' }],
    );
    expect(result.x).toBeCloseTo(90, 1);
    expect(result.guides.length).toBeGreaterThan(0);
  });

  it('does not snap beyond the tolerance', () => {
    const result = snapRect({ x: 10, y: 10, w: 20, h: 20 }, { w: 210, h: 297 }, [], 1);
    expect(result.x).toBe(10);
    expect(result.guides).toHaveLength(0);
  });

  it('clamps minimal size and aspect ratio', () => {
    expect(clampSize(0.1, 0.1)).toEqual({ w: 2, h: 2 });
    const kept = keepAspect(100, 10, 2);
    expect(kept.w / kept.h).toBeCloseTo(2, 2);
  });

  it('keeps objects near the page', () => {
    const clamped = clampToPage({ x: -1000, y: 1e6, w: 10, h: 10 }, { w: 100, h: 100 });
    expect(clamped.x).toBe(-5);
    expect(clamped.y).toBe(95);
  });

  it('snaps rotation to 45° steps with a strong modifier', () => {
    expect(snapRotation(100, false)).toBe(100);
    expect(snapRotation(100, true)).toBe(90);
    expect(snapRotation(-10, false)).toBe(350);
  });
});
