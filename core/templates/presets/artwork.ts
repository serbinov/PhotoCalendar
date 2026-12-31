import type { ObjNode, Page, PhotoRef, TextNode } from '@/types';
import { createDecorNode, createTextNode } from '@/core/editor/nodeFactory';
import { monthNameCapitalized } from '@/lib/dateFormat';
import type { Locale } from '@/lib/locales';
import {
  addMonthNotes,
  addPhoto,
  addPosterNotes,
  box,
  effectiveLayout,
  isMonthBlock,
  keepInside,
  MM_PER_PT,
  monthBadge,
  monthCalendar,
  monthHolidayNotes,
  monthNotes,
  notesBlockHeight,
  photoAt,
  placeBadge,
  placeCalendar,
  POSTER_NOTE_ROWS,
  singlePosterFrames,
  tagCell,
  topInsetMm,
  WIDE_YEAR_ASPECT,
  type StyledContext,
} from '../pageParts';
import { defineStyle } from './defineStyle';
import { FAMILY_HAND } from './fonts';
import type { Rect as LayoutRect, StyleDef } from './types';

/** Width of a bold line: the handwritten font is much narrower than the rest. */
function handWidthMm(text: string, fontSizePt: number, fontFamily = FAMILY_HAND): number {
  const ems = fontFamily.includes('PCS Caveat') ? text.length * 0.4 + 0.55 : text.length * 0.64;
  return ems * fontSizePt * MM_PER_PT;
}

function fitHandPt(text: string, wantedPt: number, widthMm: number): number {
  return Math.min(wantedPt, (wantedPt * widthMm) / handWidthMm(text, wantedPt));
}

/** Upright drawings keep their proportions between white margins, wide ones fill the frame. */
function artworkFrame(photo: PhotoRef | undefined, frame: LayoutRect): LayoutRect {
  const aspect = photo?.width && photo.height ? photo.width / photo.height : 0;
  if (!aspect || aspect >= 1) return { ...frame };
  const w = Math.min(frame.w, frame.h * Math.max(0.6, aspect));
  return { ...frame, x: frame.x + (frame.w - w) / 2, w };
}

/** Stands in for the artist until a month gets its own caption. */
export function artistPlaceholder(locale: Locale): { prefix: string; name: string } {
  return locale === 'ru'
    ? { prefix: 'Художник: ', name: 'Имя Фамилия' }
    : { prefix: 'Artist: ', name: 'Name Surname' };
}

/** The text object that signs a drawing, on a month page or in the year grid. */
export function isArtistCaption(node: ObjNode): node is TextNode {
  return node.kind === 'text' && (node.name === 'month-caption' || node.cell?.slot === 'caption');
}

/** The first caption of a month signs its drawing, even when emptied; the rest stay in the notes. */
function artworkCaptions(
  ctx: StyledContext,
  month: number,
): { caption: string | undefined; own: string[] } {
  const first = ctx.captions?.find((item) => item.month === month);
  return {
    caption: first?.text,
    own: monthNotes(
      { events: ctx.events, captions: ctx.captions?.filter((item) => item !== first) },
      month,
    ),
  };
}

function buildArtworkCover(
  result: Page,
  ctx: StyledContext,
  style: StyleDef,
  photo: PhotoRef | undefined,
  title: string,
): void {
  const size = ctx.profile.pageTrimMm;
  const { palette } = style;
  // Base for the sizes below, so the strokes look alike on any sheet.
  const unit = Math.min(size.w * 1.414, size.h * 1.2);
  // Left edge of the year and the caption.
  const x = Math.max(ctx.profile.safeMm, size.w * 0.034);
  // Height of the orange stroke with the year.
  const yearH = unit * 0.082;
  // Height of the white stroke with the caption.
  const captionH = title ? unit * 0.066 : 0;
  // Lower edge of the strokes.
  const bottom = size.h - Math.max(ctx.profile.safeMm, unit * 0.02);
  const yearPt = (yearH * 0.92) / MM_PER_PT;
  const year = String(ctx.year);
  const yearW = handWidthMm(year, yearPt);
  addPhoto(result.objects, photo, { x: 0, y: 0, w: size.w, h: size.h }, style, {
    placeholderEmoji: style.emoji,
  });
  if (title) {
    const wantedPt = (captionH * 0.62) / MM_PER_PT;
    const captionPt = fitHandPt(title, wantedPt, size.w - x * 2 - captionH);
    const captionW = handWidthMm(title, captionPt);
    const y = bottom - captionH;
    result.objects.push(
      createDecorNode({
        name: 'cover-caption-stroke',
        shape: 'brushEdge',
        fill: palette.bg,
        opacity: 0.95,
        transform: box(0, y, Math.min(size.w, x + captionW + captionH * 0.6), captionH),
      }),
      createTextNode({
        name: 'cover-caption',
        z: 1,
        text: title,
        fontFamily: FAMILY_HAND,
        fontSizePt: captionPt,
        color: palette.ink,
        bold: true,
        align: 'left',
        verticalAlign: 'middle',
        transform: box(x, y + captionH * 0.04, size.w - x * 2, captionH),
      }),
    );
  }
  const yearY = bottom - captionH - yearH * (title ? 0.94 : 1);
  result.objects.push(
    createDecorNode({
      name: 'cover-year-stroke',
      shape: 'brushEdge',
      fill: palette.highlight ?? palette.accent,
      transform: box(0, yearY, x + yearW + yearH * 0.6, yearH),
    }),
    createTextNode({
      name: 'cover-year',
      z: 1,
      text: year,
      fontFamily: FAMILY_HAND,
      fontSizePt: yearPt,
      color: palette.onAccent,
      bold: true,
      align: 'left',
      verticalAlign: 'middle',
      transform: box(x, yearY + yearH * 0.05, yearW * 1.1, yearH),
    }),
  );
}

function buildArtworkMonth(
  result: Page,
  ctx: StyledContext,
  style: StyleDef,
  month: number,
  photo: PhotoRef | undefined,
): void {
  const size = ctx.profile.pageTrimMm;
  const pad = ctx.profile.safeMm;
  const layout = effectiveLayout(ctx.calendarLayout);
  const pageBounds = { x: 0, y: 0, w: size.w, h: size.h };
  const emoji = layout.emoji?.trim() || style.emoji;
  const name = monthNameCapitalized(month, ctx.locale);
  const { caption: signed, own } = artworkCaptions(ctx, month);
  const placeholder = artistPlaceholder(ctx.locale);
  const caption = signed ?? placeholder.prefix + placeholder.name;
  const holidays = monthHolidayNotes(ctx, month);
  const listed = [...own, ...holidays];
  const notesH = notesBlockHeight(listed, size);
  // Landscape sheet: drawing on the left, dates on the right.
  const side = size.w > size.h * 1.05;
  // Upper edge of the drawing.
  const top = Math.max(topInsetMm(ctx.profile), size.h * 0.041);

  // Place for the drawing: half of a landscape sheet or the upper 55% of an upright one.
  const photoArea = side
    ? { x: 0, y: top, w: size.w * 0.5, h: size.h - top }
    : { x: 0, y: top, w: size.w, h: size.h * 0.554 - top };
  // Left edge of the month name.
  const left = side ? photoArea.w + Math.max(pad, size.w * 0.025) : Math.max(pad, size.w * 0.0286);
  // Right edge of the artist line.
  const right = size.w - Math.max(pad, size.w * (side ? 0.025 : 0.0572));
  // Height of the month name.
  const titleH = side ? Math.min(size.h * 0.13, size.w * 0.075) : size.h * 0.052;
  // Top of the month name.
  const titleY = side ? top : photoArea.y + photoArea.h + size.h * 0.012;
  const titlePt = (titleH * 0.86) / MM_PER_PT;
  const titleW =
    handWidthMm(name, titlePt * (layout.badgeFontScale ?? 1), layout.badgeFontFamily) +
    titleH * 0.5;
  // Height of the artist line.
  const captionH = side ? titleH * 0.72 : titleH;
  // Artist line: under the month name on landscape sheets, beside it on upright ones.
  const captionBase = side
    ? { x: left, y: titleY + titleH, w: right - left, h: captionH }
    : { x: left + titleW + pad, y: titleY, w: right - left - titleW - pad, h: captionH };

  const frame = artworkFrame(photo, photoArea);
  const aspect = photo?.width && photo.height ? photo.width / photo.height : 0;
  if (side && aspect >= 1) {
    frame.h = Math.min(photoArea.h, photoArea.w / Math.min(aspect, 1.5));
    frame.y = photoArea.y + Math.max(0, photoArea.h - pad - frame.h) / 2;
  }
  const photoNode = addPhoto(result.objects, photo, frame, style, { placeholderEmoji: emoji });

  // Top of the dates.
  const calendarTop = (side ? titleY + titleH + captionH : titleY + titleH) + size.h * 0.018;
  // Top of the notes.
  const notesY = size.h - Math.max(pad, size.h * 0.03) - notesH;
  // Place for the dates.
  const calendarBase = {
    x: side ? left : Math.max(pad, size.w * 0.0555),
    y: calendarTop,
    w: side ? right - left : size.w - Math.max(pad, size.w * 0.0555) * 2,
    h: Math.max(20, notesY - calendarTop - (notesH ? 2 : 0)),
  };
  const calendar = placeCalendar(calendarBase, pageBounds, ctx.calendarLayout);

  monthBadge(
    result,
    style,
    name,
    keepInside(
      placeBadge({ x: left, y: titleY, w: titleW, h: titleH }, size, ctx.calendarLayout),
      pageBounds,
      size,
    ),
    titlePt,
    ctx.calendarLayout,
  );
  const wantedPt = ((titleH * 0.56) / MM_PER_PT) * (layout.notesFontScale ?? 1);
  result.objects.push(
    createTextNode({
      name: 'month-caption',
      text: caption,
      fontFamily: layout.notesFontFamily ?? FAMILY_HAND,
      fontSizePt: fitHandPt(caption, wantedPt, captionBase.w),
      color: layout.notesColor ?? style.palette.ink,
      bold: layout.notesBold ?? true,
      italic: layout.notesItalic ?? false,
      underline: layout.notesUnderline ?? false,
      align: side ? 'left' : 'right',
      verticalAlign: 'middle',
      transform: box(captionBase.x, captionBase.y, captionBase.w, captionBase.h),
    }),
  );
  result.objects.push(monthCalendar(ctx, style, month, calendar));
  if (listed.length) {
    addMonthNotes(
      result.objects,
      style,
      own,
      { x: calendarBase.x, y: notesY, w: calendarBase.w, h: notesH },
      layout,
      'month-note',
      { holidays, maxFontPt: Math.max(10, size.h * 0.05) },
    );
  }
  if (photoNode) photoNode.visible = !layout.fullPage;
  if (layout.fullPage) {
    result.objects = result.objects.filter((object) => !isMonthBlock(object));
  }
}

/** The whole year on one sheet: the last page, the poster and the face of the desk stand. */
function buildArtworkYear(
  result: Page,
  ctx: StyledContext,
  style: StyleDef,
  size: { w: number; h: number },
  top: number,
  poster = false,
): void {
  const { palette } = style;
  const layout = effectiveLayout(ctx.calendarLayout);
  const footer = (ctx.contacts ?? ctx.studio ?? '').trim();
  // Height of the contacts line.
  const footerH = footer ? size.h * 0.04 : 0;
  // One large drawing on the poster, months without drawings.
  const single =
    poster && layout.posterLayout === 'single'
      ? singlePosterFrames(size, ctx.profile.safeMm, footerH)
      : null;
  // Margin of the sheet.
  const pad = single?.heading.x ?? Math.max(ctx.profile.safeMm, size.w * 0.025);
  const width = single?.heading.w ?? size.w - pad * 2;
  const title = ctx.title?.trim() || ctx.author?.trim() || '';
  const heading = title || String(ctx.year);
  const wide = size.w / size.h >= WIDE_YEAR_ASPECT;
  // Months in a row.
  const cols = single?.cols ?? (wide ? 6 : 4);
  const rows = 12 / cols;
  // Top of the heading.
  const start = single?.heading.y ?? Math.max(top, size.h * 0.03);
  // Height of the heading.
  const headingH = size.h * (single && title ? 0.042 : 0.06);
  const headingPt = fitHandPt(heading, (headingH * 0.86) / MM_PER_PT, width);
  result.objects.push(
    createTextNode({
      name: 'year-heading',
      text: heading,
      fontFamily: FAMILY_HAND,
      fontSizePt: headingPt,
      color: palette.highlight ?? palette.accent,
      bold: true,
      align: 'center',
      verticalAlign: 'middle',
      transform: box(pad, start, width, headingH),
    }),
  );
  // Height of the year under a heading with the calendar name.
  const yearH = title ? size.h * 0.03 : 0;
  if (title) {
    result.objects.push(
      createTextNode({
        text: String(ctx.year),
        fontFamily: FAMILY_HAND,
        fontSizePt: (yearH * 0.86) / MM_PER_PT,
        color: palette.accent,
        bold: true,
        align: 'center',
        verticalAlign: 'middle',
        transform: box(pad, start + headingH, width, yearH),
      }),
    );
  }

  // Top of the month grid.
  const gridY = start + headingH + yearH + size.h * 0.02;
  const gridH = single ? single.grid.y + single.grid.h - gridY : size.h - pad - footerH - gridY;
  // Gaps between the months.
  const gapX = width * (single ? 0.045 : 0.02);
  const gapY = gridH * (wide ? 0.05 : 0.035);
  const cellW = (width - gapX * (cols - 1)) / cols;
  const cellH = (gridH - gapY * (rows - 1)) / rows;
  // Height of the small drawing in a month cell.
  const photoH = single ? 0 : Math.min(cellW / 1.38, cellH * 0.48);
  // Height of the month name in a cell.
  const labelH = Math.min(cellH * (single ? 0.14 : 0.1), cellW * 0.13);
  const labelPt = (labelH * 0.9) / MM_PER_PT;

  const signed = Array.from({ length: 12 }, (_, month) =>
    single && month > 0
      ? { caption: undefined, own: monthNotes(ctx, month) }
      : artworkCaptions(ctx, month),
  );
  const notes = signed.map(({ own }, month) => ({
    own: poster ? own : [],
    holidays: poster ? monthHolidayNotes(ctx, month) : [],
  }));
  const mostNotes = Math.max(...notes.map((item) => item.own.length + item.holidays.length));
  const noteCols = mostNotes > POSTER_NOTE_ROWS ? 2 : 1;
  const noteRows = Math.ceil(mostNotes / noteCols);
  // Height of the notes under the dates.
  const notesH = Math.min(cellH * 0.2, noteRows * size.h * 0.0115);

  if (single) {
    const photo = ctx.slotPhotos ? ctx.slotPhotos.months[0] : photoAt(ctx, 0);
    const node = addPhoto(result.objects, photo, artworkFrame(photo, single.photo), style);
    if (node) node.visible = !layout.fullPage;
    const caption = signed[0]!.caption;
    if (caption !== undefined) {
      const frame = { x: pad + width * 0.62, y: start, w: width * 0.38, h: headingH };
      const signature = createTextNode({
        text: caption,
        fontFamily: layout.notesFontFamily ?? FAMILY_HAND,
        fontSizePt: fitHandPt(caption, (headingH * 0.42) / MM_PER_PT, frame.w),
        color: layout.notesColor ?? palette.ink,
        bold: true,
        align: 'right',
        verticalAlign: 'middle',
        transform: box(frame.x, frame.y, frame.w, frame.h),
      });
      result.objects.push(signature);
      tagCell([signature], 0, frame, { caption: signature });
    }
  }

  for (let month = 0; month < 12; month += 1) {
    const x = pad + (month % cols) * (cellW + gapX);
    const y = gridY + Math.floor(month / cols) * (cellH + gapY);
    const cell = { x, y, w: cellW, h: cellH };
    const first = result.objects.length;
    const photo = ctx.slotPhotos ? ctx.slotPhotos.months[month] : photoAt(ctx, month);
    const calendarY = y + photoH + labelH * 1.35;
    const base = { x, y: calendarY, w: cellW, h: y + cellH - notesH - calendarY };
    const calendar = poster
      ? placeCalendar(base, { ...cell, h: cellH - notesH }, ctx.calendarLayout, {
          x: 0,
          y: 0,
          ...size,
        })
      : base;
    const underPhoto = poster && layout.photoUnderCalendar;
    const photoNode = single
      ? undefined
      : addPhoto(
          result.objects,
          photo,
          underPhoto ? cell : artworkFrame(photo, { x, y, w: cellW, h: photoH }),
          style,
        );
    if (poster && photoNode) {
      photoNode.visible = !layout.fullPage;
      photoNode.z = layout.layerOrder === 'photo-front' ? 2 : 0;
    }
    const name = monthNameCapitalized(month, ctx.locale);
    const nameW = handWidthMm(name, labelPt, layout.badgeFontFamily) * 1.15;
    const labelY = y + photoH + labelH * 0.2;
    const label = createTextNode({
      text: name,
      fontFamily: layout.badgeFontFamily ?? FAMILY_HAND,
      fontSizePt: labelPt,
      color: palette.accent,
      bold: true,
      underline: true,
      align: 'left',
      verticalAlign: 'middle',
      transform: box(x, labelY, nameW, labelH),
    });
    result.objects.push(label);
    const named: Record<string, ObjNode> = { label };
    const { caption } = signed[month]!;
    if (caption !== undefined && !single) {
      const captionW = cellW - nameW - labelH * 0.4;
      const node = createTextNode({
        text: caption,
        fontFamily: layout.notesFontFamily ?? FAMILY_HAND,
        fontSizePt: fitHandPt(caption, labelPt * 0.62, captionW),
        color: layout.notesColor ?? palette.ink,
        bold: true,
        align: 'right',
        verticalAlign: 'middle',
        transform: box(x + cellW - captionW, labelY, captionW, labelH),
      });
      result.objects.push(node);
      named.caption = node;
    }
    const calendarNode = monthCalendar(
      poster ? ctx : { ...ctx, events: undefined },
      style,
      month,
      calendar,
    );
    if (poster) calendarNode.z = layout.layerOrder === 'photo-front' ? 1 : 0;
    result.objects.push(calendarNode);
    if (notesH > 0) {
      addPosterNotes(
        result.objects,
        style,
        notes[month]!,
        { x, y: y + cellH - notesH, w: cellW, h: notesH },
        { cols: noteCols, rows: noteRows },
        layout,
      );
    }
    tagCell(result.objects.slice(first), month, cell, named);
  }

  if (footer) {
    result.objects.push(
      createTextNode({
        text: footer,
        fontFamily: FAMILY_HAND,
        fontSizePt: (footerH * 0.6) / MM_PER_PT,
        color: palette.highlight ?? palette.accent,
        bold: true,
        align: 'left',
        verticalAlign: 'middle',
        transform: box(pad, gridY + gridH, width, footerH),
      }),
    );
  }
}

export const artworkStyle = defineStyle({
  id: 'artwork', // key used in saved projects, do not change
  emoji: '🎨', // shown in place of a missing drawing
  photo: '/photos/art.webp', // sample photo, not used at the moment
  palette: {
    bg: '#ffffff', // page background
    surface: '#ffffff', // cards on the page
    ink: '#111111', // dates and main text
    muted: '#5a5253', // secondary text
    accent: '#1d71b8', // main colour: year, headings, plate of the month name
    accentSoft: '#e8f1f8', // light tint: empty photo place, note cards
    accent2: '#d62828', // weekends and events
    line: '#7c7c7c', // rules and grid lines
    onAccent: '#ffffff', // text on top of the accent colour
    highlight: '#e84e1b', // second bright colour: year on the cover, heading of the year page
  },
  type: {
    display: FAMILY_HAND, // font of the year, headings and month names
    displayWeight: 700, // boldness of that font: 300 light, 400 regular, 700 bold, 900 black
    text: FAMILY_HAND, // font of dates, captions and notes
    align: 'left', // side of titles: left or center
    dayWeight: 700, // boldness of dates
  },
  title: {
    plate: 'underline', // shape behind the month name, plain = none
    color: 'accent', // colour of the month name, a palette key
  },
  dates: 'handwritten', // handwritten table of dates
  layout: {
    backgroundVisible: false, // false keeps the page white
    fontScale: 2.1, // size of dates, 1 = usual
    badgeFontScale: 1, // size of the month name against its line
    notesBold: true, // bold notes
  },
  pages: { drawCover: buildArtworkCover, drawMonth: buildArtworkMonth, drawYear: buildArtworkYear }, // functions above that lay out the pages
});
