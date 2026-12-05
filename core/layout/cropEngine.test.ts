import { describe, expect, it } from 'vitest';
import { analyzeDimensions } from '@/core/photo-analysis/photoAnalyzer';
import { computeCrop, cropInsideContent, orientationFit, resolutionScore } from './cropEngine';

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

  it('crops inside the detected content rect with the frame aspect', () => {
    const content = { x: 0.1, y: 0.15, w: 0.8, h: 0.7 };
    const crop = cropInsideContent({
      imageWidth: 4000,
      imageHeight: 3000,
      content,
      frameAspect: 1,
      focus: { x: 0.5, y: 0.5 },
    });
    expect(crop.x).toBeGreaterThanOrEqual(content.x - 1e-6);
    expect(crop.y).toBeGreaterThanOrEqual(content.y - 1e-6);
    expect(crop.x + crop.w).toBeLessThanOrEqual(content.x + content.w + 1e-6);
    expect(crop.y + crop.h).toBeLessThanOrEqual(content.y + content.h + 1e-6);
    const pixelAspect = (crop.w * 4000) / (crop.h * 3000);
    expect(pixelAspect).toBeCloseTo(1, 2);
  });

  it('keeps the focus point inside the content crop', () => {
    const content = { x: 0.2, y: 0.2, w: 0.5, h: 0.5 };
    const left = cropInsideContent({
      imageWidth: 3000,
      imageHeight: 3000,
      content,
      frameAspect: 0.75,
      focus: { x: 0.05, y: 0.5 },
    });
    const right = cropInsideContent({
      imageWidth: 3000,
      imageHeight: 3000,
      content,
      frameAspect: 0.75,
      focus: { x: 0.95, y: 0.5 },
    });
    expect(left.x).toBeCloseTo(content.x, 5);
    expect(right.x).toBeCloseTo(content.x + content.w - right.w, 5);
    expect(left.x).toBeLessThan(right.x);
  });

  it('reports a better orientation fit for a matching frame', () => {
    const wide = orientationFit(landscape.aspect, 1.6);
    const tall = orientationFit(landscape.aspect, 0.6);
    expect(wide).toBeGreaterThan(tall);
    expect(resolutionScore(300)).toBe(1);
    expect(resolutionScore(75)).toBeCloseTo(0.5, 1);
  });
});
