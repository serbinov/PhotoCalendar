import { drawWatermark, WATERMARK_FAMILY, type Watermark } from './watermark';
import type { DrawnShape, ObjNode, Page } from '@/types';
import type { PrintProfile, SizeMm } from '@/types/print';
import type { Locale } from '@/lib/locales';
import { generateCalendar } from '@/core/calendar/calendarEngine';
import { buildYearGrid, monthTitle } from '@/core/calendar/calendarLayout';
import { paintedLayers } from '@/core/editor/drawnShapes';
import { EMOJI_FONT, EVEN_DIGITS, fontWeightOf, withEvenDigits } from '@/core/editor/fonts';
import { stripVariationSelectors, wrapTextWithRuns } from '@/core/editor/textRuns';
import { qrBit, qrMatrix } from '@/core/qr/qr';
import { weekdayShort } from '@/lib/dateFormat';
import { componentTrimMm } from '@/core/print/printProfiles';
import { largestWindow, windowFromRect, type PixelSize } from '@/core/photos/cropModel';
import { extendIntoBleed } from './prepress';

export const MAX_MEGAPIXELS = 60;

export interface RenderOptions {
  /** Target DPI, clamped for very large formats. */
  dpi?: number;
  /** Resolve a photo id to a drawable image. */
  loadImage: (photoId: string) => Promise<CanvasImageSource | undefined>;
  /** Hard cap on the raster area in megapixels (default {@link MAX_MEGAPIXELS}). */
  maxMegapixels?: number;
  /** Render a page component with its own trim size instead of the profile page size. */
  trimMm?: SizeMm;
  /** Override the bleed width; previews use 0. */
  bleedMm?: number;
  /** Render a folded stand flat: front face, blank bottom of this height, back face turned by 180°. */
  foldBottomMm?: number;
  /** Omit emoji-only decorations (small thumbnails skip the 466 KB emoji font). */
  skipEmoji?: boolean;
  /** Printed over the finished page, a part of the picture. */
  watermark?: Watermark;
}

export interface RenderedPage {
  pageId: string;
  blob: Blob;
  widthPx: number;
  heightPx: number;
  /** Effective dpi after clamping. */
  dpi: number;
  /** True when the requested dpi was reduced to fit canvas limits. */
  clamped: boolean;
}

function cssFilter(filters: NonNullable<Extract<ObjNode, { kind: 'photo' }>['filters']>): string {
  const parts: string[] = [];
  if (filters.brightness !== 1) parts.push(`brightness(${filters.brightness})`);
  if (filters.contrast !== 1) parts.push(`contrast(${filters.contrast})`);
  if (filters.saturation !== 1) parts.push(`saturate(${filters.saturation})`);
  if (filters.blur > 0) parts.push(`blur(${filters.blur}px)`);
  if (filters.grayscale > 0) parts.push(`grayscale(${filters.grayscale})`);
  if (filters.sepia > 0) parts.push(`sepia(${filters.sepia})`);
  if (filters.hueRotate !== 0) parts.push(`hue-rotate(${filters.hueRotate}deg)`);
  return parts.length ? parts.join(' ') : 'none';
}

function photoFilter(node: Extract<ObjNode, { kind: 'photo' }>): string {
  const own = node.filters ? cssFilter(node.filters) : 'none';
  if (node.tone !== 'mono') return own;
  return own === 'none' ? 'grayscale(1)' : `${own} grayscale(1)`;
}

function roundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  if (radius <= 0) {
    ctx.rect(x, y, w, h);
    return;
  }
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

const ARCH_MAX_RISE = 0.6;

function photoOutline(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  pxPerMm: number,
  border?: Extract<ObjNode, { kind: 'photo' }>['border'],
): void {
  const radius = (border?.radiusMm ?? 0) * pxPerMm;
  if (!border?.arch) {
    roundedRect(ctx, 0, 0, w, h, radius);
    return;
  }
  const rise = Math.min(w / 2, h * ARCH_MAX_RISE);
  const foot = Math.min(radius, w / 2, h - rise);
  ctx.beginPath();
  ctx.moveTo(0, rise);
  ctx.ellipse(w / 2, rise, w / 2, rise, 0, Math.PI, Math.PI * 2);
  ctx.lineTo(w, h - foot);
  ctx.arcTo(w, h, w - foot, h, foot);
  ctx.lineTo(foot, h);
  ctx.arcTo(0, h, 0, h - foot, foot);
  ctx.closePath();
}

function drawText(
  ctx: CanvasRenderingContext2D,
  node: Extract<ObjNode, { kind: 'text' }>,
  pxPerMm: number,
  dpi: number,
): void {
  const fontSize = Math.max(1, node.fontSizePt * (dpi / 72));
  ctx.font = `${node.italic ? 'italic ' : ''}${fontWeightOf(node.bold, node.fontWeight)} ${fontSize}px ${withEvenDigits(node.fontFamily)}`;
  ctx.fillStyle = node.color;
  ctx.textBaseline = 'top';
  const maxWidth = node.transform.w * pxPerMm;
  const lineHeight = fontSize * node.lineHeight;
  const lines = wrapTextWithRuns(
    node.text,
    node.runs,
    maxWidth,
    (value) => ctx.measureText(stripVariationSelectors(value)).width,
    node.color,
  );
  const totalHeight = lines.length * lineHeight;
  const boxHeight = node.transform.h * pxPerMm;
  const verticalAlign = node.verticalAlign ?? 'top';
  const offsetY =
    verticalAlign === 'middle'
      ? Math.max(0, (boxHeight - totalHeight) / 2)
      : verticalAlign === 'bottom'
        ? Math.max(0, boxHeight - totalHeight)
        : 0;
  lines.forEach((line, index) => {
    const x =
      node.align === 'center'
        ? (maxWidth - line.width) / 2
        : node.align === 'right'
          ? maxWidth - line.width
          : 0;
    const y = offsetY + index * lineHeight;
    let cursor = x;
    for (const segment of line.segments) {
      ctx.fillStyle = segment.color ?? node.color;
      const glyphs = stripVariationSelectors(segment.text);
      ctx.fillText(glyphs, cursor, y);
      cursor += ctx.measureText(glyphs).width;
    }
    if (node.underline && line.text) {
      ctx.strokeStyle = node.color;
      ctx.lineWidth = Math.max(1, fontSize * 0.05);
      ctx.beginPath();
      ctx.moveTo(x, y + fontSize * 0.98);
      ctx.lineTo(x + line.width, y + fontSize * 0.98);
      ctx.stroke();
    }
  });
}

function drawTable(
  ctx: CanvasRenderingContext2D,
  node: Extract<ObjNode, { kind: 'table' }>,
  pxPerMm: number,
  dpi: number,
): void {
  const w = node.transform.w * pxPerMm;
  const h = node.transform.h * pxPerMm;
  const cols = Math.max(1, node.cols);
  const rows = Math.max(1, node.rows);
  const cellW = w / cols;
  const cellH = h / rows;
  const padding = Math.max(0, node.cellPaddingMm * pxPerMm);
  const fontPx = Math.max(1, node.fontSizePt * (dpi / 72));
  const lineHeight = fontPx * node.lineHeight;

  ctx.fillStyle = node.fill;
  ctx.fillRect(0, 0, w, h);
  if (node.headerRow && rows > 0) {
    ctx.fillStyle = node.headerFill;
    ctx.fillRect(0, 0, w, cellH);
  }

  for (let row = 0; row < rows; row += 1) {
    for (let col = 0; col < cols; col += 1) {
      const text = node.cells[row * cols + col] ?? '';
      if (!text) continue;
      const header = node.headerRow && row === 0;
      ctx.save();
      ctx.beginPath();
      ctx.rect(col * cellW, row * cellH, cellW, cellH);
      ctx.clip();
      ctx.font = `${header ? '700' : '400'} ${fontPx}px ${withEvenDigits(node.fontFamily)}`;
      ctx.fillStyle = header ? node.headerTextColor : node.color;
      ctx.textBaseline = 'top';
      const innerW = Math.max(1, cellW - padding * 2);
      const lines = wrapTextWithRuns(
        text,
        undefined,
        innerW,
        (value) => ctx.measureText(stripVariationSelectors(value)).width,
        header ? node.headerTextColor : node.color,
      );
      const maxLines = Math.max(1, Math.floor((cellH - padding * 2) / lineHeight));
      lines.slice(0, maxLines).forEach((line, index) => {
        const x =
          node.align === 'center'
            ? col * cellW + (cellW - line.width) / 2
            : node.align === 'right'
              ? col * cellW + cellW - padding - line.width
              : col * cellW + padding;
        ctx.fillText(
          stripVariationSelectors(line.text),
          x,
          row * cellH + padding + index * lineHeight,
        );
      });
      ctx.restore();
    }
  }

  if (node.borderWidthMm > 0) {
    ctx.strokeStyle = node.borderColor;
    ctx.lineWidth = node.borderWidthMm * pxPerMm;
    ctx.beginPath();
    for (let col = 0; col <= cols; col += 1) {
      const x = col * cellW;
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
    }
    for (let row = 0; row <= rows; row += 1) {
      const y = row * cellH;
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
    }
    ctx.stroke();
  }
}

function drawEmoji(
  ctx: CanvasRenderingContext2D,
  node: Extract<ObjNode, { kind: 'emoji' }>,
  pxPerMm: number,
  dpi: number,
): void {
  const w = node.transform.w * pxPerMm;
  const h = node.transform.h * pxPerMm;
  const fontSize = Math.max(1, Math.min(node.fontSizePt * (dpi / 72), w * 0.98, h * 0.98));
  ctx.font = `${fontSize}px ${EMOJI_FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = node.color;
  ctx.fillText(stripVariationSelectors(node.glyph), w / 2, h / 2);
  ctx.textAlign = 'left';
}

function drawYearCalendar(
  ctx: CanvasRenderingContext2D,
  node: Extract<ObjNode, { kind: 'calendar' }>,
  year: number,
  locale: Locale,
  pxPerMm: number,
  dpi: number,
): void {
  const cols = node.yearGrid?.cols ?? 4;
  const rows = node.yearGrid?.rows ?? 3;
  const cells = buildYearGrid(year, { locale, weekStartsOn: node.weekStartsOn, cols, rows });
  const gap = 2 * pxPerMm;
  const cellW = (node.transform.w * pxPerMm - gap * (cols - 1)) / cols;
  const cellH = (node.transform.h * pxPerMm - gap * (rows - 1)) / rows;
  for (const cell of cells) {
    ctx.save();
    ctx.translate(cell.col * (cellW + gap), cell.row * (cellH + gap));
    const mini: Extract<ObjNode, { kind: 'calendar' }> = {
      ...node,
      layout: 'month',
      month: cell.month,
      showGridLines: false,
      transform: {
        x: 0,
        y: 0,
        w: node.transform.w / cols,
        h: node.transform.h / rows,
        rotation: 0,
      },
    };
    drawMonthCalendar(ctx, mini, year, locale, pxPerMm, dpi, cellW, cellH, cell.monthTitle);
    ctx.restore();
  }
}

/** How much of a column a two-digit date may take at large sizes. */
const DATE_FILL = 0.8;
const CENTRED_DATE_FILL = 0.74;
/** Widest weekday name against its column, so that long names keep a gap. */
const WEEKDAY_FILL = 0.84;

/** Weekday names and dates always share the centre or the left edge of their column. */
export function drawMonthCalendar(
  ctx: CanvasRenderingContext2D,
  node: Extract<ObjNode, { kind: 'calendar' }>,
  year: number,
  locale: Locale,
  pxPerMm: number,
  dpi: number,
  widthPx: number,
  heightPx: number,
  title?: string,
): void {
  const month = node.month ?? 0;
  const calendar = generateCalendar(year, month, node.weekStartsOn);
  const cols = calendar.weekLength;
  const lastCurrent = calendar.days.reduce(
    (last, day, index) => (day.isCurrentMonth ? index : last),
    0,
  );
  const rows = Math.max(
    4,
    Math.min(calendar.weekCount, Math.ceil((lastCurrent + 1) / calendar.weekLength)),
  );
  const minimal = node.style === 'minimal';
  const hideHeader = node.hideHeader === true;
  const headerPx = hideHeader ? 0 : Math.max(4, node.headerSizePt * (dpi / 72) * 1.15);
  const fallbackWeekdayPx = (minimal ? 6 : 3.2) * pxPerMm;
  const weekdayFontPx = node.weekdaySizePt
    ? Math.max(1.6, node.weekdaySizePt * (dpi / 72))
    : Math.max(1.6, fallbackWeekdayPx * (minimal ? 0.5 : 0.55));
  const weekdayPx = node.weekdaySizePt
    ? Math.max(weekdayFontPx * 1.8, 2 * pxPerMm)
    : fallbackWeekdayPx;
  const gridTop = headerPx;
  const cellsTop = gridTop + weekdayPx;
  const columnGap = Math.min(
    Math.max(0, (node.columnGapMm ?? 0) * pxPerMm),
    (widthPx / Math.max(1, cols - 1)) * 0.35,
  );
  const rowGap = Math.min(
    Math.max(0, (node.rowGapMm ?? 0) * pxPerMm),
    (Math.max(1, heightPx - cellsTop) / Math.max(1, rows - 1)) * 0.35,
  );
  const cellW = (widthPx - columnGap * (cols - 1)) / cols;
  const cellH = (heightPx - cellsTop - rowGap * (rows - 1)) / rows;
  const rowY = (row: number) => cellsTop + row * (cellH + rowGap);
  const eventLabels = !minimal && Boolean(node.events?.length);
  const family = withEvenDigits(node.fontFamily);
  const dayWeight =
    node.bold === undefined ? (minimal ? 700 : 400) : fontWeightOf(node.bold, node.fontWeight);
  const dayStyle = `${node.italic ? 'italic ' : ''}${dayWeight}`;
  const corner = node.dayAlign === 'corner';
  const flush = node.dayAlign === 'left';
  const top = corner || node.dayAlign === 'top';
  const fit = node.dayFit ?? (eventLabels || top ? 0.42 : minimal ? 0.9 : 0.78);
  const headers = Array.from({ length: 7 }, (_, i) => {
    const label = weekdayShort((i + node.weekStartsOn) % 7, locale);
    return node.narrowWeekdays ? label.slice(0, 1).toUpperCase() : label;
  });
  const weekdayWeight =
    node.fontWeight === undefined ? (minimal ? 700 : 600) : Math.max(500, Math.min(700, dayWeight));
  let dayFont = Math.max(2, Math.min(cellH * fit, node.daySizePt * (dpi / 72)));
  let pairW = 0;
  let pairEm = 0;
  if (flush || node.dayFit) {
    ctx.font = `${dayStyle} 200px ${family}`;
    pairEm = ctx.measureText('28').width / 200;
  }
  if (node.dayFit && !flush) dayFont = Math.min(dayFont, (cellW * CENTRED_DATE_FILL) / pairEm);
  if (flush) {
    dayFont = Math.min(dayFont, (widthPx * DATE_FILL) / (pairEm * (cols - 1 + DATE_FILL)));
    ctx.font = `${weekdayWeight} ${Math.min(dayFont, weekdayFontPx)}px ${family}`;
    pairW = Math.max(pairEm * dayFont, ctx.measureText(headers[cols - 1]!).width);
  }
  const columnX = (column: number) =>
    flush ? (column * (widthPx - pairW)) / (cols - 1) : column * (cellW + columnGap);
  const inset = top ? Math.min(cellW, cellH) * 0.1 : 0;
  ctx.font = `${weekdayWeight} 200px ${family}`;
  const widestLabel = Math.max(...headers.map((label) => ctx.measureText(label).width)) / 200;
  const weekdayDrawFont = Math.min(dayFont, weekdayFontPx, (cellW * WEEKDAY_FILL) / widestLabel);
  const lineOffset = 0.6 * pxPerMm;
  const middleOffset = (sample: string, weight: string, fontPx: number) => {
    ctx.textBaseline = 'alphabetic';
    ctx.font = `${weight} 200px ${family}`;
    const box = ctx.measureText(sample);
    ctx.font = `${weight} ${fontPx}px ${family}`;
    return ((box.actualBoundingBoxAscent - box.actualBoundingBoxDescent) / 400) * fontPx;
  };

  ctx.save();
  if (node.weekendFill) {
    ctx.fillStyle = node.weekendFill;
    const bottom = rowY(rows - 1) + cellH;
    const weekend = Array.from({ length: cols }, (_, i) => (i + node.weekStartsOn) % 7);
    weekend.forEach((dow, i) => {
      if (dow !== 6 && (dow !== 0 || i > 0)) return;
      const span = dow === 6 && i + 1 < cols ? cellW * 2 + columnGap : cellW;
      roundedRect(ctx, columnX(i), gridTop, span, bottom - gridTop, cellW * 0.24);
      ctx.fill();
    });
  }
  ctx.textBaseline = 'middle';
  if (!hideHeader) {
    ctx.fillStyle = node.headerColor;
    ctx.font = `700 ${Math.max(3, node.headerSizePt * (dpi / 72))}px ${withEvenDigits(node.fontFamily)}`;
    ctx.textAlign = 'center';
    ctx.fillText(title ?? monthTitle(year, month, locale), widthPx / 2, headerPx / 2);
  }

  ctx.textAlign = flush || corner ? 'left' : 'center';
  const weekdayY =
    gridTop +
    weekdayPx / 2 +
    middleOffset(headers[0]!.slice(0, 1), String(weekdayWeight), weekdayDrawFont);
  headers.forEach((label, i) => {
    const dow = (i + node.weekStartsOn) % 7;
    const weekendHeader = dow === 0 || dow === 6;
    ctx.fillStyle =
      node.weekdayColor ??
      (minimal ? (weekendHeader ? node.weekendColor : node.color) : node.mutedColor);
    ctx.fillText(label, columnX(i) + (flush ? 0 : corner ? inset : cellW / 2), weekdayY);
  });

  if (node.headerRule) {
    ctx.strokeStyle = node.gridLineColor;
    ctx.lineWidth = Math.max(0.4, 0.2 * pxPerMm);
    ctx.beginPath();
    ctx.moveTo(0, cellsTop - lineOffset);
    ctx.lineTo(widthPx, cellsTop - lineOffset);
    ctx.stroke();
  }

  if (node.showGridLines) {
    ctx.strokeStyle = node.gridLineColor;
    ctx.lineWidth = Math.max(0.4, (minimal ? 0.12 : 0.15) * pxPerMm);
    const gridStart = minimal || top ? cellsTop : gridTop;
    ctx.beginPath();
    for (let r = 0; r < rows; r += 1) {
      const y = rowY(r);
      ctx.moveTo(0, y);
      ctx.lineTo(widthPx, y);
    }
    const bottom = rowY(rows - 1) + cellH;
    ctx.moveTo(0, bottom);
    ctx.lineTo(widthPx, bottom);
    if (minimal && !flush && !node.rowLinesOnly) {
      for (let c = 1; c < cols; c += 1) {
        const x = columnX(c);
        ctx.moveTo(x, gridStart);
        ctx.lineTo(x, bottom);
      }
    } else if (!minimal) {
      for (let c = 0; c < cols; c += 1) {
        const x = columnX(c);
        ctx.moveTo(x, gridStart);
        ctx.lineTo(x, bottom);
      }
      const right = columnX(cols - 1) + cellW;
      ctx.moveTo(right, gridStart);
      ctx.lineTo(right, bottom);
    }
    ctx.stroke();
  }

  ctx.textAlign = 'center';
  const digitOffset = middleOffset('0', dayStyle, dayFont);
  calendar.days.forEach((day, index) => {
    if (Math.floor(index / cols) >= rows) return;
    if (!day.isCurrentMonth && !node.showAdjacentDays) return;
    const col = index % cols;
    const row = Math.floor(index / cols);
    const color = !day.isCurrentMonth
      ? node.mutedColor
      : day.isToday && node.highlightToday
        ? node.todayColor
        : day.isWeekend || (day.isCurrentMonth && node.daysOff?.includes(day.date))
          ? node.weekendColor
          : node.color;
    ctx.fillStyle = color;
    const cellX = columnX(col);
    const cellY = rowY(row);
    const dateW = flush || corner ? ctx.measureText(String(day.date)).width : 0;
    const x = flush || corner ? cellX + inset + dateW / 2 : cellX + cellW / 2;
    const y = top ? cellY + inset + digitOffset * 2 : cellY + cellH / 2 + digitOffset;
    ctx.fillText(String(day.date), x, y);

    if (!minimal && day.isCurrentMonth) {
      const event = node.events?.find((item) => item.day === day.date);
      if (event?.label) {
        const labelFont = Math.max(3, Math.min(dayFont * 0.7, cellH * (top ? 0.24 : 0.2)));
        ctx.save();
        ctx.font = `600 ${labelFont}px ${withEvenDigits(node.fontFamily)}`;
        ctx.fillStyle = event.color ?? node.highlightColor ?? node.weekendColor;
        ctx.textAlign = corner ? 'left' : 'center';
        ctx.textBaseline = 'middle';
        const maxWidth = top ? cellW - inset * 2 : cellW * 0.92;
        let label = event.label;
        if (ctx.measureText(label).width > maxWidth) {
          while (label.length > 1 && ctx.measureText(`${label}…`).width > maxWidth) {
            label = label.slice(0, -1);
          }
          label = `${label}…`;
        }
        ctx.fillText(
          label,
          corner ? cellX + inset : x,
          top ? cellY + cellH - inset - labelFont / 2 : (y + cellY + cellH * 0.95) / 2,
        );
        ctx.restore();
      }
    }

    if (day.isCurrentMonth && node.highlightDays?.includes(day.date)) {
      ctx.save();
      ctx.strokeStyle = node.highlightColor ?? node.weekendColor;
      ctx.lineWidth = Math.max(0.6, 0.35 * pxPerMm);
      const edge = Math.min(cellW, cellH) * (minimal ? 0.04 : 0.05);
      const textW = ctx.measureText(String(day.date)).width || dayFont;
      const outlineH = minimal ? Math.min(cellH - edge * 2, dayFont * 1.7) : cellH - edge * 2;
      const outlineW = minimal ? Math.max(outlineH, textW + dayFont * 0.8) : cellW - edge * 2;
      roundedRect(
        ctx,
        minimal ? x - outlineW / 2 : cellX + edge,
        cellY + (cellH - outlineH) / 2,
        outlineW,
        outlineH,
        minimal ? outlineH / 2 : Math.min(cellW, cellH) * 0.12,
      );
      ctx.stroke();
      ctx.restore();
    }
  });
  ctx.restore();
}
export function drawShapeLayers(
  ctx: CanvasRenderingContext2D,
  shape: DrawnShape,
  w: number,
  h: number,
  paint: { fill: string; stroke: string; strokeWidth: number },
): void {
  const layers = paintedLayers(shape, w, h, paint);
  const ownEdge = layers.some((layer) => layer.paint === 'edge');
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  const alpha = ctx.globalAlpha;
  for (const layer of layers) {
    const line = layer.paint === 'line' || layer.paint === 'edge';
    ctx.beginPath();
    for (const ring of layer.rings) {
      for (let index = 0; index < ring.length; index += 2) {
        if (index) ctx.lineTo(ring[index]!, ring[index + 1]!);
        else ctx.moveTo(ring[index]!, ring[index + 1]!);
      }
      if (!line) ctx.closePath();
    }
    ctx.globalAlpha = alpha * (layer.alpha ?? 1);
    if (line) {
      ctx.strokeStyle = layer.color;
      ctx.lineWidth = layer.width ?? 1;
      ctx.stroke();
      continue;
    }
    ctx.fillStyle = layer.color;
    ctx.fill('evenodd');
    if (layer.paint === 'fill' && paint.strokeWidth && !ownEdge) {
      ctx.strokeStyle = paint.stroke;
      ctx.lineWidth = paint.strokeWidth;
      ctx.stroke();
    }
  }
  ctx.globalAlpha = alpha;
}

/** What the frame shows while no part of the photo is picked by hand. */
function wholePhotoWindow(
  size: PixelSize,
  rotation: number,
  mode: 'cover' | 'contain' | 'stretch',
  frameAspect: number,
): PixelSize {
  if (mode === 'cover') return largestWindow(frameAspect, size, rotation);
  const radians = (rotation * Math.PI) / 180;
  const cos = Math.abs(Math.cos(radians));
  const sin = Math.abs(Math.sin(radians));
  const box = { w: size.w * cos + size.h * sin, h: size.w * sin + size.h * cos };
  return mode === 'contain' ? box : largestWindow(box.w / box.h, size, rotation);
}

/**
 * Draws an explicit crop window (and/or horizon rotation) so the frame shows
 * exactly the selected part of the photo, letterbox-free for cover crops.
 */
export function drawCroppedPhoto(
  ctx: CanvasRenderingContext2D,
  image: CanvasImageSource,
  imageWidth: number,
  imageHeight: number,
  w: number,
  h: number,
  node: Pick<Extract<ObjNode, { kind: 'photo' }>, 'crop' | 'cropRect' | 'contentRotation'>,
): void {
  const rotation = node.contentRotation ?? 0;
  const size = { w: imageWidth, h: imageHeight };
  const rect = node.cropRect ?? { x: 0, y: 0, w: 1, h: 1 };
  const shown = node.cropRect
    ? windowFromRect(rect, size, rotation)
    : wholePhotoWindow(size, rotation, node.crop, w / h);
  const scaleX = w / shown.w;
  const scaleY = h / shown.h;
  const even = node.crop === 'contain' ? Math.min(scaleX, scaleY) : Math.max(scaleX, scaleY);
  const boxW = rect.w * imageWidth;
  const boxH = rect.h * imageHeight;
  ctx.translate(w / 2, h / 2);
  if (node.crop === 'stretch') ctx.scale(scaleX, scaleY);
  else ctx.scale(even, even);
  if (node.crop !== 'cover') {
    ctx.beginPath();
    ctx.rect(-shown.w / 2, -shown.h / 2, shown.w, shown.h);
    ctx.clip();
  }
  ctx.rotate((rotation * Math.PI) / 180);
  ctx.drawImage(
    image,
    rect.x * imageWidth,
    rect.y * imageHeight,
    Math.max(1, boxW),
    Math.max(1, boxH),
    -boxW / 2,
    -boxH / 2,
    boxW,
    boxH,
  );
}

function drawObject(
  ctx: CanvasRenderingContext2D,
  node: ObjNode,
  year: number,
  locale: Locale,
  pxPerMm: number,
  dpi: number,
  images: Map<string, CanvasImageSource>,
): void {
  const t = node.transform;
  ctx.save();
  ctx.globalAlpha = node.opacity;
  ctx.translate((t.x + t.w / 2) * pxPerMm, (t.y + t.h / 2) * pxPerMm);
  ctx.rotate((t.rotation * Math.PI) / 180);
  ctx.translate((-t.w / 2) * pxPerMm, (-t.h / 2) * pxPerMm);
  const w = t.w * pxPerMm;
  const h = t.h * pxPerMm;

  if (node.kind === 'photo') {
    const image = images.get(node.photoId);
    const border = node.border;
    if (image) {
      const iw = 'width' in image ? Number(image.width) : 0;
      const ih = 'height' in image ? Number(image.height) : 0;
      if (iw && ih) {
        ctx.save();
        photoOutline(ctx, w, h, pxPerMm, border);
        ctx.clip();
        const filter = photoFilter(node);
        if (filter !== 'none') ctx.filter = filter;
        if (node.cropRect || (node.contentRotation ?? 0) !== 0) {
          drawCroppedPhoto(ctx, image, iw, ih, w, h, node);
        } else {
          const scale =
            node.crop === 'contain' ? Math.min(w / iw, h / ih) : Math.max(w / iw, h / ih);
          const dw = node.crop === 'stretch' ? w : iw * scale;
          const dh = node.crop === 'stretch' ? h : ih * scale;
          const spareX = Math.max(0, (dw - w) / 2);
          const spareY = Math.max(0, (dh - h) / 2);
          ctx.drawImage(
            image,
            (w - dw) / 2 + Math.max(-spareX, Math.min(spareX, node.panX * w * 0.5)),
            (h - dh) / 2 + Math.max(-spareY, Math.min(spareY, node.panY * h * 0.5)),
            dw,
            dh,
          );
        }
        ctx.restore();
      }
    } else {
      ctx.fillStyle = '#e5e7eb';
      photoOutline(ctx, w, h, pxPerMm, border);
      ctx.fill();
    }
    if (border && border.widthMm > 0) {
      ctx.strokeStyle = border.color;
      ctx.lineWidth = border.widthMm * pxPerMm;
      photoOutline(ctx, w, h, pxPerMm, border);
      ctx.stroke();
    }
  } else if (node.kind === 'text') {
    drawText(ctx, node, pxPerMm, dpi);
  } else if (node.kind === 'table') {
    drawTable(ctx, node, pxPerMm, dpi);
  } else if (node.kind === 'emoji') {
    drawEmoji(ctx, node, pxPerMm, dpi);
  } else if (node.kind === 'calendar') {
    if (node.layout === 'year') drawYearCalendar(ctx, node, year, locale, pxPerMm, dpi);
    else drawMonthCalendar(ctx, node, year, locale, pxPerMm, dpi, w, h);
  } else if (node.kind === 'decor') {
    ctx.fillStyle = node.fill;
    ctx.strokeStyle = node.stroke;
    ctx.lineWidth = node.strokeWidthMm * pxPerMm;
    if (node.shape === 'ellipse') {
      ctx.beginPath();
      ctx.ellipse(w / 2, h / 2, w / 2, h / 2, 0, 0, Math.PI * 2);
      ctx.fill();
      if (node.strokeWidthMm) ctx.stroke();
    } else if (node.shape === 'triangle') {
      ctx.beginPath();
      ctx.moveTo(w / 2, 0);
      ctx.lineTo(w, h);
      ctx.lineTo(0, h);
      ctx.closePath();
      ctx.fill();
      if (node.strokeWidthMm) ctx.stroke();
    } else if (node.shape === 'line') {
      ctx.beginPath();
      ctx.moveTo(0, h / 2);
      ctx.lineTo(w, h / 2);
      ctx.stroke();
    } else if (node.shape !== 'rect') {
      drawShapeLayers(ctx, node.shape, w, h, {
        fill: node.fill,
        stroke: node.stroke,
        strokeWidth: node.strokeWidthMm * pxPerMm,
      });
    } else {
      roundedRect(ctx, 0, 0, w, h, (node.radiusMm ?? 0) * pxPerMm);
      ctx.fill();
      if (node.strokeWidthMm) ctx.stroke();
    }
  } else if (node.kind === 'birthday') {
    ctx.fillStyle = node.iconColor;
    ctx.beginPath();
    ctx.arc(4 * pxPerMm, h / 2, 2.6 * pxPerMm, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = node.color;
    ctx.font = `500 ${Math.max(2, node.fontSizePt * (dpi / 72))}px ${withEvenDigits(node.fontFamily)}`;
    ctx.textBaseline = 'middle';
    ctx.fillText(
      `${node.person} · ${node.dayLabel}`,
      8 * pxPerMm,
      h / 2,
      Math.max(1, w - 8 * pxPerMm),
    );
  } else if (node.kind === 'qr') {
    ctx.fillStyle = node.bg;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = node.fg;
    const matrix = qrMatrix(node.value);
    if (matrix) {
      const cell = w / (matrix.size + 2);
      for (let row = 0; row < matrix.size; row += 1) {
        for (let col = 0; col < matrix.size; col += 1) {
          if (qrBit(matrix, row, col)) ctx.fillRect(cell * (col + 1), cell * (row + 1), cell, cell);
        }
      }
    } else {
      const cell = w / 9;
      for (let row = 0; row < 9; row += 1) {
        for (let col = 0; col < 9; col += 1) {
          if ((row * 7 + col * 3) % 5 < 2) ctx.fillRect(col * cell, row * cell, cell, cell);
        }
      }
    }
  } else if (node.kind === 'eventIcon' || node.kind === 'sticker') {
    ctx.fillStyle = node.kind === 'eventIcon' ? node.color : node.color;
    ctx.beginPath();
    ctx.arc(w / 2, h / 2, Math.min(w, h) / 2, 0, Math.PI * 2);
    ctx.fill();
  } else if (node.kind === 'dieline') {
    ctx.strokeStyle = node.stroke;
    ctx.setLineDash([3 * pxPerMm, 2 * pxPerMm]);
    ctx.strokeRect(0, 0, w, h);
  }
  ctx.restore();
}

export function effectiveDpi(
  profile: PrintProfile,
  requested: number,
  maxMegapixels: number,
  trim: SizeMm = profile.pageTrimMm,
  bleed: number = profile.bleedMm,
): { dpi: number; clamped: boolean } {
  const mediaW = trim.w + bleed * 2;
  const mediaH = trim.h + bleed * 2;
  let dpi = requested;
  let pxPerMm = dpi / 25.4;
  let mp = (mediaW * pxPerMm * mediaH * pxPerMm) / 1_000_000;
  while (mp > maxMegapixels && dpi > 72) {
    dpi = Math.floor(dpi * 0.85);
    pxPerMm = dpi / 25.4;
    mp = (mediaW * pxPerMm * mediaH * pxPerMm) / 1_000_000;
  }
  return { dpi, clamped: dpi !== requested };
}

const WEBFONT_RULES: Array<{ family: string; re: RegExp }> = [
  { family: 'Nunito', re: /(?:^|,)\s*['"]?Nunito['"]?\s*(?:,|$)/i },
  { family: 'Raleway', re: /(?:^|,)\s*['"]?Raleway['"]?\s*(?:,|$)/i },
  { family: 'PCS Spline Mono', re: /PCS Spline Mono/i },
  { family: 'PCS Lora', re: /PCS Lora/i },
  { family: 'PCS Montserrat', re: /PCS Montserrat/i },
  { family: 'PCS Playfair', re: /PCS Playfair/i },
  { family: 'PCS Rubik', re: /PCS Rubik/i },
  { family: 'PCS Caveat', re: /PCS Caveat/i },
];
const EMOJI_TEXT = /\p{Extended_Pictographic}/u;
const DEDICATED_EMOJI = /^\s*['"]?PCS Emoji/i;

/** True only when the emoji family is the primary font, not a fallback. */
export function isDedicatedEmojiFont(fontFamily: string): boolean {
  return DEDICATED_EMOJI.test(fontFamily);
}

/**
 * Loads only the bundled web fonts that the page actually uses. Loading every
 * family (and the 466 KB emoji font) on each thumbnail made first paint slow.
 */
function neededFontFamilies(page: Page, skipEmoji = false): string[] {
  const families = new Set<string>();
  let hasEmoji = false;

  const visit = (value: unknown, depth: number): void => {
    if (depth > 24 || value === null || typeof value !== 'object') return;
    if (Array.isArray(value)) {
      for (const item of value) visit(item, depth + 1);
      return;
    }
    const node = value as Record<string, unknown>;
    const fontFamily = node['fontFamily'];
    if (typeof fontFamily === 'string') {
      for (const rule of WEBFONT_RULES) {
        if (rule.re.test(fontFamily)) families.add(rule.family);
      }
      for (const rule of EVEN_DIGITS) {
        if (rule.font.test(fontFamily)) families.add(rule.digits);
      }
      if (!skipEmoji && isDedicatedEmojiFont(fontFamily)) families.add('PCS Emoji');
    }
    const text = node['text'];
    if (typeof text === 'string' && EMOJI_TEXT.test(text)) hasEmoji = true;
    if (node['kind'] === 'emoji' && !skipEmoji) families.add('PCS Emoji');
    for (const key of Object.keys(node)) {
      if (key !== 'fontFamily' && key !== 'text') visit(node[key], depth + 1);
    }
  };

  visit(page.objects, 0);
  if (hasEmoji && !skipEmoji) families.add('PCS Emoji');
  if (!families.size) {
    families.add('Nunito');
    if (!skipEmoji) families.add('PCS Emoji');
  }
  return [...families];
}

function fontLoadDescriptors(families: string[]): string[] {
  const descriptors: string[] = [];
  for (const family of families) {
    const name = family.includes(' ') ? `"${family}"` : family;
    descriptors.push(`400 16px ${name}`, `700 16px ${name}`);
  }
  return descriptors;
}

export async function renderPageToBlob(
  page: Page,
  profile: PrintProfile,
  year: number,
  locale: Locale,
  options: RenderOptions,
): Promise<RenderedPage> {
  if (typeof document === 'undefined')
    throw new Error('renderPageToBlob requires a DOM environment');
  const fonts = document.fonts;
  if (fonts && typeof fonts.load === 'function') {
    const families = neededFontFamilies(page, options.skipEmoji);
    if (options.watermark) families.push(WATERMARK_FAMILY);
    await Promise.all(
      fontLoadDescriptors(families).map((font) => fonts.load(font, ' 0').catch(() => undefined)),
    );
  }
  const requested = options.dpi ?? 300;
  const trim = options.trimMm ?? componentTrimMm(profile, page.components.kind);
  const bleed = options.bleedMm ?? profile.bleedMm;
  const foldBottom = options.foldBottomMm ?? 0;
  const sheet = foldBottom > 0 ? { w: trim.w, h: trim.h * 2 + foldBottom } : trim;
  const { dpi, clamped } = effectiveDpi(
    profile,
    requested,
    options.maxMegapixels ?? MAX_MEGAPIXELS,
    sheet,
    bleed,
  );
  const pxPerMm = dpi / 25.4;
  const mediaW = sheet.w + bleed * 2;
  const mediaH = sheet.h + bleed * 2;
  const widthPx = Math.round(mediaW * pxPerMm);
  const heightPx = Math.round(mediaH * pxPerMm);

  const canvas = document.createElement('canvas');
  canvas.width = widthPx;
  canvas.height = heightPx;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context is unavailable');

  ctx.fillStyle = page.background || '#ffffff';
  ctx.fillRect(0, 0, widthPx, heightPx);

  const images = new Map<string, CanvasImageSource>();
  for (const node of page.objects) {
    if (node.kind === 'photo' && !images.has(node.photoId)) {
      const image = await options.loadImage(node.photoId);
      if (image) images.set(node.photoId, image);
    }
  }

  const ordered = [...page.objects].sort((a, b) => a.z - b.z);
  const drawFace = () => {
    for (const node of ordered) {
      if (!node.visible) continue;
      if (node.kind === 'background') continue;
      if (options.skipEmoji && node.kind === 'text' && isDedicatedEmojiFont(node.fontFamily)) {
        continue;
      }
      if (options.skipEmoji && node.kind === 'emoji') continue;
      drawObject(ctx, bleedReady(node, trim, bleed), year, locale, pxPerMm, dpi, images);
    }
  };

  for (const turned of foldBottom > 0 ? [false, true] : [false]) {
    ctx.save();
    if (turned) {
      ctx.translate(widthPx, heightPx);
      ctx.rotate(Math.PI);
    }
    // Shift into the bleed area so the trim art is positioned correctly.
    ctx.translate(bleed * pxPerMm, bleed * pxPerMm);
    if (foldBottom > 0) {
      ctx.beginPath();
      ctx.rect(-bleed * pxPerMm, -bleed * pxPerMm, widthPx, (trim.h + bleed) * pxPerMm);
      ctx.clip();
    }
    drawFace();
    if (options.watermark) {
      drawWatermark(ctx, options.watermark, trim.w * pxPerMm, trim.h * pxPerMm);
    }
    ctx.restore();
  }

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((result) => {
      if (result) resolve(result);
      else reject(new Error('canvas.toBlob returned null'));
    }, 'image/png');
  });

  return { pageId: page.id, blob, widthPx, heightPx, dpi, clamped };
}

function bleedReady(node: ObjNode, trim: SizeMm, bleed: number): ObjNode {
  const edgeArt =
    (node.kind === 'photo' && !node.border?.radiusMm) ||
    (node.kind === 'decor' &&
      ((node.shape === 'rect' && !node.radiusMm) || node.shape === 'brushEdge'));
  if (!edgeArt) return node;
  return { ...node, transform: extendIntoBleed(node.transform, trim, bleed) };
}
