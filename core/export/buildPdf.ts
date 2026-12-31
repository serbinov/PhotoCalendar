import {
  PDFDocument,
  clip,
  closePath,
  endPath,
  lineTo,
  moveTo,
  popGraphicsState,
  PDFName,
  cmyk,
  concatTransformationMatrix,
  drawObject,
  type Color,
  type PDFRef,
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
import { embedIccProfile, markAsPdfX4 } from './pdfx';

/**
 * PDF builder for prepress pages. Pure Node/worker code — no DOM.
 *
 * Each input page gets MediaBox / BleedBox / TrimBox set in points. When crop
 * marks are requested the MediaBox is enlarged to the mark sheet (see
 * `markSheetMm`) so the marks never intrude into the bleed area.
 */

export type PdfImageInput = { widthPx: number; heightPx: number; bytes: Uint8Array } & (
  | { format: 'png' | 'jpg' }
  /** Deflated 8-bit samples: CMYK, or RGB tagged with the sRGB profile. */
  | { format: 'cmyk' | 'srgb' }
);

export interface PdfPageInput {
  profile: PrintProfile;
  component: PrintComponent;
  image?: PdfImageInput;
  /** Fold lines from the top trim edge; marked with short ticks inside the bleed only. */
  creasesMm?: readonly number[];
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
  /** PDF/X-4 with these profiles; without it a plain PDF 1.4. */
  x4?: { srgbProfile: Uint8Array; outputProfile: Uint8Array };
}

const MARK_WIDTH_PT = 0.5;
const REGISTRATION_RADIUS_PT = 6;
const CREASE_TICK_SHARE = 2 / 3;
const BLACK = rgb(0, 0, 0);
const CMYK_BLACK = cmyk(0, 0, 0, 1);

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

/** Places already converted samples as an image object of their own colour space. */
function addSamples(
  doc: PDFDocument,
  image: PdfImageInput,
  srgbProfile: PDFRef | undefined,
): PDFRef {
  if (image.format === 'srgb' && !srgbProfile) throw new Error('sRGB samples need a profile');
  const stream = doc.context.stream(image.bytes, {
    Type: 'XObject',
    Subtype: 'Image',
    Width: image.widthPx,
    Height: image.heightPx,
    ColorSpace: image.format === 'cmyk' ? 'DeviceCMYK' : ['ICCBased', srgbProfile!],
    BitsPerComponent: 8,
    Filter: 'FlateDecode',
  });
  return doc.context.register(stream);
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
  srgbProfile: PDFRef | undefined,
): Promise<void> {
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
  if (image.format === 'png' || image.format === 'jpg') {
    const embedded: PDFImage = await (image.format === 'png'
      ? doc.embedPng(image.bytes)
      : doc.embedJpg(image.bytes));
    page.drawImage(embedded, { x, y, width: drawW, height: drawH });
  } else {
    const name = PDFName.of('PageImage');
    page.node.setXObject(name, addSamples(doc, image, srgbProfile));
    page.pushOperators(
      pushGraphicsState(),
      concatTransformationMatrix(drawW, 0, 0, drawH, x, y),
      drawObject(name),
      popGraphicsState(),
    );
  }
  page.pushOperators(popGraphicsState());
}

function drawMarks(page: PDFPage, geo: PageGeometry, options: PdfOptions, color: Color): void {
  const lines = cropMarks(geo.sheet, geo.bleedMm, options.cropMarks);
  for (const line of lines) {
    page.drawLine({
      start: { x: mmToPt(line.x1), y: mmToPt(line.y1) },
      end: { x: mmToPt(line.x2), y: mmToPt(line.y2) },
      thickness: MARK_WIDTH_PT,
      color,
    });
  }
}

/** Ticks stay in the bleed, so they are cut off and never show on the finished stand. */
function drawCreaseTicks(
  page: PDFPage,
  geo: PageGeometry,
  creasesMm: readonly number[],
  color: Color,
): void {
  if (geo.bleedMm <= 0) return;
  const length = geo.bleedMm * CREASE_TICK_SHARE;
  const left = geo.marginMm;
  const right = geo.marginMm + geo.bleed.w;
  for (const crease of creasesMm) {
    const y = mmToPt(geo.marginMm + geo.bleedMm + geo.trim.h - crease);
    for (const [from, to] of [
      [left, left + length],
      [right - length, right],
    ] as const) {
      page.drawLine({
        start: { x: mmToPt(from), y },
        end: { x: mmToPt(to), y },
        thickness: MARK_WIDTH_PT,
        color,
      });
    }
  }
}

function drawRegistration(page: PDFPage, geo: PageGeometry, color: Color): void {
  for (const center of registrationTarget(geo.sheet)) {
    page.drawCircle({
      x: mmToPt(center.x),
      y: mmToPt(center.y),
      size: REGISTRATION_RADIUS_PT,
      borderColor: color,
      borderWidth: MARK_WIDTH_PT,
    });
  }
}

async function addPage(
  doc: PDFDocument,
  input: PdfPageInput,
  options: PdfOptions,
  srgbProfile: PDFRef | undefined,
): Promise<void> {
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
      srgbProfile,
    );
  }

  const format = input.image?.format;
  const black = options.x4 || format === 'cmyk' ? CMYK_BLACK : BLACK;

  if (input.creasesMm) drawCreaseTicks(page, geo, input.creasesMm, black);
  if (options.withRegistration) drawRegistration(page, geo, black);
  if (options.withCropMarks ?? true) drawMarks(page, geo, options, black);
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

  const srgbProfile = options.x4 && embedIccProfile(doc, options.x4.srgbProfile, 3);
  for (const input of pages) {
    await addPage(doc, input, options, srgbProfile);
  }
  if (options.x4) {
    markAsPdfX4(doc, {
      title: options.title ?? 'PhotoCalendar',
      producer: options.producer ?? 'PhotoCalendar Studio',
      outputProfile: options.x4.outputProfile,
    });
  }

  return withVersion(await doc.save({ useObjectStreams: false }), options.x4 ? 6 : 4);
}

/**
 * pdf-lib always writes 1.7 in the header. Some shops accept only up to 1.4, and
 * PDF/X-4 is defined on 1.6; without object streams nothing here needs more.
 */
function withVersion(bytes: Uint8Array, minor: 4 | 6): Uint8Array {
  bytes.set([0x30 + minor], '%PDF-1.'.length);
  return bytes;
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
