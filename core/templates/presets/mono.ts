import { defineStyle } from './defineStyle';
import { FAMILY_GROTESK } from './fonts';
import { heightTo, isWide, lineOf, marginOf, monthTitle, pageField } from './kit';
import type { CoverPlan, MonthPlan, PlanInput } from './types';

/** Shares of the sheet: `wide` is a landscape sheet, `tall` an upright or square one. */
const MONTH = {
  /** Share of the line taken by the month name; the year gets the rest. */
  titleWidth: 0.76,
  wide: {
    photoLeft: 0.56, // left edge of the photo, share of sheet width
    title: 0.115, // letter height of the month name, share of sheet height; long names shrink to fit
  },
  tall: {
    photoTop: 0.56, // top edge of the photo, share of sheet height
    title: 0.07, // letter height of the month name, share of sheet height; long names shrink to fit
  },
};

const COVER = {
  wide: {
    photoLeft: 0.42, // left edge of the photo, share of sheet width
    year: 0.24, // letter height of the year, share of sheet height
    caption: 0.045, // letter height of the caption, share of sheet height
  },
  tall: {
    bandBelow: 0.085, // height of the band under the photo, share of sheet height
    year: 0.2, // letter height of the year, share of sheet height
    caption: 0.026, // letter height of the caption, share of sheet height
  },
};

function month(input: PlanInput): MonthPlan {
  const { w, h, top, palette } = input;
  const m = marginOf(input);
  const wide = isWide(input);
  const split = w * MONTH.wide.photoLeft;
  const area = { x: m, y: Math.max(top, m), w: (wide ? split : w) - m * 2 };
  const title = monthTitle(
    input,
    { ...area, w: area.w * MONTH.titleWidth },
    h * (wide ? MONTH.wide.title : MONTH.tall.title),
    { align: 'left', color: palette.ink },
    0.66,
  );
  const year = lineOf(
    area.x + area.w * MONTH.titleWidth,
    0,
    area.w * (1 - MONTH.titleWidth),
    title.sizeMm * 0.3,
    { align: 'right', color: palette.ink, weight: 500 },
  );
  year.y = title.y + title.sizeMm * 0.98 - year.sizeMm;
  const calendarY = title.y + title.h + h * 0.012;
  const photo = wide
    ? { x: split, y: 0, w: w - split, h }
    : { x: 0, y: h * MONTH.tall.photoTop, w, h: h * (1 - MONTH.tall.photoTop) };
  const bottom = wide ? h - m : photo.y - m * 0.5;
  return {
    photo,
    title,
    year,
    calendar: { x: area.x, y: calendarY, w: area.w, h: heightTo(calendarY, bottom) },
    shapes: [],
  };
}

function cover(input: PlanInput): CoverPlan {
  const { w, h, top, palette } = input;
  const m = marginOf(input);
  const field = pageField(input, palette.accent);
  const y = Math.max(top, m);
  if (isWide(input)) {
    const { photoLeft, year, caption } = COVER.wide;
    const width = w * photoLeft - m * 2;
    const size = Math.min(h * year, width / 2.5);
    return {
      photo: { x: w * photoLeft, y: 0, w: w * (1 - photoLeft), h },
      year: lineOf(m, y, width, size, { align: 'left', color: palette.onAccent }),
      caption: lineOf(m, h - m - h * 0.06, width, h * caption, {
        align: 'left',
        color: palette.onAccent,
        font: 'text',
        weight: 500,
      }),
      under: [field],
      over: [],
    };
  }
  const { bandBelow, year, caption } = COVER.tall;
  const size = Math.min(h * year, (w - m * 2) / 2.5);
  const photoY = y + size * 1.22 + h * 0.02;
  return {
    photo: { x: m, y: photoY, w: w - m, h: h - photoY - h * bandBelow },
    year: lineOf(m, y, w - m * 2, size, { align: 'left', color: palette.onAccent }),
    caption: lineOf(m, h - h * 0.062, w - m * 2, h * caption, {
      align: 'left',
      color: palette.onAccent,
      font: 'text',
      weight: 500,
    }),
    under: [field],
    over: [],
  };
}

export const monoStyle = defineStyle({
  id: 'mono', // key used in saved projects, do not change
  emoji: '⬛', // icon of the style, not printed
  photo: '/photos/planner.webp', // sample photo, not used at the moment
  palette: {
    bg: '#ffffff', // page background
    surface: '#ffffff', // cards on the page
    ink: '#111111', // dates and main text
    muted: '#6b6b6b', // secondary text
    accent: '#111111', // main colour: year, headings, plate of the month name
    accentSoft: '#e9e9e9', // light tint: empty photo place, note cards
    accent2: '#7d7d7d', // weekends and events
    line: '#b8b8b8', // rules and grid lines
    onAccent: '#ffffff', // text on top of the accent colour
  },
  type: {
    display: FAMILY_GROTESK, // font of the year, headings and month names
    displayWeight: 300, // boldness of that font: 300 light, 400 regular, 700 bold, 900 black
    text: FAMILY_GROTESK, // font of dates, captions and notes
    align: 'left', // side of titles: left or center
    dayWeight: 500, // boldness of dates
    dayScale: 1.3, // size of dates, 1 = usual
    weekdayColor: 'muted', // colour of weekday names, a palette key
  },
  title: {
    plate: 'plain', // shape behind the month name, plain = none
    color: 'ink', // colour of the month name, a palette key
  },
  layout: {
    showGridLines: true, // lines between dates
    photoGrayscale: true, // black-and-white photos
  },
  pages: { cover, month }, // functions above that lay out the pages
});
