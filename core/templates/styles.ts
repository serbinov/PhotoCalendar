import { hexToRgb } from '@/core/photo-analysis/colorAnalyzer';
import type { ObjNode, Page, PhotoRef, TextNode } from '@/types';
import type { CalendarLayout } from '@/types/calendar';
import { DEFAULT_CALENDAR_LAYOUT } from '@/types/calendar';
import type { PrintComponent, PrintProfile } from '@/types/print';
import { componentTrimMm } from '@/core/print/printProfiles';
import type { Locale } from '@/lib/locales';
import { createDecorNode, createTextNode } from '@/core/editor/nodeFactory';
import { monthHolidayTheme, withHolidays } from '@/core/events/holidays';
import { EMOJI_FONT } from '@/core/editor/fonts';
import { monthNameCapitalized } from '@/lib/dateFormat';
import { clamp } from '@/lib/utils';
import {
  addMonthNotes,
  addPhoto,
  addPosterNotes,
  badgePlate,
  badgeStyleOf,
  badgeTextColor,
  box,
  contrast,
  effectiveLayout,
  isMonthBlock,
  keepInside,
  MM_PER_PT,
  monthBadge,
  monthCalendar,
  monthHolidayNotes,
  monthNotes,
  notesBlockHeight,
  page,
  photoAt,
  placeBadge,
  placeCalendar,
  POSTER_NOTE_ROWS,
  singlePosterFrames,
  tagCell,
  topInsetMm,
  WIDE_YEAR_ASPECT,
  type StyledContext,
} from './pageParts';
import {
  CALENDAR_STYLES,
  findStyle,
  type StyleDef,
  type StyleId,
  type StylePalette,
} from './presets';
import { artistPlaceholder, isArtistCaption } from './presets/artwork';
import { FAMILY_HAND, FAMILY_MONO, FAMILY_SERIF, STYLE_FONT, TITLE_SCALE } from './presets/fonts';
import type { PlanInput, Rect as LayoutRect, ShapePlan, TextPlan } from './presets/types';

export {
  artistPlaceholder,
  badgePlate,
  badgeStyleOf,
  badgeTextColor,
  CALENDAR_STYLES,
  EMOJI_FONT,
  FAMILY_HAND,
  FAMILY_MONO,
  FAMILY_SERIF,
  findStyle,
  isArtistCaption,
  monthHolidayNotes,
  monthNotes,
  STYLE_FONT,
};
export type { StyledContext, StyleDef, StyleId, StylePalette };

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

export function styleCalendarLayout(styleId?: string | null): CalendarLayout {
  const style = findStyle(styleId ?? 'warm');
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
    ...style.layout,
  };
}

const PHOTO_GAP_MM = 2.2;

function longestMonth(locale: Locale): number {
  return Math.max(
    ...Array.from({ length: 12 }, (_, month) => monthNameCapitalized(month, locale).length),
  );
}

function photoAbove(base: LayoutRect, calendar: LayoutRect): LayoutRect | null {
  const h = calendar.y - base.y - PHOTO_GAP_MM;
  return h >= 6 ? { ...base, h } : null;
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

/** Cover uses a dedicated 13th photo when provided, otherwise the first month photo. */
function coverPhoto(ctx: StyledContext): PhotoRef | undefined {
  const photos = ctx.photos ?? [];
  return photos[12] ?? photos[photos.length - 1];
}

function planInput(ctx: StyledContext, style: StyleDef, extra: Partial<PlanInput> = {}): PlanInput {
  const { w, h } = ctx.profile.pageTrimMm;
  return {
    w,
    h,
    top: topInsetMm(ctx.profile),
    safe: ctx.profile.safeMm,
    palette: style.palette,
    longestMonth: longestMonth(ctx.locale),
    ...extra,
  };
}

function addShapes(objects: ObjNode[], shapes: ShapePlan[], name: string): void {
  for (const { shape, fill, radiusMm, opacity, rotation, ...rect } of shapes) {
    if (rect.w <= 0 || rect.h <= 0) continue;
    objects.push(
      createDecorNode({
        name,
        shape,
        fill,
        ...(radiusMm !== undefined ? { radiusMm } : {}),
        ...(opacity !== undefined ? { opacity } : {}),
        transform: { ...rect, rotation: rotation ?? 0 },
      }),
    );
  }
}

/** Shrinks a line that is longer than its frame. */
function fittedPt(text: string, sizeMm: number, widthMm: number, weight = 400): number {
  const em = /^\d+$/.test(text) ? 0.5 : weight >= 900 ? 0.76 : 0.62;
  return Math.min(sizeMm, widthMm / Math.max(1, text.length * em)) / MM_PER_PT;
}

function plannedText(style: StyleDef, plan: TextPlan, text: string, name?: string): TextNode {
  const { type } = style;
  const heading = plan.font !== 'text';
  const weight = plan.weight ?? (heading ? type.displayWeight : 400);
  return createTextNode({
    ...(name ? { name } : {}),
    z: 1,
    text,
    fontFamily: heading ? type.display : type.text,
    fontSizePt: fittedPt(text, plan.sizeMm, plan.w, weight),
    color: plan.color,
    ...(plan.colors
      ? {
          runs: plan.colors
            .slice(0, text.length)
            .map((color, index) => ({ start: index, end: index + 1, color })),
        }
      : {}),
    bold: weight >= 600,
    fontWeight: weight,
    align: plan.align,
    verticalAlign: 'middle',
    transform: box(plan.x, plan.y, plan.w, plan.h),
  });
}

function familySubtitle(ctx: StyledContext): string {
  const own = ctx.title?.trim();
  if (own) return own;
  return ctx.locale === 'ru' ? 'Семейный календарь' : 'Family calendar';
}

/** Tinted card with a heading and ruled lines to write on; returns the writing area. */
function noteCard(
  objects: ObjNode[],
  style: StyleDef,
  frame: LayoutRect,
  label: string,
  fill: string,
  name: 'month-note' | 'month-holiday-note',
): LayoutRect {
  const { palette, type } = style;
  const inset = Math.min(frame.w * 0.06, frame.h * 0.14);
  const labelMm = Math.min(frame.h * 0.15, (frame.w - inset * 2) / (label.length * 0.6));
  const area = {
    x: frame.x + inset,
    y: frame.y + inset + labelMm * 1.5,
    w: frame.w - inset * 2,
    h: frame.h - inset * 1.4 - labelMm * 1.5,
  };
  objects.push(
    createDecorNode({
      name,
      shape: 'rect',
      fill,
      radiusMm: Math.min(3, frame.h * 0.08),
      transform: box(frame.x, frame.y, frame.w, frame.h),
    }),
    createTextNode({
      name,
      text: label,
      fontFamily: type.text,
      fontSizePt: labelMm / MM_PER_PT,
      color: palette.ink,
      bold: true,
      align: 'left',
      verticalAlign: 'middle',
      transform: box(area.x, frame.y + inset * 0.8, area.w, labelMm * 1.4),
    }),
  );
  for (let row = 1; row <= NOTE_CARD_ROWS; row += 1) {
    objects.push(
      createDecorNode({
        name,
        shape: 'rect',
        fill: palette.line,
        transform: box(area.x, area.y + (area.h * row) / NOTE_CARD_ROWS, area.w, 0.2),
      }),
    );
  }
  return area;
}

const NOTE_CARD_ROWS = 3;

export function buildStyledCoverPage(ctx: StyledContext, style: StyleDef): Page {
  const result = page('cover', 'cover', style.palette.bg);
  const photo = ctx.slotPhotos ? ctx.slotPhotos.cover : coverPhoto(ctx);
  const title = ctx.title?.trim() || ctx.author?.trim() || '';
  if ('drawCover' in style.pages) {
    style.pages.drawCover(result, ctx, style, photo, title);
    return result;
  }
  const plan = style.pages.cover(planInput(ctx, style, { caption: title }));
  addShapes(result.objects, plan.under, 'cover-decor');
  addPhoto(result.objects, photo, plan.photo, style, plan.photo);
  addShapes(result.objects, plan.over, 'cover-decor');
  result.objects.push(plannedText(style, plan.year, String(ctx.year), 'cover-year'));
  if (title) result.objects.push(plannedText(style, plan.caption, title, 'cover-caption'));
  return result;
}

/** Room for a plate around a title that is printed without one. */
function platedFrame({ x, y, w, h, sizeMm, align }: TextPlan): LayoutRect {
  const extra = sizeMm * 1.5;
  return { x: align === 'center' ? x - extra / 2 : x, y, w: w + extra, h };
}

/** One size of the notes for the whole year, set by the month with most of them. */
function sharedNotesPt(ctx: StyledContext, size: { w: number; h: number }): number {
  const sizes = Array.from({ length: 12 }, (_, month) => {
    const listed = [...monthNotes(ctx, month), ...monthHolidayNotes(ctx, month)];
    return listed.length ? notesBlockHeight(listed, size) / listed.length : Infinity;
  });
  return (Math.min(...sizes) * 0.5) / MM_PER_PT;
}

export function buildStyledMonthPage(
  ctx: StyledContext,
  style: StyleDef,
  month: number,
  photoIndex: number,
): Page {
  const size = ctx.profile.pageTrimMm;
  const result = page('month', 'month', style.palette.bg);
  result.month = month;
  const photo = ctx.slotPhotos ? ctx.slotPhotos.months[month] : photoAt(ctx, photoIndex);
  if ('drawMonth' in style.pages) {
    style.pages.drawMonth(result, ctx, style, month, photo);
    return result;
  }
  const { objects } = result;
  const { palette } = style;
  const layout = effectiveLayout(ctx.calendarLayout);
  const plan = style.pages.month(
    planInput(ctx, style, {
      month,
      ...(style.holidays
        ? { holiday: monthHolidayTheme(ctx.year, month, ctx.locale, ctx.hiddenHolidays) }
        : {}),
    }),
  );
  if (plan.background) result.background = plan.background;
  const pageBounds = { x: 0, y: 0, w: size.w, h: size.h };
  const notes = monthNotes(ctx, month);
  const holidays = monthHolidayNotes(ctx, month);
  const listed = plan.cards ? [] : [...notes, ...holidays];
  const notesH = notesBlockHeight(listed, size);

  addShapes(objects, plan.shapes, 'month-layout');
  const photoNode = addPhoto(objects, photo, plan.photo, style, plan.photo);
  addShapes(objects, plan.over ?? [], 'month-layout');

  const variant = badgeStyleOf(style, layout);
  const designed = variant === style.layout.badgeStyle;
  const plate = plan.plate ?? (designed ? plan.title : platedFrame(plan.title));
  monthBadge(
    result,
    style,
    monthNameCapitalized(month, ctx.locale),
    keepInside(placeBadge(plate, size, ctx.calendarLayout), pageBounds, size),
    plan.title.sizeMm / MM_PER_PT / TITLE_SCALE,
    ctx.calendarLayout,
    {
      align: plan.title.align,
      insetMm: plan.plate ? plan.title.x - plan.plate.x : 0,
    },
  );
  if (plan.year && (designed || !plan.plate))
    objects.push(plannedText(style, plan.year, String(ctx.year), 'month-year'));
  if (plan.subtitle) {
    const own = layout.familyBlocks?.['family-subtitle'];
    const node = plannedText(
      style,
      plan.subtitle,
      own?.text?.trim() || familySubtitle(ctx),
      'family-subtitle',
    );
    objects.push({
      ...node,
      ...(own?.fontFamily ? { fontFamily: own.fontFamily } : {}),
      ...(own?.color ? { color: own.color } : {}),
      ...(own?.bold !== undefined ? { bold: own.bold } : {}),
      ...(own?.italic !== undefined ? { italic: own.italic } : {}),
      ...(own?.fontSizePt ? { fontSizePt: own.fontSizePt } : {}),
    });
  }

  const notesY = plan.calendar.y + plan.calendar.h - notesH;
  const calendar = placeCalendar(
    { ...plan.calendar, h: plan.calendar.h - (notesH ? notesH + 2 : 0) },
    { ...pageBounds, h: notesH ? notesY : size.h },
    ctx.calendarLayout,
    pageBounds,
  );
  objects.push(monthCalendar(ctx, style, month, calendar));

  if (listed.length) {
    addMonthNotes(
      objects,
      style,
      notes,
      { x: plan.calendar.x, y: notesY, w: plan.calendar.w, h: notesH },
      layout,
      'month-note',
      {
        holidays,
        maxFontPt: Math.min(size.h * 0.05, style.holidays ? sharedNotesPt(ctx, size) : Infinity),
      },
    );
  }
  if (plan.cards) {
    const labels = ctx.locale === 'ru' ? ['Дни рождения', 'Праздники'] : ['Birthdays', 'Holidays'];
    const cards = [
      { name: 'month-note', fill: palette.highlight ?? palette.accentSoft, texts: notes },
      { name: 'month-holiday-note', fill: palette.accentSoft, texts: holidays },
    ] as const;
    cards.forEach(({ name, fill, texts }, index) => {
      const area = noteCard(objects, style, plan.cards![index]!, labels[index]!, fill, name);
      if (!texts.length) return;
      const rowH = area.h / Math.max(NOTE_CARD_ROWS, texts.length);
      addMonthNotes(objects, style, texts, { ...area, h: rowH * texts.length }, layout, name, {
        maxFontPt: (rowH * 0.62) / MM_PER_PT,
        bare: true,
      });
    });
  }
  if (photoNode) photoNode.visible = !layout.fullPage;
  if (layout.fullPage) result.objects = objects.filter((object) => !isMonthBlock(object));
  return result;
}

export function buildStyledFinalPage(ctx: StyledContext, style: StyleDef): Page {
  const size = ctx.profile.pageTrimMm;
  const result = page('final', 'final', style.palette.bg);
  if ('drawYear' in style.pages) {
    style.pages.drawYear(result, ctx, style, size, topInsetMm(ctx.profile));
    return result;
  }
  buildYearOverview(result, ctx, style, size, { photos: false });
  return result;
}

export function buildStyledPosterPage(ctx: StyledContext, style: StyleDef): Page {
  const size = ctx.profile.pageTrimMm;
  const layout = effectiveLayout(ctx.calendarLayout);
  const result = page('poster', 'poster', style.palette.bg);
  if ('drawYear' in style.pages) {
    style.pages.drawYear(result, ctx, style, size, ctx.profile.safeMm, true);
    return result;
  }
  const { palette, type } = style;
  const heading = headingColor(style, ctx.calendarLayout);
  const footerText = ctx.contacts ?? ctx.studio ?? '';
  const footerTextH = footerText ? size.h * 0.035 : 0;
  const single =
    layout.posterLayout === 'single'
      ? singlePosterFrames(size, ctx.profile.safeMm, footerTextH)
      : null;
  const pad = single ? single.photo.x : ctx.profile.safeMm;
  if (single) {
    const photo = addPhoto(
      result.objects,
      ctx.slotPhotos ? ctx.slotPhotos.months[0] : photoAt(ctx, 0),
      single.photo,
      style,
      smallPhotoShape(style, single.photo),
    );
    if (photo) photo.visible = !layout.fullPage;
  }
  addYearHeading(
    result.objects,
    ctx,
    style,
    single?.heading ?? { x: pad, y: size.h * 0.018, w: size.w - pad * 2, h: size.h * 0.066 },
  );

  const headerH = size.h * 0.1;
  const posterNotes = Array.from({ length: 12 }, (_, month) => ({
    own: monthNotes(ctx, month),
    holidays: monthHolidayNotes(ctx, month),
  }));
  const footerH = size.h * 0.03 + footerTextH;
  const grid = single?.grid ?? {
    x: pad,
    y: headerH,
    w: size.w - pad * 2,
    h: Math.max(80, size.h - headerH - footerH - pad),
  };
  const cols = single?.cols ?? 4;
  const rows = 12 / cols;
  const gapX = grid.w * (single ? 0.045 : 0.025);
  const gapY = grid.h * (single ? 0.035 : 0.02);
  const cellW = (grid.w - gapX * (cols - 1)) / cols;
  const cellH = (grid.h - gapY * (rows - 1)) / rows;
  const mostNotes = Math.max(...posterNotes.map((item) => item.own.length + item.holidays.length));
  const noteCols = mostNotes > POSTER_NOTE_ROWS ? 2 : 1;
  const noteRows = Math.ceil(mostNotes / noteCols);
  const photoShare = single ? 0 : 0.42;
  const labelShare = single ? 0.13 : 0.08;
  const calendarTop = photoShare + (single ? 0.15 : 0.1);
  const notesH = Math.min(cellH * 0.2, noteRows * size.h * 0.0115);

  for (let month = 0; month < 12; month += 1) {
    const col = month % cols;
    const row = Math.floor(month / cols);
    const blockX = grid.x + col * (cellW + gapX);
    const blockY = grid.y + row * (cellH + gapY);
    const photoH = cellH * photoShare;
    const ownEmoji = layout.emoji?.trim();
    const emoji = ownEmoji || MONTH_EMOJI[month] || style.emoji;
    const cell = { x: blockX, y: blockY, w: cellW, h: cellH };
    const firstObject = result.objects.length;
    const basePhoto = layout.photoUnderCalendar
      ? cell
      : { x: blockX, y: blockY, w: cellW, h: photoH };
    const photoNode = single
      ? undefined
      : addPhoto(
          result.objects,
          ctx.slotPhotos ? ctx.slotPhotos.months[month] : photoAt(ctx, month),
          basePhoto,
          style,
          smallPhotoShape(style, basePhoto),
        );
    const calendarBase = {
      x: blockX,
      y: blockY + cellH * calendarTop,
      w: cellW,
      h: cellH * (1 - calendarTop) - notesH,
    };
    const calendarCell = { ...cell, h: cellH - notesH };
    const calendar = placeCalendar(calendarBase, calendarCell, ctx.calendarLayout, {
      x: 0,
      y: 0,
      w: size.w,
      h: size.h,
    });
    const labelH = cellH * labelShare;
    let fittedPhoto: LayoutRect | null = null;
    if (photoNode) {
      if (layout.photoUnderCalendar) {
        photoNode.transform = { ...photoNode.transform, ...cell };
        photoNode.border = undefined;
        photoNode.visible = !layout.fullPage;
      } else {
        fittedPhoto = photoAbove(basePhoto, { ...calendar, y: calendar.y - labelH });
        placePhoto(photoNode, fittedPhoto);
      }
      photoNode.z = layout.layerOrder === 'photo-front' ? 2 : 0;
    }
    const labelY =
      layout.photoUnderCalendar && !single ? blockY + 0.6 : Math.max(blockY, calendar.y - labelH);
    const calendarNode = monthCalendar(ctx, style, month, calendar, true);
    calendarNode.z = layout.layerOrder === 'photo-front' ? 1 : 0;
    const name = monthNameCapitalized(month, ctx.locale);
    const longest = longestMonth(ctx.locale);
    const em = type.displayWeight >= 900 ? 0.76 : 0.66;
    const labelPt = Math.min(labelH * 0.86, (calendar.w * 0.9) / (longest * em)) / MM_PER_PT;
    const labelW = Math.min(calendar.w, longest * em * labelPt * MM_PER_PT);
    const labelX = type.align === 'left' ? calendar.x : calendar.x + (calendar.w - labelW) / 2;
    const emojiW = Math.min(labelH, labelPt * MM_PER_PT * 1.5);
    const emojiNode = createTextNode({
      text: emoji,
      fontFamily: EMOJI_FONT,
      fontSizePt: labelPt,
      color: heading,
      visible: Boolean(ownEmoji),
      align: 'center',
      verticalAlign: 'middle',
      transform: box(
        type.align === 'left' ? calendar.x + calendar.w - emojiW : Math.max(0, labelX - emojiW),
        labelY,
        emojiW,
        labelH,
      ),
    });
    const labelNode = createTextNode({
      text: name,
      fontFamily: type.display,
      fontSizePt: labelPt,
      color: heading,
      bold: type.displayWeight >= 600,
      fontWeight: type.displayWeight,
      align: type.align,
      verticalAlign: 'middle',
      transform: box(labelX, labelY, labelW, labelH),
    });
    result.objects.push(emojiNode, labelNode, calendarNode);
    if (notesH > 0) {
      addPosterNotes(
        result.objects,
        style,
        posterNotes[month]!,
        { x: blockX, y: blockY + cellH - notesH, w: cellW, h: notesH },
        { cols: noteCols, rows: noteRows },
        layout,
      );
    }
    tagCell(result.objects.slice(firstObject), month, cell, {
      label: labelNode,
      emoji: emojiNode,
    });
  }

  if (footerText) {
    result.objects.push(
      createTextNode({
        text: footerText,
        fontFamily: type.text,
        fontSizePt: size.h * 0.018,
        color: palette.muted,
        align: type.align,
        verticalAlign: 'middle',
        transform: single
          ? box(grid.x, grid.y + grid.h, grid.w, footerTextH)
          : box(pad, size.h - footerTextH, size.w - pad * 2, footerTextH),
      }),
    );
  }
  return result;
}

/** Heading colour that stays visible on the page the user picked. */
function headingColor(style: StyleDef, layout?: CalendarLayout): string {
  const { palette } = style;
  const behind = pageBackground(style, layout);
  const wanted = palette[style.yearHeading ?? 'accent'] ?? palette.accent;
  return contrast(wanted, behind) >= 3 ? wanted : (layout?.textColor ?? palette.ink);
}

/** Small photos of the year pages keep the outline of the large ones. */
function smallPhotoShape(
  style: StyleDef,
  frame: LayoutRect,
): { radiusMm?: number; arch?: boolean } {
  const { arch, radius } = style.smallPhoto ?? {};
  return {
    ...(arch ? { arch } : {}),
    ...(radius ? { radiusMm: Math.min(frame.w, frame.h) * radius } : {}),
  };
}

/** The year with the calendar name on the other side, or both on one axis. */
function addYearHeading(
  objects: ObjNode[],
  ctx: StyledContext,
  style: StyleDef,
  frame: LayoutRect,
): void {
  const { type } = style;
  const color = headingColor(style, ctx.calendarLayout);
  const title = ctx.title?.trim() || ctx.author?.trim() || '';
  const year = String(ctx.year);
  const heading = (text: string, rect: LayoutRect, align: TextPlan['align'], sizeMm: number) =>
    createTextNode({
      name: 'year-heading',
      text,
      fontFamily: type.display,
      fontSizePt: fittedPt(text, sizeMm, rect.w, type.displayWeight),
      color,
      bold: type.displayWeight >= 600,
      fontWeight: type.displayWeight,
      align,
      verticalAlign: 'middle',
      transform: box(rect.x, rect.y, rect.w, rect.h),
    });
  const sizeMm = frame.h * 0.8;
  if (!title) {
    objects.push(heading(year, frame, type.align, sizeMm));
    return;
  }
  if (type.align === 'center') {
    objects.push(heading(`${title}, ${year}`, frame, 'center', sizeMm * 0.8));
    return;
  }
  const yearW = frame.h * 2.6;
  objects.push(
    heading(title, { ...frame, w: frame.w - yearW }, 'left', sizeMm),
    heading(year, { ...frame, x: frame.x + frame.w - yearW, w: yearW }, 'right', sizeMm),
  );
}

/** All twelve months on one page, with or without their photos. */
function buildYearOverview(
  result: Page,
  ctx: StyledContext,
  style: StyleDef,
  size: { w: number; h: number },
  { photos }: { photos: boolean },
): void {
  const { type } = style;
  const layout = effectiveLayout(ctx.calendarLayout);
  const color = headingColor(style, ctx.calendarLayout);
  const top = topInsetMm(ctx.profile);
  const wide = size.w / size.h >= WIDE_YEAR_ASPECT;
  const pad = photos
    ? ctx.profile.safeMm
    : Math.max(ctx.profile.safeMm + 1, Math.min(size.w, size.h) * 0.058);
  const headingH = size.h * (photos ? 0.055 : wide ? 0.12 : 0.075);
  const headingY = Math.max(top, photos ? 0 : pad);
  const width = size.w - pad * 2;
  if (photos) {
    const caption = ctx.title?.trim() || ctx.author?.trim() || String(ctx.year);
    result.objects.push(
      createTextNode({
        name: 'stand-title',
        text: caption,
        fontFamily: type.display,
        fontSizePt: fittedPt(caption, headingH * 0.78, width, type.displayWeight),
        color,
        bold: type.displayWeight >= 600,
        fontWeight: type.displayWeight,
        align: type.align,
        verticalAlign: 'middle',
        transform: box(pad, headingY, width, headingH),
      }),
    );
  } else {
    addYearHeading(result.objects, ctx, style, { x: pad, y: headingY, w: width, h: headingH });
  }
  const footer = photos ? '' : (ctx.contacts ?? ctx.studio ?? '');
  const footerH = footer ? size.h * 0.035 : 0;
  const cols = photos ? (wide ? 6 : 4) : wide ? 4 : 3;
  const rows = 12 / cols;
  const gridY = headingY + headingH + size.h * 0.025;
  const gridH = size.h - pad - footerH - gridY;
  const gapX = width * (photos ? 0.025 : 0.055);
  const gapY = gridH * (photos ? 0.05 : 0.045);
  const cellW = (width - gapX * (cols - 1)) / cols;
  const cellH = (gridH - gapY * (rows - 1)) / rows;
  const photoH = photos ? cellH * 0.5 : 0;
  const disc = photos && layout.badgeStyle !== 'plain' && layout.badgeStyle !== 'bar';
  const discSize = Math.min(cellW * 0.4, photoH * 0.52);
  const longest = longestMonth(ctx.locale);
  const em = type.displayWeight >= 900 ? 0.76 : 0.66;
  const labelMm = disc
    ? (discSize * 0.92) / (longest * em)
    : Math.min(cellH * (photos ? 0.085 : 0.12), (cellW * 0.94) / (longest * em));

  for (let month = 0; month < 12; month += 1) {
    const x = pad + (month % cols) * (cellW + gapX);
    const y = gridY + Math.floor(month / cols) * (cellH + gapY);
    const first = result.objects.length;
    const named: Record<string, ObjNode> = {};
    if (photos) {
      const frame = { x, y, w: cellW, h: photoH };
      addPhoto(
        result.objects,
        ctx.slotPhotos ? ctx.slotPhotos.months[month] : photoAt(ctx, month),
        frame,
        style,
        smallPhotoShape(style, frame),
      );
    }
    const labelFrame = disc
      ? box(x, y + photoH - discSize * 0.82, discSize, discSize)
      : box(x, y + photoH + (photos ? cellH * 0.025 : 0), cellW, labelMm * 1.25);
    if (disc) {
      named.badge = createDecorNode({
        shape: 'ellipse',
        fill: layout.badgeColor ?? style.palette.accent,
        transform: labelFrame,
      });
      result.objects.push(named.badge);
    }
    named.label = createTextNode({
      text: monthNameCapitalized(month, ctx.locale),
      fontFamily: type.display,
      fontSizePt: labelMm / MM_PER_PT,
      color: disc ? badgeTextColor(style, layout) : color,
      bold: type.displayWeight >= 600,
      fontWeight: type.displayWeight,
      align: disc ? 'center' : type.align,
      verticalAlign: 'middle',
      transform: { ...labelFrame },
    });
    const calendarY = labelFrame.y + labelFrame.h + cellH * (photos ? 0.012 : 0.03);
    const calendar = {
      ...monthCalendar(
        { ...ctx, events: undefined },
        style,
        month,
        { x, y: calendarY, w: cellW, h: y + cellH - calendarY },
        true,
      ),
      showGridLines: false,
      rowGapMm: 0,
      columnGapMm: 0,
    } as ObjNode;
    result.objects.push(named.label, calendar);
    tagCell(result.objects.slice(first), month, { x, y, w: cellW, h: cellH }, named);
  }

  if (footer) {
    result.objects.push(
      createTextNode({
        text: footer,
        fontFamily: type.text,
        fontSizePt: fittedPt(footer, footerH * 0.6, width),
        color: layout.textColor ?? style.palette.ink,
        align: type.align,
        verticalAlign: 'middle',
        transform: box(pad, size.h - pad - footerH, width, footerH),
      }),
    );
  }
}

/** One face of the desk stand: the whole year at a glance, a photo above every month. */
export function buildStyledStandPage(ctx: StyledContext, style: StyleDef): Page {
  const size = componentTrimMm(ctx.profile, 'backing');
  const result = page('backing', 'backing', style.palette.bg);
  if ('drawYear' in style.pages) {
    style.pages.drawYear(result, ctx, style, size, topInsetMm(ctx.profile));
    return result;
  }
  buildYearOverview(result, ctx, style, size, { photos: true });
  return result;
}

function buildStyledBasePage(ctx: StyledContext, style: StyleDef): Page {
  const component = ctx.profile.components.find((c) => c.kind === 'base');
  const size = component?.trimMm ?? ctx.profile.pageTrimMm;
  const result = page('base', 'base', style.palette.bg);
  const { type } = style;
  const text = ctx.title?.trim() || ctx.studio || String(ctx.year);
  result.objects.push(
    createTextNode({
      text,
      fontFamily: type.display,
      fontSizePt: fittedPt(text, size.h * 0.16, size.w - 8, style.type.displayWeight),
      color: headingColor(style, ctx.calendarLayout),
      bold: type.displayWeight >= 600,
      fontWeight: type.displayWeight,
      align: 'center',
      verticalAlign: 'middle',
      transform: box(4, size.h * 0.38, size.w - 8, size.h * 0.22),
    }),
  );
  return result;
}

function buildStyledRibbonPage(ctx: StyledContext, style: StyleDef, month: number): Page {
  const component = ctx.profile.components.find((c) => c.kind === 'ribbon');
  const size = component?.trimMm ?? ctx.profile.pageTrimMm;
  const result = page('ribbon', 'ribbon', style.palette.bg);
  result.month = month;
  const handwritten = style.dates === 'handwritten';
  const { type } = style;
  const ownEmoji = effectiveLayout(ctx.calendarLayout).emoji?.trim();
  const emoji = ownEmoji || (handwritten ? MONTH_EMOJI[month] || style.emoji : '');
  const photo = ctx.slotPhotos?.months[month];
  const basePhoto = { x: 0, y: 0, w: photo ? size.w * 0.46 : 0, h: size.h };
  const photoNode = photo
    ? addPhoto(result.objects, photo, basePhoto, style, { placeholderEmoji: emoji })
    : undefined;
  const pad = ctx.profile.safeMm;
  const top = topInsetMm(ctx.profile);
  const titleH = size.h * 0.12;
  const calendarTop = top + titleH + size.h * 0.01;
  const calendarBase = {
    x: basePhoto.w + pad,
    y: calendarTop,
    w: size.w - basePhoto.w - pad * 2,
    h: Math.max(20, size.h - pad - calendarTop),
  };
  const calendar = placeCalendar(
    calendarBase,
    { x: 0, y: 0, w: size.w, h: size.h },
    ctx.calendarLayout,
  );
  const fittedPhoto = photoLeft(basePhoto, calendar);
  placePhoto(photoNode, fittedPhoto);
  result.objects.push(
    createTextNode({
      text: `${emoji} ${monthNameCapitalized(month, ctx.locale)}`.trim(),
      fontFamily: handwritten ? STYLE_FONT : type.display,
      fontSizePt: handwritten
        ? size.h * 0.1
        : Math.min(titleH * 0.82, calendar.w / (longestMonth(ctx.locale) * 0.76)) / MM_PER_PT,
      color: handwritten ? style.palette.accent : headingColor(style, ctx.calendarLayout),
      bold: handwritten || type.displayWeight >= 600,
      ...(handwritten ? {} : { fontWeight: type.displayWeight }),
      align: handwritten ? 'center' : type.align,
      transform: box(calendar.x, top, calendar.w, titleH),
    }),
    monthCalendar(ctx, style, month, calendar, true),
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
  const pageCtx: StyledContext = {
    ...ctx,
    calendarLayout: layout,
    ...(style.holidays
      ? { events: withHolidays(ctx.events ?? [], ctx.year, ctx.locale, ctx.hiddenHolidays) }
      : {}),
  };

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
    return withPageBackground(pages, layout, ctx.profile.pageTrimMm, style);
  }

  if (kinds.has('poster')) {
    return withPageBackground(
      [buildStyledPosterPage(pageCtx, style)],
      layout,
      ctx.profile.pageTrimMm,
      style,
    );
  }

  const sized = (kind: PrintComponent['kind']): StyledContext => ({
    ...pageCtx,
    profile: { ...ctx.profile, pageTrimMm: componentTrimMm(ctx.profile, kind) },
  });
  const monthCtx = sized('month');
  const pages: Page[] = [];
  if (ctx.profile.block.hasCover) pages.push(buildStyledCoverPage(sized('cover'), style));
  for (let i = 0; i < 12; i += 1) {
    const page = buildStyledMonthPage(monthCtx, style, (ctx.firstMonth + i) % 12, i);
    pages.push(withCalendarAppearance(page, monthCtx.profile.pageTrimMm, layout));
  }
  if (ctx.profile.block.hasFinal) pages.push(buildStyledFinalPage(sized('final'), style));
  if (ctx.profile.components.some((component) => component.foldBottomMm)) {
    pages.push(buildStyledStandPage(pageCtx, style));
  }
  return withPageBackground(
    pages,
    layout,
    (page) => componentTrimMm(ctx.profile, page.components.kind),
    style,
  );
}

/** Light ink would vanish on a white sheet, so such a style keeps its own dark page. */
function isLightColor(color?: string): boolean {
  if (!color) return false;
  const { r, g, b } = hexToRgb(color);
  return 0.299 * r + 0.587 * g + 0.114 * b > 170;
}

/** Colour of the sheet after the background switch and the picked colour. */
function pageBackground(style: StyleDef, layout?: CalendarLayout): string {
  if (!layout) return style.palette.bg;
  if (layout.backgroundVisible === false && !isLightColor(layout.textColor)) return '#ffffff';
  return layout.backgroundColor ?? style.palette.bg;
}

function withPageBackground(
  pages: Page[],
  layout: CalendarLayout | undefined,
  pageSize: { w: number; h: number } | ((page: Page) => { w: number; h: number }),
  style: StyleDef,
): Page[] {
  const sizeOf = typeof pageSize === 'function' ? pageSize : () => pageSize;
  const transformed = pages.map((page) =>
    withPhotoTone(
      applyBlockOutlines(applyGroupTransform(page, layout, sizeOf(page)), layout),
      layout,
    ),
  );
  if (!layout) return transformed;
  if (layout.backgroundVisible === false) {
    const background = isLightColor(layout.textColor)
      ? (layout.backgroundColor ?? '#ffffff')
      : '#ffffff';
    return transformed.map((page) => ({ ...page, background }));
  }
  if (layout.backgroundColor && layout.backgroundColor !== style.palette.bg) {
    return transformed.map((page) => ({ ...page, background: layout.backgroundColor! }));
  }
  return transformed;
}

function withPhotoTone(page: Page, layout: CalendarLayout | undefined): Page {
  if (!layout?.photoGrayscale) return page;
  return {
    ...page,
    objects: page.objects.map((object) =>
      object.kind === 'photo' ? { ...object, tone: 'mono' as const } : object,
    ),
  };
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
