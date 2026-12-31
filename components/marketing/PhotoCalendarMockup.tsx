'use client';

import { generateCalendar, weekdayOrder } from '@/core/calendar/calendarEngine';
import { useT } from '@/components/ui/I18nProvider';
import { monthNameCapitalized, weekdayShort } from '@/lib/dateFormat';
import type { Locale } from '@/lib/locales';
import type { LibraryPhoto } from '@/lib/photoLibrary';
import { cn } from '@/lib/utils';
import { AssetImage } from './AssetImage';

export interface PhotoCalendarMockupProps {
  photo: LibraryPhoto;
  month?: number;
  year?: number;
  locale?: Locale;
  variant?: 'portrait' | 'landscape' | 'square' | 'side';
  className?: string;
  eager?: boolean;
  holes?: boolean;
}

const PHOTO_FLEX: Record<NonNullable<PhotoCalendarMockupProps['variant']>, string> = {
  portrait: 'flex-[7]',
  landscape: 'flex-[5]',
  square: 'flex-[6]',
  side: 'flex-[11]',
};

export function PhotoCalendarMockup({
  photo,
  month = 0,
  year = 2027,
  locale: localeProp,
  variant = 'portrait',
  className,
  eager = false,
  holes = true,
}: PhotoCalendarMockupProps) {
  const { locale: uiLocale } = useT();
  const locale: Locale = localeProp ?? uiLocale;
  const calendar = generateCalendar(year, month, 1);
  const headers = weekdayOrder(1).map((day) => weekdayShort(day, locale));
  const title = monthNameCapitalized(month, locale);

  return (
    <div
      className={cn(
        'relative flex h-full w-full overflow-hidden rounded-xl bg-white ring-1 ring-black/5',
        variant === 'side' ? 'flex-row' : 'flex-col',
        className,
      )}
    >
      <div className={cn('relative min-h-0 min-w-0 overflow-hidden', PHOTO_FLEX[variant])}>
        <AssetImage
          src={photo.src}
          alt={locale === 'ru' ? photo.alt : photo.altEn}
          eager={eager}
          className="h-full w-full object-cover"
        />
        {holes ? (
          <div className="absolute inset-x-0 top-0 flex justify-center gap-2 py-1">
            {Array.from({ length: 8 }).map((_, i) => (
              <span key={i} className="h-1 w-1 rounded-full bg-white/85 ring-1 ring-black/10" />
            ))}
          </div>
        ) : null}
        <span className="absolute left-2 top-2 rounded-full bg-white/90 px-2 py-0.5 text-[9px] font-extrabold tracking-wide text-[#7a2843] shadow-sm">
          {year}
        </span>
      </div>

      <div
        className={cn(
          'flex min-h-0 min-w-0 flex-col overflow-hidden bg-white px-2 pb-1.5 pt-1',
          variant === 'side' ? 'flex-[10] justify-center' : 'flex-[5]',
        )}
      >
        <div className="flex items-baseline justify-between">
          <span className="text-[9px] font-extrabold uppercase tracking-[0.1em] text-[#1e1b1c]">
            {title}
          </span>
          <span className="text-[7px] font-semibold text-[var(--muted)]">{year}</span>
        </div>
        <div className="mt-0.5 grid min-h-0 flex-1 grid-cols-7 grid-rows-[auto_repeat(6,minmax(0,1fr))] items-center gap-y-0 overflow-hidden text-center">
          {headers.map((label, i) => (
            <span key={`w-${i}`} className="text-[5.5px] font-bold uppercase text-[var(--muted)]">
              {label}
            </span>
          ))}
          {calendar.days.map((day, index) => (
            <span
              key={day.iso + index}
              className={cn(
                'text-[6.5px] font-medium leading-none tabular-nums',
                day.isCurrentMonth ? 'text-[var(--text)]' : 'text-[var(--muted)]/60',
                day.isCurrentMonth && day.isWeekend && 'text-[var(--primary)]',
              )}
            >
              {day.date}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}
