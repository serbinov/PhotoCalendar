'use client';

import type { CalendarDay, WeekStartsOn } from '@/types/calendar';
import type { Locale } from '@/lib/locales';
import { weekdayShort } from '@/lib/dateFormat';
import { weekdayOrder } from '@/core/calendar/calendarEngine';
import { cn } from '@/lib/utils';
import type { CalendarTheme } from '@/core/templates/calendarThemes';

export interface CalendarDayCellProps {
  day: CalendarDay;
  isToday?: boolean;
  theme: CalendarTheme;
  showAdjacentDays?: boolean;
  compact?: boolean;
}

export function CalendarDayCell({
  day,
  isToday,
  theme,
  showAdjacentDays = true,
  compact = false,
}: CalendarDayCellProps) {
  if (!day.isCurrentMonth && !showAdjacentDays) {
    return <div aria-hidden className="pcs-cal-day pcs-cal-day--empty" />;
  }
  const highlightToday = isToday && day.isToday;
  const color = !day.isCurrentMonth
    ? theme.mutedColor
    : highlightToday
      ? theme.todayColor
      : day.isWeekend
        ? theme.weekendColor
        : theme.dayColor;
  return (
    <div
      className={cn(
        'pcs-cal-day',
        compact && 'pcs-cal-day--compact',
        !day.isCurrentMonth && 'pcs-cal-day--muted',
        highlightToday && 'pcs-cal-day--today',
      )}
      style={{ color }}
      data-iso={day.iso}
      data-current-month={day.isCurrentMonth}
      data-weekend={day.isWeekend}
      data-today={highlightToday ? 'true' : undefined}
      aria-label={day.iso}
      title={day.iso}
    >
      <span className="pcs-cal-day__num">{day.date}</span>
    </div>
  );
}

export interface CalendarGridProps {
  title: string;
  days: CalendarDay[];
  weekStartsOn: WeekStartsOn;
  locale: Locale;
  theme: CalendarTheme;
  variant?: 'month' | 'year';
  highlightToday?: boolean;
  showGridLines?: boolean;
  showAdjacentDays?: boolean;
  className?: string;
  headerFont?: string;
}

export function CalendarGrid({
  title,
  days,
  weekStartsOn,
  locale,
  theme,
  variant = 'month',
  highlightToday = true,
  showGridLines = false,
  showAdjacentDays = true,
  className,
  headerFont,
}: CalendarGridProps) {
  const headers = weekdayOrder(weekStartsOn).map((d) => weekdayShort(d, locale));
  return (
    <div
      className={cn('pcs-cal-grid', variant === 'year' && 'pcs-cal-grid--year', className)}
      style={{
        ['--cal-grid-line' as string]: showGridLines ? theme.gridLineColor : 'transparent',
      }}
    >
      <div className="pcs-cal-grid__header" style={{ color: theme.headerColor, fontFamily: headerFont }}>
        {title}
      </div>
      <div className="pcs-cal-grid__days" role="grid" aria-label={title}>
        <div className="pcs-cal-grid__weekdays" role="row" aria-hidden>
          {headers.map((label, index) => (
            <div
              key={`${label}-${index}`}
              className="pcs-cal-weekday"
              style={{ color: theme.mutedColor, fontFamily: headerFont }}
            >
              {label}
            </div>
          ))}
        </div>
        {days.map((day, index) => (
          <CalendarDayCell
            key={day.iso + index}
            day={day}
            isToday={highlightToday}
            theme={theme}
            showAdjacentDays={showAdjacentDays}
            compact={variant === 'year'}
          />
        ))}
      </div>
    </div>
  );
}