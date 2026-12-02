export interface ImageStats {
  /** Mean luminance, 0..1. */
  brightness: number;
  /** Standard deviation of luminance, normalized to 0..1. */
  contrast: number;
  /** Mean saturation, 0..1. */
  saturation: number;
  /** Mean gradient magnitude, normalized to 0..1. */
  sharpness: number;
}

const MAX_SAMPLES = 24000;

function toLuma(r: number, g: number, b: number): number {
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
}

/**
 * Cheap, dependency-free image statistics over RGBA pixels. Sampled so that
 * large photos (dozens of megapixels) stay fast.
 */
export function computeImageStats(
  width: number,
  height: number,
  data: Uint8ClampedArray | number[],
): ImageStats {
  if (width <= 0 || height <= 0) {
    return { brightness: 0.5, contrast: 0, saturation: 0, sharpness: 0 };
  }
  const totalPixels = width * height;
  const stride = Math.max(1, Math.floor(Math.sqrt(totalPixels / MAX_SAMPLES)));

  let sumL = 0;
  let sumS = 0;
  let sumL2 = 0;
  let count = 0;

  for (let y = 0; y < height; y += stride) {
    for (let x = 0; x < width; x += stride) {
      const i = (y * width + x) * 4;
      const r = Number(data[i] ?? 0);
      const g = Number(data[i + 1] ?? 0);
      const b = Number(data[i + 2] ?? 0);
      const l = toLuma(r, g, b);
      const max = Math.max(r, g, b);
      const min = Math.min(r, g, b);
      const s = max === 0 ? 0 : (max - min) / max;
      sumL += l;
      sumL2 += l * l;
      sumS += s;
      count += 1;
    }
  }

  if (!count) return { brightness: 0.5, contrast: 0, saturation: 0, sharpness: 0 };

  const brightness = sumL / count;
  const variance = Math.max(0, sumL2 / count - brightness * brightness);
  const contrast = Math.min(1, Math.sqrt(variance) * 2.2);
  const saturation = Math.min(1, sumS / count);

  let gradient = 0;
  let gradientCount = 0;
  for (let y = stride; y < height; y += stride) {
    for (let x = stride; x < width; x += stride) {
      const i = (y * width + x) * 4;
      const left = (y * width + (x - stride)) * 4;
      const up = ((y - stride) * width + x) * 4;
      const l = toLuma(Number(data[i]), Number(data[i + 1]), Number(data[i + 2]));
      const lx = toLuma(Number(data[left]), Number(data[left + 1]), Number(data[left + 2]));
      const ly = toLuma(Number(data[up]), Number(data[up + 1]), Number(data[up + 2]));
      gradient += Math.abs(l - lx) + Math.abs(l - ly);
      gradientCount += 1;
    }
  }
  const sharpness = gradientCount ? Math.min(1, gradient / gradientCount / 0.18) : 0;

  return { brightness, contrast, saturation, sharpness };
}

/** How pleasant the exposure is for print; 1 around mid-brightness. */
export function exposureScore(brightness: number): number {
  const distance = Math.abs(brightness - 0.55);
  return Math.max(0, Math.min(1, 1 - distance * 2.4));
}
