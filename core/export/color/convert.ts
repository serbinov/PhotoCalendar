import {
  INTENT_RELATIVE_COLORIMETRIC,
  TYPE_CMYK_8,
  TYPE_RGB_8,
  cmsFLAGS_BLACKPOINTCOMPENSATION,
  instantiate,
} from 'lcms-wasm';

export interface ColorAssets {
  wasm: Uint8Array;
  srgb: Uint8Array;
  fogra39: Uint8Array;
}

/** Pixels converted between two pauses that let the page stay responsive. */
const CHUNK_PIXELS = 512 * 1024;

export function rgbFromRgba(rgba: Uint8Array | Uint8ClampedArray): Uint8Array {
  const pixels = rgba.length / 4;
  const rgb = new Uint8Array(pixels * 3);
  for (let i = 0; i < pixels; i += 1) {
    rgb[i * 3] = rgba[i * 4]!;
    rgb[i * 3 + 1] = rgba[i * 4 + 1]!;
    rgb[i * 3 + 2] = rgba[i * 4 + 2]!;
  }
  return rgb;
}

/** sRGB to Coated FOGRA39 with a total ink limit of 300%. */
export async function createCmykConverter(assets: ColorAssets) {
  const lcms = await instantiate({ wasmBinary: assets.wasm });
  const open = (bytes: Uint8Array) => lcms.cmsOpenProfileFromMem(bytes, bytes.byteLength);
  const transform = lcms.cmsCreateTransform(
    open(assets.srgb),
    TYPE_RGB_8,
    open(assets.fogra39),
    TYPE_CMYK_8,
    INTENT_RELATIVE_COLORIMETRIC,
    cmsFLAGS_BLACKPOINTCOMPENSATION,
  );
  if (!transform) throw new Error('CMYK transform could not be created');

  return async function toCmyk(rgb: Uint8Array): Promise<Uint8Array> {
    const pixels = rgb.length / 3;
    const cmyk = new Uint8Array(pixels * 4);
    for (let start = 0; start < pixels; start += CHUNK_PIXELS) {
      const count = Math.min(CHUNK_PIXELS, pixels - start);
      const chunk = rgb.subarray(start * 3, (start + count) * 3);
      cmyk.set(lcms.cmsDoTransform(transform, chunk, count), start * 4);
      await new Promise((resolve) => setTimeout(resolve, 0));
    }
    return cmyk;
  };
}
