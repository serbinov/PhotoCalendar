import type { EventItem } from '@/types/project';
import { round } from '@/lib/utils';

export interface FrameSizeMm {
  w: number;
  h: number;
}

export interface RectMm {
  eventId: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface PositionRect {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface LabelLayoutOptions {
  /** Gap between labels and columns, mm. */
  gapMm?: number;
  /** Max label width, mm. */
  maxWidthMm?: number;
  /** Height of one label line, mm. */
  lineHeightMm?: number;
  /** Average glyph width, mm (rough typographic estimate). */
  charWidthMm?: number;
  /** Horizontal/vertical padding inside a label, mm. */
  paddingMm?: number;
  /** Top-left inset inside the frame, mm. */
  insetMm?: number;
}

export interface BirthdayBlockStyle {
  titleHeightMm?: number;
  lineHeightMm?: number;
  gapMm?: number;
  insetMm?: number;
  maxWidthMm?: number;
  /** Entries after which "+N more" is used. Defaults to what fits. */
  maxEntries?: number;
  /** Locale for the "+N more" suffix. */
  locale?: 'ru' | 'en';
}

export interface BlockLabel extends RectMm {
  kind: 'item' | 'more' | 'title';
  /** Text key: person for items, `+N more` for overflow. */
  text: string;
}

export interface BirthdayBlockLayout {
  items: RectMm[];
  title: RectMm | null;
  overflow: number;
  /** Full list including the synthetic "+N more" row. */
  rows: BlockLabel[];
}

export interface LabelLayoutResult {
  labels: RectMm[];
  overflow: number;
}

const MAX_LOOPS = 500;

/**
 * Packs birthday labels into equal-width columns inside the frame, top-to-bottom.
 * Deterministic for the same input; labels that do not fit are counted in `overflow`.
 */
export function layoutBirthdayLabels(
  events: EventItem[],
  frameMm: FrameSizeMm,
  opts: LabelLayoutOptions = {},
): LabelLayoutResult {
  const gap = Math.max(0, opts.gapMm ?? 1);
  const inset = Math.max(0, opts.insetMm ?? 2);
  const lineHeight = Math.max(0.5, opts.lineHeightMm ?? 4.5);
  const maxWidth = Math.max(1, opts.maxWidthMm ?? 60);
  const charWidth = Math.max(0.2, opts.charWidthMm ?? 1.6);
  const padding = Math.max(0, opts.paddingMm ?? 1);

  const innerW = Math.max(0, frameMm.w - inset * 2);
  const innerH = Math.max(0, frameMm.h - inset * 2);
  const usableCols = Math.max(1, Math.floor((innerW + gap) / (maxWidth + gap)));
  const rows = Math.max(1, Math.floor((innerH + gap) / (lineHeight + gap)));
  const capacity = usableCols * rows;

  const sorted = [...events].sort(
    (a, b) =>
      a.date.month - b.date.month ||
      a.date.day - b.date.day ||
      (a.person ?? '').localeCompare(b.person ?? '', undefined, { sensitivity: 'base' }) ||
      a.id.localeCompare(b.id),
  );

  const labels: RectMm[] = [];
  const columnW = usableCols > 0 ? innerW / usableCols : innerW;
  sorted.slice(0, capacity).forEach((ev, index) => {
    const row = Math.floor(index / usableCols);
    const col = index % usableCols;
    const text = ev.person?.trim() || ev.label?.trim() || '';
    const textW = text.length * charWidth + padding * 2;
    labels.push({
      eventId: ev.id,
      x: round(inset + col * columnW),
      y: round(inset + row * (lineHeight + gap)),
      w: round(Math.max(padding * 4, Math.min(maxWidth, columnW - gap, textW))),
      h: round(lineHeight),
    });
  });

  return { labels, overflow: Math.max(0, sorted.length - capacity) };
}

/**
 * Lays out the optional birthday block: a title strip plus one entry per row, with
 * `+N more` when entries exceed the available space or `style.maxEntries`.
 */
export function layoutBirthdayBlock(
  events: EventItem[],
  frameMm: FrameSizeMm,
  style: BirthdayBlockStyle = {},
): BirthdayBlockLayout {
  const gap = Math.max(0, style.gapMm ?? 1);
  const inset = Math.max(0, style.insetMm ?? 2);
  const titleH = Math.max(0, style.titleHeightMm ?? 6);
  const lineHeight = Math.max(0.5, style.lineHeightMm ?? 4.5);
  const maxWidth = Math.max(1, style.maxWidthMm ?? Math.max(1, frameMm.w - inset * 2));
  const locale = style.locale ?? 'en';

  const innerH = Math.max(0, frameMm.h - inset * 2 - (titleH > 0 ? titleH + gap : 0));
  const innerW = Math.max(0, frameMm.w - inset * 2);
  const title: RectMm | null =
    titleH > 0
      ? {
          eventId: '',
          x: round(inset),
          y: round(inset),
          w: round(Math.min(maxWidth, innerW)),
          h: round(titleH),
        }
      : null;

  const sorted = [...events].sort(
    (a, b) =>
      a.date.month - b.date.month ||
      a.date.day - b.date.day ||
      (a.person ?? '').localeCompare(b.person ?? '', undefined, { sensitivity: 'base' }) ||
      a.id.localeCompare(b.id),
  );

  const topY = inset + (titleH > 0 ? titleH + gap : 0);
  const fitRows = Math.max(0, Math.floor((innerH + gap) / (lineHeight + gap)));
  const limit = style.maxEntries !== undefined ? Math.max(0, style.maxEntries) : fitRows;
  const overflow = Math.max(0, sorted.length - Math.min(limit, fitRows));
  const shown = Math.min(sorted.length, limit, fitRows);
  const w = round(Math.min(maxWidth, innerW));

  const rows: BlockLabel[] = [];
  if (title) rows.push({ ...title, kind: 'title', text: '' });

  const items: RectMm[] = [];
  for (let i = 0; i < shown; i += 1) {
    const ev = sorted[i]!;
    const rect: RectMm = {
      eventId: ev.id,
      x: round(inset),
      y: round(topY + i * (lineHeight + gap)),
      w,
      h: round(lineHeight),
    };
    items.push(rect);
    rows.push({ ...rect, kind: 'item', text: ev.person?.trim() || ev.label?.trim() || '' });
  }

  if (overflow > 0 && shown < fitRows) {
    const moreRect: RectMm = {
      eventId: '',
      x: round(inset),
      y: round(topY + shown * (lineHeight + gap)),
      w,
      h: round(lineHeight),
    };
    rows.push({
      ...moreRect,
      kind: 'more',
      text: `+${overflow} more${locale === 'ru' ? ' (ещё)' : ''}`,
    });
  }

  return { items, title, overflow, rows };
}

function overlaps(a: PositionRect, b: PositionRect, gap: number): boolean {
  return (
    a.x < b.x + b.w + gap && b.x < a.x + a.w + gap && a.y < b.y + b.h + gap && b.y < a.y + a.h + gap
  );
}

/**
 * Generic AABB separation with a deterministic push-down strategy.
 * Earlier items keep their position; later items are pushed below overlapping ones.
 * Ids are returned in the input order. `iterations` reports how many passes were needed.
 */
export function resolveOverlaps(
  positions: PositionRect[],
  gapMm: number,
): { positions: PositionRect[]; iterations: number } {
  const gap = Math.max(0, gapMm);
  const placed: PositionRect[] = [];
  let iterations = 0;

  for (const rect of positions) {
    let candidate: PositionRect = { ...rect };
    let pass = 0;
    let collided = true;
    while (collided && pass < MAX_LOOPS) {
      collided = false;
      for (const other of placed) {
        if (overlaps(candidate, other, gap)) {
          candidate = { ...candidate, y: round(other.y + other.h + gap) };
          collided = true;
          break;
        }
      }
      pass += 1;
      iterations += 1;
    }
    placed.push(candidate);
  }

  return { positions: placed, iterations };
}
