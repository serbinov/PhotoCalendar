import { defineStyle } from './defineStyle';
import { FAMILY_BOOK, FAMILY_SERIF } from './fonts';
import { hairline, heightTo, isWide, lineOf, marginOf, monthTitle } from './kit';
import type { CoverPlan, MonthPlan, PlanInput, Rect, ShapePlan, StylePalette } from './types';

/** Botanical Herbarium / Museum Archive style: wide passe-partout margins around a smaller specimen photo */
const MONTH = {
  wide: {
    photoRight: 0.5,
    title: 0.075,
  },
  tall: {
    photoBottom: 0.52,
    titleTop: 0.555,
    title: 0.046,
  },
};

const COVER = {
  margin: 1.6,
  wide: {
    photoRight: 0.58,
    year: 0.18,
    caption: 0.042,
  },
  tall: {
    photoBottom: 0.74,
    photoBottomWithCaption: 0.7,
    year: 0.095,
    caption: 0.028,
  },
};

/** Museum mat: a thin frame around the photo at an even distance. */
function mat(photo: Rect, pad: number, palette: StylePalette): ShapePlan[] {
  const frame = (gap: number, fill: string): ShapePlan => ({
    shape: 'rect',
    fill,
    x: photo.x - gap,
    y: photo.y - gap,
    w: photo.w + gap * 2,
    h: photo.h + gap * 2,
  });
  return [frame(pad + 0.25, palette.line), frame(pad, palette.surface)];
}

function month(input: PlanInput): MonthPlan {
  const { w, h, top, palette } = input;
  const m = marginOf(input) * 1.25;
  const wide = isWide(input);
  const y = Math.max(top, m);

  // Extra museum passe-partout inset around the photo
  const inset = m * 0.9;
  const photo = wide
    ? {
        x: m + inset,
        y: y + inset,
        w: w * MONTH.wide.photoRight - m - inset * 2,
        h: h - m - y - inset * 2,
      }
    : {
        x: m + inset * 1.4,
        y: y + inset * 0.6,
        w: w - (m + inset * 1.4) * 2,
        h: h * MONTH.tall.photoBottom - y - inset * 1.2,
      };

  const area = wide
    ? { x: w * MONTH.wide.photoRight + m * 0.8, y, w: w * (1 - MONTH.wide.photoRight) - m * 1.8 }
    : { x: m, y: h * MONTH.tall.titleTop, w: w - m * 2 };

  const title = monthTitle(input, area, h * (wide ? MONTH.wide.title : MONTH.tall.title), {
    align: 'center',
    color: palette.accent,
  });

  const under = title.y + title.h + h * 0.012;
  const calendarY = under + h * 0.014;
  const framePad = h * 0.008;

  return {
    photo,
    title,
    calendar: { x: area.x, y: calendarY, w: area.w, h: heightTo(calendarY, h - m) },
    shapes: [
      ...mat(photo, framePad, palette),
      hairline(area.x + area.w * 0.2, under, area.w * 0.6, palette.accent2),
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
      over: [hairline(x + width * 0.3, yearY + size * 1.28, width * 0.4, palette.accent2)],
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

export const herbariumStyle = defineStyle({
  id: 'herbarium',
  emoji: '🌿',
  photo: '/photos/field-flowers.webp',
  palette: {
    bg: '#f6f3eb', // unbleached cotton archive paper
    surface: '#fcfaf5',
    ink: '#26382e', // deep forest moss
    muted: '#6e8075',
    accent: '#2c4738', // botanical evergreen
    accentSoft: '#e6ebe3',
    accent2: '#9d611e', // warm ochre for weekends
    line: '#c4cfc7',
    onAccent: '#ffffff',
  },
  type: {
    display: FAMILY_SERIF,
    displayWeight: 400,
    text: FAMILY_BOOK,
    align: 'center',
    dayWeight: 400,
    dayScale: 1.4,
    weekdayColor: 'accent2',
  },
  title: {
    plate: 'plain',
    color: 'accent',
  },
  yearHeading: 'accent',
  pages: { cover, month },
});
