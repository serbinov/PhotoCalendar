import type {
  CalendarDay,
  CalendarMonth,
  CalendarOptions,
  WeekStartsOn,
  YearCalendar,
} from '@/types/calendar';

export const WEEK_LENGTH = 7;
export const DEFAULT_WEEKS = 6;
export const CELL_COUNT = WEEK_LENGTH * DEFAULT_WEEKS;

const saturdayIndex = 6;

function toIso(year: number, month: number, day: number): string {
  const y = String(year).padStart(4, '0');
  const m = String(month + 1).padStart(2, '0');
  const d = String(day).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function startOfLocalDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

/** Number of days in a month, handling leap years. */
export function daysInMonth(year: number, month: number): number {
  return new Date(year, month + 1, 0).getDate();
}

export function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

/**
 * Generates a fixed 6×7 (42 cells) grid for a month.
 *
 * Design notes (deliberate corrections to the original spec sample):
 * - always exactly `weeks * 7` cells so the CSS grid and the year poster are stable;
 * - `dayOfWeek` is always the real weekday (`Date#getDay`), never the column index;
 * - `isWeekend` is derived from `dayOfWeek` for both padding and real days;
 * - padding cells carry the real adjacent-month date instead of "position in row".
 */
export function generateCalendar(
  year: number,
  month: number,
  weekStartsOn: WeekStartsOn = 1,
  options: Omit<CalendarOptions, 'weekStartsOn'> = {},
): CalendarMonth {
  if (!Number.isInteger(year)) throw new RangeError(`year must be an integer, got ${year}`);
  if (!Number.isInteger(month) || month < 0 || month > 11) {
    throw new RangeError(`month must be an integer in 0..11, got ${month}`);
  }
  if (weekStartsOn !== 0 && weekStartsOn !== 1) {
    throw new RangeError(`weekStartsOn must be 0 or 1, got ${weekStartsOn}`);
  }
  const weeks = options.weeks ?? DEFAULT_WEEKS;
  if (!Number.isInteger(weeks) || weeks < 4 || weeks > 6) {
    throw new RangeError(`weeks must be an integer in 4..6, got ${weeks}`);
  }

  const total = weeks * WEEK_LENGTH;
  const today = startOfLocalDay(options.today ?? new Date());
  const firstOfMonth = new Date(year, month, 1);
  const firstDayOfWeek = firstOfMonth.getDay();

  // Offset of the first day of the month inside the grid (0..6).
  const leading = (firstDayOfWeek - weekStartsOn + WEEK_LENGTH) % WEEK_LENGTH;

  // The grid starts on the first cell date; build all cells from that anchor.
  const startDate = new Date(year, month, 1 - leading);

  const days: CalendarDay[] = [];
  for (let i = 0; i < total; i += 1) {
    const current = new Date(
      startDate.getFullYear(),
      startDate.getMonth(),
      startDate.getDate() + i,
    );
    const cellYear = current.getFullYear();
    const cellMonth = current.getMonth();
    const cellDate = current.getDate();
    const dayOfWeek = current.getDay();
    const isCurrentMonth = cellYear === year && cellMonth === month;
    const isWeekend = dayOfWeek === 0 || dayOfWeek === saturdayIndex;
    const isToday =
      cellYear === today.getFullYear() &&
      cellMonth === today.getMonth() &&
      cellDate === today.getDate();

    days.push({
      date: cellDate,
      dayOfWeek,
      isCurrentMonth,
      isWeekend,
      isToday,
      iso: toIso(cellYear, cellMonth, cellDate),
      year: cellYear,
      // Keep padding months as -1/12 for easier reasoning in templates.
      month: cellMonth,
    });
  }

  return {
    year,
    month,
    days,
    weekLength: WEEK_LENGTH,
    weekCount: weeks,
    weekStartsOn,
  };
}

export function generateYear(
  year: number,
  weekStartsOn: WeekStartsOn = 1,
  options: Omit<CalendarOptions, 'weekStartsOn'> = {},
): YearCalendar {
  const months = Array.from({ length: 12 }, (_, m) =>
    generateCalendar(year, m, weekStartsOn, options),
  );
  return { year, months, weekStartsOn };
}

/** Number of Monday..Sunday weeks in a month (4..6). */
export function weeksInMonth(year: number, month: number, weekStartsOn: WeekStartsOn = 1): number {
  const total = daysInMonth(year, month);
  const firstDay = new Date(year, month, 1).getDay();
  const leading = (firstDay - weekStartsOn + WEEK_LENGTH) % WEEK_LENGTH;
  return Math.ceil((leading + total) / WEEK_LENGTH);
}

/** Rotates weekday labels array to match the grid column order. */
export function weekdayOrder(weekStartsOn: WeekStartsOn = 1): number[] {
  return Array.from({ length: WEEK_LENGTH }, (_, i) => (i + weekStartsOn) % WEEK_LENGTH);
}

/** Builds a lookup of all days that belong to the current month, indexed by day number. */
export function currentMonthDays(month: CalendarMonth): Map<number, CalendarDay> {
  const map = new Map<number, CalendarDay>();
  for (const day of month.days) {
    if (day.isCurrentMonth) map.set(day.date, day);
  }
  return map;
}

/** ISO date for a given year/month(0-based)/day, honouring local DST-safe construction. */
export function isoDate(year: number, month: number, day: number): string {
  const d = new Date(year, month, day);
  return toIso(d.getFullYear(), d.getMonth(), d.getDate());
}
