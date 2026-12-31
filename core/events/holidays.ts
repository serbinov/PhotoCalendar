import type { Locale } from '@/lib/locales';
import type { EventItem } from '@/types';

export type HolidayTheme =
  | 'newyear'
  | 'love'
  | 'defender'
  | 'women'
  | 'space'
  | 'easter'
  | 'victory'
  | 'summer'
  | 'family'
  | 'autumn'
  | 'halloween'
  | 'thanksgiving'
  | 'christmas'
  | 'default';

export interface HolidayItem {
  /** Kept in projects to remember the holidays switched off; do not change. */
  id: string;
  /** 0-based, as everywhere in the calendar. */
  month: number;
  day: number;
  name: string;
  theme: HolidayTheme;
  isDayOff?: boolean;
}

type FixedHoliday = Omit<HolidayItem, 'month'>;

/** The same date every year, January first. */
const FIXED: Record<Locale, FixedHoliday[][]> = {
  ru: [
    [
      { id: 'new-year', day: 1, name: 'Новый год', theme: 'newyear', isDayOff: true },
      {
        id: 'orthodox-christmas',
        day: 7,
        name: 'Рождество Христово',
        theme: 'christmas',
        isDayOff: true,
      },
      { id: 'old-new-year', day: 14, name: 'Старый Новый год', theme: 'newyear' },
      { id: 'tatiana', day: 25, name: 'Татьянин день', theme: 'default' },
    ],
    [
      { id: 'valentine', day: 14, name: 'День всех влюблённых', theme: 'love' },
      {
        id: 'defender',
        day: 23,
        name: 'День защитника Отечества',
        theme: 'defender',
        isDayOff: true,
      },
    ],
    [{ id: 'women', day: 8, name: 'Международный женский день', theme: 'women', isDayOff: true }],
    [{ id: 'cosmonautics', day: 12, name: 'День космонавтики', theme: 'space' }],
    [
      { id: 'labour', day: 1, name: 'Праздник Весны и Труда', theme: 'summer', isDayOff: true },
      { id: 'victory', day: 9, name: 'День Победы', theme: 'victory', isDayOff: true },
    ],
    [
      { id: 'children', day: 1, name: 'День защиты детей', theme: 'summer' },
      { id: 'russia', day: 12, name: 'День России', theme: 'summer', isDayOff: true },
    ],
    [{ id: 'family', day: 8, name: 'День семьи, любви и верности', theme: 'family' }],
    [{ id: 'flag', day: 22, name: 'День Государственного флага', theme: 'default' }],
    [{ id: 'knowledge', day: 1, name: 'День знаний', theme: 'autumn' }],
    [{ id: 'teacher', day: 5, name: 'День учителя', theme: 'autumn' }],
    [{ id: 'unity', day: 4, name: 'День народного единства', theme: 'autumn', isDayOff: true }],
    [{ id: 'new-year-eve', day: 31, name: 'Канун Нового года', theme: 'newyear' }],
  ],
  en: [
    [{ id: 'new-year', day: 1, name: "New Year's Day", theme: 'newyear', isDayOff: true }],
    [{ id: 'valentine', day: 14, name: "Valentine's Day", theme: 'love' }],
    [{ id: 'patrick', day: 17, name: "St. Patrick's Day", theme: 'summer' }],
    [{ id: 'earth', day: 22, name: 'Earth Day', theme: 'summer' }],
    [{ id: 'labour', day: 1, name: "International Workers' Day", theme: 'summer' }],
    [{ id: 'solstice', day: 21, name: 'Summer Solstice', theme: 'summer' }],
    [{ id: 'independence', day: 4, name: 'Independence Day (US)', theme: 'victory' }],
    [{ id: 'youth', day: 12, name: 'International Youth Day', theme: 'summer' }],
    [{ id: 'peace', day: 21, name: 'International Day of Peace', theme: 'autumn' }],
    [{ id: 'halloween', day: 31, name: 'Halloween', theme: 'halloween' }],
    [{ id: 'veterans', day: 11, name: 'Remembrance / Veterans Day', theme: 'autumn' }],
    [
      { id: 'christmas', day: 25, name: 'Christmas Day', theme: 'christmas', isDayOff: true },
      { id: 'new-year-eve', day: 31, name: "New Year's Eve", theme: 'newyear' },
    ],
  ],
};

/** Follows the moon, so it is listed rather than counted: 0-based month and day. */
const LUNAR_NEW_YEAR: Record<number, readonly [number, number]> = {
  2024: [1, 10],
  2025: [0, 29],
  2026: [1, 17],
  2027: [1, 6],
  2028: [0, 26],
  2029: [1, 13],
  2030: [1, 3],
};

/** Western Easter, the anonymous Gregorian algorithm. */
export function westernEaster(year: number): Date {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor((8 * b + 13) / 25);
  const h = (19 * a + b - Math.floor(b / 4) - d + 15) % 30;
  const l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - (c % 4)) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const n = h + l - 7 * m + 114;
  return new Date(year, Math.floor(n / 31) - 1, (n % 31) + 1);
}

/** Orthodox Easter in the civil calendar; the 13 days hold from 1900 to 2099. */
export function orthodoxEaster(year: number): Date {
  const d = (19 * (year % 19) + 15) % 30;
  const e = (2 * (year % 4) + 4 * (year % 7) - d + 34) % 7;
  const n = d + e + 114;
  return new Date(year, Math.floor(n / 31) - 1, (n % 31) + 1 + 13);
}

function shifted(date: Date, days: number): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
}

/** The given weekday (0 is Sunday) counted from the start of the month, or the last one. */
function weekdayOf(year: number, month: number, weekday: number, count: number | 'last'): Date {
  if (count === 'last') {
    const end = new Date(year, month + 1, 0);
    return shifted(end, -((end.getDay() - weekday + 7) % 7));
  }
  const start = new Date(year, month, 1);
  return shifted(start, ((weekday - start.getDay() + 7) % 7) + (count - 1) * 7);
}

function movable(year: number, locale: Locale): HolidayItem[] {
  const on = (
    date: Date,
    id: string,
    name: string,
    theme: HolidayTheme,
    isDayOff = false,
  ): HolidayItem => ({
    id,
    month: date.getMonth(),
    day: date.getDate(),
    name,
    theme,
    ...(isDayOff ? { isDayOff } : {}),
  });
  if (locale === 'ru') {
    const easter = orthodoxEaster(year);
    return [
      on(shifted(easter, -49), 'maslenitsa', 'Масленица', 'summer'),
      on(easter, 'orthodox-easter', 'Светлая Пасха', 'easter', true),
      on(new Date(year, 0, 256), 'programmer', 'День программиста', 'space'),
      on(weekdayOf(year, 9, 0, 3), 'father', 'День отца', 'family'),
      on(weekdayOf(year, 10, 0, 'last'), 'mother', 'День матери', 'family'),
    ];
  }
  const lunar = LUNAR_NEW_YEAR[year];
  return [
    ...(lunar ? [on(new Date(year, ...lunar), 'lunar-new-year', 'Lunar New Year', 'newyear')] : []),
    on(westernEaster(year), 'easter', 'Easter Sunday', 'easter', true),
    on(weekdayOf(year, 4, 0, 2), 'mother', "Mother's Day", 'family'),
    on(weekdayOf(year, 5, 0, 3), 'father', "Father's Day", 'family'),
    on(weekdayOf(year, 10, 4, 4), 'thanksgiving', 'Thanksgiving Day', 'thanksgiving', true),
  ];
}

/** Holidays of the year in the language of the calendar, in date order. */
export function holidaysOf(year: number, locale: Locale): HolidayItem[] {
  const fixed = FIXED[locale].flatMap((items, month) => items.map((item) => ({ ...item, month })));
  return [...fixed, ...movable(year, locale)].sort((a, b) => a.month - b.month || a.day - b.day);
}

/** What the picture of the month is about: its first day off, or else its first holiday. */
export function monthHolidayTheme(
  year: number,
  month: number,
  locale: Locale,
  hidden: readonly string[] = [],
): HolidayTheme | undefined {
  const items = holidaysOf(year, locale).filter(
    (item) => item.month === month && !hidden.includes(item.id),
  );
  return (items.find((item) => item.isDayOff) ?? items[0])?.theme;
}

/** The list as calendar events; a holiday the user typed for the same day replaces ours. */
export function withHolidays(
  events: EventItem[],
  year: number,
  locale: Locale,
  hidden: readonly string[] = [],
): EventItem[] {
  const own = events.filter((event) => event.kind === 'holiday');
  const taken = new Set(own.map(({ date }) => `${date.month}-${date.day}`));
  const listed = holidaysOf(year, locale)
    .filter(({ id, month, day }) => !hidden.includes(id) && !taken.has(`${month}-${day}`))
    .map(({ id, month, day, name, isDayOff }): EventItem => ({
      id: `holiday-${id}`,
      kind: 'holiday',
      label: name,
      date: { month, day },
      repeatYearly: false,
      display: 'label',
      icon: 'none',
      ...(isDayOff ? { dayOff: true } : {}),
    }));
  return [
    ...events.filter((event) => event.kind !== 'holiday'),
    ...[...own, ...listed].sort((a, b) => a.date.month - b.date.month || a.date.day - b.date.day),
  ];
}
