import { daysInMonth } from '@/core/calendar/calendarEngine';
import { formatDate } from '@/lib/dateFormat';
import type { Locale } from '@/lib/locales';
import { uid } from '@/lib/utils';
import type { EventItem, EventKind } from '@/types/project';

export const EVENT_ICONS = ['cake', 'star', 'heart', 'gift', 'balloon', 'flower'] as const;
export type EventIcon = (typeof EVENT_ICONS)[number];

/** Default icon per event kind. */
export const KIND_ICONS: Record<EventKind, EventIcon> = {
  birthday: 'cake',
  anniversary: 'heart',
  holiday: 'star',
  custom: 'star',
};

/** Default palette colors used by the events panel. */
const KIND_COLORS: Record<EventKind, string> = {
  birthday: '#e05d7a',
  anniversary: '#d9963f',
  holiday: '#4c8fc7',
  custom: '#7d7f85',
};

export const EVENT_KINDS: readonly EventKind[] = ['birthday', 'anniversary', 'holiday', 'custom'];

/** Input accepted by `createEvent`; free-form so bulk imports stay simple. */
export interface CreateEventInput {
  kind?: EventKind;
  person?: string;
  day: number;
  /** 0-based month. */
  month: number;
  year?: number;
  repeatYearly?: boolean;
  color?: string;
  icon?: string;
  label?: string;
  display?: 'cell' | 'label';
  objectId?: string;
  note?: string;
  /** Optional explicit id; mostly used by importers and tests. */
  id?: string;
}

export interface EventLabelDescriptor {
  eventId: string;
  person: string;
  text: string;
}

export interface EventDuplicatePair {
  a: EventItem;
  b: EventItem;
  /** Normalized `person` value that matched. */
  person: string;
}

/** Layout hints for `eventsToLabels` (see core/events/eventLayout.ts). */
export interface LabelLayoutHint {
  gapMm?: number;
  lineHeightMm?: number;
  paddingMm?: number;
  maxWidthMm?: number;
  fontSizeMm?: number;
}

export function isValidDayOfMonth(month: number, day: number): boolean {
  if (!Number.isInteger(month) || month < 0 || month > 11) return false;
  if (!Number.isInteger(day) || day < 1) return false;
  // February always allows 29 so that Feb 29 births can be recorded in any year.
  if (month === 1) return day <= 29;
  return day <= daysInMonth(2024, month);
}

export function normalizePerson(person: string | undefined): string {
  return (person ?? '').trim().replace(/\s+/g, ' ').toLowerCase();
}

/** Resolves the display icon for an event (explicit icon wins, otherwise kind default). */
export function eventIcon(ev: EventItem): string {
  return ev.icon || KIND_ICONS[ev.kind] || 'star';
}

/** Default color for an icon; unknown icons fall back to the neutral custom color. */
export function eventColorDefault(icon: string): string {
  switch (icon) {
    case 'cake':
      return KIND_COLORS.birthday;
    case 'heart':
      return KIND_COLORS.anniversary;
    case 'star':
      return KIND_COLORS.holiday;
    case 'gift':
      return '#b07cc6';
    case 'balloon':
      return '#e8893a';
    case 'flower':
      return '#5aa27c';
    default:
      return KIND_COLORS.custom;
  }
}

const ALLOWED_DISPLAY: readonly string[] = ['cell', 'label'];

/**
 * Creates a validated `EventItem` with sane defaults.
 * Throws `RangeError` on invalid date parts and `TypeError` on an unknown kind.
 */
export function createEvent(input: CreateEventInput): EventItem {
  const kind = input.kind ?? 'birthday';
  if (!EVENT_KINDS.includes(kind)) throw new TypeError(`unknown event kind: ${kind}`);
  if (!isValidDayOfMonth(input.month, input.day)) {
    throw new RangeError(`invalid day ${input.day} for month ${input.month}`);
  }
  if (input.year !== undefined && (!Number.isInteger(input.year) || input.year < 1)) {
    throw new RangeError(`invalid year: ${input.year}`);
  }
  const icon = input.icon || KIND_ICONS[kind];
  const display =
    input.display && ALLOWED_DISPLAY.includes(input.display) ? input.display : 'label';
  const person = input.person?.trim();
  const label = input.label?.trim();
  const note = input.note?.trim();

  return {
    id: input.id ?? uid('ev'),
    kind,
    person: person || undefined,
    date: {
      day: input.day,
      month: input.month,
      ...(input.year !== undefined ? { year: input.year } : {}),
    },
    repeatYearly: input.repeatYearly ?? true,
    color: input.color || eventColorDefault(icon),
    icon,
    label,
    display,
    objectId: input.objectId,
    note: note || undefined,
  };
}

/** Formats an event date with locale-aware `formatDate` and appends the person when present. */
export function eventLabelText(ev: EventItem, locale: Locale): string {
  const base = formatDate(ev.date.day, ev.date.month, ev.date.year, locale);
  const person = ev.person?.trim();
  return person ? `${base} — ${person}` : base;
}

/** True when the event falls on the given (real, 1-based) day of the given year/month. */
export function eventOccursOn(ev: EventItem, year: number, month: number, day: number): boolean {
  if (ev.date.month !== month || ev.date.day !== day) return false;
  if (ev.repeatYearly) {
    // Feb 29 is observed only in leap years when it repeats annually.
    if (month === 1 && day === 29) return daysInMonth(year, 1) === 29;
    return true;
  }
  return ev.date.year === year;
}

/** All events that occur inside a month, sorted by day then person. */
export function eventsForMonth(events: EventItem[], year: number, month: number): EventItem[] {
  return sortEvents(events.filter((ev) => eventOccursOn(ev, year, month, ev.date.day)));
}

/** Map of day → events for calendar cells; supports several events on one day. */
export function eventsByDay(
  events: EventItem[],
  year: number,
  month: number,
): Map<number, EventItem[]> {
  const map = new Map<number, EventItem[]>();
  for (const ev of eventsForMonth(events, year, month)) {
    const list = map.get(ev.date.day);
    if (list) list.push(ev);
    else map.set(ev.date.day, [ev]);
  }
  return map;
}

/** Twelve accordion groups (0..11), each sorted by day then person. */
export function groupByMonth(events: EventItem[]): { month: number; items: EventItem[] }[] {
  const groups: { month: number; items: EventItem[] }[] = Array.from(
    { length: 12 },
    (_, month) => ({
      month,
      items: [],
    }),
  );
  for (const ev of events) {
    groups[ev.date.month]?.items.push(ev);
  }
  for (const group of groups) group.items = sortEvents(group.items);
  return groups;
}

const NAME_COLLATOR = new Intl.Collator('ru', { sensitivity: 'base' });

function compareEvents(a: EventItem, b: EventItem): number {
  if (a.date.month !== b.date.month) return a.date.month - b.date.month;
  if (a.date.day !== b.date.day) return a.date.day - b.date.day;
  const byPerson = NAME_COLLATOR.compare(a.person?.trim() ?? '', b.person?.trim() ?? '');
  if (byPerson !== 0) return byPerson;
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

/** Sorts by month, day, then person; stable (returns a new array). */
export function sortEvents(events: EventItem[]): EventItem[] {
  return [...events].sort(compareEvents);
}

const personKey = (ev: EventItem): string => normalizePerson(ev.person ?? ev.label ?? '');

/** Finds likely duplicate events (same person + same day/month, and same year when both set). */
export function findDuplicates(events: EventItem[]): EventDuplicatePair[] {
  const pairs: EventDuplicatePair[] = [];
  for (let i = 0; i < events.length; i += 1) {
    const a = events[i];
    if (!a) continue;
    const keyA = personKey(a);
    if (!keyA) continue;
    for (let j = i + 1; j < events.length; j += 1) {
      const b = events[j];
      if (!b) continue;
      if (a.date.month !== b.date.month || a.date.day !== b.date.day) continue;
      if (personKey(b) !== keyA) continue;
      if (a.date.year !== undefined && b.date.year !== undefined && a.date.year !== b.date.year)
        continue;
      pairs.push({ a, b, person: keyA });
    }
  }
  return pairs;
}

/** Immutable remove. */
export function removeEvent(events: EventItem[], id: string): EventItem[] {
  return events.filter((ev) => ev.id !== id);
}

/** Immutable partial update of `date` fields and any other event field. */
export function updateEvent(
  events: EventItem[],
  id: string,
  patch: Partial<Omit<EventItem, 'id' | 'date'>> & { date?: Partial<EventItem['date']> },
): EventItem[] {
  return events.map((ev) => {
    if (ev.id !== id) return ev;
    const nextDate = { ...ev.date, ...patch.date };
    if (!isValidDayOfMonth(nextDate.month, nextDate.day)) {
      throw new RangeError(`invalid day ${nextDate.day} for month ${nextDate.month}`);
    }
    return { ...ev, ...patch, date: nextDate };
  });
}

/**
 * Produces sorted label descriptors (one per event) for creating free `BirthdayNode`s.
 * `layout` reserves a vertical line per label so callers can stack them with a fixed stride.
 */
export function eventsToLabels(
  events: EventItem[],
  year: number,
  month: number,
  locale: Locale,
  layout: LabelLayoutHint = {},
): (EventLabelDescriptor & { y: number; w: number; h: number })[] {
  const padding = layout.paddingMm ?? 0.5;
  const fontSize = layout.fontSizeMm ?? 3.4;
  const lineHeight = layout.lineHeightMm ?? Math.round((fontSize + 2 * padding) * 10) / 10;
  const maxWidth = layout.maxWidthMm ?? 70;
  const charWidth = fontSize * 0.6;
  const sorted = eventsForMonth(events, year, month);
  return sorted.map((ev, index) => {
    const text = eventLabelText(ev, locale);
    return {
      eventId: ev.id,
      person: ev.person?.trim() ?? '',
      text,
      y: Math.round(index * lineHeight * 10) / 10,
      w: Math.min(maxWidth, Math.round((text.length * charWidth + 2 * padding) * 10) / 10),
      h: lineHeight,
    };
  });
}
