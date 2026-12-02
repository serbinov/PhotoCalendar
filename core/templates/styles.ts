import type { EventItem, ObjNode, Page, PageRole, PhotoRef, PrintComponentRef } from '@/types';
import type { PrintProfile } from '@/types/print';
import type { Locale } from '@/lib/locales';
import {
  createCalendarNode,
  createDecorNode,
  createPhotoNode,
  createTextNode,
} from '@/core/editor/nodeFactory';
import { monthNameCapitalized } from '@/lib/dateFormat';
import { uid } from '@/lib/utils';

export const STYLE_FONT = 'Nunito, Segoe UI, Arial, sans-serif';

export type StyleId = 'classic' | 'warm' | 'botanical' | 'bold' | 'mono' | 'pastel';

export type CoverVariant = 'full' | 'split' | 'framed';
export type MonthVariant = 'photo-top' | 'photo-side' | 'framed' | 'calendar-top';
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
    emoji: '✦',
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
    emoji: '★',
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
}

function page(role: PageRole, kind: PrintComponentRef['kind'], background: string): Page {
  return { id: uid('page'), role, components: { kind }, objects: [], background };
}

function box(x: number, y: number, w: number, h: number) {
  return { x, y, w, h, rotation: 0 };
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

function addMonthNotes(
  objects: ObjNode[],
  style: StyleDef,
  notes: string[],
  frame: { x: number; y: number; w: number; h: number },
): void {
  if (!notes.length || frame.h <= 0) return;
  const fontPt = Math.max(9, Math.min(12, (frame.h / notes.length) * 0.6));
  const lineH = frame.h / notes.length;
  objects.push(
    createDecorNode({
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
        text,
        fontFamily: STYLE_FONT,
        fontSizePt: fontPt,
        color: text.startsWith('\u{1F382}') ? style.palette.accent2 : style.palette.ink,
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

function addPhoto(
  objects: ObjNode[],
  photo: PhotoRef | undefined,
  frame: { x: number; y: number; w: number; h: number },
  style: StyleDef,
  options: { radiusMm?: number; borderMm?: number; placeholderEmoji?: string } = {},
): void {
  if (photo) {
    objects.push(
      createPhotoNode({
        photoId: photo.id,
        crop: 'cover',
        transform: box(frame.x, frame.y, frame.w, frame.h),
        border: {
          widthMm: options.borderMm ?? 0,
          color: style.palette.accent,
          radiusMm: options.radiusMm ?? 0,
        },
      }),
    );
    return;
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
      fontFamily: STYLE_FONT,
      fontSizePt: Math.min(48, frame.h * 0.2),
      color: style.palette.muted,
      align: 'center',
      verticalAlign: 'middle',
      transform: box(frame.x, frame.y, frame.w, frame.h),
    }),
  );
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
      fontFamily: STYLE_FONT,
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
  if (style.decor === 'sun') {
    objects.push(
      createDecorNode({
        shape: 'ellipse',
        fill: accentSoft,
        transform: box(x + w * 0.8, y + h * 0.03, w * 0.13, w * 0.13),
      }),
    );
    return;
  }
  if (style.decor === 'line') {
    decorLine(objects, x, y + h * 0.06, w * 0.22, accent);
  }
}

export function buildStyledCoverPage(ctx: StyledContext, style: StyleDef): Page {
  const size = ctx.profile.pageTrimMm;
  const pad = ctx.profile.safeMm;
  const result = page('cover', 'cover', style.palette.bg);
  const photo = ctx.slotPhotos ? ctx.slotPhotos.cover : coverPhoto(ctx);
  const title = ctx.title?.trim() || ctx.author?.trim() || '';
  const { palette } = style;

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
    result.objects.push(
      createDecorNode({
        shape: 'ellipse',
        fill: palette.accent2,
        transform: box(size.w * 0.08, photoH + size.h * 0.21, 5, 5),
        opacity: 0.85,
      }),
    );
    addEmoji(
      result.objects,
      style.emoji,
      { x: size.w * 0.84, y: photoH + size.h * 0.2, w: 14, h: 14 },
      size.h * 0.07,
    );
    return result;
  }

  const inset = pad * 1.6;
  const photoH = size.h * (title ? 0.6 : 0.7);
  result.objects.push(
    createTextNode({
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

function monthBadge(
  result: Page,
  style: StyleDef,
  text: string,
  emoji: string,
  frame: { x: number; y: number; w: number; h: number },
  sizePt: number,
): void {
  const { palette } = style;
  if (style.decor === 'brush') {
    result.objects.push(
      createDecorNode({
        shape: 'brush',
        fill: palette.accent,
        transform: box(frame.x - frame.w * 0.02, frame.y, frame.w * 1.06, frame.h),
      }),
    );
  } else if (style.decor === 'bar') {
    result.objects.push(
      createDecorNode({
        shape: 'rect',
        fill: palette.accent,
        transform: box(frame.x, frame.y, frame.w, frame.h),
      }),
    );
  } else {
    result.objects.push(
      createDecorNode({
        shape: 'rect',
        fill: palette.accent,
        radiusMm: frame.h / 2,
        transform: box(frame.x, frame.y, frame.w, frame.h),
      }),
    );
  }
  result.objects.push(
    createTextNode({
      text: `${emoji} ${text}`,
      fontFamily: STYLE_FONT,
      fontSizePt: sizePt,
      color: palette.onAccent,
      bold: true,
      align: 'center',
      verticalAlign: 'middle',
      transform: box(frame.x + 1, frame.y + frame.h * 0.08, frame.w - 2, frame.h * 0.9),
    }),
  );
}

function monthCalendar(
  ctx: StyledContext,
  style: StyleDef,
  month: number,
  frame: { x: number; y: number; w: number; h: number },
): ObjNode {
  const { palette } = style;
  const compact = Math.max(5, Math.min(18, Math.min(frame.h * 0.16, (frame.w / 7) * 0.9)));
  return createCalendarNode({
    layout: 'month',
    month,
    weekStartsOn: ctx.weekStartsOn,
    style: 'minimal',
    hideHeader: true,
    headerRule: style.id === 'classic' || style.id === 'mono',
    numberAlign: style.id === 'classic' ? 'left' : 'center',
    showGridLines: style.id === 'classic',
    showAdjacentDays: false,
    highlightToday: false,
    color: palette.ink,
    mutedColor: palette.muted,
    weekendColor: palette.accent2,
    headerColor: palette.accent,
    todayColor: palette.accent,
    gridLineColor: palette.line,
    daySizePt: compact,
    headerSizePt: 8,
    fontFamily: STYLE_FONT,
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
  const emoji = MONTH_EMOJI[month] ?? style.emoji;
  const { palette } = style;
  const landscape = size.w > size.h;
  const notes = monthNotes(ctx, month);
  const notesH = notesHeight(notes, size);

  if (style.month === 'photo-side' && landscape) {
    const photoW = size.w * 0.45;
    addPhoto(result.objects, photo, { x: 0, y: 0, w: photoW, h: size.h }, style, {
      placeholderEmoji: emoji,
    });
    const contentX = photoW + pad;
    const contentW = size.w - photoW - pad * 2;
    monthBadge(
      result,
      style,
      name,
      emoji,
      { x: contentX, y: pad, w: contentW * 0.78, h: size.h * 0.09 },
      size.h * 0.045,
    );
    const calendarY = pad + size.h * 0.12;
    const notesY = size.h - pad - notesH;
    result.objects.push(
      monthCalendar(ctx, style, month, {
        x: contentX,
        y: calendarY,
        w: contentW,
        h: Math.max(20, notesY - calendarY - 2),
      }),
    );
    addMonthNotes(result.objects, style, notes, {
      x: contentX,
      y: notesY,
      w: contentW,
      h: notesH,
    });
    if (!notes.length)
      cornerDecor(result.objects, style, contentX, size.h - pad - 10, contentW, 10);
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
    const calendarY = headerH + pad;
    const calendarH = Math.max(24, size.h * 0.62 - notesH);
    result.objects.push(
      monthCalendar(ctx, style, month, {
        x: pad,
        y: calendarY,
        w: size.w - pad * 2,
        h: calendarH,
      }),
    );
    addMonthNotes(result.objects, style, notes, {
      x: pad,
      y: calendarY + calendarH + 2,
      w: size.w - pad * 2,
      h: notesH,
    });
    addPhoto(result.objects, photo, { x: 0, y: size.h * 0.8, w: size.w, h: size.h * 0.2 }, style, {
      placeholderEmoji: emoji,
    });
    return result;
  }

  if (style.month === 'framed') {
    const photoH = size.h * 0.52;
    const photoTop = pad * 1.4;
    addPhoto(
      result.objects,
      photo,
      { x: pad * 1.4, y: photoTop, w: size.w - pad * 2.8, h: photoH },
      style,
      { radiusMm: 2.5, borderMm: 0.8, placeholderEmoji: emoji },
    );
    monthBadge(
      result,
      style,
      name,
      emoji,
      { x: pad * 1.4, y: photoTop + photoH - size.h * 0.035, w: size.w * 0.5, h: size.h * 0.07 },
      size.h * 0.038,
    );
    const calendarY = photoTop + photoH + size.h * 0.055;
    const notesY = size.h - pad * 1.4 - notesH;
    result.objects.push(
      monthCalendar(ctx, style, month, {
        x: pad * 1.4,
        y: calendarY,
        w: size.w - pad * 2.8,
        h: Math.max(20, notesY - calendarY - 2),
      }),
    );
    addMonthNotes(result.objects, style, notes, {
      x: pad * 1.4,
      y: notesY,
      w: size.w - pad * 2.8,
      h: notesH,
    });
    return result;
  }

  const photoH = size.h * 0.55;
  addPhoto(result.objects, photo, { x: 0, y: 0, w: size.w, h: photoH }, style, {
    placeholderEmoji: emoji,
  });
  monthBadge(
    result,
    style,
    name,
    emoji,
    { x: -size.w * 0.02, y: photoH - size.h * 0.052, w: size.w * 0.52, h: size.h * 0.08 },
    size.h * 0.043,
  );
  const calendarY = photoH + size.h * 0.052;
  const notesY = size.h - pad - notesH;
  result.objects.push(
    monthCalendar(ctx, style, month, {
      x: pad,
      y: calendarY,
      w: size.w - pad * 2,
      h: Math.max(20, notesY - calendarY - 2),
    }),
  );
  addMonthNotes(result.objects, style, notes, {
    x: pad,
    y: notesY,
    w: size.w - pad * 2,
    h: notesH,
  });
  if (!notes.length) {
    cornerDecor(result.objects, style, pad, photoH - size.h * 0.14, size.w * 0.3, size.h * 0.1);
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

  for (let month = 0; month < 12; month += 1) {
    const col = month % cols;
    const row = Math.floor(month / cols);
    const blockX = grid.x + col * (cellW + gapX);
    const blockY = grid.y + row * (cellH + gapY);
    const photoH = cellH * 0.42;
    const emoji = MONTH_EMOJI[month] ?? style.emoji;
    addPhoto(
      result.objects,
      ctx.slotPhotos ? ctx.slotPhotos.months[month] : photoAt(ctx, month),
      { x: blockX, y: blockY, w: cellW, h: photoH },
      style,
      { radiusMm: 1.2, placeholderEmoji: emoji },
    );
    result.objects.push(
      createTextNode({
        text: `${emoji} ${monthNameCapitalized(month, ctx.locale)}`,
        fontFamily: STYLE_FONT,
        fontSizePt: Math.max(6, size.h * 0.016),
        color: palette.accent,
        bold: true,
        align: 'left',
        verticalAlign: 'middle',
        transform: box(blockX, blockY + photoH + 0.6, cellW, cellH * 0.08),
      }),
    );
    result.objects.push(
      monthCalendar(ctx, style, month, {
        x: blockX,
        y: blockY + photoH + cellH * 0.1,
        w: cellW,
        h: cellH - photoH - cellH * 0.1,
      }),
    );
  }

  if (posterNotes.length) {
    const fontPt = Math.max(5.5, Math.min(9, (notesBlockH / posterNotes.length) * 0.55));
    const lineH = notesBlockH / posterNotes.length;
    const notesTop = size.h - footerH + size.h * 0.03;
    posterNotes.forEach((text, index) => {
      result.objects.push(
        createTextNode({
          text,
          fontFamily: STYLE_FONT,
          fontSizePt: fontPt,
          color: text.startsWith('\u{1F382}') ? palette.accent2 : palette.ink,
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
  const emoji = MONTH_EMOJI[month] ?? style.emoji;
  const photo = ctx.slotPhotos?.months[month];
  const photoW = photo ? size.w * 0.46 : 0;
  if (photo) {
    addPhoto(result.objects, photo, { x: 0, y: 0, w: photoW, h: size.h }, style, {
      placeholderEmoji: emoji,
    });
  }
  result.objects.push(
    createTextNode({
      text: `${emoji} ${monthNameCapitalized(month, ctx.locale)}`,
      fontFamily: STYLE_FONT,
      fontSizePt: size.h * 0.1,
      color: style.palette.accent,
      bold: true,
      align: 'left',
      transform: box(photoW + 4, 4, size.w - photoW - 8, size.h * 0.12),
    }),
  );
  result.objects.push(
    monthCalendar(ctx, style, month, {
      x: photoW + 4,
      y: size.h * 0.2,
      w: size.w - photoW - 8,
      h: size.h * 0.75,
    }),
  );
  return result;
}

export function buildStyledPages(ctx: StyledContext): Page[] {
  const style = findStyle(ctx.styleId);
  const kinds = new Set(ctx.profile.components.map((c) => c.kind));

  if (kinds.has('base') && kinds.has('ribbon')) {
    const pages: Page[] = [];
    if (ctx.profile.block.hasCover) pages.push(buildStyledBasePage(ctx, style));
    for (let i = 0; i < 12; i += 1)
      pages.push(buildStyledRibbonPage(ctx, style, (ctx.firstMonth + i) % 12));
    return pages;
  }

  if (kinds.has('poster')) return [buildStyledPosterPage(ctx, style)];

  const pages: Page[] = [];
  if (ctx.profile.block.hasCover) pages.push(buildStyledCoverPage(ctx, style));
  for (let i = 0; i < 12; i += 1) {
    pages.push(buildStyledMonthPage(ctx, style, (ctx.firstMonth + i) % 12, i));
  }
  if (ctx.profile.block.hasFinal) pages.push(buildStyledFinalPage(ctx, style));
  return pages;
}

/** Number of photo placements a style uses for a profile (cover + 12 or poster cells). */
export function photoSlotCount(profile: PrintProfile): number {
  const kinds = new Set(profile.components.map((c) => c.kind));
  if (kinds.has('poster')) return 12;
  if (kinds.has('base') && kinds.has('ribbon')) return 12;
  return (profile.block.hasCover ? 1 : 0) + 12;
}
