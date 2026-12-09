import type { ObjNode, Page } from '@/types';
import type { PrintProfile, SizeMm } from '@/types/print';
import type { Locale } from '@/lib/locales';
import { generateCalendar } from '@/core/calendar/calendarEngine';
import { buildYearGrid, monthTitle } from '@/core/calendar/calendarLayout';
import { brushPolygon } from '@/core/editor/brushPath';
import { qrBit, qrMatrix } from '@/core/qr/qr';
import { weekdayShort } from '@/lib/dateFormat';

export interface RenderOptions {
  /** Target DPI, clamped for very large formats. */
  dpi?: number;
  /** Resolve a photo id to a drawable image. */
  loadImage: (photoId: string) => Promise<CanvasImageSource | undefined>;
  /** Hard cap on the raster area in megapixels (default 60). */
  maxMegapixels?: number;
  /** Render a page component with its own trim size instead of the profile page size. */
  trimMm?: SizeMm;
  /** Override the bleed width; previews use 0. */
  bleedMm?: number;
  /** Omit emoji-only decorations (small thumbnails skip the 466 KB emoji font). */
  skipEmoji?: boolean;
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

function drawText(
  ctx: CanvasRenderingContext2D,
  node: Extract<ObjNode, { kind: 'text' }>,
  pxPerMm: number,
  dpi: number,
): void {
  const fontSize = Math.max(1, node.fontSizePt * (dpi / 72));
  ctx.font = `${node.italic ? 'italic ' : ''}${node.bold ? '700' : '400'} ${fontSize}px ${node.fontFamily}`;
  ctx.fillStyle = node.color;
  ctx.textBaseline = 'top';
  const maxWidth = node.transform.w * pxPerMm;
  const lineHeight = fontSize * node.lineHeight;
  const lines: string[] = [];
  const text = node.text.replace(/\uFE0F/g, '');
  for (const paragraph of text.split('\n')) {
    let line = '';
    for (const word of paragraph.split(' ')) {
      const test = line ? `${line} ${word}` : word;
      if (ctx.measureText(test).width > maxWidth && line) {
        lines.push(line);
        line = word;
      } else {
        line = test;
      }
    }
    lines.push(line);
  }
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
    const width = ctx.measureText(line).width;
    let x = 0;
    if (node.align === 'center') x = (maxWidth - width) / 2;
    else if (node.align === 'right') x = maxWidth - width;
    const y = offsetY + index * lineHeight;
    ctx.fillText(line, x, y);
    if (node.underline) {
      ctx.strokeStyle = node.color;
      ctx.lineWidth = Math.max(1, fontSize * 0.05);
      ctx.beginPath();
      ctx.moveTo(x, y + fontSize * 0.98);
      ctx.lineTo(x + width, y + fontSize * 0.98);
      ctx.stroke();
    }
  });
  void totalHeight;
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

function drawMonthCalendar(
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
  const numberAlign: CanvasTextAlign =
    (node.numberAlign ?? (minimal ? 'center' : 'left')) === 'center' ? 'center' : 'left';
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
  const columnX = (column: number) => column * (cellW + columnGap);
  const rowY = (row: number) => cellsTop + row * (cellH + rowGap);
  const eventLabels = !minimal && Boolean(node.events?.length);
  const dayFont = Math.max(
    2,
    Math.min(cellH * (eventLabels ? 0.45 : minimal ? 0.9 : 0.78), node.daySizePt * (dpi / 72)),
  );
  const weekdayDrawFont = Math.min(dayFont, weekdayFontPx);

  ctx.save();
  ctx.textBaseline = 'middle';
  if (!hideHeader) {
    ctx.fillStyle = node.headerColor;
    ctx.font = `700 ${Math.max(3, node.headerSizePt * (dpi / 72))}px ${node.fontFamily}`;
    ctx.textAlign = 'left';
    ctx.fillText(title ?? monthTitle(year, month, locale), 0, headerPx / 2);
  }

  ctx.font = `${minimal ? 700 : 600} ${weekdayDrawFont}px ${node.fontFamily}`;
  ctx.textAlign = numberAlign;
  const headers = Array.from({ length: 7 }, (_, i) =>
    weekdayShort((i + node.weekStartsOn) % 7, locale),
  );
  headers.forEach((label, i) => {
    const dow = (i + node.weekStartsOn) % 7;
    const weekendHeader = dow === 0 || dow === 6;
    ctx.fillStyle = minimal ? (weekendHeader ? node.weekendColor : node.color) : node.mutedColor;
    const headerX = numberAlign === 'center' ? columnX(i) + cellW / 2 : columnX(i) + 0.4 * pxPerMm;
    ctx.fillText(label, headerX, gridTop + weekdayPx / 2);
  });

  if (node.headerRule) {
    ctx.strokeStyle = node.gridLineColor;
    ctx.lineWidth = Math.max(0.4, 0.2 * pxPerMm);
    ctx.beginPath();
    ctx.moveTo(0, cellsTop - 0.6 * pxPerMm);
    ctx.lineTo(widthPx, cellsTop - 0.6 * pxPerMm);
    ctx.stroke();
  }

  if (node.showGridLines) {
    ctx.strokeStyle = node.gridLineColor;
    ctx.lineWidth = Math.max(0.4, (minimal ? 0.12 : 0.15) * pxPerMm);
    const gridStart = minimal ? cellsTop : gridTop;
    ctx.beginPath();
    for (let r = 0; r < rows; r += 1) {
      const y = rowY(r);
      ctx.moveTo(0, y);
      ctx.lineTo(widthPx, y);
    }
    const bottom = rowY(rows - 1) + cellH;
    ctx.moveTo(0, bottom);
    ctx.lineTo(widthPx, bottom);
    if (minimal) {
      for (let c = 1; c < cols; c += 1) {
        const x = columnX(c);
        ctx.moveTo(x, gridStart);
        ctx.lineTo(x, bottom);
      }
    } else {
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

  ctx.textAlign = numberAlign;
  const dayWeight = node.bold === undefined ? (minimal ? 700 : 400) : node.bold ? 700 : 400;
  ctx.font = `${node.italic ? 'italic ' : ''}${dayWeight} ${dayFont}px ${node.fontFamily}`;
  ctx.textBaseline = minimal ? 'middle' : 'top';
  calendar.days.forEach((day, index) => {
    if (Math.floor(index / cols) >= rows) return;
    if (!day.isCurrentMonth && !node.showAdjacentDays) return;
    const col = index % cols;
    const row = Math.floor(index / cols);
    const color = !day.isCurrentMonth
      ? node.mutedColor
      : day.isToday && node.highlightToday
        ? node.todayColor
        : day.isWeekend
          ? node.weekendColor
          : node.color;
    ctx.fillStyle = color;
    const cellX = columnX(col);
    const cellY = rowY(row);
    const x = numberAlign === 'center' ? cellX + cellW / 2 : cellX + 0.4 * pxPerMm;
    const y = minimal ? cellY + cellH / 2 : cellY + 0.3 * pxPerMm;
    ctx.fillText(String(day.date), x, y);

    if (!minimal && day.isCurrentMonth) {
      const event = node.events?.find((item) => item.day === day.date);
      if (event?.label) {
        const labelFont = Math.max(3, Math.min(dayFont * 0.7, cellH * 0.22));
        ctx.save();
        ctx.font = `600 ${labelFont}px ${node.fontFamily}`;
        ctx.fillStyle = event.color ?? node.highlightColor ?? node.weekendColor;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'top';
        const maxWidth = cellW * 0.92;
        let label = event.label;
        if (ctx.measureText(label).width > maxWidth) {
          while (label.length > 1 && ctx.measureText(`${label}…`).width > maxWidth) {
            label = label.slice(0, -1);
          }
          label = `${label}…`;
        }
        ctx.fillText(label, cellX + cellW / 2, y + dayFont * 1.05);
        ctx.restore();
      }
    }

    if (day.isCurrentMonth && node.highlightDays?.includes(day.date)) {
      ctx.save();
      ctx.strokeStyle = node.highlightColor ?? node.weekendColor;
      ctx.lineWidth = Math.max(0.6, 0.35 * pxPerMm);
      const inset = Math.min(cellW, cellH) * 0.1;
      ctx.strokeRect(cellX + inset, cellY + inset, cellW - inset * 2, cellH - inset * 2);
      ctx.restore();
    }
  });
  ctx.restore();
}
/**
 * Draws an explicit crop window (and/or horizon rotation) so the frame shows
 * exactly the selected part of the photo, letterbox-free for cover crops.
 */
function drawCroppedPhoto(
  ctx: CanvasRenderingContext2D,
  image: CanvasImageSource,
  imageWidth: number,
  imageHeight: number,
  w: number,
  h: number,
  node: Extract<ObjNode, { kind: 'photo' }>,
): void {
  const rect = node.cropRect;
  const sx = rect ? rect.x * imageWidth : 0;
  const sy = rect ? rect.y * imageHeight : 0;
  const sw = rect ? Math.max(1, rect.w * imageWidth) : imageWidth;
  const sh = rect ? Math.max(1, rect.h * imageHeight) : imageHeight;
  if (node.crop === 'stretch' && (node.contentRotation ?? 0) === 0) {
    ctx.drawImage(image, sx, sy, sw, sh, 0, 0, w, h);
    return;
  }
  const radians = ((node.contentRotation ?? 0) * Math.PI) / 180;
  const cos = Math.abs(Math.cos(radians));
  const sin = Math.abs(Math.sin(radians));
  const coverWidth = w * cos + h * sin;
  const coverHeight = w * sin + h * cos;
  const scale =
    node.crop === 'contain'
      ? Math.min(coverWidth / sw, coverHeight / sh)
      : Math.max(coverWidth / sw, coverHeight / sh);
  const dw = sw * scale;
  const dh = sh * scale;
  ctx.translate(w / 2, h / 2);
  ctx.rotate(radians);
  ctx.drawImage(image, sx, sy, sw, sh, -dw / 2, -dh / 2, dw, dh);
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
        roundedRect(ctx, 0, 0, w, h, (border?.radiusMm ?? 0) * pxPerMm);
        ctx.clip();
        if (node.filters && cssFilter(node.filters) !== 'none')
          ctx.filter = cssFilter(node.filters);
        if (node.cropRect || (node.contentRotation ?? 0) !== 0) {
          drawCroppedPhoto(ctx, image, iw, ih, w, h, node);
        } else {
          const scale =
            node.crop === 'contain' ? Math.min(w / iw, h / ih) : Math.max(w / iw, h / ih);
          const dw = node.crop === 'stretch' ? w : iw * scale;
          const dh = node.crop === 'stretch' ? h : ih * scale;
          ctx.drawImage(
            image,
            (w - dw) / 2 + node.panX * w * 0.5,
            (h - dh) / 2 + node.panY * h * 0.5,
            dw,
            dh,
          );
        }
        ctx.restore();
      }
    } else {
      ctx.fillStyle = '#e5e7eb';
      roundedRect(ctx, 0, 0, w, h, (border?.radiusMm ?? 0) * pxPerMm);
      ctx.fill();
    }
    if (border && border.widthMm > 0) {
      ctx.strokeStyle = border.color;
      ctx.lineWidth = border.widthMm * pxPerMm;
      roundedRect(ctx, 0, 0, w, h, border.radiusMm * pxPerMm);
      ctx.stroke();
    }
  } else if (node.kind === 'text') {
    drawText(ctx, node, pxPerMm, dpi);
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
    } else if (node.shape === 'brush') {
      const points = brushPolygon(w, h);
      ctx.beginPath();
      ctx.moveTo(points[0] ?? 0, points[1] ?? 0);
      for (let i = 2; i < points.length; i += 2) {
        ctx.lineTo(points[i] ?? 0, points[i + 1] ?? 0);
      }
      ctx.closePath();
      ctx.fill();
      if (node.strokeWidthMm) ctx.stroke();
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
    ctx.font = `500 ${Math.max(2, node.fontSizePt * (dpi / 72))}px ${node.fontFamily}`;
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

function effectiveDpi(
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
      if (!skipEmoji && isDedicatedEmojiFont(fontFamily)) families.add('PCS Emoji');
    }
    const text = node['text'];
    if (typeof text === 'string' && EMOJI_TEXT.test(text)) hasEmoji = true;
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
    await Promise.all(
      fontLoadDescriptors(families).map((font) => fonts.load(font).catch(() => undefined)),
    );
  }
  const requested = options.dpi ?? 300;
  const trim = options.trimMm ?? profile.pageTrimMm;
  const bleed = options.bleedMm ?? profile.bleedMm;
  const { dpi, clamped } = effectiveDpi(
    profile,
    requested,
    options.maxMegapixels ?? 60,
    trim,
    bleed,
  );
  const pxPerMm = dpi / 25.4;
  const mediaW = trim.w + bleed * 2;
  const mediaH = trim.h + bleed * 2;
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

  // Shift into the bleed area so the trim art is positioned correctly.
  ctx.save();
  ctx.translate(bleed * pxPerMm, bleed * pxPerMm);
  const ordered = [...page.objects].sort((a, b) => a.z - b.z);
  for (const node of ordered) {
    if (!node.visible) continue;
    if (node.kind === 'background') continue;
    if (options.skipEmoji && node.kind === 'text' && isDedicatedEmojiFont(node.fontFamily)) {
      continue;
    }
    drawObject(ctx, node, year, locale, pxPerMm, dpi, images);
  }
  ctx.restore();

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((result) => {
      if (result) resolve(result);
      else reject(new Error('canvas.toBlob returned null'));
    }, 'image/png');
  });

  return { pageId: page.id, blob, widthPx, heightPx, dpi, clamped };
}

export async function renderPagesToBlobs(
  pages: Page[],
  profile: PrintProfile,
  year: number,
  locale: Locale,
  options: RenderOptions,
): Promise<RenderedPage[]> {
  const results: RenderedPage[] = [];
  for (const page of pages) {
    results.push(await renderPageToBlob(page, profile, year, locale, options));
  }
  return results;
}
