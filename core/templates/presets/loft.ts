import { defineStyle } from './defineStyle';
import { FAMILY_BOOK } from './fonts';
import { hairline, heightTo, isWide, lineOf, marginOf, monthTitle } from './kit';
import type { CoverPlan, MonthPlan, PlanInput } from './types';

const MONTH = {
  wide: {
    photoRight: 0.5,
    title: 0.082,
  },
  tall: {
    photoBottom: 0.52,
    titleTop: 0.545,
    title: 0.048,
  },
};

const COVER = {
  margin: 1.2,
  wide: {
    photoRight: 0.58,
    year: 0.21,
    caption: 0.044,
  },
  tall: {
    photoBottom: 0.75,
    photoBottomWithCaption: 0.71,
    year: 0.11,
    caption: 0.03,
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
    ? { x: w * MONTH.wide.photoRight + m, y, w: w * (1 - MONTH.wide.photoRight) - m * 2 }
    : { x: m, y: h * MONTH.tall.titleTop, w: w - m * 2 };

  const title = monthTitle(input, area, h * (wide ? MONTH.wide.title : MONTH.tall.title), {
    align: 'left',
    color: palette.accent,
  });

  const under = title.y + title.h + h * 0.01;
  const calendarY = under + h * 0.014;

  return {
    photo,
    title,
    calendar: { x: area.x, y: calendarY, w: area.w, h: heightTo(calendarY, h - m) },
    shapes: [hairline(area.x, under, area.w, palette.line)],
  };
}

function cover(input: PlanInput): CoverPlan {
  const { w, h, top, palette, caption } = input;
  const m = marginOf(input) * COVER.margin;
  const y = Math.max(top, m);

  if (isWide(input)) {
    const { photoRight, year, caption: captionSize } = COVER.wide;
    const photo = { x: m, y, w: w * photoRight - m, h: h - m - y };
    const x = w * photoRight + m;
    const width = w - m - x;
    const size = Math.min(h * year, width / 2.45);
    const yearY = h * 0.5 - size * (caption ? 0.85 : 0.55);

    return {
      photo,
      year: lineOf(x, yearY, width, size, { align: 'left', color: palette.accent }),
      caption: lineOf(x, yearY + size * 1.38, width, h * captionSize, {
        align: 'left',
        color: palette.ink,
        font: 'text',
      }),
      under: [],
      over: [hairline(x, yearY + size * 1.18, width, palette.line)],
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
  const yearY = photo.y + photo.h + h * 0.025;
  const captionY = yearY + size * 1.25;

  return {
    photo,
    year: lineOf(m, yearY, w - m * 2, size, { align: 'left', color: palette.accent }),
    caption: lineOf(m, captionY, w - m * 2, h * captionSize, {
      align: 'left',
      color: palette.ink,
      font: 'text',
    }),
    under: [],
    over: [],
  };
}

export const loftStyle = defineStyle({
  id: 'loft',
  emoji: '🧱',
  photo: '/photos/architecture.webp',
  palette: {
    bg: '#1c1d20', // dark concrete charcoal
    surface: '#26282c', // slate card
    ink: '#f0efe9', // crisp off-white numbers
    muted: '#8d9096', // industrial grey
    accent: '#d97742', // warm copper / rust
    accentSoft: '#2d2f34', // dark photo placeholder
    accent2: '#e8a856', // amber gold for weekends
    line: '#383b42', // subtle architectural grid
    onAccent: '#1c1d20',
  },
  type: {
    display: FAMILY_BOOK,
    displayWeight: 700,
    text: FAMILY_BOOK,
    align: 'left',
    dateAlign: 'left',
    dayWeight: 400,
    dayScale: 1.4,
    weekdayColor: 'muted',
  },
  title: {
    plate: 'plain',
    color: 'accent',
  },
  layout: {
    showGridLines: true,
  },
  yearHeading: 'accent',
  pages: { cover, month },
});
