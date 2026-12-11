'use client';

import { generateCalendar, weekdayOrder } from '@/core/calendar/calendarEngine';
import { findStyle, type StyleId, type StylePalette } from '@/core/templates/styles';
import { monthNameCapitalized, weekdayShort } from '@/lib/dateFormat';
import type { Locale } from '@/lib/locales';
import type { LibraryPhoto } from '@/lib/photoLibrary';
import { cn } from '@/lib/utils';
import { AssetImage } from './AssetImage';

const WEEK_STARTS_ON = 1;

const PHOTO_LAYOUT: Record<StyleId, { height: number; inset: number; radius: string }> = {
  classic: { height: 57, inset: 10, radius: '8px' },
  warm: { height: 58, inset: 0, radius: '0px' },
  family: { height: 57, inset: 0, radius: '0px' },
  botanical: { height: 53, inset: 8, radius: '16px 16px 6px 6px' },
  bold: { height: 61, inset: 0, radius: '0px' },
  mono: { height: 30, inset: 0, radius: '0px' },
  pastel: { height: 56, inset: 9, radius: '18px' },
};

export interface ThemeCalendarPreviewProps {
  styleId: StyleId;
  photo: LibraryPhoto;
  month?: number;
  year?: number;
  locale?: Locale;
  className?: string;
}

interface CalendarGridProps {
  year: number;
  month: number;
  locale: Locale;
  palette: StylePalette;
}

function CalendarGrid({ year, month, locale, palette }: CalendarGridProps) {
  const calendar = generateCalendar(year, month, WEEK_STARTS_ON);
  const headers = weekdayOrder(WEEK_STARTS_ON).map((day) => weekdayShort(day, locale));

  return (
    <div
      className="grid min-h-0 flex-1 grid-cols-7 text-center"
      style={{ gridTemplateRows: 'repeat(7, minmax(0, 1fr))' }}
    >
      {headers.map((label, index) => (
        <span
          key={`header-${index}`}
          className="flex items-center justify-center uppercase"
          style={{
            color: palette.muted,
            fontSize: 6,
            fontWeight: 800,
            letterSpacing: '0.08em',
          }}
        >
          {label}
        </span>
      ))}
      {calendar.days.map((day) => (
        <span
          key={day.iso}
          className="flex items-center justify-center tabular-nums"
          style={{
            color: day.isCurrentMonth
              ? day.isWeekend
                ? palette.accent2
                : palette.ink
              : 'transparent',
            fontSize: 7.5,
            fontWeight: day.isCurrentMonth ? 600 : 400,
            lineHeight: 1,
          }}
        >
          {day.isCurrentMonth ? day.date : ''}
        </span>
      ))}
    </div>
  );
}

interface MonthHeaderProps {
  styleId: StyleId;
  monthName: string;
  year: number;
  emoji: string;
  palette: StylePalette;
}

function MonthHeader({ styleId, monthName, year, emoji, palette }: MonthHeaderProps) {
  if (styleId === 'classic') {
    return (
      <div className="mb-1.5">
        <div className="flex items-baseline justify-between gap-2">
          <span
            style={{
              color: palette.ink,
              fontSize: 10,
              fontWeight: 800,
              letterSpacing: '0.16em',
              textTransform: 'uppercase',
            }}
          >
            {monthName}
          </span>
          <span style={{ color: palette.muted, fontSize: 8, fontWeight: 600 }}>{year}</span>
        </div>
        <div className="mt-1 h-px w-full" style={{ background: palette.line }} />
      </div>
    );
  }

  if (styleId === 'warm') {
    return (
      <div className="mb-1 flex items-center justify-between gap-2">
        <span
          className="inline-flex items-center gap-1 rounded-full px-2 py-0.5"
          style={{
            background: palette.accent,
            color: palette.onAccent,
            fontSize: 10,
            fontWeight: 800,
          }}
        >
          {emoji} {monthName}
        </span>
        <span style={{ color: palette.muted, fontSize: 8, fontWeight: 600 }}>{year}</span>
      </div>
    );
  }

  if (styleId === 'botanical') {
    return (
      <div className="mb-1 flex items-baseline justify-between gap-2">
        <span style={{ color: palette.accent, fontSize: 12, fontWeight: 800 }}>
          {emoji} {monthName}
        </span>
        <span style={{ color: palette.muted, fontSize: 8, fontWeight: 600 }}>{year}</span>
      </div>
    );
  }

  if (styleId === 'bold') {
    return (
      <div className="mb-1 flex items-baseline justify-between gap-2">
        <span
          style={{
            color: palette.accent,
            fontSize: 14,
            fontWeight: 900,
            letterSpacing: '0.02em',
            textTransform: 'uppercase',
          }}
        >
          {monthName}
        </span>
        <span style={{ color: palette.muted, fontSize: 8, fontWeight: 700 }}>{year}</span>
      </div>
    );
  }

  return (
    <div className="mb-1 flex items-center justify-between gap-2">
      <span
        className="inline-flex items-center gap-1 rounded-full px-2 py-0.5"
        style={{
          background: palette.accentSoft,
          color: palette.accent,
          fontSize: 10,
          fontWeight: 800,
        }}
      >
        {emoji} {monthName}
      </span>
      <span style={{ color: palette.muted, fontSize: 8, fontWeight: 600 }}>{year}</span>
    </div>
  );
}

interface PhotoDecorProps {
  styleId: StyleId;
  palette: StylePalette;
}

function PhotoDecor({ styleId, palette }: PhotoDecorProps) {
  if (styleId === 'warm') {
    return (
      <span
        className="absolute right-2 top-2 h-7 w-7 rounded-full"
        style={{ background: 'rgba(255, 255, 255, 0.34)' }}
      />
    );
  }

  if (styleId === 'botanical') {
    return (
      <>
        <span
          className="absolute -left-4 bottom-2 h-8 w-24 -rotate-12 rounded-full"
          style={{ background: palette.accentSoft, opacity: 0.82 }}
        />
        <span
          className="absolute -right-3 top-5 h-5 w-16 rotate-12 rounded-full"
          style={{ background: palette.accent, opacity: 0.28 }}
        />
      </>
    );
  }

  if (styleId === 'bold') {
    return (
      <>
        <span
          className="absolute -right-5 top-4 h-16 w-16 rounded-full"
          style={{ background: palette.accent2, opacity: 0.25 }}
        />
        <span
          className="absolute -left-4 bottom-8 h-12 w-12 rounded-full"
          style={{ background: palette.accent, opacity: 0.32 }}
        />
      </>
    );
  }

  if (styleId === 'pastel') {
    return (
      <>
        {[
          { left: '8%', top: '9%', size: 6, color: palette.accent },
          { left: '84%', top: '14%', size: 4, color: palette.accent2 },
          { left: '74%', top: '78%', size: 5, color: palette.accent },
          { left: '16%', top: '70%', size: 3, color: palette.accent2 },
        ].map((dot) => (
          <span
            key={`${dot.left}-${dot.top}`}
            className="absolute rounded-full"
            style={{
              left: dot.left,
              top: dot.top,
              width: dot.size,
              height: dot.size,
              background: dot.color,
              opacity: 0.8,
            }}
          />
        ))}
      </>
    );
  }

  if (styleId === 'classic') {
    return (
      <span
        className="absolute bottom-2 left-2 h-px w-10"
        style={{ background: palette.onAccent, opacity: 0.8 }}
      />
    );
  }

  return null;
}

function MonoPreview({
  photo,
  month,
  monthName,
  year,
  palette,
  locale,
  className,
}: {
  photo: LibraryPhoto;
  month: number;
  monthName: string;
  year: number;
  palette: StylePalette;
  locale: Locale;
  className?: string;
}) {
  return (
    <div className={cn('flex h-full w-full flex-col overflow-hidden bg-white', className)}>
      <div
        className="flex shrink-0 items-center justify-between px-3 py-2"
        style={{ background: palette.ink, color: palette.onAccent }}
      >
        <span className="text-xs font-black uppercase tracking-[0.18em]">{monthName}</span>
        <span className="text-[9px] font-bold tracking-[0.12em]">{year}</span>
      </div>
      <div className="flex min-h-0 flex-1 flex-col px-3 pb-2 pt-2">
        <CalendarGrid year={year} month={month} locale={locale} palette={palette} />
      </div>
      <div className="relative h-[30%] shrink-0 overflow-hidden">
        <AssetImage
          src={photo.src}
          alt={locale === 'ru' ? photo.alt : photo.altEn}
          className="h-full w-full object-cover grayscale"
        />
        <span className="absolute left-2 top-2 rounded-full bg-white/90 px-2 py-0.5 text-[8px] font-bold text-[#111111]">
          {year}
        </span>
      </div>
    </div>
  );
}

export function ThemeCalendarPreview({
  styleId,
  photo,
  month = 4,
  year = 2027,
  locale = 'ru',
  className,
}: ThemeCalendarPreviewProps) {
  const style = findStyle(styleId);
  const palette = style.palette;
  const monthName = monthNameCapitalized(month, locale);
  const layout = PHOTO_LAYOUT[styleId];

  if (styleId === 'mono') {
    return (
      <MonoPreview
        photo={photo}
        month={month}
        monthName={monthName}
        year={year}
        palette={palette}
        locale={locale}
        className={className}
      />
    );
  }

  const border =
    styleId === 'classic' || styleId === 'botanical'
      ? `1px solid ${palette.line}`
      : styleId === 'pastel'
        ? `2px solid ${palette.accentSoft}`
        : undefined;

  return (
    <div
      className={cn('flex h-full w-full flex-col overflow-hidden', className)}
      style={{ background: palette.bg, color: palette.ink }}
    >
      <div
        className="relative shrink-0"
        style={{ height: `${layout.height}%`, padding: layout.inset }}
      >
        <div
          className="relative h-full w-full overflow-hidden"
          style={{
            borderRadius: layout.radius,
            border,
            background: palette.surface,
          }}
        >
          <AssetImage
            src={photo.src}
            alt={locale === 'ru' ? photo.alt : photo.altEn}
            className={cn('h-full w-full object-cover', styleId === 'bold' && 'saturate-150')}
          />
          <PhotoDecor styleId={styleId} palette={palette} />
          <span
            className="absolute left-2 top-2 rounded-full px-2 py-0.5 text-[8px] font-bold"
            style={{
              background: styleId === 'classic' ? palette.onAccent : 'rgba(255, 255, 255, 0.9)',
              color: palette.accent,
            }}
          >
            {year}
          </span>
          {styleId === 'bold' ? (
            <div
              className="absolute inset-x-0 bottom-0 flex items-center justify-between px-3 py-1.5"
              style={{
                background: palette.accent,
                color: palette.onAccent,
                clipPath: 'polygon(0 14%, 100% 0, 100% 86%, 0 100%)',
              }}
            >
              <span className="text-[10px] font-black uppercase tracking-[0.12em]">
                {monthName}
              </span>
              <span className="text-[9px] font-bold">{year}</span>
            </div>
          ) : null}
        </div>
      </div>

      <div
        className="flex min-h-0 flex-1 flex-col px-3 pb-3 pt-2"
        style={{ background: styleId === 'botanical' ? palette.surface : palette.bg }}
      >
        {styleId !== 'bold' ? (
          <MonthHeader
            styleId={styleId}
            monthName={monthName}
            year={year}
            emoji={style.emoji}
            palette={palette}
          />
        ) : null}
        <CalendarGrid year={year} month={month} locale={locale} palette={palette} />
      </div>
    </div>
  );
}
