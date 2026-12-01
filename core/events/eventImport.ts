import { daysInMonth } from '@/core/calendar/calendarEngine';
import { formatDate } from '@/lib/dateFormat';
import type { Locale } from '@/lib/locales';
import type { EventItem, EventKind } from '@/types/project';
import {
  createEvent,
  eventColorDefault,
  eventIcon,
  EVENT_KINDS,
  normalizePerson,
  type CreateEventInput,
} from './eventEngine';

export interface SkippedLine {
  line: number;
  text: string;
  reason: string;
}

export interface BulkParseResult {
  events: EventItem[];
  skipped: SkippedLine[];
}

export interface MergeResult {
  added: EventItem[];
  skipped: EventItem[];
  events: EventItem[];
}

const MONTHS_RU = [
  ['янв', 0],
  ['фев', 1],
  ['мар', 2],
  ['апр', 3],
  ['ма', 4],
  ['июн', 5],
  ['июл', 6],
  ['авг', 7],
  ['сен', 8],
  ['окт', 9],
  ['ноя', 10],
  ['дек', 11],
] as const;

const MONTHS_EN = [
  ['jan', 0],
  ['feb', 1],
  ['mar', 2],
  ['apr', 3],
  ['may', 4],
  ['jun', 5],
  ['jul', 6],
  ['aug', 7],
  ['sep', 8],
  ['oct', 9],
  ['nov', 10],
  ['dec', 11],
] as const;

/**
 * Lenient single-date parser. Accepts `ДД.ММ.ГГГГ`, `ДД.ММ`, `ДД.ММ.ГГ`,
 * `YYYY-MM-DD`, `YYYY/MM/DD`, `DD/MM/YYYY`, `DD-MM` and `12 мая [1990]`.
 */
export function parseEventDate(raw: string): { day: number; month: number; year?: number } | null {
  const text = raw.trim().toLowerCase().replace(/\s+/g, ' ');
  if (!text) return null;

  let m = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/.exec(text);
  if (m) return validate(Number(m[3]), Number(m[2]) - 1, Number(m[1]));

  m = /^(\d{1,2})[./-](\d{1,2})(?:[./-](\d{2,4}))?$/.exec(text);
  if (m) {
    const year = m[3] === undefined ? undefined : fixYear(Number(m[3]));
    return validate(Number(m[1]), Number(m[2]) - 1, year);
  }

  m = /^(\d{1,2})\s+([a-zа-яё]+)\.?(?:\s+(\d{4}|\d{2}))?$/u.exec(text);
  if (m) {
    const month = monthFromName(m[2] ?? '');
    if (month === undefined) return null;
    const year = m[3] === undefined ? undefined : fixYear(Number(m[3]));
    return validate(Number(m[1]), month, year);
  }
  return null;
}

function fixYear(year: number): number {
  if (year >= 100) return year;
  return year > 30 ? 1900 + year : 2000 + year;
}

function monthFromName(name: string): number | undefined {
  const token = name.slice(0, 4);
  if (name.startsWith('май') || name === 'мая' || name.startsWith('мае')) return 4;
  for (const [prefix, index] of MONTHS_RU) {
    if (token.startsWith(prefix)) return index;
  }
  for (const [prefix, index] of MONTHS_EN) {
    if (token.startsWith(prefix)) return index;
  }
  return undefined;
}

function validate(day: number, month: number, year?: number) {
  if (month < 0 || month > 11) return null;
  const max = month === 1 ? 29 : daysInMonth(year ?? 2024, month);
  if (day < 1 || day > max) return null;
  if (year !== undefined && (!Number.isInteger(year) || year < 1)) return null;
  return { day, month, ...(year !== undefined ? { year } : {}) };
}

function invalidLine(line: number, text: string, reason: string): SkippedLine {
  return { line, text: text.trim(), reason };
}

function buildEvent(input: CreateEventInput, kind: EventKind): EventItem | null {
  try {
    return createEvent({ ...input, kind });
  } catch {
    return null;
  }
}

/**
 * Parses one record per line:
 * `Имя, ДД.ММ.ГГГГ`, `Имя, ДД.ММ`, `FirstName Last, 1990-05-12`, `Name 12.05 [1990]`.
 * Blank lines and `#` comments are ignored, bad lines are reported, never thrown.
 */
export function parseBulk(text: string, defaultKind: EventKind = 'birthday'): BulkParseResult {
  const kind = EVENT_KINDS.includes(defaultKind) ? defaultKind : 'birthday';
  const events: EventItem[] = [];
  const skipped: SkippedLine[] = [];

  text.split(/\r?\n/).forEach((raw, index) => {
    const lineNo = index + 1;
    const line = raw.trim();
    if (!line || line.startsWith('#')) return;

    let name = '';
    let dateText = '';
    const comma = line.indexOf(',');
    if (comma >= 0) {
      name = line.slice(0, comma).trim();
      dateText = line.slice(comma + 1).trim();
    } else {
      const trailing =
        /^(.*?)[\s,;]+(\d{1,2}[./-]\d{1,2}(?:[./-]\d{2,4})?|\d{4}-\d{1,2}-\d{1,2})$/u.exec(line);
      if (trailing) {
        name = (trailing[1] ?? '').trim();
        dateText = (trailing[2] ?? '').trim();
      }
    }

    if (!dateText) {
      skipped.push(invalidLine(lineNo, line, 'missing date'));
      return;
    }
    const date = parseEventDate(dateText);
    if (!date) {
      skipped.push(invalidLine(lineNo, line, `invalid date: ${dateText}`));
      return;
    }
    if (!name) {
      skipped.push(invalidLine(lineNo, line, 'missing name'));
      return;
    }
    const ev = buildEvent({ person: name, ...date, repeatYearly: true }, kind);
    if (ev) events.push(ev);
    else skipped.push(invalidLine(lineNo, line, 'invalid event'));
  });

  return { events, skipped };
}

interface IcsProperty {
  name: string;
  params: string;
  value: string;
}

function unfoldIcs(text: string): string[] {
  return text
    .replace(/\r\n?/g, '\n')
    .replace(/\n[ \t]/g, '')
    .split('\n');
}

function parseIcsLine(line: string): IcsProperty | null {
  const colon = line.indexOf(':');
  if (colon <= 0) return null;
  const head = line.slice(0, colon);
  const value = line.slice(colon + 1);
  const semi = head.indexOf(';');
  const name = (semi >= 0 ? head.slice(0, semi) : head).toUpperCase();
  const params = semi >= 0 ? head.slice(semi + 1) : '';
  return { name, params, value };
}

function unescapeIcs(value: string): string {
  return value
    .replace(/\\n/gi, ' ')
    .replace(/\\,/g, ',')
    .replace(/\\;/g, ';')
    .replace(/\\\\/g, '\\')
    .trim();
}

/**
 * Minimal VEVENT parser: `SUMMARY`, `DTSTART` (VALUE=DATE or `YYYYMMDD`) and
 * `RRULE:FREQ=YEARLY` are honoured, everything else is ignored.
 */
export function parseIcs(text: string): BulkParseResult {
  const events: EventItem[] = [];
  const skipped: SkippedLine[] = [];

  const lines = unfoldIcs(text);
  let current: {
    summary?: string;
    date?: { day: number; month: number; year?: number };
    yearly: boolean;
  } | null = null;
  let startLine = 0;
  let depth = 0;

  const flush = () => {
    if (!current) return;
    const { summary, date, yearly } = current;
    if (!date) {
      skipped.push(invalidLine(startLine, summary ?? '', 'VEVENT without DTSTART'));
    } else {
      const ev = buildEvent(
        { person: summary?.trim() || undefined, ...date, repeatYearly: yearly },
        'birthday',
      );
      if (ev) events.push(ev);
      else skipped.push(invalidLine(startLine, summary ?? '', 'invalid VEVENT date'));
    }
    current = null;
  };

  lines.forEach((raw, index) => {
    const line = raw.trim();
    if (!line) return;
    const prop = parseIcsLine(line);
    if (!prop) return;
    if (prop.name === 'BEGIN' && prop.value.trim().toUpperCase() === 'VEVENT') {
      depth += 1;
      current = { yearly: false };
      startLine = index + 1;
      return;
    }
    if (prop.name === 'END' && prop.value.trim().toUpperCase() === 'VEVENT') {
      depth = Math.max(0, depth - 1);
      flush();
      return;
    }
    if (!current) return;
    switch (prop.name) {
      case 'SUMMARY':
        current.summary = unescapeIcs(prop.value);
        break;
      case 'DTSTART': {
        const value = prop.value.trim();
        const date = parseIcsDate(value, prop.params);
        if (date) {
          current.date = date;
        } else {
          current.date = undefined;
        }
        break;
      }
      case 'RRULE':
        current.yearly = /FREQ=YEARLY/i.test(prop.value);
        break;
      default:
        break;
    }
  });

  if (current) flush();
  return { events, skipped };
}

function parseIcsDate(
  value: string,
  params: string,
): { day: number; month: number; year?: number } | null {
  const isDate = /VALUE=DATE(?!-TIME)/i.test(params);
  const compact = /^(\d{4})(\d{2})(\d{2})(?:T[\dZ+/-]*)?$/.exec(value);
  if (compact) {
    return validate(Number(compact[3]), Number(compact[2]) - 1, Number(compact[1]));
  }
  if (isDate) {
    const partial = /^--(\d{2})(\d{2})$/.exec(value);
    if (partial) return validate(Number(partial[2]), Number(partial[1]) - 1, undefined);
  }
  return null;
}

interface CsvRecord {
  cells: string[];
  line: number;
}

function splitCsvRecords(text: string, separator: string): CsvRecord[] {
  const records: CsvRecord[] = [];
  let field = '';
  let cells: string[] = [];
  let quoted = false;
  let line = 1;
  let recordLine = 1;
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          quoted = false;
        }
      } else {
        if (ch === '\n') line += 1;
        field += ch;
      }
    } else if (ch === '"') {
      quoted = true;
    } else if (ch === separator) {
      cells.push(field);
      field = '';
    } else if (ch === '\n') {
      cells.push(field);
      records.push({ cells, line: recordLine });
      cells = [];
      field = '';
      line += 1;
      recordLine = line;
    } else if (ch !== '\r') {
      field += ch;
    }
  }
  if (field.length || cells.length) {
    cells.push(field);
    records.push({ cells, line: recordLine });
  }
  return records;
}

/**
 * Header-detecting CSV parser. Recognizes `name|person`, `date|birthday` and an
 * optional `year` column; supports `,`/`;` separators and quoted fields.
 * Without a header the first two columns are treated as name and date.
 */
export function parseCsv(text: string, defaultKind: EventKind = 'birthday'): BulkParseResult {
  const kind = EVENT_KINDS.includes(defaultKind) ? defaultKind : 'birthday';
  const events: EventItem[] = [];
  const skipped: SkippedLine[] = [];

  const firstLine = text.split(/\r?\n/, 1)[0] ?? '';
  const separator = firstLine.includes(';') ? ';' : ',';
  const records = splitCsvRecords(text, separator).filter((rec) =>
    rec.cells.some((c) => c.trim().length > 0),
  );
  if (records.length === 0) return { events, skipped };

  const header = records[0]!.cells.map((c) => c.trim().toLowerCase());
  const findCol = (...names: string[]) => header.findIndex((h) => names.includes(h));
  let nameCol = findCol('name', 'person', 'имя', 'фио');
  let dateCol = findCol('date', 'birthday', 'birthdate', 'дата', 'дата рождения');
  let yearCol = findCol('year', 'год');
  let body = records;
  if (nameCol < 0 && dateCol < 0) {
    nameCol = 0;
    dateCol = 1;
    yearCol = -1;
  } else {
    body = records.slice(1);
  }

  for (const rec of body) {
    const lineText = rec.cells.join(separator);
    const name = nameCol >= 0 ? (rec.cells[nameCol] ?? '').trim() : '';
    const dateRaw = dateCol >= 0 ? (rec.cells[dateCol] ?? '').trim() : '';
    if (!dateRaw) {
      skipped.push(invalidLine(rec.line, lineText, 'missing date'));
      continue;
    }
    const date = parseEventDate(dateRaw);
    if (!date) {
      skipped.push(invalidLine(rec.line, lineText, `invalid date: ${dateRaw}`));
      continue;
    }
    if (!name) {
      skipped.push(invalidLine(rec.line, lineText, 'missing name'));
      continue;
    }
    let year = date.year;
    if (year === undefined && yearCol >= 0) {
      const yearText = Number((rec.cells[yearCol] ?? '').trim());
      if (Number.isInteger(yearText) && yearText > 0) year = yearText;
    }
    const ev = buildEvent(
      { person: name, day: date.day, month: date.month, year, repeatYearly: true },
      kind,
    );
    if (ev) events.push(ev);
    else skipped.push(invalidLine(rec.line, lineText, 'invalid event'));
  }

  return { events, skipped };
}

function escapeIcs(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r?\n/g, '\\n');
}

function pad(value: number): string {
  return String(value).padStart(2, '0');
}

const KIND_SUMMARY: Record<EventKind, string> = {
  birthday: 'Birthday',
  anniversary: 'Anniversary',
  holiday: 'Holiday',
  custom: 'Event',
};

/** Serializes events as an iCalendar feed with yearly recurring all-day VEVENTs. */
export function toIcs(events: EventItem[]): string {
  const out: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//PhotoCalendar Studio//Events//EN',
    'CALSCALE:GREGORIAN',
  ];
  for (const ev of events) {
    const { day, month, year } = ev.date;
    const y = year ?? 2000;
    const summary = ev.person?.trim() || ev.label?.trim() || KIND_SUMMARY[ev.kind];
    out.push('BEGIN:VEVENT');
    out.push(`UID:${escapeIcs(ev.id)}@photocalendar`);
    out.push('DTSTAMP:19700101T000000Z');
    out.push(`DTSTART;VALUE=DATE:${y}${pad(month + 1)}${pad(day)}`);
    if (ev.repeatYearly) {
      out.push('RRULE:FREQ=YEARLY');
    } else {
      out.push(`DTEND;VALUE=DATE:${y}${pad(month + 1)}${pad(day)}`);
    }
    out.push(`SUMMARY:${escapeIcs(summary || KIND_SUMMARY[ev.kind])}`);
    if (ev.icon) out.push(`X-PC-ICON;VALUE=TEXT:${escapeIcs(ev.icon)}`);
    if (ev.color) out.push(`X-PC-COLOR;VALUE=TEXT:${ev.color}`);
    out.push(`X-PC-KIND;VALUE=TEXT:${ev.kind}`);
    out.push('END:VEVENT');
  }
  out.push('END:VCALENDAR');
  return out.join('\r\n') + '\r\n';
}

function csvCell(value: string, separator: string): string {
  if (
    value.includes('"') ||
    value.includes(separator) ||
    value.includes('\n') ||
    value.includes('\r')
  ) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

/** Serializes events as a CSV table with a `name;date;year;kind;icon` header. */
export function toCsv(events: EventItem[], separator: ',' | ';' = ';'): string {
  const sep = separator === ',' ? ',' : ';';
  const rows: string[][] = [['name', 'date', 'year', 'kind', 'icon']];
  for (const ev of sortByDate(events)) {
    rows.push([
      ev.person?.trim() ?? '',
      `${pad(ev.date.day)}.${pad(ev.date.month + 1)}`,
      ev.date.year !== undefined ? String(ev.date.year) : '',
      ev.kind,
      ev.icon ?? '',
    ]);
  }
  return rows.map((row) => row.map((cell) => csvCell(cell, sep)).join(sep)).join('\r\n') + '\r\n';
}

export interface JsonExportOptions {
  locale?: Locale;
  includeLabels?: boolean;
}

/** Serializes events as readable JSON, optionally with localized labels. */
export function toJson(events: EventItem[], options: JsonExportOptions = {}): string {
  const payload = sortByDate(events).map((ev) => {
    const base = {
      id: ev.id,
      kind: ev.kind,
      person: ev.person ?? '',
      day: ev.date.day,
      month: ev.date.month,
      year: ev.date.year ?? null,
      repeatYearly: ev.repeatYearly,
      color: ev.color ?? eventColorDefault(eventIcon(ev)),
      icon: ev.icon ?? eventIcon(ev),
      note: ev.note ?? '',
    };
    if (!options.includeLabels) return base;
    const locale = options.locale ?? 'ru';
    return { ...base, label: formatDate(ev.date.day, ev.date.month, ev.date.year, locale) };
  });
  return JSON.stringify(payload, null, 2);
}

function sortByDate(events: EventItem[]): EventItem[] {
  return [...events].sort(
    (a, b) =>
      a.date.month - b.date.month ||
      a.date.day - b.date.day ||
      (a.person ?? '').localeCompare(b.person ?? '', undefined, { sensitivity: 'base' }),
  );
}

function eventKey(ev: EventItem): string {
  const name = normalizePerson(ev.person ?? ev.label);
  return `${name}|${ev.date.month}|${ev.date.day}|${ev.date.year ?? ''}`;
}

/** Adds incoming events that do not duplicate existing ones (by name + date). */
export function mergeEvents(existing: EventItem[], incoming: EventItem[]): MergeResult {
  const seen = new Set(existing.map(eventKey));
  const added: EventItem[] = [];
  const skipped: EventItem[] = [];
  for (const ev of incoming) {
    const key = eventKey(ev);
    if (seen.has(key)) {
      skipped.push(ev);
    } else {
      seen.add(key);
      added.push(ev);
    }
  }
  return { added, skipped, events: [...existing, ...added] };
}
