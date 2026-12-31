import type { HolidayTheme } from '@/core/events/holidays';
import { defineStyle } from './defineStyle';
import { FAMILY_BOOK, FAMILY_SERIF } from './fonts';
import { hairline, heightTo, isWide, lineOf, marginOf, monthTitle } from './kit';
import type { CoverPlan, MonthPlan, PlanInput, ShapePlan, StylePalette } from './types';

/** Shares of the sheet: `wide` is a landscape sheet, `tall` an upright or square one. */
const MONTH = {
  wide: {
    photoRight: 0.5, // right edge of the photo, share of sheet width
    title: 0.08, // letter height of the month name, share of sheet height; long names shrink to fit
  },
  tall: {
    photoBottom: 0.5, // bottom edge of the photo, share of sheet height
    titleTop: 0.525, // top of the month name, share of sheet height
    title: 0.048, // letter height of the month name, share of sheet height; long names shrink to fit
  },
};

const COVER = {
  margin: 1.35, // outer margin against the usual one, 1 = usual
  wide: {
    photoRight: 0.6, // right edge of the photo, share of sheet width
    year: 0.2, // letter height of the year, share of sheet height
    caption: 0.046, // letter height of the caption, share of sheet height
  },
  tall: {
    photoBottom: 0.76, // bottom edge of the photo, share of sheet height
    photoBottomWithCaption: 0.72, // the same when the cover has a caption
    year: 0.105, // letter height of the year, share of sheet height
    caption: 0.03, // letter height of the caption, share of sheet height
  },
};

type Picture = [shape: ShapePlan['shape'], color: 'accent' | 'highlight'];

/** Picture beside the month name and its palette colour. */
const PICTURE: Record<HolidayTheme, Picture> = {
  newyear: ['holidayTree', 'accent'],
  christmas: ['holidayTree', 'accent'],
  love: ['holidayHeart', 'accent'],
  family: ['holidayHeart', 'accent'],
  defender: ['holidayStar', 'accent'],
  women: ['holidayTulip', 'accent'],
  space: ['holidayRocket', 'accent'],
  easter: ['holidayEgg', 'accent'],
  victory: ['holidayFirework', 'accent'],
  autumn: ['holidayLeaf', 'accent'],
  halloween: ['holidayPumpkin', 'highlight'],
  thanksgiving: ['holidayLeaf', 'highlight'],
  summer: ['holidaySun', 'highlight'],
  default: ['holidaySun', 'highlight'],
};

/** Draws the picture with its right edge at `right`, standing on `bottom`. */
function holidayPicture(
  theme: HolidayTheme,
  right: number,
  bottom: number,
  size: number,
  palette: StylePalette,
): ShapePlan[] {
  const [shape, color] = PICTURE[theme];
  const picture: ShapePlan = {
    shape,
    fill: palette[color] ?? palette.accent,
    x: right - size,
    y: bottom - size,
    w: size,
    h: size,
  };
  if (shape !== 'holidayTree') return [picture];
  const star = size * 0.24;
  return [
    picture,
    {
      shape: 'holidayStar',
      fill: palette.highlight ?? palette.accent2,
      x: right - (size + star) / 2,
      y: bottom - size - star * 0.45,
      w: star,
      h: star,
    },
  ];
}

function month(input: PlanInput): MonthPlan {
  const { w, h, top, palette, holiday } = input;
  const m = marginOf(input);
  const wide = isWide(input);
  const y = Math.max(top, m);
  const photo = wide
    ? { x: m, y, w: w * MONTH.wide.photoRight - m, h: h - m - y }
    : { x: m, y, w: w - m * 2, h: h * MONTH.tall.photoBottom - y };
  const area = wide
    ? { x: w * MONTH.wide.photoRight + m * 0.9, y, w: w * (1 - MONTH.wide.photoRight) - m * 1.9 }
    : { x: m, y: h * MONTH.tall.titleTop, w: w - m * 2 };
  const wanted = h * (wide ? MONTH.wide.title : MONTH.tall.title);
  const title = monthTitle(input, { ...area, w: area.w - wanted * 1.5 }, wanted, {
    align: 'left',
    color: palette.accent,
  });
  const under = title.y + title.h + h * 0.01;
  const calendarY = under + h * 0.01;
  const picture = holiday
    ? holidayPicture(holiday, area.x + area.w, under - h * 0.006, title.h * 1.02, palette)
    : [];
  return {
    photo,
    title,
    calendar: { x: area.x, y: calendarY, w: area.w, h: heightTo(calendarY, h - m) },
    shapes: [hairline(area.x, under, area.w, palette.line), ...picture],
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
    const size = Math.min(h * year, width / 2.4);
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
      over: [
        hairline(x + width * 0.25, yearY + size * 1.24, width * 0.5, palette.accent2),
        hairline(
          x + width * 0.35,
          yearY + size * 1.3,
          width * 0.3,
          palette.highlight ?? palette.line,
        ),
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
  const side = w * 0.5 - size * 1.5 - m;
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
      hairline(m, yearY + size * 0.64, side, palette.accent2),
      hairline(w * 0.5 + size * 1.5, yearY + size * 0.64, side, palette.accent2),
    ],
  };
}

export const holidaysStyle = defineStyle({
  id: 'holidays', // key used in saved projects, do not change
  emoji: '🎉', // icon of the style, not printed
  photo: '/photos/celebration.webp', // sample photo, not used at the moment
  palette: {
    bg: '#fffcf7', // warm festive cream
    surface: '#ffffff',
    ink: '#222026', // deep charcoal
    muted: '#6e6a75',
    accent: '#b8293d', // festive crimson
    accentSoft: '#faecee', // soft blush placeholder
    accent2: '#d9534f', // bright holiday red for dates and weekends
    line: '#e3d7d2',
    onAccent: '#ffffff',
    highlight: '#e6a12e', // warm festive gold
  },
  type: {
    display: FAMILY_SERIF,
    displayWeight: 700,
    text: FAMILY_BOOK,
    align: 'left',
    dayWeight: 400,
    dayScale: 1.45,
    weekdayColor: 'accent',
  },
  title: {
    plate: 'plain',
    color: 'accent',
  },
  layout: {
    showGridLines: true,
    outlineEvents: true, // ring around every holiday
  },
  yearHeading: 'accent',
  holidays: true, // prints the holidays of the year
  pages: { cover, month },
});
