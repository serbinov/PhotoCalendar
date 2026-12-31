import { defineStyle } from './defineStyle';
import { FAMILY_BOOK, FAMILY_SERIF } from './fonts';
import { hairline, heightTo, isWide, lineOf, marginOf, monthTitle } from './kit';
import type { CoverPlan, MonthPlan, PlanInput } from './types';

const MONTH = {
  wide: {
    photoRight: 0.55,
    title: 0.09,
  },
  tall: {
    photoBottom: 0.56,
    titleTop: 0.585,
    title: 0.056,
  },
};

const COVER = {
  wide: {
    photoRight: 0.6,
    year: 0.22,
    caption: 0.042,
  },
  tall: {
    photoBottom: 0.76,
    photoBottomWithCaption: 0.72,
    year: 0.115,
    caption: 0.028,
  },
};

function month(input: PlanInput): MonthPlan {
  const { w, h, top, palette } = input;
  const m = marginOf(input);
  const wide = isWide(input);

  // Full-bleed photo at the top, left and right edges
  const photo = wide
    ? { x: 0, y: 0, w: w * MONTH.wide.photoRight, h }
    : { x: 0, y: 0, w, h: h * MONTH.tall.photoBottom };

  const area = wide
    ? {
        x: w * MONTH.wide.photoRight + m * 1.1,
        y: Math.max(top, m),
        w: w * (1 - MONTH.wide.photoRight) - m * 2.1,
      }
    : { x: m, y: h * MONTH.tall.titleTop, w: w - m * 2 };

  const title = monthTitle(input, area, h * (wide ? MONTH.wide.title : MONTH.tall.title), {
    align: 'left',
    color: palette.ink,
  });

  const ruleY = title.y + title.h + h * 0.01;
  const shapes = [hairline(area.x, ruleY, area.w, palette.ink)];
  const calendarY = ruleY + h * 0.012;

  return {
    photo,
    title,
    calendar: { x: area.x, y: calendarY, w: area.w, h: heightTo(calendarY, h - m) },
    shapes,
  };
}

function cover(input: PlanInput): CoverPlan {
  const { w, h, palette, caption } = input;
  const m = marginOf(input);

  if (isWide(input)) {
    const { photoRight, year, caption: captionSize } = COVER.wide;
    const photo = { x: 0, y: 0, w: w * photoRight, h };
    const x = w * photoRight + m;
    const width = w - m - x;
    const size = Math.min(h * year, width / 2.4);
    const yearY = h * 0.5 - size * (caption ? 0.85 : 0.55);

    return {
      photo,
      year: lineOf(x, yearY, width, size, { align: 'left', color: palette.ink }),
      caption: lineOf(x, yearY + size * 1.35, width, h * captionSize, {
        align: 'left',
        color: palette.muted,
        font: 'text',
      }),
      under: [],
      over: [hairline(x, yearY + size * 1.16, width, palette.ink)],
    };
  }

  const { photoBottom, photoBottomWithCaption, year, caption: captionSize } = COVER.tall;
  const size = h * year;
  const photo = {
    x: 0,
    y: 0,
    w,
    h: h * (caption ? photoBottomWithCaption : photoBottom),
  };
  const yearY = photo.y + photo.h + h * 0.022;
  const captionY = yearY + size * 1.22;

  return {
    photo,
    year: lineOf(m, yearY, w - m * 2, size, { align: 'center', color: palette.ink }),
    caption: lineOf(m, captionY, w - m * 2, h * captionSize, {
      align: 'center',
      color: palette.muted,
      font: 'text',
    }),
    under: [],
    over: [],
  };
}

export const editorialStyle = defineStyle({
  id: 'editorial',
  emoji: '📰',
  photo: '/photos/city-street.webp',
  palette: {
    bg: '#ffffff',
    surface: '#f8f8f8',
    ink: '#111111',
    muted: '#666666',
    accent: '#c83228', // Vogue crimson
    accentSoft: '#f2f0ed',
    accent2: '#c83228',
    line: '#dcdcdc',
    onAccent: '#ffffff',
  },
  type: {
    display: FAMILY_SERIF,
    displayWeight: 700,
    text: FAMILY_BOOK,
    align: 'left',
    dateAlign: 'left',
    dayWeight: 400,
    dayScale: 1.45,
    weekdayColor: 'muted',
  },
  title: {
    plate: 'plain',
    color: 'ink',
  },
  yearHeading: 'ink',
  pages: { cover, month },
});
