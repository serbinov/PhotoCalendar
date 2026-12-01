'use client';

import { useState, type FormEvent } from 'react';
import { useT } from '@/components/ui/I18nProvider';
import {
  eventColorDefault,
  isValidDayOfMonth,
  EVENT_ICONS,
  EVENT_KINDS,
  type EventIcon,
} from '@/core/events/eventEngine';
import { monthName } from '@/lib/dateFormat';
import { useEventStore } from '@/stores/eventStore';
import type { EventKind } from '@/types/project';

const MONTH_INDEXES = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11] as const;

const ICON_GLYPHS: Record<EventIcon, string> = {
  cake: '🎂',
  star: '⭐',
  heart: '❤️',
  gift: '🎁',
  balloon: '🎈',
  flower: '🌸',
};

const KIND_KEY: Record<EventKind, string> = {
  birthday: 'events.birthdays',
  anniversary: 'events.anniversaries',
  holiday: 'events.holidays',
  custom: 'events.custom',
};

interface EventQuickFormProps {
  /** Called after a successful add with the 0-based month and the created event id. */
  onAdded: (month: number, eventId: string) => void;
}

export function EventQuickForm({ onAdded }: EventQuickFormProps) {
  const { t, locale } = useT();
  const add = useEventStore((s) => s.add);

  const [person, setPerson] = useState('');
  const [day, setDay] = useState('1');
  const [month, setMonth] = useState(() => String(new Date().getMonth()));
  const [year, setYear] = useState('');
  const [kind, setKind] = useState<EventKind>('birthday');
  const [icon, setIcon] = useState<EventIcon>('cake');
  const [color, setColor] = useState(() => eventColorDefault('cake'));
  const [display, setDisplay] = useState<'cell' | 'label'>('label');
  const [error, setError] = useState<string | null>(null);

  const selectIcon = (next: EventIcon) => {
    setIcon(next);
    setColor(eventColorDefault(next));
  };

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const monthIndex = Number(month);
    const dayNumber = Number(day);
    const name = person.trim();
    const yearText = year.trim();

    if (!name || !isValidDayOfMonth(monthIndex, dayNumber)) {
      setError(t('events.invalidDay'));
      return;
    }
    if (yearText && !/^\d{4}$/.test(yearText)) {
      setError(t('events.invalidDay'));
      return;
    }

    const created = add({
      kind,
      person: name,
      day: dayNumber,
      month: monthIndex,
      year: yearText ? Number(yearText) : undefined,
      icon,
      color,
      display,
    });
    setError(null);
    setPerson('');
    setDay('1');
    onAdded(monthIndex, created.id);
  };

  return (
    <form
      onSubmit={submit}
      aria-label={t('events.addTitle')}
      noValidate
      className="sticky top-14 z-30 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 shadow-sm"
    >
      <h2 className="mb-3 text-sm font-semibold">{t('events.addTitle')}</h2>
      <div className="grid grid-cols-2 items-end gap-3 md:grid-cols-12">
        <div className="col-span-2 md:col-span-3">
          <label htmlFor="ev-person" className="pcs-label">
            {t('events.person')}
          </label>
          <input
            id="ev-person"
            className="pcs-input"
            value={person}
            onChange={(e) => setPerson(e.target.value)}
            autoComplete="off"
          />
        </div>
        <div className="md:col-span-1">
          <label htmlFor="ev-day" className="pcs-label">
            {t('events.day')}
          </label>
          <input
            id="ev-day"
            type="number"
            inputMode="numeric"
            min={1}
            max={31}
            className="pcs-input"
            value={day}
            onChange={(e) => setDay(e.target.value)}
          />
        </div>
        <div className="md:col-span-2">
          <label htmlFor="ev-month" className="pcs-label">
            {t('events.month')}
          </label>
          <select
            id="ev-month"
            className="pcs-input"
            value={month}
            onChange={(e) => setMonth(e.target.value)}
          >
            {MONTH_INDEXES.map((index) => (
              <option key={index} value={index}>
                {monthName(index, locale)}
              </option>
            ))}
          </select>
        </div>
        <div className="md:col-span-1">
          <label htmlFor="ev-year" className="pcs-label">
            {t('events.year')}
          </label>
          <input
            id="ev-year"
            type="number"
            inputMode="numeric"
            min={1}
            max={9999}
            placeholder={t('common.optional')}
            className="pcs-input"
            value={year}
            onChange={(e) => setYear(e.target.value)}
          />
        </div>
        <div className="md:col-span-2">
          <label htmlFor="ev-kind" className="pcs-label">
            {t('events.kind')}
          </label>
          <select
            id="ev-kind"
            className="pcs-input"
            value={kind}
            onChange={(e) => setKind(e.target.value as EventKind)}
          >
            {EVENT_KINDS.map((value) => (
              <option key={value} value={value}>
                {t(KIND_KEY[value])}
              </option>
            ))}
          </select>
        </div>
        <div className="md:col-span-1">
          <label htmlFor="ev-color" className="pcs-label">
            {t('events.color')}
          </label>
          <input
            id="ev-color"
            type="color"
            className="pcs-input h-[2.1rem] p-1"
            value={color}
            onChange={(e) => setColor(e.target.value)}
          />
        </div>
        <div className="col-span-2 md:col-span-2">
          <button type="submit" className="pcs-btn pcs-btn--primary w-full">
            {t('events.add')}
          </button>
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-end gap-4">
        <fieldset className="min-w-0">
          <legend className="pcs-label">{t('events.icon')}</legend>
          <div className="flex flex-wrap gap-1">
            {EVENT_ICONS.map((value) => (
              <label
                key={value}
                className={
                  icon === value
                    ? 'flex cursor-pointer items-center gap-1 rounded-lg border border-[var(--primary)] bg-[var(--surface-2)] px-2 py-1 text-xs'
                    : 'flex cursor-pointer items-center gap-1 rounded-lg border border-[var(--border)] px-2 py-1 text-xs'
                }
              >
                <input
                  type="radio"
                  name="ev-icon"
                  className="sr-only"
                  value={value}
                  checked={icon === value}
                  onChange={() => selectIcon(value)}
                />
                <span aria-hidden>{ICON_GLYPHS[value]}</span>
                {value}
              </label>
            ))}
          </div>
        </fieldset>

        <fieldset>
          <legend className="pcs-label">{t('events.display')}</legend>
          <div className="flex flex-wrap gap-3 text-sm">
            {(['cell', 'label'] as const).map((mode) => (
              <label key={mode} className="flex cursor-pointer items-center gap-1.5">
                <input
                  type="radio"
                  name="ev-display"
                  value={mode}
                  checked={display === mode}
                  onChange={() => setDisplay(mode)}
                />
                {mode === 'cell' ? t('events.displayCell') : t('events.displayLabel')}
              </label>
            ))}
          </div>
        </fieldset>
      </div>

      {error ? (
        <p role="alert" className="mt-3 text-xs font-medium text-[var(--danger)]">
          {error}
        </p>
      ) : null}
    </form>
  );
}
