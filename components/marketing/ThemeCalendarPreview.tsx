'use client';

import type { CSSProperties } from 'react';
import { generateCalendar, weekdayOrder } from '@/core/calendar/calendarEngine';
import { findStyle, type StyleId, type StylePalette } from '@/core/templates/styles';
import { monthNameCapitalized, weekdayShort } from '@/lib/dateFormat';
import type { Locale } from '@/lib/locales';
import type { LibraryPhoto } from '@/lib/photoLibrary';
import { cn } from '@/lib/utils';
import { AssetImage } from './AssetImage';

const WEEK_STARTS_ON = 1;

const TITLE_FONT: Record<StyleId, string> = {
  classic: "'PCS Playfair', 'Times New Roman', serif",
  warm: "'PCS Playfair', 'Times New Roman', serif",
  family: "'PCS Playfair', 'Times New Roman', serif",
  botanical: "'PCS Playfair', 'Times New Roman', serif",
  bold: "Raleway, 'Segoe UI', Arial, sans-serif",
  artwork: "'PCS Caveat', 'Comic Sans MS', cursive",
  mono: "'PCS Spline Mono', 'Courier New', monospace",
  pastel: "'PCS Playfair', 'Times New Roman', serif",
  editorial: "'PCS Playfair', 'Times New Roman', serif",
  coastal: "'PCS Playfair', 'Times New Roman', serif",
  loft: "'PCS Lora', Georgia, serif",
  vintage: "'PCS Playfair', 'Times New Roman', serif",
  luxe: "'PCS Playfair', 'Times New Roman', serif",
  holidays: "'PCS Playfair', 'Times New Roman', serif",
  polaroid: "'PCS Playfair', 'Times New Roman', serif",
  swiss: "'PCS Montserrat', 'Segoe UI', sans-serif",
  cinema: "'PCS Playfair', 'Times New Roman', serif",
  herbarium: "'PCS Playfair', 'Times New Roman', serif",
  almanac: "'PCS Playfair', 'Times New Roman', serif",
};

const GRID_FONT: Record<StyleId, string> = {
  classic: "'PCS Spline Mono', 'Segoe UI', Arial, sans-serif",
  warm: "Raleway, 'Segoe UI', Arial, sans-serif",
  family: "'PCS Spline Mono', 'Segoe UI', Arial, sans-serif",
  botanical: "'PCS Spline Mono', 'Segoe UI', Arial, sans-serif",
  bold: "'PCS Spline Mono', 'Segoe UI', Arial, sans-serif",
  artwork: "'PCS Caveat', 'Comic Sans MS', cursive",
  mono: "'PCS Spline Mono', 'Courier New', monospace",
  pastel: "Raleway, 'Segoe UI', Arial, sans-serif",
  editorial: "'PCS Lora', Georgia, serif",
  coastal: "'PCS Lora', Georgia, serif",
  loft: "'PCS Lora', Georgia, serif",
  vintage: "'PCS Playfair', 'Times New Roman', serif",
  luxe: "'PCS Lora', Georgia, serif",
  holidays: "'PCS Lora', Georgia, serif",
  polaroid: "'PCS Lora', Georgia, serif",
  swiss: "'PCS Montserrat', 'Segoe UI', sans-serif",
  cinema: "'PCS Lora', Georgia, serif",
  herbarium: "'PCS Lora', Georgia, serif",
  almanac: "'PCS Lora', Georgia, serif",
};

const TITLE_WEIGHT: Record<StyleId, number> = {
  classic: 600,
  warm: 600,
  family: 700,
  botanical: 500,
  bold: 700,
  artwork: 700,
  mono: 600,
  pastel: 500,
  editorial: 700,
  coastal: 400,
  loft: 700,
  vintage: 400,
  luxe: 400,
  holidays: 700,
  polaroid: 400,
  swiss: 800,
  cinema: 400,
  herbarium: 400,
  almanac: 700,
};

const TITLE_ITALIC: Partial<Record<StyleId, boolean>> = { pastel: true };

const SAMPLE_MONTH = 4;
const SAMPLE_YEAR = 2027;
const SAMPLE_HOLIDAYS = new Set([1, 9]);
const SAMPLE_BIRTHDAY = 14;

export interface ThemeCalendarPreviewProps {
  styleId: StyleId;
  photo: LibraryPhoto;
  caption?: string;
  month?: number;
  year?: number;
  locale?: Locale;
  className?: string;
}

function photoStyle(styleId: StyleId, palette: StylePalette): CSSProperties {
  switch (styleId) {
    case 'warm':
      return {
        borderRadius: 8,
        border: '2px solid #ffffff',
        boxShadow: '0 1px 4px rgb(30 27 28 / 0.12)',
      };
    case 'family':
      return {
        borderRadius: 4,
        border: '4px solid #f7f3ec',
        boxShadow: '0 2px 6px rgb(30 27 28 / 0.12)',
      };
    case 'botanical':
      return { borderRadius: 4, border: `1px solid ${palette.muted}` };
    case 'bold':
      return { borderRadius: 8, border: `2px solid ${palette.accent}80` };
    case 'mono':
      return { borderRadius: 0, border: `1px solid ${palette.line}` };
    case 'pastel':
      return { borderRadius: 16, border: '2px solid #ffffff' };
    case 'classic':
    default:
      return { borderRadius: 4, border: `1px solid ${palette.line}` };
  }
}

function headerStyle(styleId: StyleId, palette: StylePalette): CSSProperties {
  switch (styleId) {
    case 'family':
      return {
        background: palette.accentSoft,
        color: palette.accent,
        borderRadius: 4,
        padding: '1px 6px',
      };
    case 'bold':
      return {
        background: palette.accent,
        color: palette.onAccent,
        borderRadius: 4,
        padding: '2px 8px',
      };
    case 'botanical':
      return { borderBottom: `1px solid ${palette.accent}`, paddingBottom: 2 };
    case 'mono':
      return { borderBottom: `1px solid ${palette.line}`, paddingBottom: 2 };
    case 'pastel':
      return { borderBottom: `1px solid ${palette.accent}55`, paddingBottom: 2 };
    case 'classic':
    case 'warm':
    default:
      return { borderBottom: `1px solid ${palette.line}`, paddingBottom: 2 };
  }
}

function sheetStyle(styleId: StyleId, palette: StylePalette): CSSProperties {
  switch (styleId) {
    case 'bold':
      return { borderTop: `4px solid ${palette.accent}`, border: `1px solid ${palette.line}` };
    case 'family':
      return { border: `1px solid ${palette.accent}55` };
    case 'pastel':
      return { border: `1px solid ${palette.accent}40` };
    case 'botanical':
      return { border: `1px solid ${palette.muted}` };
    case 'mono':
      return { border: `1px solid ${palette.line}` };
    case 'warm':
      return { border: `1px solid ${palette.muted}80` };
    case 'classic':
    default:
      return { border: `1px solid ${palette.line}` };
  }
}

function captionStyle(styleId: StyleId, palette: StylePalette): CSSProperties {
  switch (styleId) {
    case 'family':
    case 'bold':
      return { color: palette.accent, fontWeight: 600 };
    case 'botanical':
    case 'mono':
      return {
        color: styleId === 'mono' ? palette.ink : palette.accent,
        textTransform: 'uppercase',
        letterSpacing: styleId === 'mono' ? '0.16em' : '0.08em',
      };
    case 'warm':
      return { color: palette.ink, fontStyle: 'italic' };
    case 'pastel':
    case 'classic':
    default:
      return { color: palette.muted, fontStyle: 'italic' };
  }
}

interface GridProps {
  styleId: StyleId;
  palette: StylePalette;
  year: number;
  month: number;
  locale: Locale;
}

function CalendarGrid({ styleId, palette, year, month, locale }: GridProps) {
  const calendar = generateCalendar(year, month, WEEK_STARTS_ON);
  const headers = weekdayOrder(WEEK_STARTS_ON).map((day) => weekdayShort(day, locale));
  const sample = month === SAMPLE_MONTH && year === SAMPLE_YEAR;
  const cell = 16;

  return (
    <div
      className="grid min-h-0 flex-1 grid-cols-7 text-center"
      style={{
        fontFamily: GRID_FONT[styleId],
        gridTemplateRows: 'auto repeat(6, minmax(0, 1fr))',
      }}
    >
      {headers.map((label, index) => (
        <span
          key={`header-${index}`}
          className="flex items-center justify-center"
          style={{
            color: index >= 5 ? palette.accent2 : palette.muted,
            fontSize: 7,
            fontWeight: 600,
            lineHeight: 1,
            paddingBottom: 3,
          }}
        >
          {label}
        </span>
      ))}
      {calendar.days.map((day) => {
        const weekend = day.isWeekend;
        const holiday = sample && day.isCurrentMonth && SAMPLE_HOLIDAYS.has(day.date);
        const birthday = sample && day.isCurrentMonth && day.date === SAMPLE_BIRTHDAY;
        const base: CSSProperties = {
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          fontSize: 9.5,
          lineHeight: 1,
          fontVariantNumeric: 'tabular-nums',
          color: day.isCurrentMonth ? (weekend ? palette.accent2 : palette.ink) : palette.muted,
          opacity: day.isCurrentMonth ? 1 : 0.5,
        };
        if (holiday) {
          Object.assign(base, {
            width: cell,
            height: cell,
            margin: 'auto',
            borderRadius: 999,
            background: palette.accent,
            color: palette.onAccent,
            fontWeight: 700,
            opacity: 1,
          });
        } else if (birthday) {
          Object.assign(base, {
            width: cell,
            height: cell,
            margin: 'auto',
            borderRadius: 999,
            border: `1px solid ${palette.accent}`,
            background: palette.accentSoft,
            color: styleId === 'mono' ? palette.ink : palette.accent,
            fontWeight: 700,
            opacity: 1,
          });
        }
        return (
          <span key={day.iso} style={base}>
            {day.date}
          </span>
        );
      })}
    </div>
  );
}

export function ThemeCalendarPreview({
  styleId,
  photo,
  caption,
  month = 4,
  year = 2027,
  locale = 'ru',
  className,
}: ThemeCalendarPreviewProps) {
  const style = findStyle(styleId);
  const palette = style.palette;
  const monthName = monthNameCapitalized(month, locale);
  const titleFont = TITLE_FONT[styleId];
  const gridFont = GRID_FONT[styleId];

  return (
    <div
      className={cn('flex h-full w-full flex-col overflow-hidden', className)}
      style={{ background: palette.bg, color: palette.ink }}
    >
      <div
        className="flex h-full w-full flex-col overflow-hidden p-3"
        style={sheetStyle(styleId, palette)}
      >
        <div
          className="relative aspect-[4/3] w-full shrink-0 overflow-hidden"
          style={photoStyle(styleId, palette)}
        >
          <AssetImage
            src={photo.src}
            alt={locale === 'ru' ? photo.alt : photo.altEn}
            className={cn(
              'h-full w-full object-cover',
              styleId === 'bold' && 'saturate-150',
              styleId === 'mono' && 'grayscale',
            )}
          />
        </div>
        {caption ? (
          <p
            className="mt-1.5 truncate"
            style={{
              ...captionStyle(styleId, palette),
              fontFamily: styleId === 'mono' || styleId === 'bold' ? gridFont : titleFont,
              fontSize: 9.5,
              lineHeight: 1.25,
            }}
          >
            {caption}
          </p>
        ) : null}
        <div className="mt-2 flex min-h-0 flex-1 flex-col">
          <div
            className="flex items-baseline justify-between"
            style={headerStyle(styleId, palette)}
          >
            <span
              style={{
                fontFamily: titleFont,
                fontSize: 14,
                fontWeight: TITLE_WEIGHT[styleId],
                fontStyle: TITLE_ITALIC[styleId] ? 'italic' : 'normal',
                lineHeight: 1.1,
              }}
            >
              {monthName}
            </span>
            <span style={{ fontFamily: gridFont, fontSize: 8.5, color: palette.muted }}>
              {year}
            </span>
          </div>
          <div className="mt-2 flex min-h-0 flex-1 flex-col">
            <CalendarGrid
              styleId={styleId}
              palette={palette}
              year={year}
              month={month}
              locale={locale}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
