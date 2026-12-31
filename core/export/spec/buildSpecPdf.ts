import {
  PDFDocument,
  PDFName,
  beginText,
  endText,
  rgb,
  setFillingColor,
  setFontAndSize,
  setTextMatrix,
  showText,
  type Color,
  type PDFPage,
} from 'pdf-lib';
import type { SizeMm } from '@/types/print';
import type { Locale } from '@/lib/locales';
import { mmToPt } from '@/lib/units';
import { PAGE_FORMATS } from '@/core/print/formats';
import type { RectMm } from '../prepress';
import { embedTrueType, type PdfFont } from './pdfFont';
import {
  numberText,
  sizeText,
  type Spec,
  type SpecPage,
  type SpecSheet,
  type Translate,
} from './specSheet';

export interface SpecFonts {
  regular: Uint8Array;
  bold: Uint8Array;
}

export interface SpecPdfOptions {
  fonts: SpecFonts;
  /** JPEG of every page with its bleed, in the order of the file. */
  thumbs: Uint8Array[];
  t: Translate;
  locale: Locale;
}

const PAPER = PAGE_FORMATS['a4-portrait'];
const EDGE = 16;
const CONTENT_W = PAPER.w - EDGE * 2;
const FOOTER_Y = PAPER.h - 10;
const CONTENT_END = FOOTER_Y - 8;
const LABEL_W = 52;
const PT_TITLE = 18;
const PT_HEAD = 12;
const PT_TEXT = 9;
const LINE = 4.6;
const HAIR = 0.4;

const INK = rgb(0.12, 0.11, 0.11);
const MUTED = rgb(0.4, 0.38, 0.37);
const RULE = rgb(0.84, 0.82, 0.79);
const SHEET = rgb(0.985, 0.98, 0.97);
const BLEED = rgb(0.8, 0.12, 0.15);
const BLEED_FILL = rgb(0.98, 0.9, 0.9);
const SAFE = rgb(0.05, 0.45, 0.25);
const SPRING_FILL = rgb(0.85, 0.89, 0.96);
const CREASE = rgb(0.6, 0.1, 0.55);
const BLOCK = rgb(0.15, 0.35, 0.7);

interface LineStyle {
  color?: Color;
  width?: number;
  dash?: number[];
}

interface TextStyle {
  size?: number;
  bold?: boolean;
  color?: Color;
  align?: 'left' | 'center' | 'right';
  /** Reads from bottom to top. */
  upright?: boolean;
}

/** Draws in millimetres from the top left corner of the page. */
class Pen {
  constructor(
    private readonly page: PDFPage,
    private readonly fonts: { regular: PdfFont; bold: PdfFont },
  ) {
    page.node.setFontDictionary(PDFName.of('Regular'), fonts.regular.ref);
    page.node.setFontDictionary(PDFName.of('Bold'), fonts.bold.ref);
  }

  private y(mm: number): number {
    return mmToPt(PAPER.h - mm);
  }

  width(text: string, { size = PT_TEXT, bold = false }: TextStyle = {}): number {
    return this.fonts[bold ? 'bold' : 'regular'].width(text, size) / mmToPt(1);
  }

  /** `y` is the baseline. */
  text(text: string, x: number, y: number, style: TextStyle = {}): void {
    const { size = PT_TEXT, bold = false, color = INK, align = 'left', upright } = style;
    const width = this.width(text, style);
    const shift = align === 'left' ? 0 : align === 'center' ? width / 2 : width;
    const [atX, atY] = upright ? [x, y + shift] : [x - shift, y];
    this.page.pushOperators(
      beginText(),
      setFillingColor(color),
      setFontAndSize(bold ? 'Bold' : 'Regular', size),
      upright
        ? setTextMatrix(0, 1, -1, 0, mmToPt(atX), this.y(atY))
        : setTextMatrix(1, 0, 0, 1, mmToPt(atX), this.y(atY)),
      showText(this.fonts[bold ? 'bold' : 'regular'].encode(text)),
      endText(),
    );
  }

  wrap(text: string, maxW: number, style: TextStyle = {}): string[] {
    const lines: string[] = [];
    for (const part of text.split('\n')) {
      let line = '';
      for (const word of part.split(' ')) {
        const next = line ? `${line} ${word}` : word;
        if (line && this.width(next, style) > maxW) {
          lines.push(line);
          line = word;
        } else line = next;
      }
      lines.push(line);
    }
    return lines;
  }

  line(x1: number, y1: number, x2: number, y2: number, style: LineStyle = {}): void {
    this.page.drawLine({
      start: { x: mmToPt(x1), y: this.y(y1) },
      end: { x: mmToPt(x2), y: this.y(y2) },
      thickness: style.width ?? HAIR,
      color: style.color ?? INK,
      dashArray: style.dash,
    });
  }

  rect(rect: RectMm, style: LineStyle & { fill?: Color } = {}): void {
    this.page.drawRectangle({
      x: mmToPt(rect.x),
      y: this.y(rect.y + rect.h),
      width: mmToPt(rect.w),
      height: mmToPt(rect.h),
      color: style.fill,
      borderColor: style.color,
      borderWidth: style.color ? (style.width ?? HAIR) : 0,
      borderDashArray: style.dash,
    });
  }

  async image(doc: PDFDocument, jpeg: Uint8Array, rect: RectMm): Promise<void> {
    this.page.drawImage(await doc.embedJpg(jpeg), {
      x: mmToPt(rect.x),
      y: this.y(rect.y + rect.h),
      width: mmToPt(rect.w),
      height: mmToPt(rect.h),
    });
  }

  /** Horizontal dimension with ticks at both ends and the number above it. */
  across(x1: number, x2: number, y: number, label: string, color: Color = INK): void {
    this.line(x1, y, x2, y, { color });
    for (const x of [x1, x2]) this.line(x, y - 1.2, x, y + 1.2, { color });
    this.text(label, (x1 + x2) / 2, y - 1.2, { align: 'center', color });
  }

  /** Vertical dimension, the number stands to the left of the line. */
  down(x: number, y1: number, y2: number, label: string, color: Color = INK): void {
    this.line(x, y1, x, y2, { color });
    for (const y of [y1, y2]) this.line(x - 1.2, y, x + 1.2, y, { color });
    this.text(label, x - 1.2, (y1 + y2) / 2, { align: 'center', color, upright: true });
  }
}

const DASH_SAFE = [2.5, 1.5];
const DASH_CREASE = [5, 2, 1, 2];
const DASH_BLOCK = [1, 1.5];

/** Lines of one sheet at a scale; `x`, `y` is the corner of the cut line. */
function drawSheet(pen: Pen, sheet: SpecSheet, x: number, y: number, scale: number): void {
  const place = (rect: RectMm): RectMm => ({
    x: x + rect.x * scale,
    y: y + rect.y * scale,
    w: rect.w * scale,
    h: rect.h * scale,
  });
  const { trimMm, bleedMm } = sheet;
  if (bleedMm)
    pen.rect(
      place({
        x: -bleedMm,
        y: -bleedMm,
        w: trimMm.w + bleedMm * 2,
        h: trimMm.h + bleedMm * 2,
      }),
      { color: BLEED, fill: BLEED_FILL },
    );
  pen.rect(place({ x: 0, y: 0, ...trimMm }), { fill: SHEET });
  for (const rect of sheet.bindingRects) pen.rect(place(rect), { fill: SPRING_FILL });
  for (const rect of sheet.safeRects) pen.rect(place(rect), { color: SAFE, dash: DASH_SAFE });
  if (sheet.blockRect) pen.rect(place(sheet.blockRect), { color: BLOCK, dash: DASH_BLOCK });
  for (const crease of sheet.creasesMm)
    pen.line(x, y + crease * scale, x + trimMm.w * scale, y + crease * scale, {
      color: CREASE,
      width: 0.7,
      dash: DASH_CREASE,
    });
  pen.rect(place({ x: 0, y: 0, ...trimMm }), { color: INK, width: 0.8 });
}

function drawLegend(pen: Pen, sheet: SpecSheet, x: number, top: number, t: Translate): number {
  let y = top;
  const item = (key: string, draw: (at: number) => void) => {
    draw(y);
    pen.text(t(`spec.legend.${key}`), x + 13, y);
    y += 6;
  };
  const stroke = (style: LineStyle) => (at: number) =>
    pen.line(x, at - 1.1, x + 10, at - 1.1, { width: 0.8, ...style });
  item('trim', stroke({ color: INK }));
  if (sheet.bleedMm) item('bleed', stroke({ color: BLEED }));
  item('safe', stroke({ color: SAFE, dash: DASH_SAFE }));
  if (sheet.bindingMm)
    item('spring', (at) => pen.rect({ x, y: at - 2.8, w: 10, h: 3.4 }, { fill: SPRING_FILL }));
  if (sheet.creasesMm.length) item('crease', stroke({ color: CREASE, dash: DASH_CREASE }));
  if (sheet.blockRect) item('block', stroke({ color: BLOCK, dash: DASH_BLOCK }));
  return y;
}

/** The top left corner in real size, so millimetres can be checked with a ruler. */
function drawCorner(
  pen: Pen,
  sheet: SpecSheet,
  x: number,
  top: number,
  { t, locale }: SpecPdfOptions,
): number {
  const { bleedMm, safeMm, bindingMm } = sheet;
  const inset = Math.max(safeMm, bindingMm);
  const span = { w: safeMm + 24, h: inset + 16 };
  const mm = t('common.mm');
  const label = (value: number) => `${numberText(value, locale)} ${mm}`;
  pen.text(t('spec.corner'), x, top, { bold: true });
  const cutX = x + bleedMm;
  const cutY = top + 5 + bleedMm;
  if (bleedMm)
    pen.rect(
      { x, y: cutY - bleedMm, w: span.w + bleedMm, h: span.h + bleedMm },
      { fill: BLEED_FILL },
    );
  pen.rect({ x: cutX, y: cutY, ...span }, { fill: SHEET });
  if (bindingMm) pen.rect({ x: cutX, y: cutY, w: span.w, h: bindingMm }, { fill: SPRING_FILL });
  const right = cutX + span.w;
  const bottom = cutY + span.h;
  if (bleedMm) {
    pen.line(x, cutY - bleedMm, right, cutY - bleedMm, { color: BLEED });
    pen.line(x, cutY - bleedMm, x, bottom, { color: BLEED });
  }
  pen.line(cutX, cutY, right, cutY, { width: 0.8 });
  pen.line(cutX, cutY, cutX, bottom, { width: 0.8 });
  pen.line(cutX + safeMm, cutY + inset, right, cutY + inset, { color: SAFE, dash: DASH_SAFE });
  pen.line(cutX + safeMm, cutY + inset, cutX + safeMm, bottom, { color: SAFE, dash: DASH_SAFE });

  const down = (y1: number, y2: number, value: number, color: Color) => {
    pen.line(right + 2, y1, right + 2, y2, { color });
    for (const y of [y1, y2]) pen.line(right + 0.8, y, right + 3.2, y, { color });
    pen.text(label(value), right + 4.5, (y1 + y2) / 2 + 1.1, { color });
  };
  if (bleedMm) down(cutY - bleedMm, cutY, bleedMm, BLEED);
  down(cutY, cutY + inset, inset, bindingMm > safeMm ? BLOCK : SAFE);
  const under = bottom + 2.5;
  pen.line(cutX, under, cutX + safeMm, under, { color: SAFE });
  for (const at of [cutX, cutX + safeMm])
    pen.line(at, under - 1.2, at, under + 1.2, { color: SAFE });
  pen.text(label(safeMm), cutX + safeMm + 2, under + 1.1, { color: SAFE });
  return under + 12;
}

/** The stand from the side: two equal faces leaning on the bottom panel. */
function drawSide(
  pen: Pen,
  stand: NonNullable<SpecSheet['standMm']>,
  x: number,
  top: number,
  { t, locale }: SpecPdfOptions,
): void {
  const height = Math.sqrt(stand.faceMm ** 2 - (stand.depthMm / 2) ** 2);
  const scale = Math.min(34 / stand.depthMm, 46 / height);
  const mm = t('common.mm');
  const left = x + 9;
  const right = left + stand.depthMm * scale;
  const peak = top + 7;
  const base = peak + height * scale;
  const middle = (left + right) / 2;
  pen.text(t('spec.side'), x, top, { bold: true });
  pen.line(left, base, right, base, { width: 1 });
  pen.line(left, base, middle, peak, { width: 1 });
  pen.line(right, base, middle, peak, { width: 1 });
  pen.text(
    `${numberText(stand.faceMm, locale)} ${mm}`,
    (right + middle) / 2 + 2.5,
    (peak + base) / 2,
  );
  pen.text(`${numberText(stand.depthMm, locale)} ${mm}`, middle, base + 5, { align: 'center' });
}

const DRAWING = { x: EDGE + 12, w: 92, bottom: CONTENT_END - 8 };
const SIDE_X = 134;

function drawScheme(pen: Pen, sheet: SpecSheet, top: number, options: SpecPdfOptions): void {
  const { t, locale } = options;
  const mm = t('common.mm');
  const label = (value: number) => `${numberText(value, locale)} ${mm}`;
  const { trimMm, bleedMm } = sheet;
  const media = { w: trimMm.w + bleedMm * 2, h: trimMm.h + bleedMm * 2 };
  const drawTop = top + 10;
  const scale = Math.min(DRAWING.w / media.w, (DRAWING.bottom - drawTop) / media.h);
  const x = DRAWING.x + bleedMm * scale;
  const y = drawTop + bleedMm * scale;
  const right = x + trimMm.w * scale;
  const bottom = y + trimMm.h * scale;
  const out = bleedMm * scale;
  drawSheet(pen, sheet, x, y, scale);

  pen.across(x, right, y - out - 3.5, label(trimMm.w));
  if (bleedMm) pen.across(x - out, right + out, bottom + out + 7, label(media.w), BLEED);
  if (sheet.panels.length) {
    let from = y;
    for (const panel of sheet.panels) {
      const to = from + panel.heightMm * scale;
      pen.down(x - out - 3.5, from, to, label(panel.heightMm));
      pen.text(panel.label, (x + right) / 2, (from + to) / 2 + 1, {
        align: 'center',
        color: MUTED,
      });
      from = to;
    }
    pen.down(x - out - 10, y, bottom, label(trimMm.h));
  } else pen.down(x - out - 3.5, y, bottom, label(trimMm.h));
  if (bleedMm) pen.down(right + out + 7, y - out, bottom + out, label(media.h), BLEED);

  const legendEnd = drawLegend(pen, sheet, SIDE_X, drawTop, t);
  const cornerEnd = drawCorner(pen, sheet, SIDE_X, legendEnd + 8, options);
  if (sheet.standMm) drawSide(pen, sheet.standMm, SIDE_X, cornerEnd + 2, options);
}

const GAP = 6;
const CAPTION = 11;
/** Smaller thumbnails go to the next page instead. */
const MIN_THUMB_H = 40;

function thumbColumns(pages: SpecPage[]): number {
  if (pages.length === 1) return 1;
  const { w, h } = pages[0]!.trimMm;
  return w > h ? 3 : 4;
}

function mediaOf(page: SpecPage): SizeMm {
  return { w: page.trimMm.w + page.bleedMm * 2, h: page.trimMm.h + page.bleedMm * 2 };
}

export async function buildSpecPdf(spec: Spec, options: SpecPdfOptions): Promise<Uint8Array> {
  const { t, locale } = options;
  const doc = await PDFDocument.create();
  doc.setTitle(`${spec.title}. ${spec.subtitle}`);
  doc.setCreator('PhotoCalendar Studio');
  doc.setProducer('PhotoCalendar Studio');
  const fonts = {
    regular: embedTrueType(doc, options.fonts.regular, 'SpecRegular'),
    bold: embedTrueType(doc, options.fonts.bold, 'SpecBold'),
  };
  const pens: Pen[] = [];
  const addPage = (heading?: string): { pen: Pen; y: number } => {
    const pen = new Pen(doc.addPage([mmToPt(PAPER.w), mmToPt(PAPER.h)]), fonts);
    pens.push(pen);
    if (!heading) return { pen, y: EDGE };
    pen.text(heading, EDGE, EDGE + 4, { size: PT_HEAD, bold: true });
    return { pen, y: EDGE + 12 };
  };

  let { pen, y } = addPage();
  pen.text(spec.title, EDGE, y + 5, { size: PT_TITLE, bold: true });
  y += 12;
  for (const line of pen.wrap(spec.subtitle, CONTENT_W)) {
    pen.text(line, EDGE, y, { color: MUTED });
    y += LINE;
  }
  for (const section of spec.sections) {
    const rows = section.rows.map((row) => ({
      label: pen.wrap(row.label, LABEL_W - 4),
      value: pen.wrap(row.value, CONTENT_W - LABEL_W),
    }));
    const rowH = (row: (typeof rows)[number]) =>
      Math.max(row.label.length, row.value.length) * LINE + 1.6;
    const whole = rows.reduce((sum, row) => sum + rowH(row), 12);
    if (y + whole > CONTENT_END) ({ pen, y } = addPage());
    y += 7;
    pen.text(section.title, EDGE, y, { size: PT_HEAD, bold: true });
    y += 2.6;
    for (const row of rows) {
      pen.line(EDGE, y, EDGE + CONTENT_W, y, { color: RULE });
      row.label.forEach((line, i) => pen.text(line, EDGE, y + 4.2 + i * LINE, { color: MUTED }));
      row.value.forEach((line, i) => pen.text(line, EDGE + LABEL_W, y + 4.2 + i * LINE));
      y += rowH(row);
    }
  }

  for (const sheet of spec.sheets) {
    const page = addPage(t('spec.scheme', { name: sheet.title }));
    drawScheme(page.pen, sheet, page.y, options);
  }

  const columns = thumbColumns(spec.pages);
  const cellW = (CONTENT_W - GAP * (columns - 1)) / columns;
  const first = mediaOf(spec.pages[0]!);
  const rows = Math.ceil(spec.pages.length / columns);
  const perRow = (CONTENT_END - (EDGE + 12)) / rows - CAPTION;
  const cellH = Math.min((cellW * first.h) / first.w, Math.max(perRow, MIN_THUMB_H));
  ({ pen, y } = addPage(t('spec.section.pages')));
  for (const [index, page] of spec.pages.entries()) {
    const column = index % columns;
    if (index && !column) y += cellH + CAPTION;
    if (y + cellH + CAPTION > CONTENT_END + 1) ({ pen, y } = addPage(t('spec.section.pages')));
    const media = mediaOf(page);
    const scale = Math.min(cellW / media.w, cellH / media.h);
    const x = EDGE + column * (cellW + GAP);
    const box = { x, y, w: media.w * scale, h: media.h * scale };
    const thumb = options.thumbs[index];
    if (thumb) await pen.image(doc, thumb, box);
    const inset = page.bleedMm * scale;
    pen.rect(box, { color: page.bleedMm ? BLEED : INK, width: 0.3 });
    if (page.bleedMm)
      pen.rect(
        {
          x: x + inset,
          y: y + inset,
          w: page.trimMm.w * scale,
          h: page.trimMm.h * scale,
        },
        { color: INK, width: 0.3 },
      );
    for (const crease of page.creasesMm) {
      const at = y + inset + crease * scale;
      pen.line(x, at, x + box.w, at, { color: CREASE, dash: DASH_CREASE });
    }
    pen.text(`${page.number}. ${page.name}`, x, y + cellH + 4, { bold: true, size: PT_TEXT });
    pen.text(
      page.photoDpi
        ? t('spec.photoDpi', { dpi: page.photoDpi })
        : `${sizeText(page.trimMm, locale)} ${t('common.mm')}`,
      x,
      y + cellH + 8,
      { color: MUTED },
    );
  }

  pens.forEach((item, index) => {
    item.text(spec.subtitle, EDGE, FOOTER_Y, { color: MUTED });
    item.text(t('spec.page', { page: index + 1, total: pens.length }), EDGE + CONTENT_W, FOOTER_Y, {
      color: MUTED,
      align: 'right',
    });
  });
  return doc.save();
}
