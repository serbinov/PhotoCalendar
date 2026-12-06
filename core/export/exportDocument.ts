import type { Page, ProjectDoc } from '@/types';
import type { PrintComponent, PrintProfile } from '@/types/print';
import { getProfile } from '@/core/print/printProfiles';
import type { Locale } from '@/lib/locales';
import { buildPdf, type PdfPageInput } from './buildPdf';
import {
  renderPageToBlob,
  renderPagesToBlobs,
  type RenderOptions,
  type RenderedPage,
} from './renderPages';

export interface DocumentExportOptions {
  dpi?: number;
  withCropMarks?: boolean;
  /** Trim-only PDF: no bleed and no crop marks. */
  marginless?: boolean;
  /** Bleed-only PDF: trim + bleed, no crop marks. */
  bleedOnly?: boolean;
  loadImage: RenderOptions['loadImage'];
  maxMegapixels?: number;
}

export interface DocumentExportResult {
  bytes: Uint8Array;
  pages: RenderedPage[];
}

function componentForPage(profile: PrintProfile, page: Page, index: number): PrintComponent {
  const byKind = profile.components.find((c) => c.kind === page.components.kind);
  if (byKind) return byKind;
  return profile.components[index] ?? profile.components[0]!;
}

function localeOf(doc: ProjectDoc): Locale {
  return doc.meta.locale === 'en' ? 'en' : 'ru';
}

export async function exportDocumentPngs(
  doc: ProjectDoc,
  options: DocumentExportOptions,
): Promise<RenderedPage[]> {
  const profile = getProfile(doc.printProfileId);
  return renderPagesToBlobs(doc.pages, profile, doc.calendar.year, localeOf(doc), {
    dpi: options.dpi,
    loadImage: options.loadImage,
    maxMegapixels: options.maxMegapixels,
  });
}

export async function exportDocumentPdf(
  doc: ProjectDoc,
  options: DocumentExportOptions,
): Promise<DocumentExportResult> {
  const profile = getProfile(doc.printProfileId);
  const pages: PdfPageInput[] = [];
  const renderedPages: RenderedPage[] = [];

  for (let index = 0; index < doc.pages.length; index += 1) {
    const page = doc.pages[index]!;
    const rendered = await renderPageToBlob(page, profile, doc.calendar.year, localeOf(doc), {
      dpi: options.dpi,
      loadImage: options.loadImage,
      maxMegapixels: options.maxMegapixels,
    });
    renderedPages.push(rendered);
    const bytes = new Uint8Array(await rendered.blob.arrayBuffer());
    pages.push({
      profile,
      component: componentForPage(profile, page, index),
      image: { bytes, format: 'png', widthPx: rendered.widthPx, heightPx: rendered.heightPx },
    });
  }

  const bytes = await buildPdf(pages, {
    title: doc.meta.title,
    creator: 'PhotoCalendar Studio',
    producer: 'PhotoCalendar Studio',
    withCropMarks: options.withCropMarks ?? true,
    marginless: options.marginless ?? false,
    bleedOnly: options.bleedOnly ?? false,
  });

  return { bytes, pages: renderedPages };
}
