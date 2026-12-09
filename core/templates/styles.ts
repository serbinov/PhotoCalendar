import type {
  EventItem,
  ObjNode,
  Page,
  PageRole,
  PhotoNode,
  PhotoRef,
  PrintComponentRef,
} from '@/types';
import type { CalendarLayout, FamilyBlockLayout } from '@/types/calendar';
import { DEFAULT_CALENDAR_LAYOUT } from '@/types/calendar';
import type { PrintProfile } from '@/types/print';
import type { Locale } from '@/lib/locales';
import {
  createCalendarNode,
  createDecorNode,
  createPhotoNode,
  createTextNode,
} from '@/core/editor/nodeFactory';
import { monthNameCapitalized } from '@/lib/dateFormat';
import { clamp, uid } from '@/lib/utils';

export const STYLE_FONT = "Nunito, 'Segoe UI', Arial, 'PCS Emoji', sans-serif";

export const FAMILY_SERIF = "'PCS Playfair', 'Times New Roman', serif";
export const FAMILY_HAND = "'PCS Caveat', 'Comic Sans MS', cursive";

/** Unicode glyph stack with a bundled monochrome emoji font (Noto Emoji, OFL), so glyphs never depend on the OS. */
export const EMOJI_FONT = "'PCS Emoji', 'Noto Sans Symbols 2', 'Segoe UI Symbol', sans-serif";

export type StyleId = 'classic' | 'warm' | 'family' | 'botanical' | 'bold' | 'mono' | 'pastel';

export type CoverVariant = 'full' | 'split' | 'framed' | 'family';
export type MonthVariant = 'photo-top' | 'photo-side' | 'framed' | 'calendar-top' | 'family';
export type DecorKind = 'line' | 'sun' | 'leaves' | 'brush' | 'bar' | 'confetti' | 'none';

export interface StylePalette {
  bg: string;
  surface: string;
  ink: string;
  muted: string;
  accent: string;
  accentSoft: string;
  accent2: string;
  line: string;
  onAccent: string;
}

export interface StyleDef {
  id: StyleId;
  nameKey: string;
  blurbKey: string;
  emoji: string;
  photo: string;
  palette: StylePalette;
  cover: CoverVariant;
  month: MonthVariant;
  decor: DecorKind;
}

export const MONTH_EMOJI = [
  '❄️',
  '💌',
  '🌷',
  '🌧️',
  '🌸',
  '☀️',
  '🏖️',
  '🍉',
  '🍂',
  '🎃',
  '🍁',
  '🎄',
] as const;

export const CALENDAR_STYLES: StyleDef[] = [
  {
    id: 'classic',
    nameKey: 'styleName.classic',
    blurbKey: 'styleBlurb.classic',
    emoji: '✨',
    photo: '/photos/family.webp',
    palette: {
      bg: '#fffdf9',
      surface: '#f6f1e8',
      ink: '#1f2430',
      muted: '#9aa1ac',
      accent: '#1f2430',
      accentSoft: '#efe9de',
      accent2: '#c0392b',
      line: '#e6e1d8',
      onAccent: '#fffdf9',
    },
    cover: 'framed',
    month: 'photo-top',
    decor: 'line',
  },
  {
    id: 'warm',
    nameKey: 'styleName.warm',
    blurbKey: 'styleBlurb.warm',
    emoji: '☀️',
    photo: '/photos/travel.webp',
    palette: {
      bg: '#fff6ec',
      surface: '#fde9d6',
      ink: '#3d2b22',
      muted: '#a08a7a',
      accent: '#d97742',
      accentSoft: '#ffe3cf',
      accent2: '#8a9a5b',
      line: '#f0dccb',
      onAccent: '#fff8f1',
    },
    cover: 'split',
    month: 'photo-top',
    decor: 'sun',
  },
  {
    id: 'family',
    nameKey: 'styleName.family',
    blurbKey: 'styleBlurb.family',
    emoji: '🧡',
    photo: '/photos/family.webp',
    palette: {
      bg: '#fdf7ef',
      surface: '#f6e7d7',
      ink: '#4a3428',
      muted: '#a08a78',
      accent: '#8f5a45',
      accentSoft: '#f0dccd',
      accent2: '#c45a42',
      line: '#e7d2bf',
      onAccent: '#fff8f2',
    },
    cover: 'family',
    month: 'family',
    decor: 'leaves',
  },
  {
    id: 'botanical',
    nameKey: 'styleName.botanical',
    blurbKey: 'styleBlurb.botanical',
    emoji: '🌿',
    photo: '/photos/minimal.webp',
    palette: {
      bg: '#f4f7f0',
      surface: '#e7eedf',
      ink: '#253528',
      muted: '#8b9a86',
      accent: '#5b7f5a',
      accentSoft: '#dfe8d6',
      accent2: '#c2703d',
      line: '#dfe7d8',
      onAccent: '#f7fbf3',
    },
    cover: 'framed',
    month: 'photo-side',
    decor: 'leaves',
  },
  {
    id: 'bold',
    nameKey: 'styleName.bold',
    blurbKey: 'styleBlurb.bold',
    emoji: '🎉',
    photo: '/photos/art.webp',
    palette: {
      bg: '#fffdf7',
      surface: '#ffe9df',
      ink: '#171717',
      muted: '#8f8a86',
      accent: '#f2622a',
      accentSoft: '#ffe0d1',
      accent2: '#e11d48',
      line: '#f2e3d8',
      onAccent: '#ffffff',
    },
    cover: 'full',
    month: 'photo-top',
    decor: 'brush',
  },
  {
    id: 'mono',
    nameKey: 'styleName.mono',
    blurbKey: 'styleBlurb.mono',
    emoji: '⭐',
    photo: '/photos/planner.webp',
    palette: {
      bg: '#ffffff',
      surface: '#f2f2f2',
      ink: '#111111',
      muted: '#9ca3af',
      accent: '#111111',
      accentSoft: '#e8e8e8',
      accent2: '#111111',
      line: '#e5e7eb',
      onAccent: '#ffffff',
    },
    cover: 'full',
    month: 'calendar-top',
    decor: 'bar',
  },
  {
    id: 'pastel',
    nameKey: 'styleName.pastel',
    blurbKey: 'styleBlurb.pastel',
    emoji: '🌸',
    photo: '/photos/pet.webp',
    palette: {
      bg: '#fdf6fb',
      surface: '#f6e7f1',
      ink: '#3b3247',
      muted: '#a99bb5',
      accent: '#8b7bd8',
      accentSoft: '#ebe4fa',
      accent2: '#f08fb0',
      line: '#efe4f3',
      onAccent: '#ffffff',
    },
    cover: 'split',
    month: 'framed',
    decor: 'confetti',
  },
];

export function findStyle(id: string): StyleDef {
  return CALENDAR_STYLES.find((style) => style.id === id) ?? CALENDAR_STYLES[0]!;
}

const STYLE_LAYOUT_PRESETS: Record<StyleId, Partial<CalendarLayout>> = {
  classic: {
    scaleX: 1,
    scaleY: 1,
    offsetX: 0,
    offsetY: 0,
    fontFamily: "Georgia, 'Times New Roman', serif",
    fontScale: 1,
    fontBold: false,
    fontItalic: false,
    badgeStyle: 'pill',
    badgeScaleX: 1,
    badgeScaleY: 1,
    badgeOffsetX: 0,
    badgeOffsetY: 0,
    badgeFontScale: 1,
    badgeBold: true,
    badgeItalic: false,
    rowGapMm: 0,
    columnGapMm: 0,
    showGridLines: true,
    numberAlign: 'center',
  },
  warm: {
    scaleX: 1.02,
    scaleY: 1.02,
    offsetX: 0,
    offsetY: 0.005,
    fontFamily: STYLE_FONT,
    fontScale: 1.05,
    fontBold: false,
    fontItalic: false,
    badgeStyle: 'brush',
    badgeScaleX: 0.96,
    badgeScaleY: 1,
    badgeOffsetX: 0,
    badgeOffsetY: 0,
    badgeFontScale: 1.05,
    badgeBold: true,
    badgeItalic: false,
    rowGapMm: 1,
    columnGapMm: 1,
    showGridLines: false,
    numberAlign: 'left',
  },
  family: {
    scaleX: 1,
    scaleY: 1,
    offsetX: 0,
    offsetY: 0,
    fontFamily: "'PCS Lora', Georgia, serif",
    fontScale: 0.98,
    fontBold: false,
    fontItalic: false,
    badgeStyle: 'underline',
    badgeScaleX: 1,
    badgeScaleY: 1,
    badgeOffsetX: 0,
    badgeOffsetY: 0,
    badgeFontFamily: "'PCS Playfair', 'Times New Roman', serif",
    badgeFontScale: 1.06,
    badgeBold: true,
    badgeItalic: false,
    badgeTextColor: '#8f5a45',
    notesFontFamily: "'PCS Caveat', 'Comic Sans MS', cursive",
    notesFontScale: 2.5,
    notesColor: '#6a4a3a',
    notesBold: false,
    notesItalic: false,
    outlineEvents: true,
    rowGapMm: 0.8,
    columnGapMm: 0.8,
    showGridLines: true,
    numberAlign: 'center',
  },
  botanical: {
    scaleX: 0.98,
    scaleY: 0.98,
    offsetX: 0.01,
    offsetY: 0,
    fontFamily: "Georgia, 'Times New Roman', serif",
    fontScale: 0.98,
    fontBold: false,
    fontItalic: false,
    badgeStyle: 'pill',
    badgeScaleX: 1,
    badgeScaleY: 1,
    badgeOffsetX: 0,
    badgeOffsetY: 0,
    badgeFontScale: 1,
    badgeBold: true,
    badgeItalic: false,
    rowGapMm: 1.5,
    columnGapMm: 1.5,
    showGridLines: false,
    numberAlign: 'center',
  },
  bold: {
    scaleX: 1.05,
    scaleY: 1.05,
    offsetX: 0,
    offsetY: -0.005,
    fontFamily: "'Trebuchet MS', Helvetica, sans-serif",
    fontScale: 1.15,
    fontBold: true,
    fontItalic: false,
    badgeStyle: 'bar',
    badgeScaleX: 1.04,
    badgeScaleY: 1,
    badgeOffsetX: 0,
    badgeOffsetY: 0,
    badgeFontScale: 1.1,
    badgeBold: true,
    badgeItalic: false,
    rowGapMm: 0.5,
    columnGapMm: 0.5,
    showGridLines: false,
    numberAlign: 'center',
  },
  mono: {
    scaleX: 1,
    scaleY: 1,
    offsetX: 0,
    offsetY: 0,
    fontFamily: "'Courier New', monospace",
    fontScale: 1,
    fontBold: false,
    fontItalic: false,
    badgeStyle: 'bar',
    badgeScaleX: 1,
    badgeScaleY: 1,
    badgeOffsetX: 0,
    badgeOffsetY: 0,
    badgeFontScale: 1,
    badgeBold: true,
    badgeItalic: false,
    rowGapMm: 0,
    columnGapMm: 0,
    showGridLines: true,
    numberAlign: 'left',
  },
  pastel: {
    scaleX: 1.03,
    scaleY: 1.03,
    offsetX: 0,
    offsetY: 0.005,
    fontFamily: 'Verdana, Geneva, sans-serif',
    fontScale: 1.08,
    fontBold: false,
    fontItalic: false,
    badgeStyle: 'pill',
    badgeScaleX: 1,
    badgeScaleY: 1,
    badgeOffsetX: 0,
    badgeOffsetY: 0,
    badgeFontScale: 1.02,
    badgeBold: true,
    badgeItalic: false,
    rowGapMm: 1,
    columnGapMm: 1,
    showGridLines: false,
    numberAlign: 'center',
  },
};

export function styleCalendarLayout(styleId?: string | null): CalendarLayout {
  const style = findStyle(styleId ?? 'warm');
  const preset = STYLE_LAYOUT_PRESETS[style.id as StyleId] ?? STYLE_LAYOUT_PRESETS.warm;
  return {
    ...DEFAULT_CALENDAR_LAYOUT,
    textColor: style.palette.ink,
    weekendColor: style.palette.accent2,
    gridLineColor: style.palette.line,
    eventColor: style.palette.accent2,
    backgroundColor: style.palette.bg,
    backgroundVisible: false,
    badgeColor: style.palette.accent,
    badgeTextColor: style.palette.onAccent,
    ...preset,
  };
}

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
  captions?: Array<{ text: string; month: number }>;
  calendarLayout?: CalendarLayout;
}

function page(role: PageRole, kind: PrintComponentRef['kind'], background: string): Page {
  return { id: uid('page'), role, components: { kind }, objects: [], background };
}

function box(x: number, y: number, w: number, h: number) {
  return { x, y, w, h, rotation: 0 };
}

interface LayoutRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

const PHOTO_GAP_MM = 2.2;

function effectiveLayout(layout?: CalendarLayout): CalendarLayout {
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
    numberAlign: layout?.numberAlign,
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
  };
}

function placeCalendar(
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

function photoAbove(base: LayoutRect, calendar: LayoutRect): LayoutRect | null {
  const h = calendar.y - base.y - PHOTO_GAP_MM;
  return h >= 6 ? { ...base, h } : null;
}

function placeBadge(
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

function photoLeft(base: LayoutRect, calendar: LayoutRect): LayoutRect | null {
  const w = calendar.x - base.x - PHOTO_GAP_MM;
  return w >= 6 ? { ...base, w } : null;
}

function hideNode(node: ObjNode): void {
  node.visible = false;
}

function placePhoto(node: ObjNode | undefined, rect: LayoutRect | null): void {
  if (!node) return;
  if (!rect) {
    hideNode(node);
    return;
  }
  node.transform = { ...node.transform, ...rect };
}

function photoAt(ctx: StyledContext, index: number): PhotoRef | undefined {
  const photos = ctx.photos ?? [];
  if (!photos.length) return undefined;
  return photos[index % photos.length];
}

/** Cover uses a dedicated 13th photo when provided, otherwise the first month photo. */
function coverPhoto(ctx: StyledContext): PhotoRef | undefined {
  const photos = ctx.photos ?? [];
  return photos[12] ?? photos[photos.length - 1];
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
    if (label) notes.push(`🎉 ${event.date.day} · ${label}`);
  }
  return notes;
}

function addMonthNotes(
  objects: ObjNode[],
  style: StyleDef,
  notes: string[],
  frame: { x: number; y: number; w: number; h: number },
  layout?: CalendarLayout,
  name = 'month-note',
): void {
  if (!notes.length || frame.h <= 0) return;
  const value = effectiveLayout(layout);
  const rowH = frame.h / notes.length;
  const fontPt = Math.max(6, Math.min(26, rowH * 0.5 * (value.notesFontScale ?? 1)));
  const lineH = rowH;
  objects.push(
    createDecorNode({
      name,
      shape: 'line',
      fill: style.palette.line,
      stroke: style.palette.line,
      strokeWidthMm: 0.4,
      transform: box(frame.x, frame.y, frame.w, 0.4),
    }),
  );
  notes.forEach((text, index) => {
    objects.push(
      createTextNode({
        name,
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

function notesBlockHeight(notes: string[], size: { h: number; w: number }): number {
  if (!notes.length) return 0;
  return Math.max(notesHeight(notes, size), size.h * 0.1);
}

/** Keeps notes reserved on every month so a custom layout is identical across the set. */
function addPhoto(
  objects: ObjNode[],
  photo: PhotoRef | undefined,
  frame: { x: number; y: number; w: number; h: number },
  style: StyleDef,
  options: { radiusMm?: number; borderMm?: number; placeholderEmoji?: string } = {},
): PhotoNode | undefined {
  if (photo) {
    const node = createPhotoNode({
      name: 'month-photo',
      photoId: photo.id,
      crop: 'cover',
      transform: box(frame.x, frame.y, frame.w, frame.h),
      border: {
        widthMm: options.borderMm ?? 0,
        color: style.palette.accent,
        radiusMm: options.radiusMm ?? 0,
      },
    });
    objects.push(node);
    return node;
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

function addEmoji(
  objects: ObjNode[],
  emoji: string,
  frame: { x: number; y: number; w: number; h: number },
  sizePt: number,
): void {
  objects.push(
    createTextNode({
      text: emoji,
      fontFamily: EMOJI_FONT,
      fontSizePt: sizePt,
      color: '#111827',
      align: 'center',
      verticalAlign: 'middle',
      transform: box(frame.x, frame.y, frame.w, frame.h),
    }),
  );
}

function decorLine(objects: ObjNode[], x: number, y: number, w: number, color: string): void {
  objects.push(
    createDecorNode({
      shape: 'line',
      fill: color,
      stroke: color,
      strokeWidthMm: 0.6,
      transform: box(x, y, w, 0.6),
    }),
  );
}

function cornerDecor(
  objects: ObjNode[],
  style: StyleDef,
  x: number,
  y: number,
  w: number,
  h: number,
): void {
  const { accent, accentSoft, accent2 } = style.palette;
  if (style.decor === 'confetti') {
    const spots = [
      { x: 0.0, y: 0.0, size: 0.018, fill: accent },
      { x: 0.03, y: 0.02, size: 0.012, fill: accent2 },
      { x: 0.015, y: 0.045, size: 0.009, fill: accentSoft },
    ];
    for (const spot of spots) {
      objects.push(
        createDecorNode({
          shape: 'ellipse',
          fill: spot.fill,
          transform: box(x + w * spot.x, y + h * spot.y, w * spot.size, w * spot.size),
        }),
      );
    }
    return;
  }
  if (style.decor === 'leaves') {
    objects.push(
      createDecorNode({
        shape: 'ellipse',
        fill: accentSoft,
        transform: box(x, y, w * 0.16, h * 0.07),
        opacity: 0.9,
      }),
      createDecorNode({
        shape: 'ellipse',
        fill: accentSoft,
        transform: box(x + w * 0.04, y + h * 0.035, w * 0.12, h * 0.055),
        opacity: 0.7,
      }),
    );
    return;
  }
  if (style.decor === 'line') {
    decorLine(objects, x, y + h * 0.06, w * 0.22, accent);
  }
}

interface FamilyCopy {
  subtitle: string;
  notes: string;
}

function familyCopy(locale: Locale): FamilyCopy {
  return locale === 'ru'
    ? { subtitle: 'СЕМЕЙНЫЙ КАЛЕНДАРЬ', notes: 'Дни рождения и праздники' }
    : { subtitle: 'FAMILY CALENDAR', notes: 'Birthdays & holidays' };
}

function familySprig(
  objects: ObjNode[],
  style: StyleDef,
  frame: { x: number; y: number; w: number; h: number },
  name = 'family-decor',
  config?: FamilyBlockLayout,
): void {
  objects.push(
    createTextNode({
      name,
      text: config?.text?.trim() || '🌿',
      fontFamily: config?.fontFamily ?? EMOJI_FONT,
      fontSizePt:
        (config?.fontSizePt ?? Math.max(5, Math.min(frame.w, frame.h) * 1.4)) *
        (config?.scaleY ?? 1),
      color: config?.color ?? style.palette.accent2,
      align: 'center',
      verticalAlign: 'middle',
      opacity: 0.8,
      transform: box(frame.x, frame.y, frame.w, frame.h),
    }),
  );
}

function familyNoteCard(
  objects: ObjNode[],
  style: StyleDef,
  frame: { x: number; y: number; w: number; h: number },
  label: string,
  lines: number,
  variant: 'birthday' | 'holiday',
): LayoutRect {
  const name = variant === 'birthday' ? 'month-note' : 'month-holiday-note';
  const { palette } = style;
  objects.push(
    createDecorNode({
      name,
      shape: 'rect',
      fill: palette.surface,
      stroke: palette.line,
      strokeWidthMm: 0.35,
      radiusMm: 2,
      transform: box(frame.x, frame.y, frame.w, frame.h),
    }),
  );
  const labelH = Math.max(6, Math.min(frame.h * 0.34, 11));
  objects.push(
    createTextNode({
      name,
      text: label,
      fontFamily: FAMILY_SERIF,
      fontSizePt: Math.max(5, Math.min(12, frame.w * 0.16)),
      color: palette.accent,
      bold: false,
      align: 'center',
      verticalAlign: 'middle',
      lineHeight: 1.05,
      transform: box(frame.x + 2, frame.y + 1.5, frame.w - 4, labelH),
    }),
  );
  const contentY = frame.y + labelH + 3;
  const available = Math.max(4, frame.h - labelH - 5);
  const step = available / Math.max(1, lines);
  for (let index = 0; index < lines; index += 1) {
    const y = contentY + index * step;
    if (y > frame.y + frame.h - 2) break;
    objects.push(
      createDecorNode({
        name,
        shape: 'line',
        fill: palette.line,
        stroke: palette.line,
        strokeWidthMm: 0.3,
        transform: box(frame.x + 2.5, y, frame.w - 5, 0.3),
      }),
    );
  }
  familySprig(objects, style, {
    x: frame.x + frame.w - 7,
    y: frame.y + frame.h - 7,
    w: 5,
    h: 5,
  });
  return {
    x: frame.x + 2.5,
    y: contentY,
    w: frame.w - 5,
    h: Math.max(6, available),
  };
}

export function buildStyledCoverPage(ctx: StyledContext, style: StyleDef): Page {
  const size = ctx.profile.pageTrimMm;
  const pad = ctx.profile.safeMm;
  const result = page('cover', 'cover', style.palette.bg);
  const photo = ctx.slotPhotos ? ctx.slotPhotos.cover : coverPhoto(ctx);
  const title = ctx.title?.trim() || ctx.author?.trim() || '';
  const { palette } = style;

  if (style.cover === 'family') {
    const copy = familyCopy(ctx.locale);
    const photoH = size.h * 0.66;
    addPhoto(result.objects, photo, { x: 0, y: 0, w: size.w, h: photoH }, style, {
      placeholderEmoji: style.emoji,
    });
    result.objects.push(
      createTextNode({
        name: 'cover-subtitle',
        z: 1,
        text: copy.subtitle,
        fontFamily: STYLE_FONT,
        fontSizePt: Math.max(7, size.h * 0.028),
        color: palette.accent,
        bold: true,
        align: 'center',
        verticalAlign: 'middle',
        letterSpacing: 2.2,
        transform: box(pad, photoH + size.h * 0.035, size.w - pad * 2, size.h * 0.032),
      }),
      createTextNode({
        name: 'cover-year',
        z: 1,
        text: String(ctx.year),
        fontFamily: FAMILY_SERIF,
        fontSizePt: size.h * 0.16,
        color: palette.accent,
        bold: false,
        align: 'center',
        verticalAlign: 'middle',
        transform: box(pad, photoH + size.h * 0.07, size.w - pad * 2, size.h * 0.15),
      }),
    );
    if (title) {
      result.objects.push(
        createTextNode({
          name: 'cover-caption',
          z: 1,
          text: title,
          fontFamily: FAMILY_SERIF,
          fontSizePt: Math.max(10, size.h * 0.036),
          color: palette.ink,
          align: 'center',
          verticalAlign: 'middle',
          transform: box(pad * 2, photoH + size.h * 0.225, size.w - pad * 4, size.h * 0.045),
        }),
      );
    }
    familySprig(
      result.objects,
      style,
      {
        x: pad,
        y: photoH + size.h * 0.085,
        w: size.w * 0.12,
        h: size.h * 0.07,
      },
      'cover-sprig-left',
    );
    familySprig(
      result.objects,
      style,
      {
        x: size.w - pad - size.w * 0.12,
        y: photoH + size.h * 0.085,
        w: size.w * 0.12,
        h: size.h * 0.07,
      },
      'cover-sprig-right',
    );
    return result;
  }

  if (style.cover === 'full') {
    addPhoto(result.objects, photo, { x: 0, y: 0, w: size.w, h: size.h }, style, {
      placeholderEmoji: style.emoji,
    });
    result.objects.push(
      createDecorNode({
        shape: 'rect',
        fill: palette.accent,
        transform: box(0, size.h * 0.72, size.w, size.h * 0.28),
      }),
    );
    result.objects.push(
      createTextNode({
        name: 'cover-year',
        z: 1,
        text: String(ctx.year),
        fontFamily: STYLE_FONT,
        fontSizePt: size.h * 0.16,
        color: palette.onAccent,
        bold: true,
        align: 'center',
        verticalAlign: 'middle',
        transform: box(pad, size.h * 0.74, size.w - pad * 2, size.h * 0.12),
      }),
      createTextNode({
        name: 'cover-caption',
        z: 1,
        text: title,
        fontFamily: STYLE_FONT,
        fontSizePt: Math.max(10, size.h * 0.035),
        color: palette.onAccent,
        align: 'center',
        verticalAlign: 'middle',
        transform: box(pad, size.h * 0.87, size.w - pad * 2, size.h * 0.08),
      }),
    );
    addEmoji(
      result.objects,
      style.emoji,
      { x: size.w - pad - 16, y: pad, w: 12, h: 12 },
      size.h * 0.06,
    );
    return result;
  }

  if (style.cover === 'split') {
    const photoH = size.h * 0.64;
    addPhoto(result.objects, photo, { x: 0, y: 0, w: size.w, h: photoH }, style, {
      placeholderEmoji: style.emoji,
    });
    const yearY = title ? photoH + size.h * 0.03 : photoH + size.h * 0.09;
    result.objects.push(
      createTextNode({
        name: 'cover-year',
        z: 1,
        text: String(ctx.year),
        fontFamily: STYLE_FONT,
        fontSizePt: size.h * (title ? 0.15 : 0.19),
        color: palette.accent,
        bold: true,
        align: 'center',
        verticalAlign: 'middle',
        transform: box(pad, yearY, size.w - pad * 2, size.h * 0.15),
      }),
    );
    if (title) {
      result.objects.push(
        createTextNode({
          name: 'cover-caption',
          z: 1,
          text: title,
          fontFamily: STYLE_FONT,
          fontSizePt: Math.max(10, size.h * 0.032),
          color: palette.ink,
          align: 'center',
          verticalAlign: 'middle',
          transform: box(pad, photoH + size.h * 0.18, size.w - pad * 2, size.h * 0.06),
        }),
      );
    }
    return result;
  }

  const inset = pad * 1.6;
  const photoH = size.h * (title ? 0.6 : 0.7);
  result.objects.push(
    createTextNode({
      name: 'cover-year',
      z: 1,
      text: String(ctx.year),
      fontFamily: STYLE_FONT,
      fontSizePt: size.h * 0.11,
      color: palette.accent,
      bold: true,
      align: 'center',
      letterSpacing: 6,
      transform: box(pad, size.h * 0.02, size.w - pad * 2, size.h * 0.1),
    }),
  );
  addPhoto(
    result.objects,
    photo,
    { x: inset, y: size.h * 0.14, w: size.w - inset * 2, h: photoH },
    style,
    { radiusMm: 3, borderMm: 1.2, placeholderEmoji: style.emoji },
  );
  if (title) {
    result.objects.push(
      createTextNode({
        name: 'cover-caption',
        z: 1,
        text: title,
        fontFamily: STYLE_FONT,
        fontSizePt: Math.max(10, size.h * 0.036),
        color: palette.ink,
        align: 'center',
        verticalAlign: 'middle',
        transform: box(pad, size.h * 0.78, size.w - pad * 2, size.h * 0.06),
      }),
    );
    addEmoji(
      result.objects,
      style.emoji,
      { x: size.w - pad - 12, y: size.h * 0.885, w: 10, h: 10 },
      size.h * 0.04,
    );
  } else {
    addEmoji(
      result.objects,
      style.emoji,
      { x: size.w / 2 - 20, y: size.h * 0.87, w: 40, h: size.h * 0.06 },
      size.h * 0.06,
    );
  }
  cornerDecor(result.objects, style, pad, size.h * 0.9, size.w - pad * 2, size.h * 0.08);
  return result;
}

/** Keeps a layout box inside the page so blocks never drift off the sheet. */
function keepInside(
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
  shape: 'rect' | 'ellipse' | 'line' | 'triangle' | 'brush',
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
): ObjNode {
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

function monthBadge(
  result: Page,
  style: StyleDef,
  text: string,
  frame: LayoutRect,
  sizePt: number,
  layout?: CalendarLayout,
): LayoutRect {
  const { palette } = style;
  const value = effectiveLayout(layout);
  const variant =
    value.badgeStyle ??
    (style.decor === 'brush' ? 'brush' : style.decor === 'bar' ? 'bar' : 'pill');
  const fill = value.badgeColor ?? palette.accent;
  const color = value.badgeTextColor ?? palette.onAccent;
  const radius = Math.min(2, frame.h * 0.3);
  const push = (node: ObjNode) => result.objects.push(node);
  switch (variant) {
    case 'bar':
      push(badgeNode('rect', fill, frame));
      break;
    case 'brush':
      push(
        badgeNode('brush', fill, {
          x: frame.x - frame.w * 0.02,
          y: frame.y,
          w: frame.w * 1.06,
          h: frame.h,
        }),
      );
      break;
    case 'rounded':
      push(badgeNode('rect', fill, frame, { radiusMm: radius }));
      break;
    case 'outline':
      push(
        badgeNode('rect', 'transparent', frame, {
          stroke: fill,
          strokeWidthMm: 0.6,
          radiusMm: radius,
        }),
      );
      break;
    case 'underline':
      push(
        badgeNode(
          'line',
          fill,
          { x: frame.x, y: frame.y + frame.h * 0.84, w: frame.w, h: 0.6 },
          { strokeWidthMm: 1.4 },
        ),
      );
      break;
    case 'tag':
      push(badgeNode('rect', fill, frame, { radiusMm: radius }));
      push(
        badgeNode('ellipse', palette.bg, {
          x: frame.x + Math.min(1.4, frame.h * 0.22),
          y: frame.y + frame.h * 0.34,
          w: frame.h * 0.32,
          h: frame.h * 0.32,
        }),
      );
      break;
    case 'shadow':
      push(
        badgeNode(
          'rect',
          palette.ink,
          { x: frame.x + 1.2, y: frame.y + 1.2, w: frame.w, h: frame.h },
          { opacity: 0.18, radiusMm: radius },
        ),
      );
      push(badgeNode('rect', fill, frame, { radiusMm: radius }));
      break;
    case 'double':
      push(badgeNode('rect', fill, frame, { radiusMm: radius }));
      push(
        badgeNode(
          'rect',
          'transparent',
          {
            x: frame.x + frame.h * 0.16,
            y: frame.y + frame.h * 0.18,
            w: frame.w - frame.h * 0.32,
            h: frame.h * 0.64,
          },
          { stroke: color, strokeWidthMm: 0.25, radiusMm: Math.min(1.2, frame.h * 0.2) },
        ),
      );
      break;
    case 'flag':
      push(badgeNode('rect', fill, frame));
      push(
        badgeNode(
          'triangle',
          fill,
          {
            x: frame.x + frame.w - frame.h * 0.6,
            y: frame.y + frame.h,
            w: frame.h * 0.6,
            h: frame.h * 0.5,
          },
          { rotation: 180 },
        ),
      );
      break;
    case 'oval':
      push(badgeNode('ellipse', fill, frame));
      break;
    case 'split':
      push(badgeNode('rect', fill, frame, { radiusMm: radius }));
      push(
        badgeNode(
          'rect',
          palette.accentSoft,
          { x: frame.x, y: frame.y, w: frame.w * 0.16, h: frame.h },
          { radiusMm: radius, opacity: 0.65 },
        ),
      );
      break;
    case 'pill':
    default:
      push(badgeNode('rect', fill, frame, { radiusMm: frame.h / 2 }));
  }
  result.objects.push(
    createTextNode({
      name: 'month-badge-text',
      text,
      fontFamily: value.badgeFontFamily ?? value.fontFamily ?? STYLE_FONT,
      fontSizePt: sizePt * (value.badgeFontScale ?? 1),
      color,
      bold: value.badgeBold ?? true,
      italic: value.badgeItalic ?? false,
      align: 'center',
      verticalAlign: 'middle',
      transform: box(frame.x + 1, frame.y + frame.h * 0.08, frame.w - 2, frame.h * 0.9),
    }),
  );
  return { x: frame.x, y: frame.y, w: frame.w, h: frame.h };
}

/** Blocks that the user positions by hand; hidden when the calendar owns the whole page. */
function isMonthBlock(object: ObjNode): boolean {
  return (
    object.name === 'month-badge-fill' ||
    object.name === 'month-badge-text' ||
    object.name === 'month-note' ||
    object.name === 'month-holiday-note' ||
    object.name === 'month-layout' ||
    object.name === 'family-decor'
  );
}

function monthCalendar(
  ctx: StyledContext,
  style: StyleDef,
  month: number,
  frame: { x: number; y: number; w: number; h: number },
): ObjNode {
  const { palette } = style;
  const layout = effectiveLayout(ctx.calendarLayout);
  const compact = Math.max(
    5,
    Math.min(32, Math.min(frame.h * 0.16, (frame.w / 7) * 0.9) * (layout.fontScale ?? 1)),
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
  const eventLabels =
    style.month === 'family'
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
              (event.kind === 'holiday' ? (event.label ?? event.person) : event.person)?.trim() ??
              '',
            color: event.kind === 'holiday' ? palette.accent2 : palette.accent,
          }))
          .filter((event) => event.label)
      : undefined;

  return createCalendarNode({
    layout: 'month',
    month,
    weekStartsOn: ctx.weekStartsOn,
    style: style.month === 'family' ? 'grid' : 'minimal',
    hideHeader: true,
    headerRule: style.id === 'classic' || style.id === 'mono',
    numberAlign: layout.numberAlign ?? (style.id === 'classic' ? 'left' : 'center'),
    showGridLines: layout.showGridLines ?? style.id === 'classic',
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
    weekdaySizePt: Math.max(5, Math.min(32, compact)),
    fontFamily: layout.fontFamily ?? STYLE_FONT,
    bold: layout.fontBold,
    italic: layout.fontItalic,
    rowGapMm: (layout.rowGapMm ?? 0) * Math.min(1, layout.scaleX ?? 1, layout.scaleY ?? 1),
    columnGapMm: (layout.columnGapMm ?? 0) * Math.min(1, layout.scaleX ?? 1, layout.scaleY ?? 1),
    highlightDays: layout.outlineEvents ? eventDays : [],
    highlightColor: layout.eventColor ?? palette.accent2,
    ...(eventLabels?.length ? { events: eventLabels } : {}),
    transform: box(frame.x, frame.y, frame.w, frame.h),
  });
}

export function buildStyledMonthPage(
  ctx: StyledContext,
  style: StyleDef,
  month: number,
  photoIndex: number,
): Page {
  const size = ctx.profile.pageTrimMm;
  const pad = ctx.profile.safeMm;
  const result = page('month', 'month', style.palette.bg);
  result.month = month;
  const photo = ctx.slotPhotos ? ctx.slotPhotos.months[month] : photoAt(ctx, photoIndex);
  const name = monthNameCapitalized(month, ctx.locale);
  const layout = effectiveLayout(ctx.calendarLayout);
  const emoji = layout.emoji?.trim() || MONTH_EMOJI[month] || style.emoji;
  const { palette } = style;
  const landscape = size.w > size.h;
  const notes = monthNotes(ctx, month);
  const holidayNotes = monthHolidayNotes(ctx, month);
  const notesH = notesBlockHeight(notes, size);
  const pageBounds = { x: 0, y: 0, w: size.w, h: size.h };

  if (style.month === 'family') {
    const copy = familyCopy(ctx.locale);
    const photoH = size.h * (landscape ? 0.5 : 0.42);
    const photoNode = addPhoto(result.objects, photo, { x: 0, y: 0, w: size.w, h: photoH }, style, {
      placeholderEmoji: emoji,
    });
    const titleTop = photoH + size.h * 0.02;
    const titleH = size.h * (landscape ? 0.085 : 0.06);
    const titleW = size.w * (landscape ? 0.52 : 0.72);
    const badgeFrame = keepInside(
      placeBadge(
        { x: (size.w - titleW) / 2, y: titleTop, w: titleW, h: titleH },
        size,
        ctx.calendarLayout,
      ),
      pageBounds,
      size,
    );
    monthBadge(
      result,
      style,
      `${name.toLocaleUpperCase(ctx.locale === 'en' ? 'en-US' : 'ru-RU')} ${ctx.year}`,
      badgeFrame,
      size.h * (landscape ? 0.095 : 0.065),
      ctx.calendarLayout,
    );
    const subtitleY = titleTop + titleH + size.h * 0.004;
    const subtitleH = Math.max(4, size.h * 0.028);
    const familyBlocks = layout.familyBlocks ?? {};
    const subtitleConfig = familyBlocks['family-subtitle'];
    result.objects.push(
      createTextNode({
        name: 'family-subtitle',
        text: subtitleConfig?.text?.trim() || copy.subtitle,
        fontFamily: subtitleConfig?.fontFamily ?? STYLE_FONT,
        fontSizePt:
          (subtitleConfig?.fontSizePt ?? Math.max(6.5, size.h * (landscape ? 0.036 : 0.027))) *
          (subtitleConfig?.scaleY ?? 1),
        color: subtitleConfig?.color ?? palette.accent,
        bold: subtitleConfig?.bold ?? true,
        italic: subtitleConfig?.italic ?? false,
        align: 'center',
        verticalAlign: 'middle',
        letterSpacing: 1.8,
        transform: box(pad, subtitleY, size.w - pad * 2, subtitleH),
      }),
    );
    familySprig(
      result.objects,
      style,
      {
        x: pad,
        y: titleTop + titleH * 0.1,
        w: size.w * 0.07,
        h: titleH * 0.8,
      },
      'family-sprig-left',
      familyBlocks['family-sprig-left'],
    );
    familySprig(
      result.objects,
      style,
      {
        x: size.w - pad - size.w * 0.07,
        y: titleTop + titleH * 0.1,
        w: size.w * 0.07,
        h: titleH * 0.8,
      },
      'family-sprig-right',
      familyBlocks['family-sprig-right'],
    );
    const headerBottom = subtitleY + subtitleH + size.h * 0.018;

    if (landscape) {
      const cardW = Math.min(size.w * 0.24, 52);
      const gap = size.w * 0.02;
      const cardTop = headerBottom;
      const cardH = Math.max(16, size.h - pad - cardTop);
      const calFrame = {
        x: pad + cardW + gap,
        y: cardTop,
        w: size.w - pad * 2 - cardW * 2 - gap * 2,
        h: cardH,
      };
      const calendar = placeCalendar(calFrame, pageBounds, ctx.calendarLayout, pageBounds);
      result.objects.push(monthCalendar(ctx, style, month, calendar));
      const left = familyNoteCard(
        result.objects,
        style,
        { x: pad, y: cardTop, w: cardW, h: cardH },
        copy.notes,
        4,
        'birthday',
      );
      const right = familyNoteCard(
        result.objects,
        style,
        { x: size.w - pad - cardW, y: cardTop, w: cardW, h: cardH },
        copy.notes,
        5,
        'holiday',
      );
      if (notes.length) {
        const rowUnit = left.h / 4;
        addMonthNotes(
          result.objects,
          style,
          notes,
          { ...left, h: Math.min(left.h, notes.length * rowUnit) },
          layout,
        );
      }
      if (holidayNotes.length) {
        const rowUnit = right.h / 5;
        addMonthNotes(
          result.objects,
          style,
          holidayNotes,
          { ...right, h: Math.min(right.h, holidayNotes.length * rowUnit) },
          layout,
          'month-holiday-note',
        );
      }
    } else {
      const cardH = size.h * (size.w < 150 ? 0.16 : 0.13);
      const cardTop = size.h - pad - cardH;
      const calFrame = {
        x: pad,
        y: headerBottom,
        w: size.w - pad * 2,
        h: Math.max(20, cardTop - headerBottom - size.h * 0.02),
      };
      const calendar = placeCalendar(calFrame, pageBounds, ctx.calendarLayout, pageBounds);
      result.objects.push(monthCalendar(ctx, style, month, calendar));
      const gap = size.w * 0.03;
      const cardW = (size.w - pad * 2 - gap) / 2;
      const left = familyNoteCard(
        result.objects,
        style,
        { x: pad, y: cardTop, w: cardW, h: cardH },
        copy.notes,
        3,
        'birthday',
      );
      const right = familyNoteCard(
        result.objects,
        style,
        { x: pad + cardW + gap, y: cardTop, w: cardW, h: cardH },
        copy.notes,
        3,
        'holiday',
      );
      if (notes.length) {
        const rowUnit = left.h / 3;
        addMonthNotes(
          result.objects,
          style,
          notes,
          { ...left, h: Math.min(left.h, notes.length * rowUnit) },
          layout,
        );
      }
      if (holidayNotes.length) {
        const rowUnit = right.h / 3;
        addMonthNotes(
          result.objects,
          style,
          holidayNotes,
          { ...right, h: Math.min(right.h, holidayNotes.length * rowUnit) },
          layout,
          'month-holiday-note',
        );
      }
    }
    if (photoNode) photoNode.visible = !layout.fullPage;
    if (layout.fullPage) {
      result.objects = result.objects.filter((object) => !isMonthBlock(object));
    }
    return result;
  }

  if (style.month === 'photo-side' && landscape) {
    const basePhoto = { x: 0, y: 0, w: size.w * 0.45, h: size.h };
    const photoNode = addPhoto(result.objects, photo, basePhoto, style, {
      placeholderEmoji: emoji,
    });
    const contentX = basePhoto.w + pad;
    const contentW = size.w - basePhoto.w - pad * 2;
    const notesY = size.h - pad - notesH;
    const calendarBase = {
      x: contentX,
      y: pad + size.h * 0.12,
      w: contentW,
      h: Math.max(20, notesY - (pad + size.h * 0.12) - 2),
    };
    const calendar = placeCalendar(calendarBase, pageBounds, ctx.calendarLayout);
    const baseCalendar = placeCalendar(calendarBase, pageBounds, styleCalendarLayout(style.id));
    placePhoto(photoNode, photoLeft(basePhoto, baseCalendar));
    const contentLeft = baseCalendar.x;
    const contentWidth = Math.max(20, size.w - pad - contentLeft);
    monthBadge(
      result,
      style,
      name,
      keepInside(
        placeBadge(
          { x: contentLeft, y: pad, w: contentWidth * 0.78, h: size.h * 0.09 },
          size,
          ctx.calendarLayout,
        ),
        pageBounds,
        size,
      ),
      size.h * 0.045,
      ctx.calendarLayout,
    );
    const calendarNode = monthCalendar(ctx, style, month, calendar);
    result.objects.push(calendarNode);
    const notesFrame = notes.length
      ? keepInside({ x: contentLeft, y: notesY, w: contentWidth, h: notesH }, pageBounds, size)
      : null;
    if (notesFrame) addMonthNotes(result.objects, style, notes, notesFrame, layout);
    if (!notes.length)
      cornerDecor(result.objects, style, contentLeft, size.h - pad - 10, contentWidth, 10);
    if (photoNode) photoNode.visible = !layout.fullPage;
    if (layout.fullPage) {
      result.objects = result.objects.filter((object) => !isMonthBlock(object));
    }
    return result;
  }

  if (style.month === 'calendar-top') {
    const headerH = size.h * 0.1;
    result.objects.push(
      createDecorNode({
        shape: 'rect',
        fill: palette.accent,
        transform: box(0, 0, size.w, headerH),
      }),
      createTextNode({
        text: `${name} ${emoji}`,
        fontFamily: STYLE_FONT,
        fontSizePt: size.h * 0.05,
        color: palette.onAccent,
        bold: true,
        align: 'center',
        verticalAlign: 'middle',
        transform: box(pad, headerH * 0.1, size.w - pad * 2, headerH * 0.85),
      }),
    );
    const calendarBase = {
      x: pad,
      y: headerH + pad,
      w: size.w - pad * 2,
      h: Math.max(24, size.h * 0.62 - notesH),
    };
    const calendar = placeCalendar(
      calendarBase,
      { x: 0, y: headerH, w: size.w, h: size.h - headerH },
      ctx.calendarLayout,
      pageBounds,
    );
    const calendarNode = monthCalendar(ctx, style, month, calendar);
    result.objects.push(calendarNode);

    let notesFrame: LayoutRect | null = null;
    if (!layout.fullPage) {
      const contentTop = calendar.y + calendar.h + 2;
      if (notes.length) {
        notesFrame = keepInside(
          { x: pad, y: contentTop, w: size.w - pad * 2, h: notesH },
          pageBounds,
          size,
        );
        addMonthNotes(result.objects, style, notes, notesFrame, layout);
      }
      const photoTop = notes.length ? contentTop + notesH + 2 : contentTop;
      const photoBottom = size.h;
      if (photoBottom - photoTop >= 6) {
        addPhoto(
          result.objects,
          photo,
          { x: 0, y: photoTop, w: size.w, h: photoBottom - photoTop },
          style,
          { placeholderEmoji: emoji },
        );
      }
    }
    if (layout.fullPage) {
      result.objects = result.objects.filter((object) => !isMonthBlock(object));
    }
    return result;
  }

  if (style.month === 'framed') {
    const basePhoto = {
      x: pad * 1.4,
      y: pad * 1.4,
      w: size.w - pad * 2.8,
      h: size.h * 0.52,
    };
    const photoNode = addPhoto(result.objects, photo, basePhoto, style, {
      radiusMm: 2.5,
      borderMm: 0.8,
      placeholderEmoji: emoji,
    });
    const notesY = size.h - pad * 1.4 - notesH;
    const calendarBase = {
      x: pad * 1.4,
      y: basePhoto.y + basePhoto.h + size.h * 0.055,
      w: size.w - pad * 2.8,
      h: Math.max(20, notesY - (basePhoto.y + basePhoto.h + size.h * 0.055) - 2),
    };
    const framedBounds = { x: 0, y: 0, w: size.w, h: notesH ? notesY : size.h };
    const calendar = placeCalendar(calendarBase, framedBounds, ctx.calendarLayout, pageBounds);
    const baseCalendar = placeCalendar(
      calendarBase,
      framedBounds,
      styleCalendarLayout(style.id),
      pageBounds,
    );
    const photoFrame = photoAbove(basePhoto, baseCalendar);
    placePhoto(photoNode, photoFrame);
    monthBadge(
      result,
      style,
      name,
      keepInside(
        placeBadge(
          {
            x: pad * 1.4,
            y: Math.max(
              pad,
              (photoFrame ? photoFrame.y + photoFrame.h : basePhoto.y + basePhoto.h) -
                size.h * 0.035,
            ),
            w: size.w * 0.5,
            h: size.h * 0.07,
          },
          size,
          ctx.calendarLayout,
        ),
        pageBounds,
        size,
      ),
      size.h * 0.038,
      ctx.calendarLayout,
    );
    const calendarNode = monthCalendar(ctx, style, month, calendar);
    result.objects.push(calendarNode);
    const notesFrame = notes.length
      ? keepInside({ x: pad * 1.4, y: notesY, w: size.w - pad * 2.8, h: notesH }, pageBounds, size)
      : null;
    if (notesFrame) addMonthNotes(result.objects, style, notes, notesFrame, layout);
    if (photoNode) photoNode.visible = !layout.fullPage;
    if (layout.fullPage) {
      result.objects = result.objects.filter((object) => !isMonthBlock(object));
    }
    return result;
  }

  const basePhoto = { x: 0, y: 0, w: size.w, h: size.h * 0.55 };
  const photoNode = addPhoto(result.objects, photo, basePhoto, style, {
    placeholderEmoji: emoji,
  });
  const notesY = size.h - pad - notesH;
  const calendarBase = {
    x: pad,
    y: basePhoto.h + size.h * 0.052,
    w: size.w - pad * 2,
    h: Math.max(20, notesY - (basePhoto.h + size.h * 0.052) - 2),
  };
  const monthBounds = { x: 0, y: 0, w: size.w, h: notesH ? notesY : size.h };
  const calendar = placeCalendar(calendarBase, monthBounds, ctx.calendarLayout, pageBounds);
  const baseCalendar = placeCalendar(
    calendarBase,
    monthBounds,
    styleCalendarLayout(style.id),
    pageBounds,
  );
  const photoFrame = photoAbove(basePhoto, baseCalendar);
  placePhoto(photoNode, photoFrame);
  const photoBottom = photoFrame ? photoFrame.y + photoFrame.h : basePhoto.y + basePhoto.h;
  monthBadge(
    result,
    style,
    name,
    keepInside(
      placeBadge(
        {
          x: -size.w * 0.02,
          y: Math.max(pad, photoBottom - size.h * 0.11),
          w: size.w * 0.52,
          h: size.h * 0.08,
        },
        size,
        ctx.calendarLayout,
      ),
      pageBounds,
      size,
    ),
    size.h * 0.043,
    ctx.calendarLayout,
  );
  const calendarNode = monthCalendar(ctx, style, month, calendar);
  result.objects.push(calendarNode);
  const notesFrame = notes.length
    ? keepInside({ x: pad, y: notesY, w: size.w - pad * 2, h: notesH }, pageBounds, size)
    : null;
  if (notesFrame) addMonthNotes(result.objects, style, notes, notesFrame, layout);
  if (!notes.length) {
    cornerDecor(
      result.objects,
      style,
      pad,
      photoBottom - size.h * 0.14,
      size.w * 0.3,
      size.h * 0.1,
    );
  }
  if (photoNode) photoNode.visible = !layout.fullPage;
  if (layout.fullPage) {
    result.objects = result.objects.filter((object) => !isMonthBlock(object));
  }
  return result;
}

export function buildStyledFinalPage(ctx: StyledContext, style: StyleDef): Page {
  const size = ctx.profile.pageTrimMm;
  const pad = ctx.profile.safeMm;
  const result = page('final', 'final', style.palette.bg);
  const { palette } = style;
  addEmoji(
    result.objects,
    style.emoji,
    { x: 0, y: size.h * 0.2, w: size.w, h: size.h * 0.14 },
    size.h * 0.14,
  );
  result.objects.push(
    createTextNode({
      text: ctx.locale === 'ru' ? 'Спасибо!' : 'Thank you!',
      fontFamily: STYLE_FONT,
      fontSizePt: size.h * 0.08,
      color: palette.ink,
      bold: true,
      align: 'center',
      verticalAlign: 'middle',
      transform: box(pad, size.h * 0.38, size.w - pad * 2, size.h * 0.1),
    }),
    createTextNode({
      text: String(ctx.year),
      fontFamily: STYLE_FONT,
      fontSizePt: size.h * 0.05,
      color: palette.accent,
      align: 'center',
      verticalAlign: 'middle',
      transform: box(pad, size.h * 0.5, size.w - pad * 2, size.h * 0.07),
    }),
  );
  const footer = ctx.studio ?? ctx.author ?? '';
  if (footer) {
    result.objects.push(
      createTextNode({
        text: footer,
        fontFamily: STYLE_FONT,
        fontSizePt: size.h * 0.028,
        color: palette.muted,
        align: 'center',
        verticalAlign: 'middle',
        transform: box(pad, size.h * 0.62, size.w - pad * 2, size.h * 0.05),
      }),
    );
  }
  cornerDecor(result.objects, style, pad, size.h * 0.86, size.w - pad * 2, size.h * 0.1);
  return result;
}

export function buildStyledPosterPage(ctx: StyledContext, style: StyleDef): Page {
  const size = ctx.profile.pageTrimMm;
  const pad = ctx.profile.safeMm;
  const result = page('poster', 'poster', style.palette.bg);
  const { palette } = style;
  const customTitle = ctx.title?.trim() ?? '';
  const heading = customTitle || String(ctx.year);
  const footerText = ctx.contacts ?? ctx.studio ?? '';

  result.objects.push(
    createTextNode({
      text: heading,
      fontFamily: STYLE_FONT,
      fontSizePt: size.h * 0.05,
      color: palette.accent,
      bold: true,
      align: 'center',
      verticalAlign: 'middle',
      transform: box(pad, size.h * 0.015, size.w - pad * 2, size.h * 0.055),
    }),
    createTextNode({
      text: customTitle ? `${style.emoji} ${ctx.year}` : style.emoji,
      fontFamily: STYLE_FONT,
      fontSizePt: size.h * 0.022,
      color: palette.muted,
      align: 'center',
      verticalAlign: 'middle',
      transform: box(pad, size.h * 0.068, size.w - pad * 2, size.h * 0.03),
    }),
  );

  const headerH = size.h * 0.11;
  const posterNotes = Array.from({ length: 12 }, (_, month) => monthNotes(ctx, month))
    .flat()
    .slice(0, 12);
  const notesBlockH = posterNotes.length
    ? Math.min(size.h * 0.2, 2 + posterNotes.length * Math.max(3.6, size.h * 0.013))
    : 0;
  const footerTextH = footerText ? size.h * 0.035 : 0;
  const footerH = size.h * 0.03 + notesBlockH + footerTextH;
  const grid = {
    x: pad,
    y: headerH,
    w: size.w - pad * 2,
    h: Math.max(80, size.h - headerH - footerH - pad),
  };
  const cols = 4;
  const rows = 3;
  const gapX = grid.w * 0.025;
  const gapY = grid.h * 0.02;
  const cellW = (grid.w - gapX * (cols - 1)) / cols;
  const cellH = (grid.h - gapY * (rows - 1)) / rows;
  const layout = effectiveLayout(ctx.calendarLayout);

  for (let month = 0; month < 12; month += 1) {
    const col = month % cols;
    const row = Math.floor(month / cols);
    const blockX = grid.x + col * (cellW + gapX);
    const blockY = grid.y + row * (cellH + gapY);
    const photoH = cellH * 0.42;
    const emoji = layout.emoji?.trim() || MONTH_EMOJI[month] || style.emoji;
    const cell = { x: blockX, y: blockY, w: cellW, h: cellH };
    const basePhoto = layout.photoUnderCalendar
      ? cell
      : { x: blockX, y: blockY, w: cellW, h: photoH };
    const photoNode = addPhoto(
      result.objects,
      ctx.slotPhotos ? ctx.slotPhotos.months[month] : photoAt(ctx, month),
      basePhoto,
      style,
      { radiusMm: 1.2, placeholderEmoji: emoji },
    );
    const calendarBase = {
      x: blockX,
      y: blockY + photoH + cellH * 0.1,
      w: cellW,
      h: cellH - photoH - cellH * 0.1,
    };
    const calendar = placeCalendar(calendarBase, cell, ctx.calendarLayout, {
      x: 0,
      y: 0,
      w: size.w,
      h: size.h,
    });
    let fittedPhoto: LayoutRect | null = null;
    if (photoNode) {
      if (layout.photoUnderCalendar) {
        photoNode.transform = { ...photoNode.transform, ...cell };
        photoNode.border = undefined;
        photoNode.visible = !layout.fullPage;
      } else {
        fittedPhoto = photoAbove(basePhoto, calendar);
        placePhoto(photoNode, fittedPhoto);
      }
      photoNode.z = layout.layerOrder === 'photo-front' ? 2 : 0;
    }
    const labelY = layout.photoUnderCalendar
      ? blockY + 0.6
      : fittedPhoto
        ? fittedPhoto.y + fittedPhoto.h + 0.6
        : blockY + 0.6;
    const calendarNode = monthCalendar(ctx, style, month, calendar);
    calendarNode.z = layout.layerOrder === 'photo-front' ? 1 : 0;
    result.objects.push(
      createTextNode({
        text: `${emoji} ${monthNameCapitalized(month, ctx.locale)}`,
        fontFamily: STYLE_FONT,
        fontSizePt: Math.max(6, size.h * 0.016),
        color: palette.accent,
        bold: true,
        align: 'left',
        verticalAlign: 'middle',
        transform: box(blockX, labelY, cellW, cellH * 0.08),
      }),
      calendarNode,
    );
  }

  if (posterNotes.length) {
    const fontPt = Math.max(
      5,
      Math.min(20, (notesBlockH / posterNotes.length) * 0.55 * (layout.notesFontScale ?? 1)),
    );
    const lineH = notesBlockH / posterNotes.length;
    const notesTop = size.h - footerH + size.h * 0.03;
    posterNotes.forEach((text, index) => {
      result.objects.push(
        createTextNode({
          text,
          fontFamily: layout.notesFontFamily ?? STYLE_FONT,
          fontSizePt: fontPt,
          color:
            layout.notesColor ?? (text.startsWith('\u{1F382}') ? palette.accent2 : palette.ink),
          bold: layout.notesBold ?? false,
          italic: layout.notesItalic ?? false,
          underline: layout.notesUnderline ?? false,
          align: 'center',
          verticalAlign: 'middle',
          transform: box(pad, notesTop + index * lineH, size.w - pad * 2, lineH),
        }),
      );
    });
  }

  if (footerText) {
    result.objects.push(
      createTextNode({
        text: footerText,
        fontFamily: STYLE_FONT,
        fontSizePt: size.h * 0.018,
        color: palette.muted,
        align: 'center',
        verticalAlign: 'middle',
        transform: box(pad, size.h - footerTextH, size.w - pad * 2, footerTextH),
      }),
    );
  }
  return result;
}

function buildStyledBasePage(ctx: StyledContext, style: StyleDef): Page {
  const component = ctx.profile.components.find((c) => c.kind === 'base');
  const size = component?.trimMm ?? ctx.profile.pageTrimMm;
  const result = page('base', 'base', style.palette.bg);
  addEmoji(
    result.objects,
    style.emoji,
    { x: 0, y: size.h * 0.18, w: size.w, h: size.h * 0.2 },
    size.h * 0.18,
  );
  result.objects.push(
    createTextNode({
      text: ctx.title?.trim() || ctx.studio || String(ctx.year),
      fontFamily: STYLE_FONT,
      fontSizePt: size.h * 0.08,
      color: style.palette.ink,
      bold: true,
      align: 'center',
      verticalAlign: 'middle',
      transform: box(4, size.h * 0.42, size.w - 8, size.h * 0.14),
    }),
  );
  return result;
}

function buildStyledRibbonPage(ctx: StyledContext, style: StyleDef, month: number): Page {
  const component = ctx.profile.components.find((c) => c.kind === 'ribbon');
  const size = component?.trimMm ?? ctx.profile.pageTrimMm;
  const result = page('ribbon', 'ribbon', style.palette.bg);
  result.month = month;
  const emoji =
    effectiveLayout(ctx.calendarLayout).emoji?.trim() || MONTH_EMOJI[month] || style.emoji;
  const photo = ctx.slotPhotos?.months[month];
  const basePhoto = { x: 0, y: 0, w: photo ? size.w * 0.46 : 0, h: size.h };
  const photoNode = photo
    ? addPhoto(result.objects, photo, basePhoto, style, { placeholderEmoji: emoji })
    : undefined;
  const calendarBase = {
    x: basePhoto.w + 4,
    y: size.h * 0.2,
    w: size.w - basePhoto.w - 8,
    h: size.h * 0.75,
  };
  const calendar = placeCalendar(
    calendarBase,
    { x: 0, y: 0, w: size.w, h: size.h },
    ctx.calendarLayout,
  );
  const fittedPhoto = photoLeft(basePhoto, calendar);
  placePhoto(photoNode, fittedPhoto);
  const contentX = fittedPhoto ? fittedPhoto.w + 4 : 4;
  result.objects.push(
    createTextNode({
      text: `${emoji} ${monthNameCapitalized(month, ctx.locale)}`,
      fontFamily: STYLE_FONT,
      fontSizePt: size.h * 0.1,
      color: style.palette.accent,
      bold: true,
      align: 'left',
      transform: box(contentX, 4, size.w - contentX - 4, size.h * 0.12),
    }),
    monthCalendar(ctx, style, month, calendar),
  );
  return result;
}

function withCalendarAppearance(
  page: Page,
  size: { w: number; h: number },
  layout?: CalendarLayout,
): Page {
  const resolved = effectiveLayout(layout);
  if (resolved.badgeHidden) {
    for (const object of page.objects) {
      if (object.name === 'month-badge-fill' || object.name === 'month-badge-text') {
        object.visible = false;
      }
    }
  }
  const photo = page.objects.find((object) => object.kind === 'photo');
  const calendar = page.objects.find((object) => object.kind === 'calendar');
  if (!photo || !calendar) return page;

  if (resolved.fullPage) {
    const objects =
      page.role === 'cover'
        ? page.objects.slice()
        : page.objects.map((object) => {
            if (object === photo) return { ...object, visible: false };
            if (isMonthBlock(object) && object.visible !== false)
              return { ...object, visible: false };
            return object;
          });
    return {
      ...page,
      objects: objects.map((object) =>
        object === calendar
          ? { ...calendar, transform: { ...calendar.transform, x: 0, y: 0, w: size.w, h: size.h } }
          : object,
      ),
    };
  }

  if (resolved.photoUnderCalendar) {
    photo.transform = { ...photo.transform, x: 0, y: 0, w: size.w, h: size.h };
    photo.border = undefined;
    photo.visible = !resolved.fullPage;
    const withoutPhoto = page.objects.filter((object) => object !== photo);
    page.objects = [photo, ...withoutPhoto];
  }

  if (resolved.layerOrder === 'photo-front') {
    photo.z = 2;
    calendar.z = 1;
  } else {
    photo.z = 0;
    calendar.z = 0;
  }

  return page;
}

export function buildStyledPages(ctx: StyledContext): Page[] {
  const style = findStyle(ctx.styleId);
  const kinds = new Set(ctx.profile.components.map((c) => c.kind));
  const layout = ctx.calendarLayout ?? styleCalendarLayout(ctx.styleId);
  const pageCtx: StyledContext = { ...ctx, calendarLayout: layout };

  if (kinds.has('base') && kinds.has('ribbon')) {
    const pages: Page[] = [];
    const ribbonSize =
      ctx.profile.components.find((component) => component.kind === 'ribbon')?.trimMm ??
      ctx.profile.pageTrimMm;
    if (ctx.profile.block.hasCover) pages.push(buildStyledBasePage(pageCtx, style));
    for (let i = 0; i < 12; i += 1) {
      const page = buildStyledRibbonPage(pageCtx, style, (ctx.firstMonth + i) % 12);
      pages.push(withCalendarAppearance(page, ribbonSize, layout));
    }
    return withPageBackground(pages, layout, ctx.profile.pageTrimMm);
  }

  if (kinds.has('poster')) {
    return withPageBackground(
      [buildStyledPosterPage(pageCtx, style)],
      layout,
      ctx.profile.pageTrimMm,
    );
  }

  const pages: Page[] = [];
  if (ctx.profile.block.hasCover) pages.push(buildStyledCoverPage(pageCtx, style));
  for (let i = 0; i < 12; i += 1) {
    const page = buildStyledMonthPage(pageCtx, style, (ctx.firstMonth + i) % 12, i);
    pages.push(withCalendarAppearance(page, ctx.profile.pageTrimMm, layout));
  }
  if (ctx.profile.block.hasFinal) pages.push(buildStyledFinalPage(pageCtx, style));
  return withPageBackground(pages, layout, ctx.profile.pageTrimMm);
}

function withPageBackground(
  pages: Page[],
  layout: CalendarLayout | undefined,
  pageSize: { w: number; h: number },
): Page[] {
  const transformed = pages.map((page) =>
    applyBlockOutlines(applyGroupTransform(page, layout, pageSize), layout),
  );
  if (!layout) return transformed;
  if (layout.backgroundVisible === false) {
    return transformed.map((page) => ({ ...page, background: '#ffffff' }));
  }
  if (layout.backgroundColor) {
    return transformed.map((page) => ({ ...page, background: layout.backgroundColor! }));
  }
  return transformed;
}

function blockBounds(nodes: ObjNode[]): LayoutRect | null {
  if (!nodes.length) return null;
  const minX = Math.min(...nodes.map((node) => node.transform.x));
  const minY = Math.min(...nodes.map((node) => node.transform.y));
  const maxX = Math.max(...nodes.map((node) => node.transform.x + node.transform.w));
  const maxY = Math.max(...nodes.map((node) => node.transform.y + node.transform.h));
  return { x: minX, y: minY, w: maxX - minX, h: maxY - minY };
}

/** Optional border around every visible block on a month page. */
function applyBlockOutlines(page: Page, layout: CalendarLayout | undefined): Page {
  const value = effectiveLayout(layout);
  if (!value.blockOutline || value.fullPage || page.role !== 'month') return page;
  const color = value.blockOutlineColor ?? '#111827';
  const width = clamp(value.blockOutlineWidthMm ?? 0.5, 0.1, 5);
  const objects = [...page.objects];
  const visible = (object: ObjNode) => object.visible !== false;
  const outline = (rect: LayoutRect | null): void => {
    if (!rect) return;
    objects.push(
      createDecorNode({
        name: 'block-outline',
        shape: 'rect',
        fill: 'transparent',
        stroke: color,
        strokeWidthMm: width,
        transform: box(rect.x - 1, rect.y - 1, rect.w + 2, rect.h + 2),
        z: 8,
      }),
    );
  };
  const calendar = objects.find((object) => object.kind === 'calendar' && visible(object));
  if (calendar) outline(calendar.transform);
  const photoIndex = objects.findIndex((object) => object.kind === 'photo' && visible(object));
  if (photoIndex >= 0) {
    const photo = objects[photoIndex] as Extract<ObjNode, { kind: 'photo' }>;
    objects[photoIndex] = {
      ...photo,
      border: {
        widthMm: width,
        color,
        radiusMm: photo.border?.radiusMm ?? 0,
      },
    };
  }
  if (!value.badgeHidden) {
    const badge = objects.filter(
      (object) =>
        visible(object) &&
        (object.name === 'month-badge-fill' || object.name === 'month-badge-text'),
    );
    outline(blockBounds(badge));
  }
  const notes = objects.filter((object) => visible(object) && object.name === 'month-note');
  outline(blockBounds(notes));
  return { ...page, objects };
}

function applyGroupTransform(
  page: Page,
  layout: CalendarLayout | undefined,
  pageSize: { w: number; h: number },
): Page {
  if (!layout) return page;
  let result = transformGroup(
    page,
    'month-note',
    (layout.notesOffsetX ?? 0) * pageSize.w,
    (layout.notesOffsetY ?? 0) * pageSize.h,
    clamp(layout.notesScaleX ?? 1, 0.1, 3),
    clamp(layout.notesScaleY ?? 1, 0.1, 3),
    true,
  );
  result = transformGroup(
    result,
    'month-holiday-note',
    (layout.holidayOffsetX ?? 0) * pageSize.w,
    (layout.holidayOffsetY ?? 0) * pageSize.h,
    clamp(layout.holidayScaleX ?? 1, 0.1, 3),
    clamp(layout.holidayScaleY ?? 1, 0.1, 3),
    true,
  );
  for (const [name, config] of Object.entries(layout.familyBlocks ?? {})) {
    if (!config) continue;
    result = transformGroup(
      result,
      name,
      (config.offsetX ?? 0) * pageSize.w,
      (config.offsetY ?? 0) * pageSize.h,
      clamp(config.scaleX ?? 1, 0.1, 3),
      clamp(config.scaleY ?? 1, 0.1, 3),
      true,
    );
  }
  if (page.role === 'month' || page.role === 'ribbon') {
    result = transformGroup(
      result,
      'month-photo',
      (layout.photoOffsetX ?? 0) * pageSize.w,
      (layout.photoOffsetY ?? 0) * pageSize.h,
      clamp(layout.photoScaleX ?? 1, 0.1, 3),
      clamp(layout.photoScaleY ?? 1, 0.1, 3),
      false,
    );
  }
  return result;
}

function transformGroup(
  page: Page,
  name: string,
  offsetX: number,
  offsetY: number,
  scaleX: number,
  scaleY: number,
  scaleText: boolean,
): Page {
  const nodes = page.objects.filter((object) => object.name === name);
  if (!nodes.length) return page;
  if (offsetX === 0 && offsetY === 0 && scaleX === 1 && scaleY === 1) return page;
  const minX = Math.min(...nodes.map((node) => node.transform.x));
  const minY = Math.min(...nodes.map((node) => node.transform.y));
  const maxX = Math.max(...nodes.map((node) => node.transform.x + node.transform.w));
  const maxY = Math.max(...nodes.map((node) => node.transform.y + node.transform.h));
  const centerX = (minX + maxX) / 2;
  const centerY = (minY + maxY) / 2;
  return {
    ...page,
    objects: page.objects.map((object) => {
      if (object.name !== name) return object;
      const transform = {
        ...object.transform,
        x: centerX + (object.transform.x - centerX) * scaleX + offsetX,
        y: centerY + (object.transform.y - centerY) * scaleY + offsetY,
        w: object.transform.w * scaleX,
        h: object.transform.h * scaleY,
      };
      return scaleText && object.kind === 'text'
        ? { ...object, transform, fontSizePt: object.fontSizePt * scaleY }
        : { ...object, transform };
    }),
  };
}

/** Number of photo placements a style uses for a profile (cover + 12 or poster cells). */
export function photoSlotCount(profile: PrintProfile): number {
  const kinds = new Set(profile.components.map((c) => c.kind));
  if (kinds.has('poster')) return 12;
  if (kinds.has('base') && kinds.has('ribbon')) return 12;
  return (profile.block.hasCover ? 1 : 0) + 12;
}
