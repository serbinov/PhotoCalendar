import { hexToRgb } from '@/core/photo-analysis/colorAnalyzer';
import { isDrawnShape, isFramedShape } from '@/core/editor/drawnShapes';
import type {
  DecorativeNode,
  EventItem,
  ObjNode,
  Page,
  PageRole,
  PhotoNode,
  PhotoRef,
  PrintComponentRef,
} from '@/types';
import type { BadgeStyle, CalendarLayout } from '@/types/calendar';
import type { PrintProfile } from '@/types/print';
import type { Locale } from '@/lib/locales';
import {
  createCalendarNode,
  createDecorNode,
  createPhotoNode,
  createTextNode,
} from '@/core/editor/nodeFactory';
import { EMOJI_FONT } from '@/core/editor/fonts';
import { clamp, uid } from '@/lib/utils';
import { STYLE_FONT } from './presets/fonts';
import type { Rect as LayoutRect, StyleDef, TextPlan } from './presets/types';

export interface StyledContext {
  profile: PrintProfile;
  styleId: string;
  year: number;
  firstMonth: number;
  weekStartsOn: 0 | 1;
  locale: Locale;
  photos?: PhotoRef[];
  slotPhotos?: { cover?: PhotoRef; months: Array<PhotoRef | undefined> };
  title?: string;
  author?: string;
  studio?: string;
  contacts?: string;
  events?: EventItem[];
  /** Ids of the built-in holidays switched off by the user. */
  hiddenHolidays?: string[];
  captions?: Array<{ text: string; month: number }>;
  calendarLayout?: CalendarLayout;
}

export function page(role: PageRole, kind: PrintComponentRef['kind'], background: string): Page {
  return { id: uid('page'), role, components: { kind }, objects: [], background };
}

export function box(x: number, y: number, w: number, h: number) {
  return { x, y, w, h, rotation: 0 };
}

export function effectiveLayout(layout?: CalendarLayout): CalendarLayout {
  return {
    scaleX: clamp(layout?.scaleX ?? 1, 0.1, 3),
    scaleY: clamp(layout?.scaleY ?? 1, 0.1, 3),
    offsetX: clamp(layout?.offsetX ?? 0, -1, 1),
    offsetY: clamp(layout?.offsetY ?? 0, -1, 1),
    fullPage: layout?.fullPage ?? false,
    photoUnderCalendar: layout?.photoUnderCalendar ?? false,
    textColor: layout?.textColor,
    weekendColor: layout?.weekendColor,
    gridLineColor: layout?.gridLineColor,
    fontScale: clamp(layout?.fontScale ?? 1, 0.4, 5),
    fontFamily: layout?.fontFamily ?? STYLE_FONT,
    fontBold: layout?.fontBold,
    fontItalic: layout?.fontItalic,
    outlineEvents: layout?.outlineEvents ?? false,
    eventColor: layout?.eventColor,
    layerOrder: layout?.layerOrder ?? 'calendar-front',
    rowGapMm: clamp(layout?.rowGapMm ?? 0, 0, 12),
    columnGapMm: clamp(layout?.columnGapMm ?? 0, 0, 12),
    emoji: layout?.emoji ?? '',
    badgeScaleX: clamp(layout?.badgeScaleX ?? 1, 0.1, 2.4),
    badgeScaleY: clamp(layout?.badgeScaleY ?? 1, 0.1, 2.4),
    badgeOffsetX: clamp(layout?.badgeOffsetX ?? 0, -1, 1),
    badgeOffsetY: clamp(layout?.badgeOffsetY ?? 0, -1, 1),
    badgeStyle: layout?.badgeStyle,
    badgeHidden: layout?.badgeHidden ?? false,
    badgeTextColor: layout?.badgeTextColor,
    badgeColor: layout?.badgeColor,
    badgeFontScale: clamp(layout?.badgeFontScale ?? 1, 0.5, 7),
    badgeFontFamily: layout?.badgeFontFamily,
    badgeBold: layout?.badgeBold,
    badgeItalic: layout?.badgeItalic,
    showGridLines: layout?.showGridLines,
    showAdjacentDays: layout?.showAdjacentDays,
    highlightToday: layout?.highlightToday,
    blockOutline: layout?.blockOutline ?? false,
    blockOutlineColor: layout?.blockOutlineColor,
    blockOutlineWidthMm: clamp(layout?.blockOutlineWidthMm ?? 0.5, 0.1, 5),
    notesFontFamily: layout?.notesFontFamily,
    notesFontScale: clamp(layout?.notesFontScale ?? 1, 0.5, 2.5),
    notesColor: layout?.notesColor,
    notesBold: layout?.notesBold ?? false,
    notesItalic: layout?.notesItalic ?? false,
    notesUnderline: layout?.notesUnderline ?? false,
    offsetLimited: layout?.offsetLimited ?? false,
    holidayOffsetX: layout?.holidayOffsetX,
    holidayOffsetY: layout?.holidayOffsetY,
    holidayScaleX: layout?.holidayScaleX,
    holidayScaleY: layout?.holidayScaleY,
    familyBlocks: layout?.familyBlocks,
    posterLayout: layout?.posterLayout ?? 'months',
    photoGrayscale: layout?.photoGrayscale ?? false,
  };
}

export function placeCalendar(
  base: LayoutRect,
  bounds: LayoutRect,
  layout?: CalendarLayout,
  page: LayoutRect = bounds,
): LayoutRect {
  const value = effectiveLayout(layout);
  if (value.fullPage) return { ...bounds };

  const w = Math.max(1, Math.min(bounds.w, base.w * value.scaleX));
  const h = Math.max(1, Math.min(bounds.h, base.h * value.scaleY));
  const centerX = base.x + base.w / 2 + value.offsetX * page.w;
  const centerY = base.y + base.h / 2 + value.offsetY * page.h;
  const rect = {
    x: clamp(centerX - w / 2, bounds.x, bounds.x + bounds.w - w),
    y: clamp(centerY - h / 2, bounds.y, bounds.y + bounds.h - h),
    w,
    h,
  };
  if (!value.offsetLimited) return rect;
  return {
    ...rect,
    x: clamp(centerX - w / 2, -w * 0.4, page.w - w * 0.6),
    y: clamp(centerY - h / 2, -h * 0.4, page.h - h * 0.6),
  };
}

/** Top inset that keeps text clear of the binding holes. */
export function topInsetMm(profile: PrintProfile): number {
  return Math.max(profile.safeMm, profile.bindingSafeMm ?? 0);
}

export function tagCell(
  objects: ObjNode[],
  index: number,
  cell: LayoutRect,
  named: Record<string, ObjNode> = {},
): void {
  const counts = new Map<string, number>();
  const bounds = objects.reduce(
    (acc, node) => {
      const right = Math.max(acc.x + acc.w, node.transform.x + node.transform.w);
      const bottom = Math.max(acc.y + acc.h, node.transform.y + node.transform.h);
      const x = Math.min(acc.x, node.transform.x);
      const y = Math.min(acc.y, node.transform.y);
      return { x, y, w: right - x, h: bottom - y };
    },
    { x: cell.x, y: cell.y, w: cell.w, h: cell.h },
  );
  for (const node of objects) {
    let slot = Object.keys(named).find((key) => named[key] === node);
    if (!slot) {
      const seen = counts.get(node.kind) ?? 0;
      counts.set(node.kind, seen + 1);
      slot = `${node.kind}-${seen}`;
    }
    node.cell = { index, slot, x: cell.x, y: cell.y, w: cell.w, h: cell.h, bounds };
  }
}

export function placeBadge(
  base: LayoutRect,
  size: { w: number; h: number },
  layout?: CalendarLayout,
): LayoutRect {
  const value = effectiveLayout(layout);
  const w = base.w * (value.badgeScaleX ?? 1);
  const h = base.h * (value.badgeScaleY ?? 1);
  const centerX = base.x + base.w / 2 + (value.badgeOffsetX ?? 0) * size.w;
  const centerY = base.y + base.h / 2 + (value.badgeOffsetY ?? 0) * size.h;
  return { x: centerX - w / 2, y: centerY - h / 2, w, h };
}

export function photoAt(ctx: StyledContext, index: number): PhotoRef | undefined {
  const photos = ctx.photos ?? [];
  if (!photos.length) return undefined;
  return photos[index % photos.length];
}

/** Birthday labels and free captions attached to a given month. */
export function monthNotes(
  ctx: Pick<StyledContext, 'events' | 'captions'>,
  month: number,
): string[] {
  const notes: string[] = [];
  for (const event of ctx.events ?? []) {
    const person = event.person?.trim();
    if (event.kind !== 'birthday' || !person || event.date.month !== month || !event.date.day)
      continue;
    notes.push(`🎂 ${event.date.day} · ${person}`);
  }
  for (const caption of ctx.captions ?? []) {
    const text = caption.text.trim();
    if (text && caption.month === month) notes.push(text);
  }
  return notes;
}

/** Holiday labels for a given month. */
export function monthHolidayNotes(ctx: Pick<StyledContext, 'events'>, month: number): string[] {
  const notes: string[] = [];
  for (const event of ctx.events ?? []) {
    if (event.kind !== 'holiday' || event.date.month !== month || !event.date.day) continue;
    const label = (event.label ?? event.person ?? '').trim();
    if (label) notes.push(`${event.icon === 'none' ? '' : '🎉 '}${event.date.day} · ${label}`);
  }
  return notes;
}

export const MM_PER_PT = 25.4 / 72;

export function addMonthNotes(
  objects: ObjNode[],
  style: StyleDef,
  ownNotes: string[],
  frame: { x: number; y: number; w: number; h: number },
  layout?: CalendarLayout,
  name = 'month-note',
  extra: { holidays?: string[]; maxFontPt?: number; bare?: boolean } = {},
): void {
  const notes = [...ownNotes, ...(extra.holidays ?? [])];
  const nameAt = (index: number) => (index < ownNotes.length ? name : 'month-holiday-note');
  if (!notes.length || frame.h <= 0) return;
  const value = effectiveLayout(layout);
  const rowH = frame.h / notes.length;
  const basePt =
    extra.maxFontPt === undefined
      ? rowH * 0.5
      : Math.min(extra.maxFontPt, (rowH * 0.5) / MM_PER_PT);
  const fontPt = Math.max(6, Math.min(26, basePt * (value.notesFontScale ?? 1)));
  const lineH = rowH;
  if (!extra.bare) {
    objects.push(
      createDecorNode({
        name: nameAt(0),
        shape: 'line',
        fill: style.palette.line,
        stroke: style.palette.line,
        strokeWidthMm: 0.4,
        transform: box(frame.x, frame.y, frame.w, 0.4),
      }),
    );
  }
  notes.forEach((text, index) => {
    objects.push(
      createTextNode({
        name: nameAt(index),
        text,
        fontFamily: value.notesFontFamily ?? STYLE_FONT,
        fontSizePt: fontPt,
        color:
          value.notesColor ??
          (text.startsWith('\u{1F382}') ? style.palette.accent2 : style.palette.ink),
        bold: value.notesBold ?? false,
        italic: value.notesItalic ?? false,
        underline: value.notesUnderline ?? false,
        align: 'left',
        verticalAlign: 'middle',
        transform: box(frame.x, frame.y + 0.6 + index * lineH, frame.w, lineH),
      }),
    );
  });
}

function notesHeight(notes: string[], size: { h: number }): number {
  if (!notes.length) return 0;
  return Math.min(size.h * 0.26, 3 + notes.length * Math.max(4.2, size.h * 0.02));
}

export function notesBlockHeight(notes: string[], size: { h: number; w: number }): number {
  if (!notes.length) return 0;
  return Math.max(notesHeight(notes, size), size.h * 0.1);
}

export function addPhoto(
  objects: ObjNode[],
  photo: PhotoRef | undefined,
  frame: { x: number; y: number; w: number; h: number },
  style: StyleDef,
  options: { radiusMm?: number; arch?: boolean; placeholderEmoji?: string } = {},
): PhotoNode | undefined {
  if (photo) {
    const node = createPhotoNode({
      name: 'month-photo',
      photoId: photo.id,
      crop: 'cover',
      transform: box(frame.x, frame.y, frame.w, frame.h),
      border: {
        widthMm: 0,
        color: style.palette.accent,
        radiusMm: options.radiusMm ?? 0,
        ...(options.arch ? { arch: true } : {}),
      },
    });
    objects.push(node);
    return node;
  }
  if (style.dates !== 'handwritten') {
    objects.push(
      createDecorNode({
        shape: 'rect',
        fill: style.palette.accentSoft,
        radiusMm: options.radiusMm ?? 0,
        transform: box(frame.x, frame.y, frame.w, frame.h),
      }),
    );
    return undefined;
  }
  objects.push(
    createDecorNode({
      shape: 'rect',
      fill: style.palette.accentSoft,
      stroke: style.palette.accent,
      strokeWidthMm: 0.4,
      radiusMm: options.radiusMm ?? 0,
      transform: box(frame.x, frame.y, frame.w, frame.h),
    }),
    createTextNode({
      text: options.placeholderEmoji ?? '📷',
      fontFamily: EMOJI_FONT,
      fontSizePt: Math.min(48, frame.h * 0.2),
      color: style.palette.muted,
      align: 'center',
      verticalAlign: 'middle',
      transform: box(frame.x, frame.y, frame.w, frame.h),
    }),
  );
  return undefined;
}

/** Keeps a layout box inside the page so blocks never drift off the sheet. */
export function keepInside(
  rect: LayoutRect,
  bounds: LayoutRect,
  limit: { w: number; h: number },
): LayoutRect {
  const w = Math.min(limit.w, Math.max(6, rect.w));
  const h = Math.min(limit.h, Math.max(4, rect.h));
  return {
    x: clamp(rect.x, Math.min(bounds.x, 0), bounds.x + bounds.w - w),
    y: clamp(rect.y, Math.min(bounds.y, 0), bounds.y + bounds.h - h),
    w,
    h,
  };
}

function badgeNode(
  shape: DecorativeNode['shape'],
  fill: string,
  frame: LayoutRect,
  extra: {
    stroke?: string;
    strokeWidthMm?: number;
    radiusMm?: number;
    opacity?: number;
    rotation?: number;
    name?: string;
  } = {},
): DecorativeNode {
  return createDecorNode({
    name: extra.name ?? 'month-badge-fill',
    shape,
    fill,
    stroke: extra.stroke ?? 'transparent',
    strokeWidthMm: extra.strokeWidthMm ?? 0,
    ...(extra.radiusMm !== undefined ? { radiusMm: extra.radiusMm } : {}),
    ...(extra.opacity !== undefined ? { opacity: extra.opacity } : {}),
    transform: {
      ...box(frame.x, frame.y, frame.w, frame.h),
      ...(extra.rotation ? { rotation: extra.rotation } : {}),
    },
  });
}

export function badgeStyleOf(style: StyleDef, layout?: CalendarLayout): BadgeStyle {
  return layout?.badgeStyle ?? style.layout.badgeStyle ?? 'plain';
}

function luminance(color: string): number {
  const rgb = hexToRgb(color);
  const [r, g, b] = [rgb.r, rgb.g, rgb.b].map((value) => {
    const channel = value / 255;
    return channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrast(first: string, second: string): number {
  const [light, dark] = [luminance(first), luminance(second)].sort((x, y) => y - x) as [
    number,
    number,
  ];
  return (light + 0.05) / (dark + 0.05);
}

const MIN_TITLE_CONTRAST = 1.3;

/** The picked title colour, or a readable one when the title would merge with its plate. */
export function badgeTextColor(style: StyleDef, layout?: CalendarLayout): string {
  const { palette } = style;
  const plate = layout?.badgeColor ?? palette.accent;
  const picked = layout?.badgeTextColor ?? palette.onAccent;
  const shape = badgeStyleOf(style, layout);
  const framed = shape === 'plain' || isFramedShape(shape);
  const behind = framed ? palette.bg : plate;
  const preset = style.layout;
  const borrowed = !framed && shape !== preset.badgeStyle && picked === preset.badgeTextColor;
  if (borrowed && contrast(palette.onAccent, behind) >= 3) return palette.onAccent;
  if (contrast(picked, behind) >= MIN_TITLE_CONTRAST) return picked;
  return (
    [framed ? plate : palette.onAccent, palette.ink, palette.bg].find(
      (color) => contrast(color, behind) >= MIN_TITLE_CONTRAST,
    ) ?? picked
  );
}

/** One node for the whole plate, so it moves and resizes as a single object. */
export function badgePlate(
  style: StyleDef,
  variant: BadgeStyle,
  frame: LayoutRect,
  colors: { fill: string; color: string },
  overPhoto = true,
): DecorativeNode {
  const { fill, color } = colors;
  const backing = overPhoto ? style.palette.bg : 'transparent';
  const radius = Math.min(2, frame.h * 0.3);
  if (isDrawnShape(variant)) {
    if (isFramedShape(variant)) {
      return badgeNode(variant, backing, frame, { stroke: fill });
    }
    return badgeNode(variant, fill, frame, variant === 'double' ? { stroke: color } : {});
  }
  switch (variant) {
    case 'plain':
      return badgeNode('rect', 'transparent', frame);
    case 'bar':
      return badgeNode('rect', fill, frame);
    case 'rounded':
      return badgeNode('rect', fill, frame, { radiusMm: radius });
    case 'outline':
      return badgeNode('rect', backing, frame, {
        stroke: fill,
        strokeWidthMm: 0.6,
        radiusMm: radius,
      });
    case 'oval':
      return badgeNode('ellipse', fill, frame);
    case 'pill':
      return badgeNode('rect', fill, frame, { radiusMm: frame.h / 2 });
  }
}

export function monthBadge(
  result: Page,
  style: StyleDef,
  text: string,
  frame: LayoutRect,
  sizePt: number,
  layout?: CalendarLayout,
  own?: { align: TextPlan['align']; insetMm: number },
): LayoutRect {
  const { palette } = style;
  const value = effectiveLayout(layout);
  const variant = badgeStyleOf(style, value);
  const fill = value.badgeColor ?? palette.accent;
  const color = badgeTextColor(style, value);
  const overPhoto = result.objects.some(
    (object) =>
      object.kind === 'photo' &&
      object.transform.x < frame.x + frame.w &&
      object.transform.x + object.transform.w > frame.x &&
      object.transform.y < frame.y + frame.h &&
      object.transform.y + object.transform.h > frame.y,
  );
  result.objects.push(badgePlate(style, variant, frame, { fill, color }, overPhoto));
  const usual = Math.max(1, Math.min(frame.h * 0.3, frame.w * 0.06));
  const designed = own && variant === style.layout.badgeStyle ? own : undefined;
  const inset = designed?.insetMm ?? usual;
  const bold = value.badgeBold ?? true;
  result.objects.push(
    createTextNode({
      name: 'month-badge-text',
      text,
      fontFamily: value.badgeFontFamily ?? value.fontFamily ?? STYLE_FONT,
      fontSizePt: sizePt * (value.badgeFontScale ?? 1),
      color,
      bold,
      ...(own ? { fontWeight: style.type.displayWeight } : {}),
      italic: value.badgeItalic ?? false,
      align: designed?.align ?? 'center',
      verticalAlign: 'middle',
      transform:
        own && variant === 'plain'
          ? box(frame.x + inset, frame.y, frame.w - inset * 2, frame.h)
          : box(
              frame.x + inset,
              frame.y + frame.h * (designed ? 0.13 : 0.08),
              frame.w - inset * 2,
              frame.h * (designed ? 0.87 : 0.9),
            ),
    }),
  );
  return { x: frame.x, y: frame.y, w: frame.w, h: frame.h };
}

/** Blocks that the user positions by hand; hidden when the calendar owns the whole page. */
export function isMonthBlock(object: ObjNode): boolean {
  return (
    object.name === 'month-badge-fill' ||
    object.name === 'month-badge-text' ||
    object.name === 'month-caption' ||
    object.name === 'month-note' ||
    object.name === 'month-holiday-note' ||
    object.name === 'month-layout' ||
    object.name === 'month-year' ||
    object.name === 'family-subtitle'
  );
}

export function monthCalendar(
  ctx: StyledContext,
  style: StyleDef,
  month: number,
  frame: { x: number; y: number; w: number; h: number },
  mini = false,
): ObjNode {
  const { palette, type } = style;
  const layout = effectiveLayout(ctx.calendarLayout);
  const handwritten = style.dates === 'handwritten';
  const planner = style.dates === 'planner' && !mini;
  const dayScale = (mini ? type.miniDayScale : undefined) ?? type.dayScale ?? 1;
  const large = dayScale > 2;
  const dateAlign = type.dateAlign ?? 'center';
  const compact = Math.max(
    5,
    Math.min(
      handwritten ? Infinity : 32 * dayScale,
      Math.min(frame.h * 0.16, (frame.w / 7) * 0.9) * dayScale * (layout.fontScale ?? 1),
      large ? ((frame.h * 0.17) / MM_PER_PT) * (layout.fontScale ?? 1) : Infinity,
    ),
  );
  const headerSize = Math.max(8, Math.min(16, compact * 0.7));
  const eventDays = (ctx.events ?? [])
    .filter(
      (event) =>
        event.date.month === month &&
        (event.kind === 'birthday' || event.kind === 'holiday') &&
        event.date.day,
    )
    .map((event) => event.date.day);
  const daysOff = (ctx.events ?? [])
    .filter((event) => event.dayOff && event.date.month === month)
    .map((event) => event.date.day);
  const eventLabels = planner
    ? (ctx.events ?? [])
        .filter(
          (event) =>
            event.date.month === month &&
            (event.kind === 'birthday' || event.kind === 'holiday') &&
            event.date.day,
        )
        .map((event) => ({
          day: event.date.day,
          label:
            (event.kind === 'holiday' ? (event.label ?? event.person) : event.person)?.trim() ?? '',
          color: event.kind === 'holiday' ? palette.accent2 : palette.accent,
        }))
        .filter((event) => event.label)
    : undefined;

  return createCalendarNode({
    layout: 'month',
    month,
    weekStartsOn: ctx.weekStartsOn,
    style: planner ? 'grid' : 'minimal',
    hideHeader: true,
    headerRule: handwritten,
    ...(handwritten
      ? { narrowWeekdays: true }
      : {
          fontWeight: type.dayWeight,
          dayAlign:
            dateAlign === 'left' ? (planner ? 'corner' : 'left') : planner ? 'top' : 'center',
          ...(!planner && type.align === 'left' ? { rowLinesOnly: true } : {}),
          ...(large ? { dayFit: mini ? 1.05 : 1.25 } : {}),
          ...(type.weekdayColor && (layout.textColor ?? palette.ink) === palette.ink
            ? { weekdayColor: type.weekdayColor }
            : {}),
          ...(type.weekendFill ? { weekendFill: mini ? palette.surface : type.weekendFill } : {}),
        }),
    showGridLines: layout.showGridLines ?? false,
    showAdjacentDays: layout.showAdjacentDays ?? false,
    highlightToday: layout.highlightToday ?? false,
    color: layout.textColor ?? palette.ink,
    mutedColor: palette.muted,
    weekendColor: layout.weekendColor ?? palette.accent2,
    headerColor: layout.textColor ?? palette.accent,
    todayColor: palette.accent,
    gridLineColor: layout.gridLineColor ?? palette.line,
    daySizePt: compact,
    headerSizePt: headerSize,
    weekdaySizePt: handwritten ? compact * 0.75 : Math.max(5, compact * (type.weekdayScale ?? 1)),
    fontFamily: layout.fontFamily ?? STYLE_FONT,
    bold: layout.fontBold,
    italic: layout.fontItalic,
    rowGapMm: (layout.rowGapMm ?? 0) * Math.min(1, layout.scaleX ?? 1, layout.scaleY ?? 1),
    columnGapMm: (layout.columnGapMm ?? 0) * Math.min(1, layout.scaleX ?? 1, layout.scaleY ?? 1),
    highlightDays: layout.outlineEvents ? eventDays : [],
    highlightColor: layout.eventColor ?? palette.accent2,
    ...(daysOff.length ? { daysOff } : {}),
    ...(eventLabels?.length ? { events: eventLabels } : {}),
    transform: box(frame.x, frame.y, frame.w, frame.h),
  });
}

export const POSTER_NOTE_ROWS = 4;

/** Birthdays, captions and holidays of one month, right under its grid on the year poster. */
export function addPosterNotes(
  objects: ObjNode[],
  style: StyleDef,
  notes: { own: string[]; holidays: string[] },
  frame: LayoutRect,
  grid: { cols: number; rows: number },
  layout: CalendarLayout,
): void {
  const { palette } = style;
  const colW = frame.w / grid.cols;
  const rowH = frame.h / grid.rows;
  [...notes.own, ...notes.holidays].forEach((text, index) => {
    const wantedPt = ((rowH * 0.72) / MM_PER_PT) * (layout.notesFontScale ?? 1);
    const fittingPt = (colW * 0.96) / (text.length * 0.56 * MM_PER_PT);
    objects.push(
      createTextNode({
        name: index < notes.own.length ? 'month-note' : 'month-holiday-note',
        text,
        fontFamily: layout.notesFontFamily ?? style.type.text,
        fontSizePt: Math.max(5, Math.min(wantedPt, fittingPt)),
        color: layout.notesColor ?? (index < notes.own.length ? palette.accent2 : palette.ink),
        bold: layout.notesBold ?? true,
        italic: layout.notesItalic ?? false,
        underline: layout.notesUnderline ?? false,
        align: 'left',
        verticalAlign: 'middle',
        transform: box(
          frame.x + Math.floor(index / grid.rows) * colW,
          frame.y + (index % grid.rows) * rowH,
          colW,
          rowH,
        ),
      }),
    );
  });
}

export const WIDE_YEAR_ASPECT = 1.25;

export interface SinglePosterFrames {
  photo: LayoutRect;
  heading: LayoutRect;
  grid: LayoutRect;
  cols: number;
}

/** One large photo with the year: above the months, or beside them on a wide sheet. */
export function singlePosterFrames(
  size: { w: number; h: number },
  safeMm: number,
  footerH: number,
): SinglePosterFrames {
  const pad = Math.max(safeMm, Math.min(size.w, size.h) * 0.05);
  const width = size.w - pad * 2;
  const bottom = size.h - pad - footerH;
  if (size.w / size.h >= WIDE_YEAR_ASPECT) {
    const photoW = width * 0.5;
    const x = pad + photoW + width * 0.035;
    const w = size.w - pad - x;
    const headingH = size.h * 0.09;
    const gridY = pad + headingH + size.h * 0.02;
    return {
      photo: { x: pad, y: pad, w: photoW, h: size.h - pad * 2 },
      heading: { x, y: pad, w, h: headingH },
      grid: { x, y: gridY, w, h: bottom - gridY },
      cols: 3,
    };
  }
  const photoH = size.h * 0.45 - pad;
  const headingY = pad + photoH + size.h * 0.012;
  const headingH = size.h * 0.06;
  const gridY = headingY + headingH + size.h * 0.012;
  return {
    photo: { x: pad, y: pad, w: width, h: photoH },
    heading: { x: pad, y: headingY, w: width, h: headingH },
    grid: { x: pad, y: gridY, w: width, h: bottom - gridY },
    cols: 4,
  };
}
