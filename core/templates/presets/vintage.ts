import { defineStyle } from './defineStyle';
import { FAMILY_SERIF } from './fonts';
import { hairline, heightTo, isWide, lineOf, marginOf, monthTitle } from './kit';
import type { CoverPlan, MonthPlan, PlanInput } from './types';

const MONTH = {
  wide: {
    photoRight: 0.52,
    title: 0.08,
  },
  tall: {
    photoBottom: 0.54,
    titleTop: 0.562,
    title: 0.048,
  },
};

const COVER = {
  margin: 1.4,
  wide: {
    photoRight: 0.6,
    year: 0.19,
    caption: 0.045,
  },
  tall: {
    photoBottom: 0.76,
    photoBottomWithCaption: 0.72,
    year: 0.1,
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
    color: palette.ink,
  });

  const under = title.y + title.h + h * 0.01;
  const under2 = under + h * 0.005;
  const calendarY = under2 + h * 0.012;

  return {
    photo,
    title,
    calendar: { x: area.x, y: calendarY, w: area.w, h: heightTo(calendarY, h - m) },
    shapes: [
      hairline(area.x, under, area.w, palette.line),
      hairline(area.x + area.w * 0.25, under2, area.w * 0.5, palette.accent2),
    ],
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
      over: [hairline(x + width * 0.2, yearY + size * 1.28, width * 0.6, palette.line)],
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
    over: [
      hairline(m, yearY + size * 0.64, w * 0.5 - size * 1.5 - m, palette.line),
      hairline(w * 0.5 + size * 1.5, yearY + size * 0.64, w * 0.5 - size * 1.5 - m, palette.line),
    ],
  };
}

export const vintageStyle = defineStyle({
  id: 'vintage',
  emoji: '🎞️',
  photo: '/photos/vineyard.webp',
  palette: {
    bg: '#f2ead8', // aged parchment paper
    surface: '#faf6ec',
    ink: '#362b21', // dark sepia ink
    muted: '#7a6b59', // faded brown
    accent: '#8c4a27', // warm burnt sienna
    accentSoft: '#e4d8c0', // antique cream
    accent2: '#6b7042', // muted vintage olive
    line: '#c7b89c', // archival rule
    onAccent: '#faf6ec',
  },
  type: {
    display: FAMILY_SERIF,
    displayWeight: 400,
    text: FAMILY_SERIF,
    align: 'center',
    dayWeight: 400,
    dayScale: 1.45,
    weekdayColor: 'accent',
  },
  title: {
    plate: 'plain',
    color: 'ink',
  },
  yearHeading: 'accent',
  pages: { cover, month },
});
