import type { Page, ProjectDoc } from '@/types';
import type { PrintComponent, PrintProfile } from '@/types/print';
import { unfoldedStand } from '@/core/print/deskTentSpecs';
import { getProfile } from '@/core/print/printProfiles';
import type { Locale } from '@/lib/locales';
import type { PdfColor } from '@/core/print/printShops';
import { buildPdf, type PdfImageInput, type PdfPageInput } from './buildPdf';
import type { ColorAssets } from './color/convert';
import { createSampler } from './color/sampler';
import { renderPageToBlob, type RenderOptions, type RenderedPage } from './renderPages';

export interface DocumentExportOptions {
  dpi?: number;
  withCropMarks?: boolean;
  /** Trim-only PDF: no bleed and no crop marks. */
  marginless?: boolean;
  /** Bleed-only PDF: trim + bleed, no crop marks. */
  bleedOnly?: boolean;
  /** Replaces the bleed of the print profile, for a particular print shop. */
  bleedMm?: number;
  /** `cmyk` converts to FOGRA39; `x4` keeps RGB and writes PDF/X-4. */
  color?: PdfColor;
  loadImage: RenderOptions['loadImage'];
  maxMegapixels?: number;
  watermark?: RenderOptions['watermark'];
}

export interface DocumentExportResult {
  bytes: Uint8Array;
  pages: RenderedPage[];
}

export function componentForPage(profile: PrintProfile, page: Page, index: number): PrintComponent {
  const byKind = profile.components.find((c) => c.kind === page.components.kind);
  if (byKind) return byKind;
  return profile.components[index] ?? profile.components[0]!;
}

/** Folded stands are printed flat, so the PDF page takes the size of the whole strip. */
function flatComponent(component: PrintComponent): PrintComponent {
  const flat = unfoldedStand(component);
  return flat ? { ...component, trimMm: flat.trimMm } : component;
}

function localeOf(doc: ProjectDoc): Locale {
  return doc.meta.locale === 'en' ? 'en' : 'ru';
}

function exportProfile(doc: ProjectDoc, options: DocumentExportOptions): PrintProfile {
  const profile = getProfile(doc.printProfileId);
  return options.bleedMm === undefined ? profile : { ...profile, bleedMm: options.bleedMm };
}

export async function exportDocumentPngs(
  doc: ProjectDoc,
  options: DocumentExportOptions,
): Promise<RenderedPage[]> {
  const profile = exportProfile(doc, options);
  const rendered: RenderedPage[] = [];
  for (const [index, page] of doc.pages.entries()) {
    rendered.push(
      await renderPageToBlob(page, profile, doc.calendar.year, localeOf(doc), {
        dpi: options.dpi,
        loadImage: options.loadImage,
        maxMegapixels: options.maxMegapixels,
        watermark: options.watermark,
        foldBottomMm: componentForPage(profile, page, index).foldBottomMm,
      }),
    );
  }
  return rendered;
}

export async function exportDocumentPdf(
  doc: ProjectDoc,
  options: DocumentExportOptions,
): Promise<DocumentExportResult> {
  const profile = exportProfile(doc, options);
  const pages: PdfPageInput[] = [];
  const color = options.color ?? 'rgb';
  let assets: ColorAssets | undefined;
  let sample: ((png: Blob) => Promise<PdfImageInput>) | undefined;
  if (color !== 'rgb') {
    assets = (await import('./color/assets')).COLOR_ASSETS;
    sample = await createSampler(color, assets);
  }
  const renderedPages: RenderedPage[] = [];

  for (let index = 0; index < doc.pages.length; index += 1) {
    const page = doc.pages[index]!;
    const component = componentForPage(profile, page, index);
    const rendered = await renderPageToBlob(page, profile, doc.calendar.year, localeOf(doc), {
      dpi: options.dpi,
      loadImage: options.loadImage,
      maxMegapixels: options.maxMegapixels,
      foldBottomMm: component.foldBottomMm,
      watermark: options.watermark,
      ...(options.marginless ? { bleedMm: 0 } : {}),
    });
    renderedPages.push(rendered);
    pages.push({
      profile,
      component: flatComponent(component),
      creasesMm: unfoldedStand(component)?.creasesMm,
      image: sample
        ? await sample(rendered.blob)
        : {
            bytes: new Uint8Array(await rendered.blob.arrayBuffer()),
            format: 'png',
            widthPx: rendered.widthPx,
            heightPx: rendered.heightPx,
          },
    });
  }

  const bytes = await buildPdf(pages, {
    title: doc.meta.title,
    creator: 'PhotoCalendar Studio',
    producer: 'PhotoCalendar Studio',
    withCropMarks: options.withCropMarks ?? true,
    marginless: options.marginless ?? false,
    bleedOnly: options.bleedOnly ?? false,
    ...(color === 'x4' && assets
      ? { x4: { srgbProfile: assets.srgb, outputProfile: assets.fogra39 } }
      : {}),
  });

  return { bytes, pages: renderedPages };
}
