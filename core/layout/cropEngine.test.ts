import { describe, expect, it } from 'vitest';
import { analyzeDimensions } from '@/core/photo-analysis/photoAnalyzer';
import { computeCrop, orientationFit, resolutionScore } from './cropEngine';

const landscape = analyzeDimensions('landscape', 6000, 4000);

describe('crop engine', () => {
  it('crops a landscape photo for a portrait frame and increases effective ppi', () => {
    const crop = computeCrop({
      photo: landscape,
      frameAspect: 210 / 297,
      frameWidthMm: 210,
      frameHeightMm: 297,
    });
    expect(crop.rect.w).toBeLessThan(1);
    expect(crop.rect.h).toBe(1);
    expect(crop.effectivePpi).toBeGreaterThan(150);
    expect(crop.orientationFit).toBeLessThan(0.5);
    expect(crop.focusRetention).toBe(1);
  });

  it('keeps the focus point toward the requested side', () => {
    const left = computeCrop({
      photo: { ...landscape, focus: { x: 0.05, y: 0.5 } },
      frameAspect: 1,
      frameWidthMm: 200,
      frameHeightMm: 200,
    });
    const right = computeCrop({
      photo: { ...landscape, focus: { x: 0.95, y: 0.5 } },
      frameAspect: 1,
      frameWidthMm: 200,
      frameHeightMm: 200,
    });
    expect(left.rect.x).toBeLessThan(0.1);
    expect(right.rect.x).toBeGreaterThan(0.9 - right.rect.w);
    expect(left.panX).toBeGreaterThan(right.panX);
  });

  it('reports a better orientation fit for a matching frame', () => {
    const wide = orientationFit(landscape.aspect, 1.6);
    const tall = orientationFit(landscape.aspect, 0.6);
    expect(wide).toBeGreaterThan(tall);
    expect(resolutionScore(300)).toBe(1);
    expect(resolutionScore(75)).toBeCloseTo(0.5, 1);
  });
});
