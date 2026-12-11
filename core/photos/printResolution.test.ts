import { describe, expect, it } from 'vitest';
import { isLowResolution, photoPrintDpi } from './printResolution';

const frame = (w: number, h: number) => ({ x: 0, y: 0, w, h, rotation: 0 });

describe('photoPrintDpi', () => {
  it('uses the tighter side when the photo covers the frame', () => {
    const dpi = photoPrintDpi(
      { transform: frame(254, 127), crop: 'cover' },
      { width: 3000, height: 1000 },
    );
    expect(dpi).toBeCloseTo(200);
  });

  it('accounts for a manual crop', () => {
    const dpi = photoPrintDpi(
      { transform: frame(254, 254), crop: 'cover', cropRect: { x: 0, y: 0, w: 0.5, h: 0.5 } },
      { width: 4000, height: 4000 },
    );
    expect(dpi).toBeCloseTo(200);
  });

  it('flags small photos stretched over a large frame', () => {
    const dpi = photoPrintDpi(
      { transform: frame(420, 297), crop: 'cover' },
      { width: 1200, height: 800 },
    );
    expect(isLowResolution(dpi)).toBe(true);
    expect(isLowResolution(150)).toBe(false);
  });

  it('ignores empty frames', () => {
    expect(photoPrintDpi({ transform: frame(0, 10), crop: 'cover' }, { width: 1, height: 1 })).toBe(
      Infinity,
    );
  });
});
