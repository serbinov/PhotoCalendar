import { defineStyle } from './defineStyle';
import { FAMILY_BOOK, FAMILY_SERIF } from './fonts';
import { hairline, heightTo, isWide, lineOf, marginOf, monthTitle } from './kit';
import type { CoverPlan, MonthPlan, PlanInput } from './types';

/** Newspaper Almanac style: masthead month banner at the very top with double rules + editorial grid */
const MONTH = {
  wide: {
    photoRight: 0.52,
    title: 0.088,
  },
  tall: {
    title: 0.056,
    photoBottom: 0.56,
  },
};

const COVER = {
  margin: 1.2,
  wide: {
    photoRight: 0.58,
    year: 0.21,
    caption: 0.045,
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

  if (wide) {
    const area = {
      x: w * MONTH.wide.photoRight + m * 0.9,
      y,
      w: w * (1 - MONTH.wide.photoRight) - m * 1.9,
    };
    const photo = { x: m, y, w: w * MONTH.wide.photoRight - m, h: h - m - y };
    const title = monthTitle(input, area, h * MONTH.wide.title, {
      align: 'center',
      color: palette.ink,
    });
    const r1 = title.y + title.h + h * 0.008;
    const r2 = r1 + Math.max(h * 0.004, 0.8);
    const calendarY = r2 + h * 0.012;

    return {
      photo,
      title,
      calendar: { x: area.x, y: calendarY, w: area.w, h: heightTo(calendarY, h - m) },
      shapes: [
        hairline(area.x, r1, area.w, palette.ink),
        hairline(area.x, r2, area.w, palette.accent),
      ],
    };
  }

  // Portrait: newspaper masthead banner across the full top of the page
  const area = { x: m, y: y + h * 0.008, w: w - m * 2 };
  const title = monthTitle(input, area, h * MONTH.tall.title, {
    align: 'center',
    color: palette.ink,
  });

  const topRule = y;
  const bottomRule1 = title.y + title.h + h * 0.008;
  const bottomRule2 = bottomRule1 + Math.max(h * 0.004, 0.8);
  const photoY = bottomRule2 + h * 0.014;
  const photoBottom = h * MONTH.tall.photoBottom;
  const photo = { x: m, y: photoY, w: w - m * 2, h: photoBottom - photoY };
  const calendarY = photoBottom + h * 0.018;

  return {
    photo,
    title,
    calendar: { x: m, y: calendarY, w: w - m * 2, h: heightTo(calendarY, h - m) },
    shapes: [
      hairline(m, topRule, w - m * 2, palette.ink),
      hairline(m, bottomRule1, w - m * 2, palette.ink),
      hairline(m, bottomRule2, w - m * 2, palette.accent),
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
    const size = Math.min(h * year, width / 2.3);
    const yearY = h * 0.5 - size * (caption ? 0.85 : 0.6);

    return {
      photo,
      year: lineOf(x, yearY, width, size, { align: 'center', color: palette.ink }),
      caption: lineOf(x, yearY + size * 1.42, width, h * captionSize, {
        align: 'center',
        color: palette.accent,
        font: 'text',
      }),
      under: [],
      over: [
        hairline(x, yearY - h * 0.01, width, palette.ink),
        hairline(x, yearY + size * 1.25, width, palette.ink),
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
    year: lineOf(m, yearY, w - m * 2, size, { align: 'center', color: palette.ink }),
    caption: lineOf(m, captionY, w - m * 2, h * captionSize, {
      align: 'center',
      color: palette.accent,
      font: 'text',
    }),
    under: [],
    over: [
      hairline(m, yearY - h * 0.008, w - m * 2, palette.ink),
      hairline(m, captionY + h * captionSize + h * 0.012, w - m * 2, palette.ink),
    ],
  };
}

export const almanacStyle = defineStyle({
  id: 'almanac',
  emoji: '🗞️',
  photo: '/photos/coffee-desk.webp',
  palette: {
    bg: '#f2efe8', // newsprint paper
    surface: '#faf8f2',
    ink: '#1a1918', // printer's carbon black
    muted: '#69665e',
    accent: '#a83228', // editorial brick red
    accentSoft: '#e6e1d6',
    accent2: '#a83228',
    line: '#c9c3b6',
    onAccent: '#ffffff',
  },
  type: {
    display: FAMILY_SERIF,
    displayWeight: 700,
    text: FAMILY_BOOK,
    align: 'center',
    dayWeight: 400,
    dayScale: 1.45,
    weekdayColor: 'accent',
  },
  title: {
    plate: 'plain',
    color: 'ink',
  },
  layout: {
    showGridLines: true,
  },
  yearHeading: 'ink',
  pages: { cover, month },
});
