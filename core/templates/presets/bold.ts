import { defineStyle } from './defineStyle';
import { FAMILY_GROTESK } from './fonts';
import { heightTo, isWide, lineOf, marginOf, monthTitle, pageField } from './kit';
import type { CoverPlan, MonthPlan, PlanInput } from './types';

/** Shares of the sheet: `wide` is a landscape sheet, `tall` an upright or square one. */
const MONTH = {
  wide: {
    photoRight: 0.4, // right edge of the photo, share of sheet width
    title: 0.13, // letter height of the month name, share of sheet height; long names shrink to fit
  },
  tall: {
    photoBottom: 0.38, // bottom edge of the photo, share of sheet height
    title: 0.064, // letter height of the month name, share of sheet height; long names shrink to fit
  },
};

const COVER = {
  wide: {
    photoLeft: 0.54, // left edge of the photo, share of sheet width
    year: 0.42, // letter height of the year, share of sheet height
    caption: 0.052, // letter height of the caption, share of sheet height
  },
  tall: {
    year: 0.3, // letter height of the year, share of sheet height
    caption: 0.034, // letter height of the caption, share of sheet height
  },
};

/** Width of an average letter: the heavy font is wider than the rest. */
const LETTER = 0.76;

function month(input: PlanInput): MonthPlan {
  const { w, h, top, palette } = input;
  const m = marginOf(input);
  if (isWide(input)) {
    const split = w * MONTH.wide.photoRight;
    const area = { x: split + m, y: Math.max(top, m), w: w - split - m * 2 };
    const title = monthTitle(
      input,
      { x: m, y: 0, w: split - m * 2 },
      h * MONTH.wide.title,
      { align: 'left', color: palette.onAccent },
      LETTER,
    );
    const bandH = title.h + m * 1.2;
    title.y = h - bandH + m * 0.6;
    return {
      photo: { x: 0, y: 0, w: split, h: h - bandH },
      title,
      plate: { x: 0, y: h - bandH, w: split, h: bandH },
      calendar: { ...area, h: heightTo(area.y, h - m) },
      shapes: [],
    };
  }
  const title = monthTitle(
    input,
    { x: m, y: 0, w: w * 0.82 - m },
    h * MONTH.tall.title,
    { align: 'left', color: palette.onAccent },
    LETTER,
  );
  const photoH = h * MONTH.tall.photoBottom;
  const bandH = title.h + h * 0.022;
  title.y = photoH + h * 0.011;
  const year = lineOf(w * 0.8, 0, w * 0.2 - m, title.sizeMm * 0.36, {
    align: 'right',
    color: palette.onAccent,
    weight: 700,
  });
  year.y = title.y + title.sizeMm * 0.98 - year.sizeMm;
  const calendarY = photoH + bandH + h * 0.014;
  return {
    photo: { x: 0, y: 0, w, h: photoH },
    title,
    year,
    calendar: { x: m, y: calendarY, w: w - m * 2, h: heightTo(calendarY, h - m * 0.7) },
    plate: { x: 0, y: photoH, w, h: bandH },
    shapes: [],
  };
}

function cover(input: PlanInput): CoverPlan {
  const { w, h, top, palette, caption } = input;
  const m = marginOf(input);
  const field = pageField(input, palette.accent);
  if (isWide(input)) {
    const { photoLeft, year, caption: captionSize } = COVER.wide;
    const width = w * photoLeft - m * 2;
    const size = Math.min(h * year, width / 2.72);
    return {
      photo: { x: w * photoLeft, y: 0, w: w * (1 - photoLeft), h },
      year: lineOf(m, Math.max(top, m * 0.6), width, size, {
        align: 'left',
        color: palette.onAccent,
      }),
      caption: lineOf(m, h - m - h * 0.065, width, h * captionSize, {
        align: 'left',
        color: palette.onAccent,
        weight: 700,
      }),
      under: [field],
      over: [],
    };
  }
  const { year, caption: captionSize } = COVER.tall;
  const size = Math.min(h * year, (w - m * 2) / 2.72);
  const captionH = caption ? h * 0.055 : 0;
  const yearY = h - m * 0.7 - size * 1.12 - captionH;
  return {
    photo: { x: 0, y: 0, w, h: yearY + size * 0.18 },
    year: lineOf(m, yearY, w - m * 2, size, { align: 'left', color: palette.onAccent }),
    caption: lineOf(m, yearY + size * 1.12, w - m * 2, h * captionSize, {
      align: 'left',
      color: palette.onAccent,
      weight: 700,
    }),
    under: [field],
    over: [],
  };
}

export const boldStyle = defineStyle({
  id: 'bold', // key used in saved projects, do not change
  emoji: '🎉', // icon of the style, not printed
  photo: '/photos/art.webp', // sample photo, not used at the moment
  palette: {
    bg: '#ffffff', // page background
    surface: '#ffffff', // cards on the page
    ink: '#141414', // dates and main text
    muted: '#5c5c5c', // secondary text
    accent: '#e5341d', // main colour: year, headings, plate of the month name
    accentSoft: '#fbded8', // light tint: empty photo place, note cards
    accent2: '#e5341d', // weekends and events
    line: '#141414', // rules and grid lines
    onAccent: '#ffffff', // text on top of the accent colour
  },
  type: {
    display: FAMILY_GROTESK, // font of the year, headings and month names
    displayWeight: 900, // boldness of that font: 300 light, 400 regular, 700 bold, 900 black
    text: FAMILY_GROTESK, // font of dates, captions and notes
    align: 'left', // side of titles: left or center
    dayWeight: 900, // boldness of dates
    dayScale: 3, // size of dates, 1 = usual
    weekdayScale: 0.36, // size of weekday names against dates
  },
  title: {
    plate: 'bar', // shape behind the month name, plain = none
    color: 'onAccent', // colour of the month name, a palette key
  },
  pages: { cover, month }, // functions above that lay out the pages
});
