import { describe, expect, it } from 'vitest';
import type { EventItem } from '@/types/project';
import {
  createEvent,
  eventColorDefault,
  eventOccursOn,
  eventsByDay,
  eventsForMonth,
  eventsToLabels,
  findDuplicates,
  groupByMonth,
  removeEvent,
  sortEvents,
  updateEvent,
  EVENT_ICONS,
  type CreateEventInput,
} from './eventEngine';

const ev = (input: CreateEventInput): EventItem => createEvent(input);

const sample = (): EventItem[] => [
  ev({ id: 'a', person: 'Маша', day: 12, month: 4 }),
  ev({ id: 'b', person: 'Petya', day: 3, month: 4 }),
  ev({ id: 'c', person: 'John', day: 12, month: 4, year: 1990, repeatYearly: false }),
  ev({ id: 'd', person: 'Leap', day: 29, month: 1 }),
];

describe('createEvent — defaults and validation', () => {
  it('applies sane defaults', () => {
    const item = ev({ person: '  Anna  ', day: 5, month: 0 });
    expect(item.repeatYearly).toBe(true);
    expect(item.display).toBe('label');
    expect(item.kind).toBe('birthday');
    expect(item.icon).toBe('cake');
    expect(item.person).toBe('Anna');
    expect(item.color).toBe(eventColorDefault('cake'));
    expect(item.id).toMatch(/^ev_/);
  });

  it('rejects day 31 in April and day 30 in February', () => {
    expect(() => ev({ day: 31, month: 3 })).toThrow(RangeError);
    expect(() => ev({ day: 30, month: 1 })).toThrow(RangeError);
    expect(() => ev({ day: 0, month: 0 })).toThrow(RangeError);
    expect(() => ev({ day: 1, month: 12 })).toThrow(RangeError);
  });

  it('accepts Feb 29 regardless of leap year', () => {
    expect(ev({ day: 29, month: 1, year: 2027 }).date).toEqual({ day: 29, month: 1, year: 2027 });
  });

  it('exposes the icon palette and per-icon default colors', () => {
    expect(EVENT_ICONS).toEqual(['cake', 'star', 'heart', 'gift', 'balloon', 'flower']);
    const colors = EVENT_ICONS.map((icon) => eventColorDefault(icon));
    expect(new Set(colors).size).toBe(EVENT_ICONS.length);
    expect(eventColorDefault('unknown')).toBeTruthy();
  });
});

describe('eventOccursOn — yearly and specific-year', () => {
  it('matches yearly events in any year', () => {
    const item = ev({ day: 12, month: 4, year: 1990 });
    expect(eventOccursOn(item, 2027, 4, 12)).toBe(true);
    expect(eventOccursOn(item, 1990, 4, 12)).toBe(true);
    expect(eventOccursOn(item, 2027, 4, 13)).toBe(false);
    expect(eventOccursOn(item, 2027, 3, 12)).toBe(false);
  });

  it('matches non-yearly events only in their year', () => {
    const item = ev({ day: 12, month: 4, year: 1990, repeatYearly: false });
    expect(eventOccursOn(item, 1990, 4, 12)).toBe(true);
    expect(eventOccursOn(item, 1991, 4, 12)).toBe(false);
  });

  it('observes Feb 29 yearly events only in leap years', () => {
    const leap = ev({ day: 29, month: 1 });
    expect(eventOccursOn(leap, 2024, 1, 29)).toBe(true);
    expect(eventOccursOn(leap, 2027, 1, 29)).toBe(false);
  });
});

describe('month lookups and grouping', () => {
  it('collects month events including specific-year ones for that year', () => {
    expect(eventsForMonth(sample(), 1990, 4).map((e) => e.id)).toEqual(['b', 'a', 'c']);
    expect(eventsForMonth(sample(), 2027, 4).map((e) => e.id)).toEqual(['b', 'a']);
    expect(eventsForMonth(sample(), 2024, 1).map((e) => e.id)).toEqual(['d']);
  });

  it('supports several birthdays on one day', () => {
    const events = [
      ev({ id: 'x', person: 'A', day: 12, month: 4 }),
      ev({ id: 'y', person: 'B', day: 12, month: 4 }),
    ];
    const byDay = eventsByDay(events, 2027, 4);
    expect(byDay.get(12)?.map((e) => e.id)).toEqual(['x', 'y']);
    expect(byDay.size).toBe(1);
  });

  it('always returns twelve month groups', () => {
    const groups = groupByMonth(sample());
    expect(groups).toHaveLength(12);
    expect(groups.map((g) => g.month)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
    expect(groups[4]?.items.map((e) => e.id)).toEqual(['b', 'a', 'c']);
    expect(groups[0]?.items).toEqual([]);
  });
});

describe('duplicates and sorting', () => {
  it('detects duplicates case-insensitively and ignoring extra spaces', () => {
    const events = [
      ev({ id: '1', person: 'Маша Петрова', day: 12, month: 4 }),
      ev({ id: '2', person: '  маша   петрова ', day: 12, month: 4 }),
      ev({ id: '3', person: 'Маша Петрова', day: 13, month: 4 }),
      ev({ id: '4', person: 'Other', day: 12, month: 4 }),
    ];
    const pairs = findDuplicates(events);
    expect(pairs).toHaveLength(1);
    expect([pairs[0]?.a.id, pairs[0]?.b.id]).toEqual(['1', '2']);
  });

  it('only flags year-differing events when years are missing', () => {
    const withYears = [
      ev({ id: '1', person: 'A', day: 1, month: 0, year: 1990 }),
      ev({ id: '2', person: 'A', day: 1, month: 0, year: 1991 }),
    ];
    expect(findDuplicates(withYears)).toHaveLength(0);
    const mixed = [
      ev({ id: '1', person: 'A', day: 1, month: 0, year: 1990 }),
      ev({ id: '2', person: 'A', day: 1, month: 0 }),
    ];
    expect(findDuplicates(mixed)).toHaveLength(1);
  });

  it('sorts by month, day and person and is stable', () => {
    const events = [
      ev({ id: 'c', person: 'Zoe', day: 1, month: 5 }),
      ev({ id: 'a', person: 'Bob', day: 2, month: 5 }),
      ev({ id: 'b', person: 'Alice', day: 2, month: 5 }),
      ev({ id: 'd', person: 'Ann', day: 30, month: 0 }),
    ];
    expect(sortEvents(events).map((e) => e.id)).toEqual(['d', 'c', 'b', 'a']);
    expect(events.map((e) => e.id)).toEqual(['c', 'a', 'b', 'd']);
  });
});

describe('immutable updates and labels', () => {
  it('updates and removes without mutating the source', () => {
    const events = sample();
    const updated = updateEvent(events, 'a', { person: 'Мария', date: { day: 13 } });
    expect(updated).not.toBe(events);
    expect(updated.find((e) => e.id === 'a')).toMatchObject({
      person: 'Мария',
      date: { day: 13, month: 4 },
    });
    expect(events.find((e) => e.id === 'a')?.person).toBe('Маша');

    const removed = removeEvent(events, 'b');
    expect(removed.map((e) => e.id)).toEqual(['a', 'c', 'd']);
    expect(events).toHaveLength(4);
  });

  it('rejects invalid dates on update', () => {
    expect(() => updateEvent(sample(), 'a', { date: { day: 31, month: 3 } })).toThrow(RangeError);
    expect(() => updateEvent(sample(), 'a', { date: { day: 30, month: 1 } })).toThrow(RangeError);
  });

  it('builds localized labels (RU and EN)', () => {
    const events = [
      ev({ id: 'a', person: 'Маша', day: 12, month: 4 }),
      ev({ id: 'b', person: 'Masha', day: 12, month: 4 }),
    ];
    expect(eventsToLabels(events, 2027, 4, 'ru').map((l) => l.text)).toEqual([
      '12 мая — Маша',
      '12 мая — Masha',
    ]);
    expect(eventsToLabels(events, 2027, 4, 'en').map((l) => l.text)).toEqual([
      'May 12 — Маша',
      'May 12 — Masha',
    ]);
    expect(eventsToLabels(events, 2027, 4, 'ru')[0]?.eventId).toBe('a');
    expect(eventsToLabels(events, 2027, 4, 'ru')[0]?.person).toBe('Маша');
  });

  it('stacks labels vertically with the layout hint', () => {
    const events = [
      ev({ id: 'a', person: 'A', day: 1, month: 4 }),
      ev({ id: 'b', person: 'B', day: 2, month: 4 }),
    ];
    const labels = eventsToLabels(events, 2027, 4, 'en', { lineHeightMm: 5 });
    expect(labels.map((l) => l.y)).toEqual([0, 5]);
    expect(labels[0]?.h).toBe(5);
  });
});
