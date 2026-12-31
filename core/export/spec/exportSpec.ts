import type { ProjectDoc } from '@/types';
import { targetBleedMm } from '@/core/print/printShops';
import { componentForPage } from '../exportDocument';
import { renderPageToBlob, type RenderOptions } from '../renderPages';
import { buildSpecPdf } from './buildSpecPdf';
import { buildSpec, type SpecInput } from './specSheet';

const THUMB_EDGE_PX = 900;
const SINGLE_EDGE_PX = 1800;
const THUMB_QUALITY = 0.88;

async function toJpeg(png: Blob): Promise<Uint8Array> {
  const image = await createImageBitmap(png);
  const canvas = document.createElement('canvas');
  canvas.width = image.width;
  canvas.height = image.height;
  canvas.getContext('2d')?.drawImage(image, 0, 0);
  image.close();
  const jpeg = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, 'image/jpeg', THUMB_QUALITY),
  );
  if (!jpeg) throw new Error('canvas.toBlob returned null');
  return new Uint8Array(await jpeg.arrayBuffer());
}

/** The second PDF for the print shop: sizes, margins, drawings and page thumbnails. */
export async function exportSpecPdf(
  input: SpecInput & Pick<RenderOptions, 'loadImage'>,
): Promise<Uint8Array> {
  const { doc, target, t, locale } = input;
  const spec = buildSpec(input);
  const profile = { ...input.profile, bleedMm: targetBleedMm(target, input.profile) };
  const edgePx = doc.pages.length === 1 ? SINGLE_EDGE_PX : THUMB_EDGE_PX;
  const thumbs: Uint8Array[] = [];
  for (const [index, page] of doc.pages.entries()) {
    const { trimMm, bleedMm } = spec.pages[index]!;
    const longest = Math.max(trimMm.w, trimMm.h) + bleedMm * 2;
    const { blob } = await renderPageToBlob(page, profile, doc.calendar.year, calendarLocale(doc), {
      dpi: (edgePx * 25.4) / longest,
      loadImage: input.loadImage,
      foldBottomMm: componentForPage(profile, page, index).foldBottomMm,
    });
    thumbs.push(await toJpeg(blob));
  }
  const { SPEC_FONTS } = await import('./assets');
  return buildSpecPdf(spec, { fonts: SPEC_FONTS, thumbs, t, locale });
}

function calendarLocale(doc: ProjectDoc): 'ru' | 'en' {
  return doc.meta.locale === 'en' ? 'en' : 'ru';
}
