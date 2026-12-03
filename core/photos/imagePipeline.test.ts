import { afterEach, describe, expect, it, vi } from 'vitest';
import type { PhotoRef } from '@/types/project';
import {
  cssFilterFor,
  defaultPhotoFilters,
  dpiForPrint,
  downscaleImage,
  loadImageSize,
  makeThumbnail,
  printWarnings,
  readExif,
} from './imagePipeline';

vi.mock('exifr', () => ({
  parse: vi.fn(async () => ({
    Make: 'Canon',
    Model: 'EOS R6',
    Orientation: 6,
    DateTimeOriginal: new Date('2024-07-14T09:30:00.000Z'),
  })),
}));

function jpeg(size = 512): Blob {
  return new Blob([new Uint8Array(size)], { type: 'image/jpeg' });
}

function ref(width: number, height: number): PhotoRef {
  return {
    id: 'p',
    fileName: 'p.jpg',
    mimeType: 'image/jpeg',
    width,
    height,
    size: 1,
    createdAt: '2026-01-01T00:00:00.000Z',
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('readExif', () => {
  it('maps exifr tags to capturedAt/camera/orientation', async () => {
    const exif = await readExif(jpeg());
    expect(exif).toEqual({
      capturedAt: '2024-07-14T09:30:00.000Z',
      camera: 'Canon EOS R6',
      orientation: 6,
    });
  });

  it('returns an empty object when exifr throws', async () => {
    const exifr = await import('exifr');
    vi.mocked(exifr.parse).mockRejectedValueOnce(new Error('no-exif'));
    await expect(readExif(jpeg())).resolves.toEqual({});
  });
});

describe('loadImageSize', () => {
  it('returns {0,0} under jsdom instead of throwing', async () => {
    await expect(loadImageSize(jpeg())).resolves.toEqual({ width: 0, height: 0 });
  });

  it('uses createImageBitmap when available', async () => {
    const close = vi.fn();
    vi.stubGlobal(
      'createImageBitmap',
      vi.fn(async () => ({ width: 4032, height: 3024, close })),
    );
    await expect(loadImageSize(jpeg())).resolves.toEqual({ width: 4032, height: 3024 });
    expect(close).toHaveBeenCalled();
  });
});

describe('downscaleImage', () => {
  it('is a no-op returning the original blob when the image already fits', async () => {
    vi.stubGlobal(
      'createImageBitmap',
      vi.fn(async () => ({ width: 800, height: 600, close: vi.fn() })),
    );
    const input = jpeg();
    const result = await downscaleImage(input, { maxEdgePx: 1600 });
    expect(result.blob).toBe(input);
    expect(result).toEqual({ blob: input, width: 800, height: 600 });
  });

  it('is a no-op when canvas/DOM are unavailable even for large images', async () => {
    vi.stubGlobal(
      'createImageBitmap',
      vi.fn(async () => ({ width: 8000, height: 6000, close: vi.fn() })),
    );
    const input = jpeg();
    const result = await downscaleImage(input, { maxEdgePx: 1024 });
    expect(result.blob).toBe(input);
  });

  it('is a no-op when the image cannot be decoded at all', async () => {
    const input = jpeg();
    const result = await downscaleImage(input, { maxEdgePx: 1024 });
    expect(result).toEqual({ blob: input, width: 0, height: 0 });
  });
});

describe('makeThumbnail', () => {
  it('falls back to the original blob when no canvas exists (jsdom)', async () => {
    const input = jpeg();
    await expect(makeThumbnail(input, 480)).resolves.toBe(input);
  });
});

describe('dpiForPrint', () => {
  it('flags a 3000×2000 photo as low DPI in a 210×297 mm frame', () => {
    const dpi = dpiForPrint(3000, 2000, { w: 210, h: 297 });
    expect(dpi).toBeCloseTo(171.06, 1);
    expect(dpi).toBeLessThan(200);
  });

  it('accepts a 6000×4000 photo for the same frame', () => {
    const dpi = dpiForPrint(6000, 4000, { w: 210, h: 297 });
    expect(dpi).toBeCloseTo(342.13, 1);
    expect(dpi).toBeGreaterThanOrEqual(200);
  });

  it('returns 0 for degenerate input', () => {
    expect(dpiForPrint(0, 0, { w: 210, h: 297 })).toBe(0);
    expect(dpiForPrint(3000, 2000, { w: 0, h: 0 })).toBe(0);
  });
});

describe('printWarnings', () => {
  it('marks 3000×2000 in A4 as low but not very low', () => {
    expect(printWarnings(ref(3000, 2000), { w: 210, h: 297 })).toEqual({
      dpi: 171,
      low: true,
      veryLow: false,
    });
  });

  it('leaves 6000×4000 in A4 without warnings', () => {
    expect(printWarnings(ref(6000, 4000), { w: 210, h: 297 })).toMatchObject({
      low: false,
      veryLow: false,
    });
  });

  it('marks tiny images as very low', () => {
    expect(printWarnings(ref(800, 600), { w: 210, h: 297 })).toMatchObject({
      low: true,
      veryLow: true,
    });
  });

  it('respects a custom minDpi', () => {
    expect(printWarnings(ref(6000, 4000), { w: 210, h: 297 }, 400).low).toBe(true);
  });
});

describe('photo filters', () => {
  it('produces a no-op CSS filter for identity values', () => {
    expect(cssFilterFor(defaultPhotoFilters())).toBe('none');
    expect(cssFilterFor(undefined)).toBe('none');
  });

  it('serializes non-identity filters in CSS order', () => {
    expect(
      cssFilterFor({
        ...defaultPhotoFilters(),
        brightness: 1.2,
        grayscale: 1,
        hueRotate: -30,
        blur: 2,
      }),
    ).toBe('brightness(1.2) blur(2px) grayscale(1) hue-rotate(-30deg)');
  });
});
