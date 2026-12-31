import { defineStyle } from './defineStyle';
import { FAMILY_BOOK, FAMILY_SERIF } from './fonts';
import { heightTo, isWide, lineOf, marginOf, monthTitle } from './kit';
import type { CoverPlan, MonthPlan, PlanInput, Rect, ShapePlan, StylePalette } from './types';

/** Polaroid / Scrapbook style: framed photo card with wide bottom chin and warm craft background */
const MONTH = {
  wide: {
    photoRight: 0.5,
    title: 0.068,
  },
  tall: {
    photoBottom: 0.57,
    title: 0.044,
  },
};

const COVER = {
  margin: 1.4,
  wide: {
    photoRight: 0.58,
    year: 0.19,
    caption: 0.045,
  },
  tall: {
    photoBottom: 0.75,
    photoBottomWithCaption: 0.71,
    year: 0.105,
    caption: 0.03,
  },
};

/** White card the photo is glued to, with a thin edge all around. */
function photoCard(card: Rect, palette: StylePalette): ShapePlan[] {
  const edge = 0.25;
  return [
    {
      shape: 'rect',
      fill: palette.line,
      x: card.x - edge,
      y: card.y - edge,
      w: card.w + edge * 2,
      h: card.h + edge * 2,
    },
    { shape: 'rect', fill: palette.surface, ...card },
  ];
}

function month(input: PlanInput): MonthPlan {
  const { w, h, top, palette } = input;
  const m = marginOf(input) * 1.15;
  const wide = isWide(input);
  const y = Math.max(top, m);

  if (wide) {
    const cardRight = w * MONTH.wide.photoRight;
    const cardW = cardRight - m;
    const cardH = h - m - y;
    const pad = m * 0.65;
    const chin = cardH * 0.15;
    const photo = { x: m + pad, y: y + pad, w: cardW - pad * 2, h: cardH - pad - chin };

    const titleArea = { x: m + pad, y: photo.y + photo.h + chin * 0.18, w: photo.w };
    const title = monthTitle(input, titleArea, h * MONTH.wide.title, {
      align: 'center',
      color: palette.ink,
    });

    const calX = cardRight + m * 1.1;
    const calW = w - m - calX;
    const calY = y + m * 0.4;

    return {
      photo,
      title,
      calendar: { x: calX, y: calY, w: calW, h: heightTo(calY, h - m) },
      shapes: photoCard({ x: m, y, w: cardW, h: cardH }, palette),
    };
  }

  const cardW = w - m * 2.4;
  const cardX = (w - cardW) * 0.5;
  const cardBottom = h * MONTH.tall.photoBottom;
  const cardH = cardBottom - y;
  const pad = m * 0.65;
  const chin = cardH * 0.18;
  const photo = { x: cardX + pad, y: y + pad, w: cardW - pad * 2, h: cardH - pad - chin };

  const titleArea = { x: photo.x, y: photo.y + photo.h + chin * 0.16, w: photo.w };
  const title = monthTitle(input, titleArea, h * MONTH.tall.title, {
    align: 'center',
    color: palette.ink,
  });

  const calendarY = cardBottom + h * 0.024;
  return {
    photo,
    title,
    calendar: { x: m, y: calendarY, w: w - m * 2, h: heightTo(calendarY, h - m) },
    shapes: photoCard({ x: cardX, y, w: cardW, h: cardH }, palette),
  };
}

/** Photo on the cover card: even sides and a deeper bottom field. */
function inCard(card: Rect, m: number): Rect {
  const pad = m * 0.45;
  const bottom = Math.max(card.h * 0.1, pad * 1.9);
  return { x: card.x + pad, y: card.y + pad, w: card.w - pad * 2, h: card.h - pad - bottom };
}

function cover(input: PlanInput): CoverPlan {
  const { w, h, top, palette, caption } = input;
  const m = marginOf(input) * COVER.margin;
  const y = Math.max(top, m);

  if (isWide(input)) {
    const { photoRight, year, caption: captionSize } = COVER.wide;
    const card = { x: m, y, w: w * photoRight - m, h: h - m - y };
    const photo = inCard(card, m);
    const x = w * photoRight + m * 0.9;
    const width = w - m - x;
    const size = Math.min(h * year, width / 2.3);
    const yearY = h * 0.5 - size * (caption ? 0.85 : 0.6);

    return {
      photo,
      year: lineOf(x, yearY, width, size, { align: 'center', color: palette.accent }),
      caption: lineOf(x, yearY + size * 1.42, width, h * captionSize, {
        align: 'center',
        color: palette.ink,
        font: 'text',
      }),
      under: photoCard(card, palette),
      over: [],
    };
  }

  const { photoBottom, photoBottomWithCaption, year, caption: captionSize } = COVER.tall;
  const size = h * year;
  const card = {
    x: m,
    y,
    w: w - m * 2,
    h: h * (caption ? photoBottomWithCaption : photoBottom) - y,
  };
  const photo = inCard(card, m);
  const yearY = card.y + card.h + h * 0.024;
  const captionY = yearY + size * 1.24;

  return {
    photo,
    year: lineOf(m, yearY, w - m * 2, size, { align: 'center', color: palette.accent }),
    caption: lineOf(m, captionY, w - m * 2, h * captionSize, {
      align: 'center',
      color: palette.ink,
      font: 'text',
    }),
    under: photoCard(card, palette),
    over: [],
  };
}

export const polaroidStyle = defineStyle({
  id: 'polaroid',
  emoji: '📸',
  photo: '/photos/family.webp',
  palette: {
    bg: '#efe9df', // warm craft linen
    surface: '#ffffff', // crisp polaroid white
    ink: '#1f2d42', // deep ink blue
    muted: '#6c7685',
    accent: '#b93f23', // warm coral
    accentSoft: '#e4ddd1',
    accent2: '#b93f23',
    line: '#cfc6b8',
    onAccent: '#ffffff',
  },
  type: {
    display: FAMILY_SERIF,
    displayWeight: 400,
    text: FAMILY_BOOK,
    align: 'center',
    dayWeight: 400,
    dayScale: 1.4,
    weekdayColor: 'accent',
  },
  title: {
    plate: 'plain',
    color: 'ink',
  },
  yearHeading: 'accent',
  pages: { cover, month },
});
