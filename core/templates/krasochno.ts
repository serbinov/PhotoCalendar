import type { ObjNode, Page, PageRole, PhotoRef, PrintComponentRef } from '@/types';
import type { PrintProfile } from '@/types/print';
import type { Locale } from '@/lib/locales';
import {
  createCalendarNode,
  createDecorNode,
  createPhotoNode,
  createQrNode,
  createTextNode,
} from '@/core/editor/nodeFactory';
import { monthNameCapitalized } from '@/lib/dateFormat';
import { uid } from '@/lib/utils';

export const KRASOCHNO_ORANGE = '#f2622a';
export const KRASOCHNO_RED = '#e11d48';
export const KRASOCHNO_INK = '#111827';
export const KRASOCHNO_DISPLAY = '"Nunito", "Segoe UI", Inter, sans-serif';

export interface KrasochnoLinks {
  vk?: string;
  ok?: string;
  tg?: string;
}

export interface KrasochnoContext {
  profile: PrintProfile;
  year: number;
  weekStartsOn: 0 | 1;
  locale: Locale;
  photos?: PhotoRef[];
  author?: string;
  studio?: string;
  title?: string;
  links?: KrasochnoLinks;
}

function makePage(role: PageRole, component: PrintComponentRef, background = '#ffffff'): Page {
  return { id: uid('page'), role, components: component, objects: [], background };
}

/** Brush badge: a paint-stroke shape plus a centered bold white label. */
export function brushLabel(
  text: string,
  box: { x: number; y: number; w: number; h: number },
  options: { fill?: string; fontSizePt?: number; textColor?: string } = {},
): ObjNode[] {
  const fill = options.fill ?? KRASOCHNO_ORANGE;
  const brush = createDecorNode({
    shape: 'brush',
    fill,
    stroke: 'transparent',
    transform: { x: box.x, y: box.y, w: box.w, h: box.h, rotation: 0 },
  });
  const label = createTextNode({
    text,
    fontFamily: KRASOCHNO_DISPLAY,
    fontSizePt: options.fontSizePt ?? 20,
    color: options.textColor ?? '#ffffff',
    bold: true,
    align: 'center',
    verticalAlign: 'middle',
    transform: {
      x: box.x + box.w * 0.06,
      y: box.y + box.h * 0.02,
      w: box.w * 0.88,
      h: box.h * 0.96,
      rotation: 0,
    },
  });
  return [brush, label];
}

function photoAt(ctx: KrasochnoContext, index: number): PhotoRef | undefined {
  const photos = ctx.photos ?? [];
  if (!photos.length) return undefined;
  return photos[index % photos.length];
}

function minimalCalendar(input: {
  month?: number;
  year: number;
  weekStartsOn: 0 | 1;
  x: number;
  y: number;
  w: number;
  h: number;
  daySizePt: number;
  headerRule: boolean;
  yearGrid?: { cols: number; rows: number };
}): ObjNode {
  return createCalendarNode({
    layout: input.yearGrid ? 'year' : 'month',
    month: input.month,
    weekStartsOn: input.weekStartsOn,
    style: 'minimal',
    hideHeader: true,
    headerRule: input.headerRule,
    numberAlign: 'center',
    showGridLines: false,
    showAdjacentDays: false,
    highlightToday: false,
    color: KRASOCHNO_INK,
    mutedColor: '#c7c9cc',
    weekendColor: KRASOCHNO_RED,
    headerColor: KRASOCHNO_ORANGE,
    todayColor: KRASOCHNO_ORANGE,
    gridLineColor: KRASOCHNO_INK,
    daySizePt: input.daySizePt,
    headerSizePt: 10,
    fontFamily: KRASOCHNO_DISPLAY,
    transform: { x: input.x, y: input.y, w: input.w, h: input.h, rotation: 0 },
    ...(input.yearGrid ? { yearGrid: input.yearGrid } : {}),
  });
}

export function buildKrasochnoCoverPage(ctx: KrasochnoContext): Page {
  const size = ctx.profile.pageTrimMm;
  const result = makePage('cover', { kind: 'cover' });
  const photo = photoAt(ctx, 0);
  if (photo) {
    result.objects.push(
      createPhotoNode({
        photoId: photo.id,
        crop: 'cover',
        transform: { x: 0, y: 0, w: size.w, h: size.h, rotation: 0 },
      }),
    );
  } else {
    result.objects.push(
      createDecorNode({
        shape: 'rect',
        fill: '#fde9c9',
        transform: { x: 0, y: 0, w: size.w, h: size.h, rotation: 0 },
      }),
    );
  }
  result.objects.push(
    ...brushLabel(
      String(ctx.year),
      { x: -size.w * 0.03, y: size.h * 0.82, w: size.w * 0.5, h: size.h * 0.1 },
      {
        fontSizePt: Math.round(size.h * 0.18),
      },
    ),
  );
  return result;
}

export function buildKrasochnoMonthPage(
  ctx: KrasochnoContext,
  month: number,
  photoIndex: number,
): Page {
  const size = ctx.profile.pageTrimMm;
  const pad = ctx.profile.safeMm;
  const result = makePage('month', { kind: 'month' });
  result.month = month;

  const photoHeight = size.h * 0.55;
  const photo = photoAt(ctx, photoIndex);
  if (photo) {
    result.objects.push(
      createPhotoNode({
        photoId: photo.id,
        crop: 'cover',
        transform: { x: 0, y: 0, w: size.w, h: photoHeight, rotation: 0 },
      }),
    );
  }

  const badgeHeight = size.h * 0.085;
  result.objects.push(
    ...brushLabel(
      monthNameCapitalized(month, ctx.locale),
      { x: -size.w * 0.02, y: photoHeight - badgeHeight * 0.55, w: size.w * 0.46, h: badgeHeight },
      { fontSizePt: Math.round(size.h * 0.055) },
    ),
  );

  const calendarY = photoHeight + badgeHeight * 0.5 + size.h * 0.02;
  result.objects.push(
    minimalCalendar({
      month,
      year: ctx.year,
      weekStartsOn: ctx.weekStartsOn,
      x: pad,
      y: calendarY,
      w: size.w - pad * 2,
      h: size.h - calendarY - pad,
      daySizePt: Math.round(size.w * 0.075),
      headerRule: true,
    }),
  );
  return result;
}

export function buildKrasochnoPosterPage(ctx: KrasochnoContext): Page {
  const size = ctx.profile.pageTrimMm;
  const pad = ctx.profile.safeMm;
  const result = makePage('poster', { kind: 'poster' });
  const headerHeight = size.h * 0.1;
  const footerHeight = size.h * 0.11;

  const heading = ctx.title ?? (ctx.author ? `${ctx.author}` : String(ctx.year));
  result.objects.push(
    createTextNode({
      text: heading,
      fontFamily: KRASOCHNO_DISPLAY,
      fontSizePt: Math.round(size.h * 0.055),
      color: KRASOCHNO_ORANGE,
      bold: true,
      align: 'center',
      verticalAlign: 'middle',
      transform: {
        x: pad,
        y: size.h * 0.02,
        w: size.w - pad * 2,
        h: headerHeight * 0.8,
        rotation: 0,
      },
    }),
  );

  const grid = {
    x: pad,
    y: headerHeight,
    w: size.w - pad * 2,
    h: size.h - headerHeight - footerHeight - pad,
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
    const photoHeight = cellH * 0.44;
    const photo = photoAt(ctx, month);
    if (photo) {
      result.objects.push(
        createPhotoNode({
          photoId: photo.id,
          crop: 'cover',
          transform: { x: blockX, y: blockY, w: cellW, h: photoHeight, rotation: 0 },
        }),
      );
    }
    const badgeHeight = cellH * 0.16;
    result.objects.push(
      ...brushLabel(
        monthNameCapitalized(month, ctx.locale),
        {
          x: blockX - cellW * 0.03,
          y: blockY + photoHeight - badgeHeight * 0.55,
          w: cellW * 0.82,
          h: badgeHeight,
        },
        { fontSizePt: Math.max(7, Math.round(size.h * 0.016)) },
      ),
    );
    const calendarY = blockY + photoHeight + badgeHeight * 0.55;
    result.objects.push(
      minimalCalendar({
        month,
        year: ctx.year,
        weekStartsOn: ctx.weekStartsOn,
        x: blockX,
        y: calendarY,
        w: cellW,
        h: cellH - photoHeight - badgeHeight * 0.55,
        daySizePt: Math.max(5, Math.round(size.w * 0.022)),
        headerRule: false,
      }),
    );
  }

  // Footer: studio name + three QR links.
  const footerY = size.h - footerHeight;
  result.objects.push(
    createTextNode({
      text: ctx.studio ?? (ctx.locale === 'ru' ? 'КРАСОЧНО' : 'VIVID'),
      fontFamily: KRASOCHNO_DISPLAY,
      fontSizePt: Math.round(size.h * 0.03),
      color: KRASOCHNO_ORANGE,
      bold: true,
      align: 'left',
      verticalAlign: 'middle',
      transform: {
        x: pad,
        y: footerY + footerHeight * 0.25,
        w: size.w * 0.4,
        h: footerHeight * 0.5,
        rotation: 0,
      },
    }),
  );

  const links: Array<{ value: string; label: string }> = [
    { value: ctx.links?.vk ?? 'https://vk.com', label: 'VK' },
    { value: ctx.links?.ok ?? 'https://ok.ru', label: 'OK' },
    { value: ctx.links?.tg ?? 'https://t.me', label: 'TG' },
  ];
  const qrSize = footerHeight * 0.62;
  const qrGap = qrSize * 0.35;
  const qrStartX = size.w - pad - links.length * qrSize - (links.length - 1) * qrGap;
  links.forEach((link, index) => {
    const x = qrStartX + index * (qrSize + qrGap);
    result.objects.push(
      createQrNode({
        value: link.value,
        transform: { x, y: footerY + footerHeight * 0.14, w: qrSize, h: qrSize, rotation: 0 },
      }),
    );
  });

  return result;
}

/**
 * Full «КРАСОЧНО» set: cover + 12 months (+ final) for flip products,
 * or a single year poster for poster products.
 */
export function buildKrasochnoPages(ctx: KrasochnoContext): Page[] {
  if (ctx.profile.family === 'poster') {
    return [buildKrasochnoPosterPage(ctx)];
  }
  const pages: Page[] = [buildKrasochnoCoverPage(ctx)];
  for (let month = 0; month < 12; month += 1) {
    pages.push(buildKrasochnoMonthPage(ctx, month, month));
  }
  if (ctx.profile.block.hasFinal) {
    const final = makePage('final', { kind: 'final' });
    const size = ctx.profile.pageTrimMm;
    final.objects.push(
      ...brushLabel(
        String(ctx.year),
        { x: -size.w * 0.03, y: size.h * 0.8, w: size.w * 0.5, h: size.h * 0.1 },
        {
          fontSizePt: Math.round(size.h * 0.16),
        },
      ),
    );
    final.objects.push(
      createTextNode({
        text: ctx.studio ?? (ctx.locale === 'ru' ? 'КРАСОЧНО' : 'VIVID'),
        fontFamily: KRASOCHNO_DISPLAY,
        fontSizePt: Math.round(size.h * 0.04),
        color: KRASOCHNO_INK,
        bold: true,
        align: 'center',
        transform: {
          x: size.w * 0.1,
          y: size.h * 0.3,
          w: size.w * 0.8,
          h: size.h * 0.1,
          rotation: 0,
        },
      }),
    );
    pages.push(final);
  }
  return pages;
}
