'use client';

import { useId, useState, type FormEvent } from 'react';
import { ChevronDown, ChevronRight, Pencil, Trash2 } from 'lucide-react';
import { useT } from '@/components/ui/I18nProvider';
import {
  eventColorDefault,
  eventIcon,
  isValidDayOfMonth,
  EVENT_ICONS,
  type EventIcon,
} from '@/core/events/eventEngine';
import { formatDate, monthName } from '@/lib/dateFormat';
import { cn } from '@/lib/utils';
import type { EventItem } from '@/types/project';
import { useEventStore } from '@/stores/eventStore';

const ICON_GLYPHS: Record<EventIcon, string> = {
  cake: '🎂',
  star: '⭐',
  heart: '❤️',
  gift: '🎁',
  balloon: '🎈',
  flower: '🌸',
};

const MONTH_INDEXES = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11] as const;

export function EventIconGlyph({ icon, className }: { icon: string; className?: string }) {
  const glyph = EVENT_ICONS.includes(icon as EventIcon) ? ICON_GLYPHS[icon as EventIcon] : '•';
  return (
    <span aria-hidden className={className}>
      {glyph}
    </span>
  );
}

export function eventDisplayName(item: EventItem, fallback: string): string {
  return item.person?.trim() || item.label?.trim() || fallback;
}

interface EventAccordionProps {
  month: number;
  /** Events for this month, already sorted by the caller. */
  items: EventItem[];
  expanded: boolean;
  onToggle: () => void;
  /** Event ids to flag as possible duplicates (e.g. from `findDuplicates`). */
  duplicateIds: ReadonlySet<string>;
}

export function EventAccordion({
  month,
  items,
  expanded,
  onToggle,
  duplicateIds,
}: EventAccordionProps) {
  const { t, locale } = useT();
  const panelId = useId();
  const countId = useId();
  const count = items.length;
  const heading = monthName(month, locale);

  return (
    <section className="pcs-card overflow-hidden">
      <h3 className="m-0">
        <button
          type="button"
          aria-expanded={expanded}
          aria-controls={panelId}
          aria-describedby={countId}
          onClick={onToggle}
          className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left hover:bg-[var(--surface-2)]"
        >
          <span className="flex items-center gap-2">
            <span className="font-semibold">{heading}</span>
            <span
              id={countId}
              className={
                count > 0
                  ? 'rounded-full bg-[var(--surface-2)] px-2 py-0.5 text-xs text-[var(--text)]'
                  : 'rounded-full px-2 py-0.5 text-xs text-[var(--muted)]'
              }
            >
              {count}
            </span>
          </span>
          <span aria-hidden className="text-[var(--muted)]">
            {expanded ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
          </span>
        </button>
      </h3>
      {expanded ? (
        <div
          id={panelId}
          role="region"
          aria-label={heading}
          className="border-t border-[var(--border)]"
        >
          {count === 0 ? (
            <p className="px-4 py-3 text-sm text-[var(--muted)]">{t('events.emptyMonth')}</p>
          ) : (
            <ul className="m-0 list-none divide-y divide-[var(--border)] p-0">
              {items.map((item) => (
                <EventRow key={item.id} item={item} duplicate={duplicateIds.has(item.id)} />
              ))}
            </ul>
          )}
        </div>
      ) : null}
    </section>
  );
}

function EventRow({ item, duplicate }: { item: EventItem; duplicate: boolean }) {
  const { t, locale } = useT();
  const update = useEventStore((s) => s.update);
  const remove = useEventStore((s) => s.remove);
  const [editing, setEditing] = useState(false);

  const icon = eventIcon(item);
  const color = item.color || eventColorDefault(icon);
  const name = eventDisplayName(item, t('events.custom'));
  const displayLabel = item.display === 'cell' ? t('events.displayCell') : t('events.displayLabel');

  if (editing) {
    return (
      <li>
        <EventEditForm
          item={item}
          onSave={(patch) => {
            update(item.id, patch);
            setEditing(false);
          }}
          onCancel={() => setEditing(false)}
        />
      </li>
    );
  }

  return (
    <li className="flex items-center gap-3 px-4 py-2.5">
      <span
        aria-hidden
        className="inline-block h-2.5 w-2.5 shrink-0 rounded-full"
        style={{ background: color }}
      />
      <EventIconGlyph icon={icon} className="shrink-0 text-base" />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="truncate text-sm font-medium">{name}</span>
          <span className="text-xs text-[var(--muted)]">
            {formatDate(item.date.day, item.date.month, item.date.year, locale)}
          </span>
          <span className="rounded border border-[var(--border)] px-1.5 py-0.5 text-xs text-[var(--muted)]">
            {displayLabel}
          </span>
        </div>
        {duplicate ? (
          <p className="mt-0.5 text-xs text-[var(--danger)]">
            {t('events.duplicate', { person: name })}
          </p>
        ) : null}
      </div>
      <div className="flex shrink-0 items-center gap-1">
        <button
          type="button"
          className="pcs-btn pcs-btn--ghost pcs-btn--icon"
          onClick={() => setEditing(true)}
          aria-label={`${t('common.apply')}: ${name}`}
        >
          <Pencil size={15} />
        </button>
        <button
          type="button"
          className="pcs-btn pcs-btn--ghost pcs-btn--icon pcs-btn--danger"
          onClick={() => remove(item.id)}
          aria-label={`${t('events.remove')}: ${name}`}
        >
          <Trash2 size={15} />
        </button>
      </div>
    </li>
  );
}

interface EventEditFormProps {
  item: EventItem;
  onSave: (patch: {
    person: string;
    date: { day: number; month: number; year?: number };
    icon: string;
    color: string;
    display: 'cell' | 'label';
  }) => void;
  onCancel: () => void;
}

function EventEditForm({ item, onSave, onCancel }: EventEditFormProps) {
  const { t, locale } = useT();
  const remove = useEventStore((s) => s.remove);
  const [person, setPerson] = useState(item.person ?? item.label ?? '');
  const [day, setDay] = useState(String(item.date.day));
  const [month, setMonth] = useState(String(item.date.month));
  const [year, setYear] = useState(item.date.year !== undefined ? String(item.date.year) : '');
  const [icon, setIcon] = useState<string>(eventIcon(item));
  const [color, setColor] = useState(item.color ?? eventColorDefault(eventIcon(item)));
  const [display, setDisplay] = useState<'cell' | 'label'>(item.display);
  const [error, setError] = useState<string | null>(null);

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const dayNumber = Number(day);
    const monthIndex = Number(month);
    const yearText = year.trim();
    if (!isValidDayOfMonth(monthIndex, dayNumber) || (yearText && !/^\d{4}$/.test(yearText))) {
      setError(t('events.invalidDay'));
      return;
    }
    onSave({
      person: person.trim(),
      date: {
        day: dayNumber,
        month: monthIndex,
        ...(yearText ? { year: Number(yearText) } : {}),
      },
      icon,
      color,
      display,
    });
  };

  const handleIcon = (next: string) => {
    setIcon(next);
    setColor(eventColorDefault(next));
  };

  return (
    <form
      onSubmit={submit}
      noValidate
      aria-label={t('events.addTitle')}
      className="bg-[var(--surface-2)] px-4 py-3"
    >
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <label className="col-span-2 sm:col-span-1">
          <span className="pcs-label">{t('events.person')}</span>
          <input className="pcs-input" value={person} onChange={(e) => setPerson(e.target.value)} />
        </label>
        <label>
          <span className="pcs-label">{t('events.day')}</span>
          <input
            className="pcs-input"
            type="number"
            min={1}
            max={31}
            value={day}
            onChange={(e) => setDay(e.target.value)}
          />
        </label>
        <label>
          <span className="pcs-label">{t('events.month')}</span>
          <select className="pcs-input" value={month} onChange={(e) => setMonth(e.target.value)}>
            {MONTH_INDEXES.map((index) => (
              <option key={index} value={index}>
                {monthName(index, locale)}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span className="pcs-label">{t('events.year')}</span>
          <input
            className="pcs-input"
            type="number"
            min={1}
            max={9999}
            placeholder={t('common.optional')}
            value={year}
            onChange={(e) => setYear(e.target.value)}
          />
        </label>
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-3">
        <label className="flex items-center gap-1 text-xs">
          <span className="pcs-label mb-0">{t('events.icon')}</span>
          <select
            className="pcs-input w-auto"
            value={icon}
            onChange={(e) => handleIcon(e.target.value)}
          >
            {EVENT_ICONS.map((value) => (
              <option key={value} value={value}>
                {ICON_GLYPHS[value]} {value}
              </option>
            ))}
          </select>
        </label>
        <label className="flex items-center gap-1 text-xs">
          <span className="pcs-label mb-0">{t('events.color')}</span>
          <input
            type="color"
            className="pcs-input h-8 w-12 p-0.5"
            value={color}
            onChange={(e) => setColor(e.target.value)}
          />
        </label>
        <fieldset className="flex items-center gap-2 text-xs">
          <legend className="sr-only">{t('events.display')}</legend>
          {(['cell', 'label'] as const).map((mode) => (
            <label key={mode} className="flex items-center gap-1">
              <input
                type="radio"
                name={`display-${item.id}`}
                checked={display === mode}
                onChange={() => setDisplay(mode)}
              />
              {mode === 'cell' ? t('events.displayCell') : t('events.displayLabel')}
            </label>
          ))}
        </fieldset>
      </div>
      {error ? (
        <p role="alert" className="mt-2 text-xs font-medium text-[var(--danger)]">
          {error}
        </p>
      ) : null}
      <div className="mt-2 flex flex-wrap gap-2">
        <button type="submit" className={cn('pcs-btn pcs-btn--primary')}>
          {t('common.save')}
        </button>
        <button type="button" className="pcs-btn" onClick={onCancel}>
          {t('common.cancel')}
        </button>
        <button
          type="button"
          className="pcs-btn pcs-btn--ghost pcs-btn--danger"
          onClick={() => remove(item.id)}
        >
          {t('events.remove')}
        </button>
      </div>
    </form>
  );
}
