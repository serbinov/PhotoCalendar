// @vitest-environment node
import { readFileSync } from 'node:fs';
import { inflateSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { createCmykConverter, rgbFromRgba } from './convert';
import { deflate } from './deflate';

const read = (path: string) => new Uint8Array(readFileSync(path));
const assets = {
  wasm: read('node_modules/lcms-wasm/dist/lcms.wasm'),
  srgb: read('core/export/color/profiles/sRGB2014.icc'),
  fogra39: read('core/export/color/profiles/Coated_Fogra39L_VIGC_300.icc'),
};

describe('CMYK conversion', () => {
  it('keeps paper white and stays within 300% of ink', async () => {
    const toCmyk = await createCmykConverter(assets);
    const [c, m, y, k, ...black] = await toCmyk(new Uint8Array([255, 255, 255, 0, 0, 0]));
    expect([c, m, y, k]).toEqual([0, 0, 0, 0]);
    const ink = black.reduce((sum, value) => sum + value, 0) / 255;
    expect(ink).toBeGreaterThan(2);
    expect(ink).toBeLessThanOrEqual(3.01);
  });

  it('drops alpha and compresses without loss', async () => {
    const rgb = rgbFromRgba(new Uint8Array([1, 2, 3, 255, 4, 5, 6, 255]));
    expect([...rgb]).toEqual([1, 2, 3, 4, 5, 6]);
    expect([...inflateSync(await deflate(rgb))]).toEqual([...rgb]);
  });
});
