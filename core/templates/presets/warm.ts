import { defineStyle } from './defineStyle';
import { FAMILY_BOOK } from './fonts';
import { heightTo, isWide, lineOf, marginOf, monthTitle } from './kit';
import type { CoverPlan, MonthPlan, PhotoPlan, PlanInput } from './types';

/** Shares of the sheet: `wide` is a landscape sheet, `tall` an upright or square one. */
const MONTH = {
  /** Diameter against the shorter side of the photo. */
  sun: 0.27,
  wide: {
    photoRight: 0.46, // right edge of the photo, share of sheet width
    title: 0.1, // letter height of the month name, share of sheet height; long names shrink to fit
  },
  tall: {
    photoBottom: 0.52, // bottom edge of the photo, share of sheet height
    titleTop: 0.542, // top of the month name, share of sheet height
    title: 0.056, // letter height of the month name, share of sheet height; long names shrink to fit
  },
};

const COVER = {
  margin: 1.2, // outer margin against the usual one, 1 = usual
  /** Diameter against the photo width. */
  sun: 0.36,
  wide: {
    photoLeft: 0.47, // left edge of the photo, share of sheet width
    photoWidth: 0.44, // width of the photo, share of sheet width
    photoTop: 0.09, // top edge of the photo, share of sheet height
    year: 0.24, // letter height of the year, share of sheet height
    caption: 0.052, // letter height of the caption, share of sheet height
  },
  tall: {
    yearTop: 0.035, // top of the year, share of sheet height
    year: 0.135, // letter height of the year, share of sheet height
    caption: 0.03, // letter height of the caption, share of sheet height
  },
};

function month(input: PlanInput): MonthPlan {
  const { w, h, top, palette } = input;
  const m = marginOf(input);
  const wide = isWide(input);
  const y = Math.max(top, m * 0.9);
  const photo: PhotoPlan = wide
    ? { x: m, y, w: w * MONTH.wide.photoRight - m, h: h - y, arch: true }
    : {
        x: m,
        y,
        w: w - m * 2,
        h: h * MONTH.tall.photoBottom - y,
        arch: true,
        radiusMm: Math.min(w, h) * 0.02,
      };
  const area = wide
    ? {
        x: w * MONTH.wide.photoRight + m,
        y: y + h * 0.02,
        w: w * (1 - MONTH.wide.photoRight) - m * 2,
      }
    : { x: m, y: h * MONTH.tall.titleTop, w: w - m * 2 };
  const title = monthTitle(input, area, h * (wide ? MONTH.wide.title : MONTH.tall.title), {
    align: 'left',
    color: palette.accent,
  });
  const calendarY = title.y + title.h + h * 0.012;
  const sun = Math.min(photo.w, photo.h) * MONTH.sun;
  return {
    photo,
    title,
    calendar: { x: area.x, y: calendarY, w: area.w, h: heightTo(calendarY, h - m) },
    shapes: [
      {
        shape: 'ellipse',
        fill: palette.highlight ?? palette.accent,
        x: photo.x + photo.w - sun * 0.98,
        y,
        w: sun,
        h: sun,
      },
    ],
  };
}

function cover(input: PlanInput): CoverPlan {
  const { w, h, top, palette, caption } = input;
  const m = marginOf(input) * COVER.margin;
  const sunFill = palette.highlight ?? palette.accent;
  if (isWide(input)) {
    const { photoLeft, photoWidth, photoTop, year, caption: captionSize } = COVER.wide;
    const photoY = Math.max(top, h * photoTop);
    const photo = { x: w * photoLeft, y: photoY, w: w * photoWidth, h: h - photoY, arch: true };
    const width = photo.x - m * 1.8;
    const size = Math.min(h * year, width / 2.35);
    const yearY = h * 0.5 - size * 0.7;
    const sun = photo.w * COVER.sun;
    return {
      photo,
      year: lineOf(m, yearY, width, size, { align: 'left', color: palette.accent }),
      caption: lineOf(m, yearY + size * 1.25, width, h * captionSize, {
        align: 'left',
        color: palette.ink,
        font: 'text',
      }),
      under: [
        {
          shape: 'ellipse',
          fill: sunFill,
          x: photo.x + photo.w - sun * 0.72,
          y: photo.y,
          w: sun,
          h: sun,
        },
      ],
      over: [],
    };
  }
  const { yearTop, year, caption: captionSize } = COVER.tall;
  const size = Math.min(h * year, (w - m * 2) / 2.35);
  const yearY = Math.max(top, h * yearTop);
  const photoY = yearY + size * 1.24 + (caption ? h * 0.062 : h * 0.02);
  const photo = { x: m * 1.7, y: photoY, w: w - m * 3.4, h: h - photoY, arch: true };
  const sun = photo.w * COVER.sun;
  return {
    photo,
    year: lineOf(m, yearY, w - m * 2, size, { align: 'center', color: palette.accent }),
    caption: lineOf(m, yearY + size * 1.2, w - m * 2, h * captionSize, {
      align: 'center',
      color: palette.ink,
      font: 'text',
    }),
    under: [
      {
        shape: 'ellipse',
        fill: sunFill,
        x: photo.x + photo.w - sun * 0.82,
        y: photo.y + h * 0.012,
        w: sun,
        h: sun,
      },
    ],
    over: [],
  };
}

export const warmStyle = defineStyle({
  id: 'warm', // key used in saved projects, do not change
  emoji: '☀️', // icon of the style, not printed
  photo: '/photos/travel.webp', // sample photo, not used at the moment
  palette: {
    bg: '#f4eadc', // page background
    surface: '#fffaf2', // cards on the page
    ink: '#43302a', // dates and main text
    muted: '#80675a', // secondary text
    accent: '#b4532f', // main colour: year, headings, plate of the month name
    accentSoft: '#ead4ba', // light tint: empty photo place, note cards
    accent2: '#b4532f', // weekends and events
    line: '#d9c2a6', // rules and grid lines
    onAccent: '#fff8ef', // text on top of the accent colour
    highlight: '#e3a94f', // second bright colour: sun
  },
  type: {
    display: FAMILY_BOOK, // font of the year, headings and month names
    displayWeight: 500, // boldness of that font: 300 light, 400 regular, 700 bold, 900 black
    text: FAMILY_BOOK, // font of dates, captions and notes
    align: 'left', // side of titles: left or center
    dayWeight: 500, // boldness of dates
    dayScale: 1.5, // size of dates, 1 = usual
    weekdayColor: 'muted', // colour of weekday names, a palette key
  },
  title: {
    plate: 'plain', // shape behind the month name, plain = none
    color: 'accent', // colour of the month name, a palette key
  },
  smallPhoto: { arch: true }, // small photos on the year pages have an arched top
  pages: { cover, month }, // functions above that lay out the pages
});
