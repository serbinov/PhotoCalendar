import { defineStyle } from './defineStyle';
import { FAMILY_BOOK, FAMILY_SERIF } from './fonts';
import { hairline, heightTo, isWide, lineOf, marginOf, monthTitle } from './kit';
import type { CoverPlan, MonthPlan, PlanInput } from './types';

/** Cinema / Widescreen Panorama style: cinematic letterbox photo + expansive readable planner grid */
const MONTH = {
  wide: {
    photoRight: 0.42,
    title: 0.082,
  },
  tall: {
    photoBottom: 0.36, // wide cinematic strip at the top
    titleTop: 0.382,
    title: 0.052,
  },
};

const COVER = {
  margin: 1.25,
  wide: {
    photoRight: 0.62,
    year: 0.2,
    caption: 0.045,
  },
  tall: {
    photoBottom: 0.68,
    photoBottomWithCaption: 0.64,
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
    ? { x: w * MONTH.wide.photoRight + m * 0.9, y, w: w * (1 - MONTH.wide.photoRight) - m * 1.9 }
    : { x: m, y: h * MONTH.tall.titleTop, w: w - m * 2 };

  const title = monthTitle(input, area, h * (wide ? MONTH.wide.title : MONTH.tall.title), {
    align: 'center',
    color: palette.ink,
  });

  const under = title.y + title.h + h * 0.01;
  const calendarY = under + h * 0.012;
  const gap = Math.max(h * 0.004, 0.8);

  return {
    photo,
    title,
    calendar: { x: area.x, y: calendarY, w: area.w, h: heightTo(calendarY, h - m) },
    shapes: [
      hairline(photo.x, photo.y - gap - 0.25, photo.w, palette.ink),
      hairline(photo.x, photo.y + photo.h + gap, photo.w, palette.ink),
      hairline(area.x, under, area.w, palette.accent),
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
      year: lineOf(x, yearY, width, size, { align: 'center', color: palette.accent }),
      caption: lineOf(x, yearY + size * 1.42, width, h * captionSize, {
        align: 'center',
        color: palette.ink,
        font: 'text',
      }),
      under: [],
      over: [hairline(x + width * 0.25, yearY + size * 1.25, width * 0.5, palette.line)],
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
  const yearY = photo.y + photo.h + h * 0.03;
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

export const cinemaStyle = defineStyle({
  id: 'cinema',
  emoji: '🎬',
  photo: '/photos/city-street.webp',
  palette: {
    bg: '#faf8f5', // warm silver-screen white
    surface: '#ffffff',
    ink: '#1c1c1e', // film charcoal
    muted: '#6e6d72',
    accent: '#a0640a', // golden amber highlight
    accentSoft: '#ebe7df',
    accent2: '#8f2433', // deep cinema burgundy
    line: '#d6d1c7',
    onAccent: '#ffffff',
  },
  type: {
    display: FAMILY_SERIF,
    displayWeight: 400,
    text: FAMILY_BOOK,
    align: 'center',
    dayWeight: 400,
    dayScale: 1.55,
    weekdayColor: 'accent',
  },
  title: {
    plate: 'plain',
    color: 'ink',
  },
  layout: {
    showGridLines: true,
    photoGrayscale: true,
  },
  yearHeading: 'accent',
  pages: { cover, month },
});
