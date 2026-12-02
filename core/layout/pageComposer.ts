import type { EventItem, ObjNode, Page, PageRole, PhotoRef } from '@/types';
import type { PrintProfile } from '@/types/print';
import type { Locale } from '@/lib/locales';
import type { LayoutCandidate, LayoutPagePlan } from './templateTypes';
import { findTemplate } from './templateLibrary';
import { findStyle, monthNotes, STYLE_FONT, type StyleDef } from '@/core/templates/styles';
import {
  createCalendarNode,
  createDecorNode,
  createPhotoNode,
  createTextNode,
} from '@/core/editor/nodeFactory';
import { boxToMm, componentSize } from '@/core/print/printGeometry';
import { monthNameCapitalized } from '@/lib/dateFormat';
import { uid } from '@/lib/utils';

export interface ComposeInput {
  candidate: LayoutCandidate;
  profile: PrintProfile;
  styleId: string;
  year: number;
  firstMonth: number;
  weekStartsOn: 0 | 1;
  locale: Locale;
  photos: PhotoRef[];
  title?: string;
  events?: EventItem[];
  captions?: Array<{ text: string; month: number }>;
}

function pageFor(
  role: PageRole,
  kind: 'cover' | 'month' | 'final' | 'ribbon' | 'base' | 'poster',
  bg: string,
): Page {
  return { id: uid('page'), role, components: { kind }, objects: [], background: bg };
}

function text(
  objects: ObjNode[],
  value: string,
  box: { x: number; y: number; w: number; h: number },
  options: {
    sizePt: number;
    color: string;
    align?: 'left' | 'center' | 'right';
    bold?: boolean;
    letterSpacing?: number;
  },
): void {
  objects.push(
    createTextNode({
      text: value,
      fontFamily: STYLE_FONT,
      fontSizePt: options.sizePt,
      color: options.color,
      align: options.align ?? 'left',
      bold: options.bold ?? false,
      letterSpacing: options.letterSpacing ?? 0,
      verticalAlign: 'middle',
      transform: { ...box, rotation: 0 },
    }),
  );
}

function badge(
  objects: ObjNode[],
  style: StyleDef,
  value: string,
  box: { x: number; y: number; w: number; h: number },
  sizePt: number,
): void {
  objects.push(
    createDecorNode({
      shape: 'rect',
      fill: style.palette.accent,
      radiusMm: box.h / 2,
      transform: { ...box, rotation: 0 },
    }),
    createTextNode({
      text: value,
      fontFamily: STYLE_FONT,
      fontSizePt: sizePt,
      color: style.palette.onAccent,
      bold: true,
      align: 'center',
      verticalAlign: 'middle',
      transform: { x: box.x + 1, y: box.y, w: box.w - 2, h: box.h, rotation: 0 },
    }),
  );
}

function styleDecor(objects: ObjNode[], style: StyleDef, x: number, y: number, w: number): void {
  const { palette } = style;
  if (style.decor === 'confetti') {
    for (let index = 0; index < 3; index += 1) {
      objects.push(
        createDecorNode({
          shape: 'ellipse',
          fill: index === 1 ? palette.accent2 : palette.accent,
          transform: { x: x + index * 5, y: y + (index % 2) * 2, w: 3, h: 3, rotation: 0 },
        }),
      );
    }
    return;
  }
  if (style.decor === 'leaves') {
    objects.push(
      createDecorNode({
        shape: 'ellipse',
        fill: palette.accentSoft,
        transform: { x, y, w: w * 0.14, h: 4, rotation: 0 },
      }),
    );
    return;
  }
  objects.push(
    createDecorNode({
      shape: 'line',
      fill: palette.line,
      stroke: palette.line,
      strokeWidthMm: 0.4,
      transform: { x, y, w: w * 0.3, h: 0.4, rotation: 0 },
    }),
  );
}

function addNotes(
  objects: ObjNode[],
  style: StyleDef,
  notes: string[],
  box: { x: number; y: number; w: number; h: number },
): void {
  if (!notes.length || box.h <= 0) return;
  const lineH = box.h / notes.length;
  const sizePt = Math.max(6, Math.min(10, lineH * 0.5));
  objects.push(
    createDecorNode({
      shape: 'line',
      fill: style.palette.line,
      stroke: style.palette.line,
      strokeWidthMm: 0.3,
      transform: { x: box.x, y: box.y, w: box.w, h: 0.3, rotation: 0 },
    }),
  );
  notes.forEach((note, index) => {
    text(
      objects,
      note,
      { x: box.x, y: box.y + index * lineH, w: box.w, h: lineH },
      {
        sizePt,
        color: note.startsWith('\u{1F382}') ? style.palette.accent2 : style.palette.ink,
      },
    );
  });
}

function calendarNode(
  ctx: ComposeInput,
  style: StyleDef,
  month: number,
  frame: { x: number; y: number; w: number; h: number },
): ObjNode {
  const daySizePt = Math.max(5, Math.min(18, Math.min(frame.h * 0.16, (frame.w / 7) * 0.9)));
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
    color: style.palette.ink,
    mutedColor: style.palette.muted,
    weekendColor: style.palette.accent2,
    headerColor: style.palette.accent,
    todayColor: style.palette.accent,
    gridLineColor: style.palette.line,
    daySizePt,
    headerSizePt: 8,
    fontFamily: STYLE_FONT,
    transform: { ...frame, rotation: 0 },
  });
}

function composeCover(ctx: ComposeInput, plan: LayoutPagePlan, style: StyleDef): Page {
  const kind = 'cover';
  const size = componentSize(ctx.profile, kind);
  const result = pageFor('cover', kind, style.palette.bg);
  const template = findTemplate('cover', size.w / size.h, plan.templateId);
  const isFull = plan.templateId === 'cover-full';
  const title = ctx.title?.trim() || '';

  for (const slot of plan.slots) {
    const mm = boxToMm(ctx.profile, slot.slot, kind, isFull);
    result.objects.push(
      createPhotoNode({
        photoId: slot.photoId,
        crop: 'cover',
        panX: slot.crop.panX,
        panY: slot.crop.panY,
        zoom: slot.crop.zoom,
        transform: { ...mm, rotation: 0 },
        border: isFull ? undefined : { widthMm: 1.2, color: style.palette.accent, radiusMm: 2.5 },
      }),
    );
  }

  if (isFull) {
    const band = { x: 0, y: size.h * 0.74, w: size.w, h: size.h * 0.26 };
    result.objects.push(
      createDecorNode({
        shape: 'rect',
        fill: style.palette.accent,
        transform: { ...band, rotation: 0 },
      }),
    );
    text(
      result.objects,
      String(ctx.year),
      { x: size.w * 0.08, y: band.y + band.h * 0.1, w: size.w * 0.84, h: band.h * 0.5 },
      { sizePt: size.h * 0.13, color: style.palette.onAccent, align: 'center', bold: true },
    );
    if (title) {
      text(
        result.objects,
        title,
        { x: size.w * 0.08, y: band.y + band.h * 0.62, w: size.w * 0.84, h: band.h * 0.28 },
        { sizePt: Math.max(9, size.h * 0.032), color: style.palette.onAccent, align: 'center' },
      );
    }
  } else {
    const titleBox = boxToMm(
      ctx.profile,
      template.titleBox ?? { x: 0.1, y: 0.75, w: 0.8, h: 0.12 },
      kind,
    );
    text(
      result.objects,
      String(ctx.year),
      { x: titleBox.x, y: titleBox.y, w: titleBox.w, h: titleBox.h * (title ? 0.62 : 1) },
      {
        sizePt: size.h * (template.id === 'cover-side' ? 0.14 : 0.1),
        color: style.palette.accent,
        align: 'center',
        bold: true,
      },
    );
    if (title) {
      text(
        result.objects,
        title,
        { x: titleBox.x, y: titleBox.y + titleBox.h * 0.6, w: titleBox.w, h: titleBox.h * 0.4 },
        { sizePt: Math.max(9, size.h * 0.03), color: style.palette.ink, align: 'center' },
      );
    }
    const emojiBox = boxToMm(
      ctx.profile,
      template.emojiBox ?? { x: 0.8, y: 0.06, w: 0.12, h: 0.06 },
      kind,
    );
    text(result.objects, style.emoji, emojiBox, {
      sizePt: emojiBox.h * 1.1,
      color: style.palette.accent,
      align: 'center',
    });
  }

  styleDecor(result.objects, style, size.w * 0.08, size.h * 0.9, size.w);
  return result;
}

function composeMonthLike(
  ctx: ComposeInput,
  plan: LayoutPagePlan,
  style: StyleDef,
  role: 'month' | 'ribbon',
): Page {
  const kind = role;
  const size = componentSize(ctx.profile, kind);
  const result = pageFor(role, kind, style.palette.bg);
  result.month = plan.month;
  const template = findTemplate(role, kind === 'ribbon' ? 2 : size.w / size.h, plan.templateId);
  const notes = monthNotes({ events: ctx.events, captions: ctx.captions }, plan.month ?? 0);
  const ribbon = role === 'ribbon';

  for (const slot of plan.slots) {
    const mm = boxToMm(ctx.profile, slot.slot, kind);
    result.objects.push(
      createPhotoNode({
        photoId: slot.photoId,
        crop: 'cover',
        panX: slot.crop.panX,
        panY: slot.crop.panY,
        zoom: slot.crop.zoom,
        transform: { ...mm, rotation: 0 },
      }),
    );
  }

  const calendarMm = boxToMm(
    ctx.profile,
    template.calendarBox ?? { x: 0.05, y: 0.6, w: 0.9, h: 0.35 },
    kind,
  );
  const notesH = notes.length
    ? Math.min(calendarMm.h * 0.24, 3 + notes.length * Math.max(3.6, size.h * 0.014))
    : 0;
  result.objects.push(
    calendarNode(ctx, style, plan.month ?? 0, { ...calendarMm, h: calendarMm.h - notesH }),
  );
  addNotes(result.objects, style, notes, {
    x: calendarMm.x,
    y: calendarMm.y + calendarMm.h - notesH,
    w: calendarMm.w,
    h: notesH,
  });

  const hero = plan.slots[0];
  const heroMm = hero
    ? boxToMm(ctx.profile, hero.slot, kind)
    : { x: calendarMm.x, y: calendarMm.y, w: calendarMm.w, h: 0 };
  const badgeH = ribbon ? 6 : 7;
  const badgeW = Math.min(
    (hero ? heroMm.w : calendarMm.w) * (ribbon ? 0.5 : 0.52),
    ribbon ? 55 : 78,
  );
  const badgeY = hero ? Math.max(heroMm.y + 1, heroMm.y + heroMm.h - badgeH - 1) : calendarMm.y;
  badge(
    result.objects,
    style,
    `${style.emoji} ${monthNameCapitalized(plan.month ?? 0, ctx.locale)}`,
    { x: (hero ? heroMm.x : calendarMm.x) + (ribbon ? 1 : 0), y: badgeY, w: badgeW, h: badgeH },
    Math.max(7, size.h * (ribbon ? 0.05 : 0.04)),
  );

  return result;
}

function composeFinal(ctx: ComposeInput, plan: LayoutPagePlan, style: StyleDef): Page {
  const kind = 'final';
  const size = componentSize(ctx.profile, kind);
  const result = pageFor('final', kind, style.palette.bg);
  const template = findTemplate('final', size.w / size.h, plan.templateId);
  for (const slot of plan.slots) {
    const mm = boxToMm(ctx.profile, slot.slot, kind);
    result.objects.push(
      createPhotoNode({
        photoId: slot.photoId,
        crop: 'cover',
        panX: slot.crop.panX,
        panY: slot.crop.panY,
        zoom: slot.crop.zoom,
        transform: { ...mm, rotation: 0 },
        border: { widthMm: 1, color: style.palette.accent, radiusMm: 2 },
      }),
    );
  }
  const titleBox = boxToMm(
    ctx.profile,
    template.titleBox ?? { x: 0.1, y: 0.74, w: 0.8, h: 0.1 },
    kind,
  );
  text(result.objects, ctx.locale === 'ru' ? 'Спасибо!' : 'Thank you!', titleBox, {
    sizePt: size.h * 0.07,
    color: style.palette.ink,
    align: 'center',
    bold: true,
  });
  text(
    result.objects,
    String(ctx.year),
    { x: titleBox.x, y: titleBox.y + titleBox.h + 2, w: titleBox.w, h: size.h * 0.05 },
    { sizePt: size.h * 0.04, color: style.palette.accent, align: 'center' },
  );
  const emojiBox = boxToMm(
    ctx.profile,
    template.emojiBox ?? { x: 0.36, y: 0.12, w: 0.28, h: 0.14 },
    kind,
  );
  text(result.objects, style.emoji, emojiBox, {
    sizePt: emojiBox.h * 1.05,
    color: style.palette.accent,
    align: 'center',
  });
  return result;
}

function composeBase(ctx: ComposeInput, style: StyleDef): Page {
  const kind = 'base';
  const size = componentSize(ctx.profile, kind);
  const result = pageFor('base', kind, style.palette.bg);
  text(
    result.objects,
    style.emoji,
    { x: size.w * 0.3, y: size.h * 0.2, w: size.w * 0.4, h: size.h * 0.2 },
    { sizePt: size.h * 0.18, color: style.palette.accent, align: 'center' },
  );
  text(
    result.objects,
    ctx.title?.trim() || String(ctx.year),
    { x: size.w * 0.1, y: size.h * 0.44, w: size.w * 0.8, h: size.h * 0.14 },
    { sizePt: size.h * 0.08, color: style.palette.ink, align: 'center', bold: true },
  );
  return result;
}

/** Turns a layout candidate into print-ready pages honouring the chosen style. */
export function composeVariantPages(ctx: ComposeInput): Page[] {
  const style = findStyle(ctx.styleId);
  return ctx.candidate.pages.map((plan) => {
    if (plan.role === 'cover') return composeCover(ctx, plan, style);
    if (plan.role === 'final') return composeFinal(ctx, plan, style);
    if (plan.role === 'base') return composeBase(ctx, style);
    if (plan.role === 'ribbon' || plan.role === 'month') {
      return composeMonthLike(ctx, plan, style, plan.role);
    }
    return pageFor('poster', 'poster', style.palette.bg);
  });
}
