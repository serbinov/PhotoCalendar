import { describe, expect, it } from 'vitest';
import type { EventItem } from '@/types/project';
import { createEvent } from './eventEngine';
import {
  mergeEvents,
  parseBulk,
  parseCsv,
  parseEventDate,
  parseIcs,
  toCsv,
  toIcs,
  toJson,
} from './eventImport';

const at = (events: EventItem[], person: string) => events.find((e) => e.person === person);

describe('parseBulk — tolerant line parser', () => {
  it('parses comma separated DD.MM.YYYY, DD.MM, ISO and trailing dates', () => {
    const text = [
      '# family birthdays',
      '',
      'Имя, 12.05.1990',
      'Мама, 07.03',
      'FirstName Last, 1990-05-12',
      'Name 12.05',
      'Bad line without date',
      'Wrong, 31.04',
    ].join('\n');
    const { events, skipped } = parseBulk(text);
    expect(events).toHaveLength(4);
    expect(events[0]?.date).toEqual({ day: 12, month: 4, year: 1990 });
    expect(events[1]?.date).toEqual({ day: 7, month: 2 });
    expect(events[2]?.person).toBe('FirstName Last');
    expect(events[3]).toMatchObject({ person: 'Name', date: { day: 12, month: 4 } });
    expect(events.every((e) => e.kind === 'birthday' && e.repeatYearly)).toBe(true);
    expect(skipped).toHaveLength(2);
    expect(skipped.map((s) => s.line)).toEqual([7, 8]);
  });

  it('accepts a custom default kind and CRLF input', () => {
    const { events } = parseBulk('Wedding, 01.06.2010\r\n', 'anniversary');
    expect(events[0]?.kind).toBe('anniversary');
  });

  it('never throws on garbage input', () => {
    const result = parseBulk('\n,,,\n???\n,,\n');
    expect(result.events).toHaveLength(0);
    expect(result.skipped.length).toBeGreaterThan(0);
  });

  it('parses leading ISO dates and month names via parseEventDate', () => {
    expect(parseEventDate('1990-05-12')).toEqual({ day: 12, month: 4, year: 1990 });
    expect(parseEventDate('12 мая 1990')).toEqual({ day: 12, month: 4, year: 1990 });
    expect(parseEventDate('12 May')).toEqual({ day: 12, month: 4 });
    expect(parseEventDate('12.13')).toBeNull();
  });
});

describe('parseIcs — minimal VEVENT parser', () => {
  it('maps SUMMARY, DTSTART and RRULE to birthdays', () => {
    const ics = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'X-UNKNOWN:ignored',
      'BEGIN:VEVENT',
      'UID:1@x',
      'DTSTART;VALUE=DATE:19900512',
      'RRULE:FREQ=YEARLY',
      'SUMMARY:Masha Ivanova\\, Jr.',
      'END:VEVENT',
      'END:VCALENDAR',
    ].join('\r\n');
    const { events, skipped } = parseIcs(ics);
    expect(skipped).toHaveLength(0);
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({
      person: 'Masha Ivanova, Jr.',
      date: { day: 12, month: 4, year: 1990 },
      repeatYearly: true,
      kind: 'birthday',
    });
  });

  it('honours unfolded lines and non-yearly events', () => {
    const ics = [
      'BEGIN:VCALENDAR',
      'BEGIN:VEVENT',
      'DTSTART:20100601',
      'SUMMARY:Wedding',
      'END:VEVENT',
      'BEGIN:VEVENT',
      'SUMMARY:No start',
      'END:VEVENT',
      'END:VCALENDAR',
    ].join('\n');
    const { events, skipped } = parseIcs(ics);
    expect(events[0]).toMatchObject({
      repeatYearly: false,
      date: { day: 1, month: 5, year: 2010 },
    });
    expect(skipped).toHaveLength(1);
  });
});

describe('parseCsv — header detection', () => {
  it('detects name/date headers with quoted fields (comma)', () => {
    const csv = 'name,date\n"Smith, John",12.05\n"Anna",07.03.1990\n';
    const { events, skipped } = parseCsv(csv);
    expect(skipped).toHaveLength(0);
    expect(events.map((e) => e.person)).toEqual(['Smith, John', 'Anna']);
    expect(events[1]?.date).toEqual({ day: 7, month: 2, year: 1990 });
  });

  it('supports semicolons, CRLF and a separate year column', () => {
    const csv = 'person;birthday;year\r\nМаша;12.05;1990\r\nPetya;03.06;\r\n';
    const { events } = parseCsv(csv);
    expect(events).toHaveLength(2);
    expect(events[0]?.date).toEqual({ day: 12, month: 4, year: 1990 });
    expect(events[1]?.date).toEqual({ day: 3, month: 5 });
  });

  it('falls back to the first two columns and reports bad rows', () => {
    const csv = 'Маша,12.05\nBad,99.99\n,01.01\n';
    const { events, skipped } = parseCsv(csv);
    expect(events).toHaveLength(1);
    expect(skipped).toHaveLength(2);
  });
});

describe('exporters and merge', () => {
  const events = [
    createEvent({ id: 'a', person: 'Маша', day: 12, month: 4, year: 1990 }),
    createEvent({ id: 'b', person: 'Petya', day: 3, month: 4 }),
  ];

  it('roundtrips toIcs → parseIcs', () => {
    const back = parseIcs(toIcs(events));
    expect(back.skipped).toHaveLength(0);
    expect(back.events).toHaveLength(2);
    expect(at(back.events, 'Маша')?.date).toEqual({ day: 12, month: 4, year: 1990 });
    expect(at(back.events, 'Petya')?.repeatYearly).toBe(true);
  });

  it('roundtrips toCsv → parseCsv for both separators', () => {
    for (const sep of [';', ','] as const) {
      const back = parseCsv(toCsv(events, sep));
      expect(back.skipped).toHaveLength(0);
      expect(back.events).toHaveLength(2);
      expect(at(back.events, 'Маша')?.date).toEqual({ day: 12, month: 4, year: 1990 });
    }
  });

  it('serializes readable JSON', () => {
    const parsed = JSON.parse(toJson(events)) as Array<Record<string, unknown>>;
    expect(parsed).toHaveLength(2);
    expect(parsed[0]).toMatchObject({ person: 'Petya', day: 3, month: 4, year: null });
    const labeled = JSON.parse(toJson(events, { includeLabels: true, locale: 'en' }));
    expect(labeled[1].label).toBe('May 12, 1990');
  });

  it('merges without duplicates', () => {
    const incoming = [
      createEvent({ id: 'c', person: ' маша ', day: 12, month: 4, year: 1990 }),
      createEvent({ id: 'd', person: 'New', day: 1, month: 0 }),
    ];
    const result = mergeEvents(events, incoming);
    expect(result.added.map((e) => e.id)).toEqual(['d']);
    expect(result.skipped.map((e) => e.id)).toEqual(['c']);
    expect(result.events.map((e) => e.id)).toEqual(['a', 'b', 'd']);
  });
});
