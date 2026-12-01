export type WeekStartsOn = 0 | 1;

export interface CalendarDay {
  /** Day of month (1..31). For padding cells this is the day of the adjacent month. */
  date: number;
  /** Day of week with JS semantics: 0 = Sunday … 6 = Saturday. */
  dayOfWeek: number;
  /** True only when the day belongs to the rendered month. */
  isCurrentMonth: boolean;
  /** True for Saturday and Sunday. */
  isWeekend: boolean;
  /** True when this cell is today in local time. */
  isToday: boolean;
  /** ISO date (YYYY-MM-DD) for stable keys and event lookups. */
  iso: string;
  /** Year of the actual date shown (may differ for padding cells). */
  year: number;
  /** Zero-based month of the actual date shown (may be -1 or 12 for padding). */
  month: number;
}

export interface CalendarMonth {
  year: number;
  /** Zero-based month (0 = January). */
  month: number;
  /** Always `weekCount * 7` cells (42 by default). */
  days: CalendarDay[];
  weekLength: number;
  weekCount: number;
  weekStartsOn: WeekStartsOn;
}

export interface CalendarOptions {
  /** First column of the week. Default 1 (Monday). */
  weekStartsOn?: WeekStartsOn;
  /** Reference date for `isToday`; defaults to the current local date. */
  today?: Date;
  /** Number of week rows. Default 6 → 42 cells. */
  weeks?: number;
}

export interface YearCalendar {
  year: number;
  months: CalendarMonth[];
  weekStartsOn: WeekStartsOn;
}

export interface CalendarSpec {
  year: number;
  firstMonth: number;
  weekStartsOn: WeekStartsOn;
  highlightToday: boolean;
}
