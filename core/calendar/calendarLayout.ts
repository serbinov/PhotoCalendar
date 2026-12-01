import { generateCalendar, weekdayOrder } from '@/core/calendar/calendarEngine';
import type { CalendarMonth, WeekStartsOn } from '@/types/calendar';
import type { Locale } from '@/lib/locales';
import { monthName, weekdayShort } from '@/lib/dateFormat';

export interface CalendarLayoutMetrics {
  cols: number;
  rows: number;
  weekLength: number;
  dayCells: number;
}

export function gridMetrics(month: CalendarMonth): CalendarLayoutMetrics {
  return {
    cols: month.weekLength,
    rows: month.weekCount,
    weekLength: month.weekLength,
    dayCells: month.days.length,
  };
}

/** Header labels for the weekday row, ordered by the grid's first column. */
export function weekdayHeaders(weekStartsOn: WeekStartsOn, locale: Locale): string[] {
  return weekdayOrder(weekStartsOn).map((d) => weekdayShort(d, locale));
}

export function monthTitle(year: number, month: number, locale: Locale): string {
  const name = monthName(month, locale);
  const capitalized = name.charAt(0).toUpperCase() + name.slice(1);
  return `${capitalized} ${year}`;
}

export interface YearGridCell {
  month: number;
  monthTitle: string;
  calendar: CalendarMonth;
  col: number;
  row: number;
}

/**
 * Year-at-a-glance layout used by the poster and the year preview.
 * Default layout is 4 columns × 3 rows as in the customer example.
 */
export function buildYearGrid(
  year: number,
  options: {
    weekStartsOn?: WeekStartsOn;
    locale: Locale;
    cols?: number;
    rows?: number;
    today?: Date;
  },
): YearGridCell[] {
  const weekStartsOn = options.weekStartsOn ?? 1;
  const cols = options.cols ?? 4;
  const rows = options.rows ?? 3;
  if (cols * rows !== 12) {
    throw new RangeError(`Year grid ${cols}x${rows} does not fit 12 months`);
  }
  const cells: YearGridCell[] = [];
  for (let i = 0; i < 12; i += 1) {
    const calendar = generateCalendar(year, i, weekStartsOn, { today: options.today });
    cells.push({
      month: i,
      monthTitle: monthTitle(year, i, options.locale),
      calendar,
      col: i % cols,
      row: Math.floor(i / cols),
    });
  }
  return cells;
}

export function cellSizeMm(
  area: { w: number; h: number },
  month: CalendarMonth,
): { cellW: number; cellH: number } {
  return {
    cellW: area.w / month.weekLength,
    cellH: area.h / month.weekCount,
  };
}
