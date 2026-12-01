import { describe, expect, it } from 'vitest';
import {
  CELL_COUNT,
  currentMonthDays,
  daysInMonth,
  generateCalendar,
  generateYear,
  isLeapYear,
  isoDate,
  weekdayOrder,
  weeksInMonth,
} from './calendarEngine';

const ref = new Date(2026, 11, 1);

describe('generateCalendar — fixed 42-cell grid', () => {
  it('always returns 42 cells, regardless of weekStartsOn or month length', () => {
    const cases: Array<[number, number]> = [
      [2027, 0],
      [2027, 1],
      [2027, 4],
      [2027, 11],
      [2026, 1],
      [2024, 1],
      [2000, 1],
    ];
    for (const [year, month] of cases) {
      for (const weekStartsOn of [0, 1] as const) {
        const result = generateCalendar(year, month, weekStartsOn, { today: ref });
        expect(result.days).toHaveLength(CELL_COUNT);
        expect(result.days).toHaveLength(42);
        expect(result.weekCount).toBe(6);
        expect(result.weekLength).toBe(7);
      }
    }
  });

  it('does not leak previous-year days into January of the following year', () => {
    const jan = generateCalendar(2027, 0, 1, { today: ref });
    expect(jan.days[0]?.iso.startsWith('2026-12-')).toBe(true);
  });

  it('keeps dayOfWeek consistent between padding and real days', () => {
    const may = generateCalendar(2027, 4, 1, { today: ref });
    may.days.forEach((day, index) => {
      const column = index % 7;
      const expected = (column + 1) % 7;
      expect(day.dayOfWeek).toBe(expected);
    });
  });

  it('computes isWeekend from the real weekday for padding and real cells alike', () => {
    const feb = generateCalendar(2027, 1, 1, { today: ref });
    feb.days.forEach((day) => {
      expect(day.isWeekend).toBe(day.dayOfWeek === 0 || day.dayOfWeek === 6);
    });
    const padRows = feb.days.filter((d) => !d.isCurrentMonth);
    expect(padRows.length).toBeGreaterThan(0);
    expect(padRows.some((d) => d.isWeekend)).toBe(true);
  });

  it('marks exactly the days of the month as current', () => {
    const month = generateCalendar(2027, 1, 1, { today: ref });
    const current = month.days.filter((d) => d.isCurrentMonth);
    expect(current).toHaveLength(28);
    expect(current[0]?.date).toBe(1);
    expect(current.at(-1)?.date).toBe(28);
    expect(month.days.filter((d) => !d.isCurrentMonth)).toHaveLength(42 - 28);
  });

  it('starts the grid on Monday when weekStartsOn=1 and Sunday when 0', () => {
    // 2027-02-01 is a Monday.
    const monday = generateCalendar(2027, 1, 1, { today: ref });
    expect(monday.days[0]?.dayOfWeek).toBe(1);
    expect(monday.days[0]?.iso).toBe('2027-02-01');

    const sunday = generateCalendar(2027, 1, 0, { today: ref });
    expect(sunday.days[0]?.dayOfWeek).toBe(0);
    expect(sunday.days[0]?.iso).toBe('2027-01-31');
  });

  it('supports variable week count rows (5 weeks for February 2027)', () => {
    const four = generateCalendar(2027, 1, 1, { today: ref, weeks: 4 });
    expect(four.days).toHaveLength(28);
    const five = generateCalendar(2027, 1, 1, { today: ref, weeks: 5 });
    expect(five.days).toHaveLength(35);
    expect(five.days.filter((d) => d.isCurrentMonth)).toHaveLength(28);
  });

  it('flags today correctly without shifting by timezone', () => {
    const month = generateCalendar(2027, 4, 1, { today: new Date(2027, 4, 12, 23, 59) });
    const todayCells = month.days.filter((d) => d.isToday);
    expect(todayCells).toHaveLength(1);
    expect(todayCells[0]?.iso).toBe('2027-05-12');
    expect(todayCells[0]?.isCurrentMonth).toBe(true);
  });

  it('does not mark today for a different year', () => {
    const month = generateCalendar(2028, 4, 1, { today: new Date(2027, 4, 12) });
    expect(month.days.some((d) => d.isToday)).toBe(false);
  });

  it('rejects invalid arguments', () => {
    expect(() => generateCalendar(2027, 12)).toThrow(RangeError);
    expect(() => generateCalendar(2027, -1)).toThrow(RangeError);
    expect(() => generateCalendar(Number.NaN, 0)).toThrow(RangeError);
    expect(() => generateCalendar(2027, 0, 2 as 0)).toThrow(RangeError);
    expect(() => generateCalendar(2027, 0, 1, { weeks: 7 })).toThrow(RangeError);
  });

  it('produces serializable ISO keys unique across the whole grid', () => {
    const month = generateCalendar(2027, 0, 1, { today: ref });
    const isos = month.days.map((d) => d.iso);
    expect(new Set(isos).size).toBe(42);
    for (const iso of isos) expect(iso).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
});

describe('calendar helpers', () => {
  it('detects leap years', () => {
    expect(isLeapYear(2024)).toBe(true);
    expect(isLeapYear(2027)).toBe(false);
    expect(isLeapYear(2000)).toBe(true);
    expect(isLeapYear(1900)).toBe(false);
  });

  it('counts days in a month', () => {
    expect(daysInMonth(2027, 1)).toBe(28);
    expect(daysInMonth(2024, 1)).toBe(29);
    expect(daysInMonth(2027, 0)).toBe(31);
  });

  it('includes Feb 29 as a current day in leap years', () => {
    const feb = generateCalendar(2024, 1, 1, { today: ref });
    expect(feb.days.filter((d) => d.isCurrentMonth)).toHaveLength(29);
    expect(currentMonthDays(feb).get(29)?.iso).toBe('2024-02-29');
  });

  it('computes weeks in a month', () => {
    expect(weeksInMonth(2027, 1, 1)).toBe(4);
    expect(weeksInMonth(2027, 4, 1)).toBe(6);
  });

  it('rotates weekday order', () => {
    expect(weekdayOrder(1)).toEqual([1, 2, 3, 4, 5, 6, 0]);
    expect(weekdayOrder(0)).toEqual([0, 1, 2, 3, 4, 5, 6]);
  });

  it('builds ISO dates safely', () => {
    expect(isoDate(2027, 0, 5)).toBe('2027-01-05');
    expect(isoDate(2027, 11, 31)).toBe('2027-12-31');
  });

  it('generates twelve months for a year', () => {
    const year = generateYear(2027, 1, { today: ref });
    expect(year.months).toHaveLength(12);
    expect(year.months.every((m) => m.days.length === 42)).toBe(true);
    expect(year.months.map((m) => m.month)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
  });
});
