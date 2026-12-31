import { defineStyle } from './defineStyle';
import { FAMILY_ROUND } from './fonts';
import { heightTo, isWide, lineOf, marginOf, monthTitle } from './kit';
import type { CoverPlan, MonthPlan, PlanInput } from './types';

/** Shares of the sheet: `wide` is a landscape sheet, `tall` an upright or square one. */
const MONTH = {
  /** Share of the line taken by the month name; the calendar name gets the rest. */
  titleWidth: 0.62,
  wide: {
    photoRight: 0.36, // right edge of the photo, share of sheet width
    title: 0.085, // letter height of the month name, share of sheet height; long names shrink to fit
    cards: 0.2, // height of the two note cards, share of sheet height
  },
  tall: {
    photoBottom: 0.38, // bottom edge of the photo, share of sheet height
    titleTop: 0.4, // top of the month name, share of sheet height
    title: 0.047, // letter height of the month name, share of sheet height; long names shrink to fit
    cards: 0.115, // height of the two note cards, share of sheet height
  },
};

const COVER = {
  margin: 1.2, // outer margin against the usual one, 1 = usual
  wide: {
    bandWidth: 0.4, // width of the coloured band with the year, share of sheet width
    year: 0.24, // letter height of the year, share of sheet height
    caption: 0.052, // letter height of the caption, share of sheet height
  },
  tall: {
    year: 0.17, // letter height of the year, share of sheet height
    caption: 0.032, // letter height of the caption, share of sheet height
  },
};

function month(input: PlanInput): MonthPlan {
  const { w, h, top, palette } = input;
  const m = marginOf(input);
  const wide = isWide(input);
  const photo = wide
    ? { x: 0, y: 0, w: w * MONTH.wide.photoRight, h }
    : { x: 0, y: 0, w, h: h * MONTH.tall.photoBottom };
  const area = wide
    ? {
        x: w * MONTH.wide.photoRight + m,
        y: Math.max(top, m),
        w: w * (1 - MONTH.wide.photoRight) - m * 2,
      }
    : { x: m, y: h * MONTH.tall.titleTop, w: w - m * 2 };
  const title = monthTitle(
    input,
    { ...area, w: area.w * MONTH.titleWidth },
    h * (wide ? MONTH.wide.title : MONTH.tall.title),
    { align: 'left', color: palette.accent },
    0.66,
  );
  const subtitle = lineOf(
    area.x + area.w * MONTH.titleWidth,
    0,
    area.w * (1 - MONTH.titleWidth),
    title.sizeMm * 0.42,
    { align: 'right', color: palette.muted, font: 'text', weight: 600 },
  );
  subtitle.y = title.y + title.h * 0.86 - subtitle.h;
  const calendarY = title.y + title.h + h * 0.006;
  const cardH = h * (wide ? MONTH.wide.cards : MONTH.tall.cards);
  const cardY = h - m - cardH;
  const gap = m * 0.5;
  const cardW = (area.w - gap) / 2;
  return {
    photo,
    title,
    subtitle,
    calendar: { x: area.x, y: calendarY, w: area.w, h: heightTo(calendarY, cardY - gap) },
    cards: [
      { x: area.x, y: cardY, w: cardW, h: cardH },
      { x: area.x + cardW + gap, y: cardY, w: cardW, h: cardH },
    ],
    shapes: [],
  };
}

function cover(input: PlanInput): CoverPlan {
  const { w, h, top, palette, caption } = input;
  const m = marginOf(input) * COVER.margin;
  const field = palette.accent;
  const sticker = palette.highlight ?? palette.accentSoft;
  if (isWide(input)) {
    const { bandWidth, year, caption: captionSize } = COVER.wide;
    const split = w * bandWidth;
    const width = split - m * 2;
    const size = Math.min(h * year, width / 2.45);
    const yearY = h - m - size * 1.24 - (caption ? h * 0.1 : 0);
    return {
      photo: { x: split, y: 0, w: w - split, h },
      year: lineOf(m, yearY, width, size, { align: 'left', color: sticker }),
      caption: lineOf(m, yearY + size * 1.25, width, h * captionSize, {
        align: 'left',
        color: palette.onAccent,
        font: 'text',
        weight: 700,
      }),
      under: [{ shape: 'rect', fill: field, x: 0, y: 0, w: split, h }],
      over: [],
    };
  }
  const { year, caption: captionSize } = COVER.tall;
  const size = Math.min(h * year, (w - m * 2) / 2.45);
  const split = h - m - size * 1.24 - (caption ? h * 0.055 : 0) - m * 0.6;
  return {
    photo: { x: 0, y: 0, w, h: Math.max(split, top) },
    year: lineOf(m, split + m * 0.6, w - m * 2, size, { align: 'left', color: sticker }),
    caption: lineOf(m, split + m * 0.6 + size * 1.22, w - m * 2, h * captionSize, {
      align: 'left',
      color: palette.onAccent,
      font: 'text',
      weight: 700,
    }),
    under: [{ shape: 'rect', fill: field, x: 0, y: split, w, h: h - split }],
    over: [],
  };
}

export const familyStyle = defineStyle({
  id: 'family', // key used in saved projects, do not change
  emoji: '🧡', // icon of the style, not printed
  photo: '/photos/family.webp', // sample photo, not used at the moment
  palette: {
    bg: '#ffffff', // page background
    surface: '#ffffff', // cards on the page
    ink: '#1f3350', // dates and main text
    muted: '#5f7089', // secondary text
    accent: '#2f5f9e', // main colour: year, headings, plate of the month name
    accentSoft: '#e8eff8', // light tint: empty photo place, note cards
    accent2: '#d2542c', // weekends and events
    line: '#b9c8db', // rules and grid lines
    onAccent: '#ffffff', // text on top of the accent colour
    highlight: '#fdeec4', // second bright colour: year on the cover, birthdays card
  },
  type: {
    display: FAMILY_ROUND, // font of the year, headings and month names
    displayWeight: 800, // boldness of that font: 300 light, 400 regular, 700 bold, 900 black
    text: FAMILY_ROUND, // font of dates, captions and notes
    align: 'left', // side of titles: left or center
    dayWeight: 700, // boldness of dates
    dayScale: 1, // size of dates, 1 = usual
    miniDayScale: 1.5, // size of dates in the small month grids of the year pages
    weekdayScale: 0.8, // size of weekday names against dates
    weekdayColor: 'muted', // colour of weekday names, a palette key
  },
  title: {
    plate: 'plain', // shape behind the month name, plain = none
    color: 'accent', // colour of the month name, a palette key
  },
  dates: 'planner', // grid with room for events in every cell
  layout: {
    showGridLines: true, // lines between dates
  },
  pages: { cover, month }, // functions above that lay out the pages
});
