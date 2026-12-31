import { defineStyle } from './defineStyle';
import { FAMILY_GROTESK } from './fonts';
import { hairline, heightTo, isWide, lineOf, marginOf, monthTitle } from './kit';
import type { CoverPlan, MonthPlan, PlanInput } from './types';

/** Swiss Grid / Bauhaus style: asymmetric modular block layout, bold sans-serif, strict left alignment */
const MONTH = {
  wide: {
    photoRight: 0.44,
    title: 0.095,
  },
  tall: {
    photoRight: 0.48,
    photoBottom: 0.44,
    title: 0.062,
  },
};

const COVER = {
  margin: 1.1,
  wide: {
    photoRight: 0.55,
    year: 0.23,
    caption: 0.044,
  },
  tall: {
    photoBottom: 0.72,
    photoBottomWithCaption: 0.68,
    year: 0.125,
    caption: 0.03,
  },
};

/** Width of an average letter of the heavy headings. */
const LETTER = 0.74;

function month(input: PlanInput): MonthPlan {
  const { w, h, top, palette } = input;
  const m = marginOf(input);
  const wide = isWide(input);
  const y = Math.max(top, m);

  if (wide) {
    const split = w * MONTH.wide.photoRight;
    const photo = { x: m, y, w: split - m, h: h - m - y };
    const area = { x: split + m, y, w: w - split - m * 2 };
    const title = monthTitle(
      input,
      area,
      h * MONTH.wide.title,
      {
        align: 'left',
        color: palette.ink,
      },
      LETTER,
    );
    const ruleY = title.y + title.h + h * 0.012;
    const calendarY = ruleY + h * 0.015;

    return {
      photo,
      title,
      calendar: { x: area.x, y: calendarY, w: area.w, h: heightTo(calendarY, h - m) },
      shapes: [
        hairline(area.x, ruleY, area.w, palette.ink),
        hairline(area.x, ruleY + h * 0.005, area.w * 0.35, palette.accent),
      ],
    };
  }

  // Portrait: square/modular photo in top-left, bold month title on top-right, full-width grid below
  const splitX = w * MONTH.tall.photoRight;
  const splitY = h * MONTH.tall.photoBottom;
  const photo = { x: m, y, w: splitX - m, h: splitY - y };
  const area = { x: splitX + m * 0.85, y, w: w - splitX - m * 1.85 };
  const title = monthTitle(
    input,
    area,
    h * MONTH.tall.title,
    {
      align: 'left',
      color: palette.ink,
    },
    LETTER,
  );

  const dividerY = splitY + h * 0.018;
  const calendarY = dividerY + h * 0.016;

  return {
    photo,
    title,
    calendar: { x: m, y: calendarY, w: w - m * 2, h: heightTo(calendarY, h - m) },
    shapes: [
      hairline(area.x, title.y + title.h + h * 0.01, area.w, palette.accent),
      hairline(m, dividerY, w - m * 2, palette.ink),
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
    const x = w * photoRight + m;
    const width = w - m - x;
    const size = Math.min(h * year, width / 2.8);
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
      over: [hairline(x, yearY + size * 1.15, width, palette.accent)],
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
  const captionY = yearY + size * 1.2;

  return {
    photo,
    year: lineOf(m, yearY, w - m * 2, size, { align: 'left', color: palette.ink }),
    caption: lineOf(m, captionY, w - m * 2, h * captionSize, {
      align: 'left',
      color: palette.muted,
      font: 'text',
    }),
    under: [],
    over: [hairline(m, yearY - h * 0.01, w - m * 2, palette.ink)],
  };
}

export const swissStyle = defineStyle({
  id: 'swiss',
  emoji: '🟥',
  photo: '/photos/architecture.webp',
  palette: {
    bg: '#f4f4f2', // gallery white
    surface: '#ffffff',
    ink: '#121212', // stark black
    muted: '#666666',
    accent: '#1d4ed8', // Bauhaus cobalt blue
    accentSoft: '#e5e7eb',
    accent2: '#e63329', // signal red for weekends
    line: '#d1d1cf',
    onAccent: '#ffffff',
  },
  type: {
    display: FAMILY_GROTESK,
    displayWeight: 900,
    text: FAMILY_GROTESK,
    align: 'left',
    dateAlign: 'left',
    dayWeight: 700,
    dayScale: 1.4,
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
