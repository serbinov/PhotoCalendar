import { defineStyle } from './defineStyle';
import { FAMILY_BOOK, FAMILY_SERIF } from './fonts';
import { hairline, heightTo, isWide, lineOf, marginOf, monthTitle } from './kit';
import type { CoverPlan, MonthPlan, PlanInput } from './types';

const MONTH = {
  wide: {
    photoLeft: 0.48, // photo on the RIGHT side in landscape
    title: 0.08,
  },
  tall: {
    titleTop: 0.055,
    title: 0.048,
    photoTop: 0.135,
    photoBottom: 0.62,
  },
};

const COVER = {
  margin: 1.35,
  wide: {
    photoRight: 0.6,
    year: 0.19,
    caption: 0.045,
  },
  tall: {
    photoBottom: 0.76,
    photoBottomWithCaption: 0.72,
    year: 0.105,
    caption: 0.03,
  },
};

function month(input: PlanInput): MonthPlan {
  const { w, h, top, palette } = input;
  const m = marginOf(input);
  const wide = isWide(input);
  const y = Math.max(top, m);

  if (wide) {
    // Inverted landscape: calendar on the left, photo on the right
    const split = w * MONTH.wide.photoLeft;
    const area = { x: m, y, w: split - m * 1.8 };
    const photo = { x: split, y, w: w - split - m, h: h - m - y };
    const title = monthTitle(input, area, h * MONTH.wide.title, {
      align: 'left',
      color: palette.accent,
    });
    const under = title.y + title.h + h * 0.012;
    const calendarY = under + h * 0.012;

    return {
      photo,
      title,
      calendar: { x: area.x, y: calendarY, w: area.w, h: heightTo(calendarY, h - m) },
      shapes: [hairline(area.x, under, area.w, palette.accent2)],
    };
  }

  // Portrait: month header at the very top, then photo, then calendar
  const area = { x: m, y, w: w - m * 2 };
  const title = monthTitle(input, area, h * MONTH.tall.title, {
    align: 'center',
    color: palette.accent,
  });
  const lineY = title.y + title.h + h * 0.01;
  const photoY = lineY + h * 0.016;
  const photoBottom = h * MONTH.tall.photoBottom;
  const photo = { x: m, y: photoY, w: w - m * 2, h: photoBottom - photoY };
  const calendarY = photoBottom + h * 0.022;

  return {
    photo,
    title,
    calendar: { x: m, y: calendarY, w: w - m * 2, h: heightTo(calendarY, h - m) },
    shapes: [hairline(m + (w - m * 2) * 0.35, lineY, (w - m * 2) * 0.3, palette.accent2)],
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
      under: [],
      over: [hairline(x + width * 0.25, yearY + size * 1.25, width * 0.5, palette.accent2)],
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
  const yearY = photo.y + photo.h + h * 0.024;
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
    over: [],
  };
}

export const coastalStyle = defineStyle({
  id: 'coastal',
  emoji: '🌊',
  photo: '/photos/beach-sunset.webp',
  palette: {
    bg: '#f7f6f2', // warm sea-sand
    surface: '#ffffff',
    ink: '#172a3a', // deep navy ink
    muted: '#5c7285', // misty slate blue
    accent: '#1d4e68', // Atlantic indigo
    accentSoft: '#e4ecf0', // pale seafoam
    accent2: '#2d8a8a', // turquoise sea accent
    line: '#c9d6de',
    onAccent: '#ffffff',
  },
  type: {
    display: FAMILY_SERIF,
    displayWeight: 400,
    text: FAMILY_BOOK,
    align: 'center',
    dayWeight: 400,
    dayScale: 1.45,
    weekdayColor: 'accent2',
  },
  title: {
    plate: 'plain',
    color: 'accent',
  },
  yearHeading: 'accent',
  pages: { cover, month },
});
