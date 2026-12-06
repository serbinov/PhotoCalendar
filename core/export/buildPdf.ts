import {
  PDFDocument,
  clip,
  closePath,
  endPath,
  lineTo,
  moveTo,
  popGraphicsState,
  pushGraphicsState,
  rgb,
  type PDFImage,
  type PDFPage,
} from 'pdf-lib';
import type { PrintComponent, PrintProfile, SizeMm } from '@/types/print';
import { mmToPt } from '@/lib/units';
import {
  cropMarks,
  markMarginMm,
  markSheetMm,
  prepressBoxes,
  registrationTarget,
  componentFileName,
  type CropMarksOptions,
} from './prepress';

/**
 * PDF builder for prepress pages. Pure Node/worker code — no DOM.
 *
 * Each input page gets MediaBox / BleedBox / TrimBox set in points. When crop
 * marks are requested the MediaBox is enlarged to the mark sheet (see
 * `markSheetMm`) so the marks never intrude into the bleed area.
 */

export interface PdfImageInput {
  bytes: Uint8Array;
  format: 'png' | 'jpg';
  widthPx: number;
  heightPx: number;
}

export interface PdfPageInput {
  profile: PrintProfile;
  component: PrintComponent;
  image?: PdfImageInput;
}

export interface PdfOptions {
  title?: string;
  creator?: string;
  producer?: string;
  /** Draw crop marks outside the bleed. Defaults to true. */
  withCropMarks?: boolean;
  /** Trim-only sheet: no bleed, no crop marks, media = trim. */
  marginless?: boolean;
  /** Bleed sheet without crop marks: media = trim + 2×bleed. */
  bleedOnly?: boolean;
  /** Draw registration targets on the media edges. Defaults to false. */
  withRegistration?: boolean;
  cropMarks?: CropMarksOptions;
}

const MARK_WIDTH_PT = 0.5;
const REGISTRATION_RADIUS_PT = 6;
const BLACK = rgb(0, 0, 0);

interface PageGeometry {
  sheet: SizeMm;
  bleed: SizeMm;
  trim: SizeMm;
  marginMm: number;
  bleedMm: number;
}

function pageGeometry(input: PdfPageInput, options: PdfOptions): PageGeometry {
  const marginless = options.marginless ?? false;
  const bleedOnly = !marginless && (options.bleedOnly ?? false);
  const bleedMm = marginless ? 0 : input.profile.bleedMm;
  const withMarks = marginless || bleedOnly ? false : (options.withCropMarks ?? true);
  const marginMm = withMarks ? markMarginMm(bleedMm, options.cropMarks) : 0;
  const boxes = marginless
    ? {
        media: input.component.trimMm,
        bleed: input.component.trimMm,
        trim: input.component.trimMm,
      }
    : prepressBoxes(input.profile, input.component);
  const sheet = withMarks ? markSheetMm(boxes.media, bleedMm, options.cropMarks) : boxes.media;
  return { sheet, bleed: boxes.bleed, trim: boxes.trim, marginMm, bleedMm };
}

function applyBoxes(page: PDFPage, geo: PageGeometry): void {
  const marginPt = mmToPt(geo.marginMm);
  const bleedPt = mmToPt(geo.bleedMm);
  const bleedW = mmToPt(geo.bleed.w);
  const bleedH = mmToPt(geo.bleed.h);
  const trimW = mmToPt(geo.trim.w);
  const trimH = mmToPt(geo.trim.h);

  page.setMediaBox(0, 0, mmToPt(geo.sheet.w), mmToPt(geo.sheet.h));
  page.setBleedBox(marginPt, marginPt, bleedW, bleedH);
  page.setTrimBox(marginPt + bleedPt, marginPt + bleedPt, trimW, trimH);
}

async function embedImage(doc: PDFDocument, image: PdfImageInput): Promise<PDFImage> {
  return image.format === 'png' ? doc.embedPng(image.bytes) : doc.embedJpg(image.bytes);
}

/** Draw the image covering the bleed box, preserving aspect, clipped to the box. */
async function drawCoverImage(
  doc: PDFDocument,
  page: PDFPage,
  image: PdfImageInput,
  bleedPtX: number,
  bleedPtY: number,
  bleedPtW: number,
  bleedPtH: number,
): Promise<void> {
  const embedded = await embedImage(doc, image);
  const scale = Math.max(bleedPtW / image.widthPx, bleedPtH / image.heightPx);
  const drawW = image.widthPx * scale;
  const drawH = image.heightPx * scale;
  const x = bleedPtX + (bleedPtW - drawW) / 2;
  const y = bleedPtY + (bleedPtH - drawH) / 2;

  page.pushOperators(
    pushGraphicsState(),
    moveTo(bleedPtX, bleedPtY),
    lineTo(bleedPtX + bleedPtW, bleedPtY),
    lineTo(bleedPtX + bleedPtW, bleedPtY + bleedPtH),
    lineTo(bleedPtX, bleedPtY + bleedPtH),
    closePath(),
    clip(),
    endPath(),
  );
  page.drawImage(embedded, { x, y, width: drawW, height: drawH });
  page.pushOperators(popGraphicsState());
}

function drawMarks(page: PDFPage, geo: PageGeometry, options: PdfOptions): void {
  const lines = cropMarks(geo.sheet, geo.bleedMm, options.cropMarks);
  for (const line of lines) {
    page.drawLine({
      start: { x: mmToPt(line.x1), y: mmToPt(line.y1) },
      end: { x: mmToPt(line.x2), y: mmToPt(line.y2) },
      thickness: MARK_WIDTH_PT,
      color: BLACK,
    });
  }
}

function drawRegistration(page: PDFPage, geo: PageGeometry): void {
  for (const center of registrationTarget(geo.sheet)) {
    page.drawCircle({
      x: mmToPt(center.x),
      y: mmToPt(center.y),
      size: REGISTRATION_RADIUS_PT,
      borderColor: BLACK,
      borderWidth: MARK_WIDTH_PT,
    });
  }
}

async function addPage(doc: PDFDocument, input: PdfPageInput, options: PdfOptions): Promise<void> {
  const geo = pageGeometry(input, options);
  const page = doc.addPage([mmToPt(geo.sheet.w), mmToPt(geo.sheet.h)]);
  applyBoxes(page, geo);

  if (input.image) {
    const base = mmToPt(geo.marginMm);
    await drawCoverImage(
      doc,
      page,
      input.image,
      base,
      base,
      mmToPt(geo.bleed.w),
      mmToPt(geo.bleed.h),
    );
  }

  if (options.withRegistration) drawRegistration(page, geo);
  if (options.withCropMarks ?? true) drawMarks(page, geo, options);
}

/** Build a single PDF document containing one page per input, in order. */
export async function buildPdf(
  pages: PdfPageInput[],
  options: PdfOptions = {},
): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle(options.title ?? 'PhotoCalendar');
  doc.setCreator(options.creator ?? 'PhotoCalendar Studio');
  doc.setProducer(options.producer ?? 'PhotoCalendar Studio');

  for (const input of pages) {
    await addPage(doc, input, options);
  }

  return doc.save();
}

/** Convenience: one PDF per component keyed by {@link componentFileName}. */
export async function buildComponentPdfs(
  pages: PdfPageInput[],
  options: PdfOptions = {},
): Promise<Record<string, Uint8Array>> {
  const result: Record<string, Uint8Array> = {};
  for (let index = 0; index < pages.length; index += 1) {
    const input = pages[index];
    if (!input) continue;
    const fileName = componentFileName(input.profile, input.component, index);
    result[fileName] = await buildPdf([input], options);
  }
  return result;
}
