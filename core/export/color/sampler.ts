import type { PdfColor } from '@/core/print/printShops';
import type { PdfImageInput } from '../buildPdf';
import { createCmykConverter, rgbFromRgba, type ColorAssets } from './convert';
import { deflate } from './deflate';

async function readPixels(png: Blob) {
  const bitmap = await createImageBitmap(png, { colorSpaceConversion: 'none' });
  const canvas = document.createElement('canvas');
  canvas.width = bitmap.width;
  canvas.height = bitmap.height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('Canvas 2D context is unavailable');
  ctx.drawImage(bitmap, 0, 0);
  bitmap.close();
  return ctx.getImageData(0, 0, canvas.width, canvas.height);
}

/** Turns a rendered page into the samples a CMYK or PDF/X-4 file stores. */
export async function createSampler(color: Exclude<PdfColor, 'rgb'>, assets: ColorAssets) {
  const toCmyk = color === 'cmyk' ? await createCmykConverter(assets) : null;
  return async (png: Blob): Promise<PdfImageInput> => {
    const { data, width, height } = await readPixels(png);
    const rgb = rgbFromRgba(data);
    return {
      bytes: await deflate(toCmyk ? await toCmyk(rgb) : rgb),
      format: toCmyk ? 'cmyk' : 'srgb',
      widthPx: width,
      heightPx: height,
    };
  };
}
