import { defineStyle } from './defineStyle';
import { FAMILY_BOOK, FAMILY_SERIF } from './fonts';
import { heightTo, isWide, lineOf, marginOf, monthTitle, pageField, seasonOf } from './kit';
import type { CoverPlan, MonthPlan, PlanInput, ShapePlan } from './types';

/** Fern in winter, olive in spring, eucalyptus in summer, berries in autumn. */
const SEASON_SPRIG = ['sprigFern', 'sprigOlive', 'sprigEucalyptus', 'sprigBerry'] as const;

const COVER_SPRIG = 'sprigEucalyptus';

/** Shares of the sheet: `wide` is a landscape sheet, `tall` an upright or square one. */
const MONTH = {
  wide: {
    photoRight: 0.44, // right edge of the photo, share of sheet width
    title: 0.1, // letter height of the month name, share of sheet height; long names shrink to fit
  },
  tall: {
    photoLeft: 0.23, // left edge of the photo, share of sheet width
    photoBottom: 0.5, // bottom edge of the photo, share of sheet height
    titleTop: 0.535, // top of the month name, share of sheet height
    title: 0.058, // letter height of the month name, share of sheet height; long names shrink to fit
    sprig: 0.4, // height of the sprig, share of sheet height
  },
};

const COVER = {
  margin: 1.2, // outer margin against the usual one, 1 = usual
  wide: {
    photoLeft: 0.45, // left edge of the photo, share of sheet width
    year: 0.22, // letter height of the year, share of sheet height
    caption: 0.05, // letter height of the caption, share of sheet height
    sprig: 0.66, // height of the sprig, share of sheet height
  },
  tall: {
    photoLeft: 0.2, // left edge of the photo, share of sheet width
    year: 0.15, // letter height of the year, share of sheet height
    caption: 0.03, // letter height of the caption, share of sheet height
    sprig: 0.5, // height of the sprig, share of sheet height
  },
};

function month(input: PlanInput): MonthPlan {
  const { w, h, top, palette } = input;
  const m = marginOf(input);
  const wide = isWide(input);
  const { photoLeft, photoBottom, titleTop } = MONTH.tall;
  const photo = wide
    ? { x: 0, y: 0, w: w * MONTH.wide.photoRight, h }
    : { x: w * photoLeft, y: 0, w: w * (1 - photoLeft), h: h * photoBottom };
  const area = wide
    ? {
        x: w * MONTH.wide.photoRight + m * 1.5,
        y: Math.max(top, m),
        w: w * (1 - MONTH.wide.photoRight) - m * 2.5,
      }
    : { x: m, y: h * titleTop, w: w - m * 2 };
  const title = monthTitle(input, area, h * (wide ? MONTH.wide.title : MONTH.tall.title), {
    align: 'left',
    color: palette.ink,
  });
  const calendarY = title.y + title.h + h * 0.014;
  const sprigH = h * MONTH.tall.sprig;
  const sprigW = sprigH * 0.5;
  const sprig: ShapePlan = {
    shape: SEASON_SPRIG[seasonOf(input.month)]!,
    fill: palette.highlight ?? palette.muted,
    x: photo.x - sprigW * 0.62,
    y: photo.h - sprigH * 0.97,
    w: sprigW,
    h: sprigH,
    rotation: -5,
  };
  return {
    photo,
    title,
    calendar: { x: area.x, y: calendarY, w: area.w, h: heightTo(calendarY, h - m) },
    shapes: [],
    over: wide ? [] : [sprig],
  };
}

function cover(input: PlanInput): CoverPlan {
  const { w, h, top, palette, caption } = input;
  const m = marginOf(input) * COVER.margin;
  const fill = palette.highlight ?? palette.muted;
  const field = pageField(input, palette.bg);
  if (isWide(input)) {
    const { photoLeft, year, caption: captionSize, sprig } = COVER.wide;
    const photo = { x: w * photoLeft, y: 0, w: w * (1 - photoLeft), h };
    const width = photo.x - m * 2;
    const size = Math.min(h * year, width / 2.35);
    const sprigH = h * sprig;
    return {
      photo,
      year: lineOf(m, Math.max(top, m), width, size, { align: 'left', color: palette.ink }),
      caption: lineOf(m, h - m - h * 0.07, width * 0.8, h * captionSize, {
        align: 'left',
        color: palette.muted,
        font: 'text',
      }),
      under: [field],
      over: [
        {
          shape: COVER_SPRIG,
          fill,
          x: photo.x - sprigH * 0.27,
          y: h - sprigH * 0.94,
          w: sprigH * 0.5,
          h: sprigH,
          rotation: 6,
        },
      ],
    };
  }
  const { photoLeft, year, caption: captionSize, sprig } = COVER.tall;
  const size = Math.min(h * year, (w - m * 2) / 2.35);
  const captionH = caption ? h * 0.052 : 0;
  const yearY = h - m - size * 1.2 - captionH;
  const photo = { x: w * photoLeft, y: 0, w: w * (1 - photoLeft), h: yearY - h * 0.02 };
  const sprigH = h * sprig;
  return {
    photo,
    year: lineOf(m, yearY, w - m * 2, size, { align: 'left', color: palette.ink }),
    caption: lineOf(m, yearY + size * 1.2, w - m * 2, h * captionSize, {
      align: 'left',
      color: palette.muted,
      font: 'text',
    }),
    under: [field],
    over: [
      {
        shape: COVER_SPRIG,
        fill,
        x: photo.x - sprigH * 0.3,
        y: photo.h - sprigH * 0.98,
        w: sprigH * 0.5,
        h: sprigH,
        rotation: -4,
      },
    ],
  };
}

export const botanicalStyle = defineStyle({
  id: 'botanical', // key used in saved projects, do not change
  emoji: '🌿', // icon of the style, not printed
  photo: '/photos/minimal.webp', // sample photo, not used at the moment
  palette: {
    bg: '#1f3a2d', // page background
    surface: '#29483a', // cards on the page
    ink: '#f4eedd', // dates and main text
    muted: '#b3c4b0', // secondary text
    accent: '#e2c284', // main colour: year, headings, plate of the month name
    accentSoft: '#2f5141', // light tint: empty photo place, note cards
    accent2: '#e2c284', // weekends and events
    line: '#55745f', // rules and grid lines
    onAccent: '#1f3a2d', // text on top of the accent colour
    highlight: '#86a886', // second bright colour: sprigs
  },
  type: {
    display: FAMILY_SERIF, // font of the year, headings and month names
    displayWeight: 400, // boldness of that font: 300 light, 400 regular, 700 bold, 900 black
    text: FAMILY_BOOK, // font of dates, captions and notes
    align: 'left', // side of titles: left or center
    dayWeight: 400, // boldness of dates
    dayScale: 1.5, // size of dates, 1 = usual
    weekdayColor: 'muted', // colour of weekday names, a palette key
  },
  title: {
    plate: 'plain', // shape behind the month name, plain = none
    color: 'ink', // colour of the month name, a palette key
  },
  yearHeading: 'ink', // colour of headings on the year pages, a palette key
  pages: { cover, month }, // functions above that lay out the pages
});
