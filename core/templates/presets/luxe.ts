import { defineStyle } from './defineStyle';
import { FAMILY_BOOK, FAMILY_SERIF } from './fonts';
import { hairline, heightTo, isWide, lineOf, marginOf, monthTitle } from './kit';
import type { CoverPlan, MonthPlan, PlanInput } from './types';

const MONTH = {
  wide: {
    photoRight: 0.52,
    title: 0.085,
  },
  tall: {
    photoBottom: 0.53,
    titleTop: 0.553,
    title: 0.05,
  },
};

const COVER = {
  margin: 1.4,
  wide: {
    photoRight: 0.6,
    year: 0.2,
    caption: 0.045,
  },
  tall: {
    photoBottom: 0.77,
    photoBottomWithCaption: 0.73,
    year: 0.105,
    caption: 0.03,
  },
};

function month(input: PlanInput): MonthPlan {
  const { w, h, top, palette } = input;
  const m = marginOf(input) * 1.1;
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
    color: palette.accent,
  });

  const middle = title.y + title.h * 0.52;
  const gap = title.sizeMm * 0.4;
  const side = title.x - gap - area.x;
  const under = title.y + title.h + h * 0.012;

  const shapes =
    side > area.w * 0.14
      ? [
          hairline(area.x, middle, side, palette.accent),
          hairline(title.x + title.w + gap, middle, side, palette.accent),
        ]
      : [hairline(area.x, under, area.w, palette.accent)];

  const calendarY = under + h * 0.01;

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
        hairline(x + width * 0.3, yearY + size * 1.3, caption ? width * 0.4 : 0, palette.accent),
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
      hairline(m, yearY + size * 0.64, w * 0.5 - size * 1.5 - m, palette.accent),
      hairline(w * 0.5 + size * 1.5, yearY + size * 0.64, w * 0.5 - size * 1.5 - m, palette.accent),
    ],
  };
}

export const luxeStyle = defineStyle({
  id: 'luxe',
  emoji: '🥂',
  photo: '/photos/celebration.webp',
  palette: {
    bg: '#132620', // deep velvet emerald
    surface: '#1b342c',
    ink: '#f6f1e7', // warm ivory
    muted: '#9db0a8', // soft sage mist
    accent: '#d6b26e', // champagne gold
    accentSoft: '#223d34',
    accent2: '#e29578', // rose-gold for weekends
    line: '#325247',
    onAccent: '#132620',
  },
  type: {
    display: FAMILY_SERIF,
    displayWeight: 400,
    text: FAMILY_BOOK,
    align: 'center',
    dayWeight: 400,
    dayScale: 1.45,
    weekdayColor: 'accent',
  },
  title: {
    plate: 'plain',
    color: 'accent',
  },
  yearHeading: 'accent',
  pages: { cover, month },
});
