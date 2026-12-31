import { defineStyle } from './defineStyle';
import { FAMILY_ROUND } from './fonts';
import { heightTo, isWide, lineOf, marginOf, seasonOf, titleSize } from './kit';
import type { CoverPlan, MonthPlan, PlanInput, TextPlan } from './types';

/** Ice blue, mint, apricot and rose: winter, spring, summer, autumn. */
const SEASON_TINT = ['#e4ecf6', '#e6f1e6', '#fbeeda', '#f8e4e4'] as const;

/** Last digit of the year on the cover; the others take their colours from the palette. */
const LAST_DIGIT = '#6fa58c';

/** Shares of the sheet: `wide` is a landscape sheet, `tall` an upright or square one. */
const MONTH = {
  /** Corners against the shorter side of the sheet. */
  radius: 0.055,
  wide: {
    photoRight: 0.48, // right edge of the photo, share of sheet width
    title: 0.062, // letter height of the month name, share of sheet height; long names shrink to fit
    plate: 0.62, // width of the plate behind the month name, share of the date card
  },
  tall: {
    photoBottom: 0.54, // bottom edge of the photo, share of sheet height
    title: 0.036, // letter height of the month name, share of sheet height; long names shrink to fit
    plate: 0.46, // width of the plate behind the month name, share of sheet width
  },
};

const COVER = {
  margin: 1.2, // outer margin against the usual one, 1 = usual
  radius: 0.07, // corner radius of the photo, share of the shorter side of the sheet
  wide: {
    photoRight: 0.6, // right edge of the photo, share of sheet width
    year: 0.26, // letter height of the year, share of sheet height
    caption: 0.05, // letter height of the caption, share of sheet height
  },
  tall: {
    year: 0.18, // letter height of the year, share of sheet height
    caption: 0.032, // letter height of the caption, share of sheet height
  },
};

function month(input: PlanInput): MonthPlan {
  const { w, h, top, palette } = input;
  const m = marginOf(input);
  const wide = isWide(input);
  const radiusMm = Math.min(w, h) * MONTH.radius;
  const y = Math.max(top, m);
  const { photoRight } = MONTH.wide;
  const { photoBottom } = MONTH.tall;
  const photo = wide
    ? { x: m, y, w: w * photoRight - m, h: h - m - y, radiusMm }
    : { x: m, y, w: w - m * 2, h: h * photoBottom - y, radiusMm };
  const card = wide
    ? { x: w * photoRight + m * 0.8, y, w: w * (1 - photoRight) - m * 1.8, h: h - m - y }
    : { x: m, y: h * photoBottom + m * 0.8, w: w - m * 2, h: h * (1 - photoBottom) - m * 1.8 };
  const plateW = wide ? card.w * MONTH.wide.plate : w * MONTH.tall.plate;
  const wanted = h * (wide ? MONTH.wide.title : MONTH.tall.title);
  const size = titleSize(input, wanted, plateW * 0.86, 0.68);
  const plateH = size * 1.65;
  const title: TextPlan = {
    x: card.x + (card.w - plateW) / 2,
    y: wide ? card.y + m * 0.5 : (photo.y + photo.h + card.y) / 2 - plateH / 2,
    w: plateW,
    h: plateH,
    sizeMm: size,
    align: 'center',
    color: palette.onAccent,
  };
  const inner = radiusMm * 0.7;
  const calendarY = Math.max(title.y + title.h, card.y) + inner * 0.35;
  return {
    photo,
    title,
    calendar: {
      x: card.x + inner,
      y: calendarY,
      w: card.w - inner * 2,
      h: heightTo(calendarY, card.y + card.h - inner * 0.6),
    },
    shapes: [{ shape: 'rect', fill: palette.surface, radiusMm, ...card }],
    background: SEASON_TINT[seasonOf(input.month)],
  };
}

function cover(input: PlanInput): CoverPlan {
  const { w, h, top, palette, caption } = input;
  const m = marginOf(input) * COVER.margin;
  const radiusMm = Math.min(w, h) * COVER.radius;
  const colors = [
    palette.accent,
    palette.highlight ?? palette.accent2,
    palette.accent2,
    LAST_DIGIT,
  ];
  const y = Math.max(top, m);
  if (isWide(input)) {
    const { photoRight, year, caption: captionSize } = COVER.wide;
    const split = w * photoRight;
    const width = w - split - m * 1.8;
    const size = Math.min(h * year, width / 2.45);
    const yearY = h * 0.5 - size * (caption ? 0.85 : 0.62);
    return {
      photo: { x: m, y, w: split - m, h: h - m - y, radiusMm },
      year: lineOf(split + m * 0.8, yearY, width, size, {
        align: 'center',
        color: palette.accent,
        colors,
      }),
      caption: lineOf(split + m * 0.8, yearY + size * 1.25, width, h * captionSize, {
        align: 'center',
        color: palette.ink,
        font: 'text',
        weight: 700,
      }),
      under: [],
      over: [],
    };
  }
  const { year, caption: captionSize } = COVER.tall;
  const size = Math.min(h * year, (w - m * 2) / 2.45);
  const captionH = caption ? h * 0.052 : 0;
  const yearY = h - m * 0.7 - size * 1.2 - captionH;
  return {
    photo: { x: m, y, w: w - m * 2, h: yearY - m * 0.2 - y, radiusMm },
    year: lineOf(m, yearY, w - m * 2, size, { align: 'center', color: palette.accent, colors }),
    caption: lineOf(m, yearY + size * 1.16, w - m * 2, h * captionSize, {
      align: 'center',
      color: palette.ink,
      font: 'text',
      weight: 700,
    }),
    under: [],
    over: [],
  };
}

export const pastelStyle = defineStyle({
  id: 'pastel', // key used in saved projects, do not change
  emoji: '🌸', // icon of the style, not printed
  photo: '/photos/pet.webp', // sample photo, not used at the moment
  palette: {
    bg: '#f8e9e6', // page background
    surface: '#ffffff', // cards on the page
    ink: '#4b3a58', // dates and main text
    muted: '#7d6c88', // secondary text
    accent: '#7a5aa6', // main colour: year, headings, plate of the month name
    accentSoft: '#efe3f3', // light tint: empty photo place, note cards
    accent2: '#b8487a', // weekends and events
    line: '#e2cfdb', // rules and grid lines
    onAccent: '#ffffff', // text on top of the accent colour
    highlight: '#f0a58f', // second bright colour: second digit of the year on the cover
  },
  type: {
    display: FAMILY_ROUND, // font of the year, headings and month names
    displayWeight: 800, // boldness of that font: 300 light, 400 regular, 700 bold, 900 black
    text: FAMILY_ROUND, // font of dates, captions and notes
    align: 'center', // side of titles: left or center
    dayWeight: 700, // boldness of dates
    dayScale: 1.4, // size of dates, 1 = usual
    weekdayColor: 'muted', // colour of weekday names, a palette key
    weekendFill: '#fbe9ee', // tint behind Saturday and Sunday
  },
  title: {
    plate: 'pill', // shape behind the month name, plain = none
    color: 'onAccent', // colour of the month name, a palette key
  },
  smallPhoto: { radius: 0.12 }, // corners of small photos on the year pages, share of the shorter side
  pages: { cover, month }, // functions above that lay out the pages
});
