import type { Locale } from './locales';

const MONTHS = {
  ru: [
    'январь',
    'февраль',
    'март',
    'апрель',
    'май',
    'июнь',
    'июль',
    'август',
    'сентябрь',
    'октябрь',
    'ноябрь',
    'декабрь',
  ],
  en: [
    'January',
    'February',
    'March',
    'April',
    'May',
    'June',
    'July',
    'August',
    'September',
    'October',
    'November',
    'December',
  ],
} as const;

const MONTHS_GENITIVE = {
  ru: [
    'января',
    'февраля',
    'марта',
    'апреля',
    'мая',
    'июня',
    'июля',
    'августа',
    'сентября',
    'октября',
    'ноября',
    'декабря',
  ],
  en: MONTHS.en,
} as const;

const MONTHS_SHORT = {
  ru: ['янв', 'фев', 'мар', 'апр', 'май', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'],
  en: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
} as const;

const WEEKDAYS_SHORT = {
  ru: ['вс', 'пн', 'вт', 'ср', 'чт', 'пт', 'сб'],
  en: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
} as const;

const WEEKDAYS_LONG = {
  ru: ['воскресенье', 'понедельник', 'вторник', 'среда', 'четверг', 'пятница', 'суббота'],
  en: ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'],
} as const;

export function monthName(
  month: number,
  locale: Locale,
  style: 'nominative' | 'genitive' = 'nominative',
): string {
  const list = style === 'genitive' ? MONTHS_GENITIVE[locale] : MONTHS[locale];
  return list[month] ?? '';
}

export function monthNameCapitalized(month: number, locale: Locale): string {
  const name = monthName(month, locale);
  return name.charAt(0).toUpperCase() + name.slice(1);
}

export function monthNameShort(month: number, locale: Locale): string {
  return MONTHS_SHORT[locale][month] ?? '';
}

export function weekdayShort(dayOfWeek: number, locale: Locale): string {
  return WEEKDAYS_SHORT[locale][dayOfWeek] ?? '';
}

export function weekdayLong(dayOfWeek: number, locale: Locale): string {
  return WEEKDAYS_LONG[locale][dayOfWeek] ?? '';
}

export function formatDate(
  day: number,
  month: number,
  year: number | undefined,
  locale: Locale,
): string {
  const name = monthName(month, locale, 'genitive');
  if (locale === 'ru') {
    return year ? `${day} ${name} ${year}` : `${day} ${name}`;
  }
  return year
    ? `${monthNameCapitalized(month, locale)} ${day}, ${year}`
    : `${monthNameCapitalized(month, locale)} ${day}`;
}

export type PluralCategory = 'zero' | 'one' | 'few' | 'many' | 'other';
type PluralForms = Record<PluralCategory, string>;

export function pluralCategory(count: number, locale: Locale): PluralCategory {
  if (locale === 'ru') {
    const n = Math.abs(count) % 100;
    const n1 = n % 10;
    if (n > 10 && n < 20) return 'many';
    if (n1 === 1) return 'one';
    if (n1 >= 2 && n1 <= 4) return 'few';
    return 'many';
  }
  return count === 1 ? 'one' : 'other';
}

/** Picks a localized plural form (ru/en rules, 0..N). */
export function pluralize(count: number, forms: PluralForms, locale: Locale): string {
  return forms[pluralCategory(count, locale)];
}
