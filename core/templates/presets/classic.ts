import { defineStyle } from './defineStyle';
import { FAMILY_BOOK, FAMILY_SERIF } from './fonts';
import { hairline, heightTo, isWide, lineOf, marginOf, monthTitle } from './kit';
import type { CoverPlan, MonthPlan, PlanInput } from './types';

/** Shares of the sheet: `wide` is a landscape sheet, `tall` an upright or square one. */
const MONTH = {
  wide: {
    photoRight: 0.52, // right edge of the photo, share of sheet width
    title: 0.085, // letter height of the month name, share of sheet height; long names shrink to fit
  },
  tall: {
    photoBottom: 0.53, // bottom edge of the photo, share of sheet height
    titleTop: 0.553, // top of the month name, share of sheet height
    title: 0.05, // letter height of the month name, share of sheet height; long names shrink to fit
  },
};

const COVER = {
  margin: 1.35, // outer margin against the usual one, 1 = usual
  wide: {
    photoRight: 0.62, // right edge of the photo, share of sheet width
    year: 0.2, // letter height of the year, share of sheet height
    caption: 0.05, // letter height of the caption, share of sheet height
  },
  tall: {
    photoBottom: 0.77, // bottom edge of the photo, share of sheet height
    photoBottomWithCaption: 0.73, // the same when the cover has a caption
    year: 0.105, // letter height of the year, share of sheet height
    caption: 0.03, // letter height of the caption, share of sheet height
  },
};

function month(input: PlanInput): MonthPlan {
  const { w, h, top, palette } = input;
  const m = marginOf(input);
  const wide = isWide(input);
  const y = Math.max(top, m);
  const photo = wide
    ? { x: m, y, w: w * MONTH.wide.photoRight - m, h: h - m - y }
    : { x: m, y, w: w - m * 2, h: h * MONTH.tall.photoBottom - y };
  const area = wide
    ? { x: w * MONTH.wide.photoRight + m * 0.9, y, w: w * (1 - MONTH.wide.photoRight) - m * 1.9 }
    : { x: m, y: h * MONTH.tall.titleTop, w: w - m * 2 };
  const title = monthTitle(input, area, h * (wide ? MONTH.wide.title : MONTH.tall.title), {
    align: 'center',
    color: palette.ink,
  });
  const middle = title.y + title.h * 0.52;
  const gap = title.sizeMm * 0.35;
  const side = title.x - gap - area.x;
  const under = title.y + title.h + h * 0.012;
  const shapes =
    side > area.w * 0.14
      ? [
          hairline(area.x, middle, side, palette.line),
          hairline(title.x + title.w + gap, middle, side, palette.line),
        ]
      : [hairline(area.x, under, area.w, palette.line)];
  const calendarY = under + h * 0.008;
  return {
    photo,
    title,
    calendar: { x: area.x, y: calendarY, w: area.w, h: heightTo(calendarY, h - m) },
    shapes,
  };
}

function cover(input: PlanInput): CoverPlan {
  const { w, h, top, palette, caption } = input;
  const m = marginOf(input) * COVER.margin;
  const y = Math.max(top, m);
  if (isWide(input)) {
    const { photoRight, year, caption: captionSize } = COVER.wide;
    const photo = { x: m, y, w: w * photoRight - m, h: h - m - y };
    const x = w * photoRight + m * 0.8;
    const width = w - m - x;
    const size = Math.min(h * year, width / 2.35);
    const yearY = h * 0.5 - size * (caption ? 0.85 : 0.6);
    return {
      photo,
      year: lineOf(x, yearY, width, size, { align: 'center', color: palette.accent }),
      caption: lineOf(x, yearY + size * 1.45, width, h * captionSize, {
        align: 'center',
        color: palette.ink,
        font: 'text',
      }),
      under: [],
      over: [
        hairline(x + width * 0.36, yearY + size * 1.3, caption ? width * 0.28 : 0, palette.line),
      ],
    };
  }
  const { photoBottom, photoBottomWithCaption, year, caption: captionSize } = COVER.tall;
  const size = h * year;
  const photo = {
    x: m,
    y,
    w: w - m * 2,
    h: h * (caption ? photoBottomWithCaption : photoBottom) - y,
  };
  const yearY = photo.y + photo.h + h * 0.022;
  const captionY = yearY + size * 1.24;
  return {
    photo,
    year: lineOf(m, yearY, w - m * 2, size, { align: 'center', color: palette.accent }),
    caption: lineOf(m, captionY, w - m * 2, h * captionSize, {
      align: 'center',
      color: palette.ink,
      font: 'text',
    }),
    under: [],
    over: [
      hairline(m, yearY + size * 0.64, w * 0.5 - size * 1.5 - m, palette.line),
      hairline(w * 0.5 + size * 1.5, yearY + size * 0.64, w * 0.5 - size * 1.5 - m, palette.line),
    ],
  };
}

export const classicStyle = defineStyle({
  id: 'classic', // key used in saved projects, do not change
  emoji: '✨', // icon of the style, not printed
  photo: '/photos/family.webp', // sample photo, not used at the moment
  palette: {
    bg: '#fbf8f2', // page background
    surface: '#ffffff', // cards on the page
    ink: '#1e1b1c', // dates and main text
    muted: '#6b6162', // secondary text
    accent: '#7a2843', // main colour: year, headings, plate of the month name
    accentSoft: '#efe6da', // light tint: empty photo place, note cards
    accent2: '#7a2843', // weekends and events
    line: '#cfc3b2', // rules and grid lines
    onAccent: '#ffffff', // text on top of the accent colour
  },
  type: {
    display: FAMILY_SERIF, // font of the year, headings and month names
    displayWeight: 400, // boldness of that font: 300 light, 400 regular, 700 bold, 900 black
    text: FAMILY_BOOK, // font of dates, captions and notes
    align: 'center', // side of titles: left or center
    dayWeight: 400, // boldness of dates
    dayScale: 1.5, // size of dates, 1 = usual
    weekdayColor: 'accent', // colour of weekday names, a palette key
  },
  title: {
    plate: 'plain', // shape behind the month name, plain = none
    color: 'ink', // colour of the month name, a palette key
  },
  yearHeading: 'ink', // colour of headings on the year pages, a palette key
  pages: { cover, month }, // functions above that lay out the pages
});
