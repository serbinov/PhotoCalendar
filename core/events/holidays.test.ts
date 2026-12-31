import { describe, expect, it } from 'vitest';
import { PRINT_PROFILES } from '@/core/print/printProfiles';
import { buildStyledPages } from '@/core/templates/styles';
import type { EventItem } from '@/types';
import { holidaysOf, monthHolidayTheme, withHolidays } from './holidays';

const dateOf = (year: number, locale: 'ru' | 'en', name: string) => {
  const item = holidaysOf(year, locale).find((holiday) => holiday.name === name);
  return item ? `${item.day}.${item.month + 1}` : undefined;
};

describe('holidays', () => {
  it.each([
    [2027, '14.3', '2.5', '13.9', '17.10', '28.11'],
    [2028, '27.2', '16.4', '12.9', '15.10', '26.11'],
    [2029, '18.2', '8.4', '13.9', '21.10', '25.11'],
    [2030, '10.3', '28.4', '13.9', '20.10', '24.11'],
  ])('counts the Russian movable dates of %i', (year, pancakes, easter, coders, dad, mum) => {
    expect(dateOf(year, 'ru', 'Масленица')).toBe(pancakes);
    expect(dateOf(year, 'ru', 'Светлая Пасха')).toBe(easter);
    expect(dateOf(year, 'ru', 'День программиста')).toBe(coders);
    expect(dateOf(year, 'ru', 'День отца')).toBe(dad);
    expect(dateOf(year, 'ru', 'День матери')).toBe(mum);
  });

  it.each([
    [2027, '6.2', '28.3', '9.5', '20.6', '25.11'],
    [2028, '26.1', '16.4', '14.5', '18.6', '23.11'],
    [2029, '13.2', '1.4', '13.5', '17.6', '22.11'],
    [2030, '3.2', '21.4', '12.5', '16.6', '28.11'],
  ])('counts the English movable dates of %i', (year, lunar, easter, mum, dad, thanks) => {
    expect(dateOf(year, 'en', 'Lunar New Year')).toBe(lunar);
    expect(dateOf(year, 'en', 'Easter Sunday')).toBe(easter);
    expect(dateOf(year, 'en', "Mother's Day")).toBe(mum);
    expect(dateOf(year, 'en', "Father's Day")).toBe(dad);
    expect(dateOf(year, 'en', 'Thanksgiving Day')).toBe(thanks);
  });

  it('gives every month of every offered year a theme', () => {
    for (const locale of ['ru', 'en'] as const)
      for (let year = 2024; year <= 2030; year += 1)
        for (let month = 0; month < 12; month += 1)
          expect(monthHolidayTheme(year, month, locale)).toBeTruthy();
    expect(monthHolidayTheme(2027, 1, 'ru')).toBe('defender');
  });

  it('lets a holiday typed by hand replace ours on the same day', () => {
    const own: EventItem = {
      id: 'own',
      kind: 'holiday',
      label: 'Наша годовщина',
      date: { month: 0, day: 7 },
      repeatYearly: true,
      display: 'label',
    };
    const january = withHolidays([own], 2027, 'ru').filter(({ date }) => date.month === 0);
    expect(january.map(({ date, label }) => `${date.day} ${label}`)).toEqual([
      '1 Новый год',
      '7 Наша годовщина',
      '14 Старый Новый год',
      '25 Татьянин день',
    ]);
  });
});

describe('holidays style', () => {
  const january = (locale: 'ru' | 'en', hiddenHolidays?: string[]) =>
    buildStyledPages({
      profile: PRINT_PROFILES.find((profile) => profile.id === 'flip-a4-portrait-wall')!,
      styleId: 'holidays',
      year: 2027,
      firstMonth: 0,
      weekStartsOn: 1,
      locale,
      photos: [],
      hiddenHolidays,
    }).find((page) => page.month === 0)!.objects;

  it('names the holidays, rings their dates and colours the days off', () => {
    const objects = january('ru');
    expect(
      objects.flatMap((node) =>
        node.kind === 'text' && node.name === 'month-holiday-note' ? [node.text] : [],
      ),
    ).toEqual([
      '1 · Новый год',
      '7 · Рождество Христово',
      '14 · Старый Новый год',
      '25 · Татьянин день',
    ]);
    expect(objects.find((node) => node.kind === 'calendar')).toMatchObject({
      daysOff: [1, 7],
      highlightDays: [1, 7, 14, 25],
    });
  });

  it('follows the language of the calendar', () => {
    expect(
      january('en').some((node) => node.kind === 'text' && node.text.includes("New Year's")),
    ).toBe(true);
  });

  it('leaves out the holidays switched off by the user', () => {
    const objects = january('ru', ['orthodox-christmas', 'tatiana']);
    expect(objects.find((node) => node.kind === 'calendar')).toMatchObject({
      daysOff: [1],
      highlightDays: [1, 14],
    });
    expect(
      objects.filter((node) => node.kind === 'text' && node.name === 'month-holiday-note'),
    ).toHaveLength(2);
  });

  it('takes the picture of the month from the holidays left', () => {
    expect(monthHolidayTheme(2028, 1, 'en')).toBe('love');
    expect(monthHolidayTheme(2028, 1, 'en', ['valentine'])).toBeUndefined();
  });

  it.each(['ru', 'en'] as const)('gives every %s holiday its own id', (locale) => {
    for (let year = 2024; year <= 2030; year += 1) {
      const ids = holidaysOf(year, locale).map((item) => item.id);
      expect(new Set(ids).size).toBe(ids.length);
    }
  });
});
