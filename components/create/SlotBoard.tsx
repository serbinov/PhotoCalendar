/* eslint-disable @next/next/no-img-element */
import type { PhotoRef } from '@/types';
import type { Locale } from '@/lib/locales';
import type { PrintProfile } from '@/types/print';
import type { CalendarTheme } from '@/core/templates/calendarThemes';
import type { StyleDef } from '@/core/templates/styles';
import { generateCalendar } from '@/core/calendar/calendarEngine';
import { CalendarGrid } from '@/components/calendar/CalendarGrid';
import { monthNameCapitalized } from '@/lib/dateFormat';
import { cn } from '@/lib/utils';
import { ImagePlus, Trash2 } from 'lucide-react';

export interface SlotBoardProps {
  profile: PrintProfile;
  style: StyleDef;
  photos: PhotoRef[];
  urls: Record<string, string>;
  locale: Locale;
  year: number;
  title: string;
  coverLabel: string;
  removeLabel: string;
  onRemovePhoto: (id: string) => void;
  onAddPhotos: () => void;
}

export function SlotBoard({
  profile,
  style,
  photos,
  urls,
  locale,
  year,
  title,
  coverLabel,
  removeLabel,
  onRemovePhoto,
  onAddPhotos,
}: SlotBoardProps) {
  const { palette } = style;
  const theme: CalendarTheme = {
    id: style.id,
    nameKey: style.nameKey,
    headerColor: palette.accent,
    dayColor: palette.ink,
    mutedColor: palette.muted,
    weekendColor: palette.accent2,
    todayColor: palette.accent,
    gridLineColor: palette.line,
    bg: palette.bg,
    accent: palette.accent,
  };
  const aspect = `${profile.pageTrimMm.w} / ${profile.pageTrimMm.h}`;
  const hasCover = profile.block.hasCover;
  const coverPhoto = photos[12] ?? photos[photos.length - 1];
  const months = Array.from({ length: 12 }, (_, month) => month);

  const tileLabel = (month: number) => `${style.emoji} ${monthNameCapitalized(month, locale)}`;

  return (
    <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
      {hasCover ? (
        <li
          className="overflow-hidden rounded-xl border border-[var(--border)]"
          style={{ background: palette.bg }}
        >
          <div className="relative" style={{ aspectRatio: aspect, background: palette.accentSoft }}>
            {coverPhoto && urls[coverPhoto.id] ? (
              <img
                src={urls[coverPhoto.id]}
                alt=""
                className="h-full w-full object-cover"
                loading="lazy"
                decoding="async"
              />
            ) : (
              <button
                type="button"
                onClick={onAddPhotos}
                className="flex h-full w-full flex-col items-center justify-center gap-2 text-xs"
                style={{ color: palette.muted }}
              >
                <ImagePlus size={22} />
                {style.emoji}
              </button>
            )}
            <span
              className="absolute left-2 top-2 rounded-full px-2 py-0.5 text-[11px] font-bold"
              style={{ background: palette.accent, color: palette.onAccent }}
            >
              {style.emoji} {coverLabel}
            </span>
            {coverPhoto ? (
              <button
                type="button"
                aria-label={removeLabel}
                onClick={() => onRemovePhoto(coverPhoto.id)}
                className="absolute right-2 top-2 inline-flex h-6 w-6 items-center justify-center rounded-full bg-black/55 text-white"
              >
                <Trash2 size={12} />
              </button>
            ) : null}
          </div>
          <div className="px-2 py-2 text-center" style={{ color: palette.accent }}>
            <span className="block text-base font-extrabold tracking-wide">{year}</span>
            {title.trim() ? (
              <span className="mt-0.5 block truncate text-[11px]" style={{ color: palette.ink }}>
                {title.trim()}
              </span>
            ) : null}
          </div>
        </li>
      ) : null}

      {months.map((month) => {
        const photo = photos.length ? photos[month % photos.length] : undefined;
        const days = generateCalendar(year, month, 1).days;
        return (
          <li
            key={month}
            className="overflow-hidden rounded-xl border border-[var(--border)]"
            style={{ background: palette.bg }}
          >
            <div
              className="relative"
              style={{ aspectRatio: aspect, background: palette.accentSoft }}
            >
              {photo && urls[photo.id] ? (
                <img
                  src={urls[photo.id]}
                  alt=""
                  className="h-full w-full object-cover"
                  loading="lazy"
                  decoding="async"
                />
              ) : (
                <button
                  type="button"
                  onClick={onAddPhotos}
                  className="flex h-full w-full flex-col items-center justify-center gap-2 text-xs"
                  style={{ color: palette.muted }}
                >
                  <ImagePlus size={22} />
                  {style.emoji}
                </button>
              )}
              <span
                className="absolute left-2 top-2 rounded-full px-2 py-0.5 text-[11px] font-bold"
                style={{ background: palette.accent, color: palette.onAccent }}
              >
                {tileLabel(month)}
              </span>
              {photo ? (
                <button
                  type="button"
                  aria-label={removeLabel}
                  onClick={() => onRemovePhoto(photo.id)}
                  className="absolute right-2 top-2 inline-flex h-6 w-6 items-center justify-center rounded-full bg-black/55 text-white"
                >
                  <Trash2 size={12} />
                </button>
              ) : null}
            </div>
            <div className={cn('px-1.5 pb-1.5 pt-1')} style={{ background: palette.bg }}>
              <div className="h-28">
                <CalendarGrid
                  title=""
                  days={days}
                  weekStartsOn={1}
                  locale={locale}
                  theme={theme}
                  variant="year"
                  highlightToday={false}
                  showAdjacentDays={false}
                  className="pcs-cal-grid--mini"
                />
              </div>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
