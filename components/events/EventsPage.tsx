'use client';

import { useMemo, useRef, useState } from 'react';
import { Download, Plus, Upload } from 'lucide-react';
import { useT } from '@/components/ui/I18nProvider';
import {
  findDuplicates,
  groupByMonth,
  EVENT_KINDS,
  type EventDuplicatePair,
} from '@/core/events/eventEngine';
import {
  mergeEvents,
  parseBulk,
  parseCsv,
  parseIcs,
  toCsv,
  toIcs,
  toJson,
} from '@/core/events/eventImport';
import type { BulkParseResult } from '@/core/events/eventImport';
import { useEventStore } from '@/stores/eventStore';
import type { EventItem, EventKind } from '@/types/project';
import { EventAccordion, eventDisplayName } from './EventAccordion';
import { EventBulkImport, ImportSummaryBox, type ImportSummary } from './EventBulkImport';
import { EventQuickForm } from './EventQuickForm';
import { useHydrated } from './useHydrated';

const MONTHS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11] as const;

const KIND_KEY: Record<EventKind, string> = {
  birthday: 'events.birthdays',
  anniversary: 'events.anniversaries',
  holiday: 'events.holidays',
  custom: 'events.custom',
};

function summarize(parsed: BulkParseResult, merged: ReturnType<typeof mergeEvents>): ImportSummary {
  const skipped = [...parsed.skipped.map((line) => line.text || `#${line.line}`)];
  skipped.push(...merged.skipped.map((ev) => ev.person ?? ev.id));
  return { added: merged.added.length, skipped };
}

function downloadBlob(data: string, fileName: string, type: string) {
  const blob = new Blob([data], { type });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  link.rel = 'noopener';
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

export function EventsPage() {
  const { t, locale } = useT();
  const hydrated = useHydrated();
  const events = useEventStore((s) => s.events);
  const addMany = useEventStore((s) => s.addMany);

  const [openMonths, setOpenMonths] = useState<ReadonlySet<number>>(() => new Set<number>(MONTHS));
  const [bulkOpen, setBulkOpen] = useState(false);
  const [exportFormat, setExportFormat] = useState<'json' | 'csv' | 'ics'>('json');
  const [bulkResult, setBulkResult] = useState<ImportSummary | null>(null);
  const [fileResult, setFileResult] = useState<ImportSummary | null>(null);
  const [warning, setWarning] = useState<string[]>([]);
  const fileRef = useRef<HTMLInputElement>(null);

  const visibleEvents = useMemo(() => (hydrated ? events : []), [hydrated, events]);

  const groups = useMemo(() => groupByMonth(visibleEvents), [visibleEvents]);

  const duplicateIds = useMemo(() => {
    const ids = new Set<string>();
    for (const pair of findDuplicates(visibleEvents)) {
      ids.add(pair.a.id);
      ids.add(pair.b.id);
    }
    return ids;
  }, [visibleEvents]);

  const applyImport = (parsed: BulkParseResult, existing: EventItem[]): ImportSummary => {
    const merged = mergeEvents(existing, parsed.events);
    if (merged.added.length) {
      addMany(merged.added);
      setOpenMonths((prev) => {
        const next = new Set(prev);
        for (const ev of merged.added) next.add(ev.date.month);
        return next;
      });
    }
    return summarize(parsed, merged);
  };

  const handleBulkApply = (text: string) => {
    const parsed = parseBulk(text);
    setBulkResult(applyImport(parsed, events));
  };

  const handleFile: React.ChangeEventHandler<HTMLInputElement> = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    const text = await file.text();
    const lower = file.name.toLowerCase();
    let parsed: BulkParseResult;
    if (lower.endsWith('.ics')) parsed = parseIcs(text);
    else if (lower.endsWith('.csv')) parsed = parseCsv(text);
    else if (text.includes('BEGIN:VCALENDAR')) parsed = parseIcs(text);
    else parsed = parseCsv(text);
    setFileResult(applyImport(parsed, events));
  };

  const handleAdded = (month: number, eventId: string) => {
    setOpenMonths((prev) => new Set(prev).add(month));
    const current = useEventStore.getState().events;
    const flagged = findDuplicates(current).filter(
      (pair: EventDuplicatePair) => pair.a.id === eventId || pair.b.id === eventId,
    );
    const names =
      flagged.length > 0
        ? [
            ...new Set(
              flagged.map((pair) => {
                const other = pair.a.id === eventId ? pair.b : pair.a;
                return eventDisplayName(other, pair.person);
              }),
            ),
          ]
        : [];
    setWarning(names);
  };

  const toggleMonth = (month: number) => {
    setOpenMonths((prev) => {
      const next = new Set(prev);
      if (next.has(month)) next.delete(month);
      else next.add(month);
      return next;
    });
  };

  const exportFile = (format: 'json' | 'csv' | 'ics') => {
    const stamp = new Date().toISOString().slice(0, 10);
    if (format === 'json') {
      downloadBlob(toJson(events, { locale }), `events-${stamp}.json`, 'application/json');
    } else if (format === 'csv') {
      downloadBlob(toCsv(events), `events-${stamp}.csv`, 'text/csv;charset=utf-8');
    } else {
      downloadBlob(toIcs(events), `events-${stamp}.ics`, 'text/calendar;charset=utf-8');
    }
  };

  const total = visibleEvents.length;

  return (
    <div className="mx-auto w-full max-w-6xl px-4 py-6">
      <header className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="pcs-display text-3xl">{t('events.title')}</h1>
          <p className="text-sm text-[var(--muted)]">{t('events.eventsCount', { count: total })}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" className="pcs-btn" onClick={() => setBulkOpen(true)}>
            <Plus size={15} /> {t('events.bulk')}
          </button>
          <button
            type="button"
            className="pcs-btn"
            onClick={() => fileRef.current?.click()}
            aria-label={t('events.import')}
          >
            <Upload size={15} /> {t('events.import')}
          </button>
          <span className="mx-1 hidden h-6 w-px bg-[var(--border)] sm:block" aria-hidden />
          <div className="w-24">
            <select
              className="pcs-input"
              value={exportFormat}
              onChange={(event) => {
                const value = event.target.value;
                setExportFormat(value === 'csv' || value === 'ics' ? value : 'json');
              }}
              aria-label={t('events.export')}
            >
              <option value="json">JSON</option>
              <option value="csv">CSV</option>
              <option value="ics">ICS</option>
            </select>
          </div>
          <button type="button" className="pcs-btn" onClick={() => exportFile(exportFormat)}>
            <Download size={15} /> {t('events.export')}
          </button>
        </div>
        <input
          ref={fileRef}
          type="file"
          className="hidden"
          accept=".csv,.ics,text/csv,text/calendar"
          onChange={handleFile}
          tabIndex={-1}
          aria-hidden
        />
      </header>

      <p className="mb-3 text-xs text-[var(--muted)]" aria-live="polite">
        {EVENT_KINDS.map(
          (kind) =>
            `${t(KIND_KEY[kind])}: ${visibleEvents.filter((ev) => ev.kind === kind).length}`,
        ).join(' · ')}
      </p>

      {fileResult ? <ImportSummaryBox result={fileResult} /> : null}
      {warning.length > 0 ? (
        <div
          role="alert"
          className="mt-3 rounded-lg border border-[var(--danger)] bg-[var(--surface-2)] px-3 py-2 text-sm text-[var(--danger)]"
        >
          {warning.map((name) => t('events.duplicate', { person: name })).join('; ')}
        </div>
      ) : null}

      <div className="my-4">
        <EventQuickForm onAdded={handleAdded} />
      </div>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        {groups.map((group) => (
          <EventAccordion
            key={group.month}
            month={group.month}
            items={group.items}
            expanded={openMonths.has(group.month)}
            onToggle={() => toggleMonth(group.month)}
            duplicateIds={duplicateIds}
          />
        ))}
      </div>

      <EventBulkImport
        open={bulkOpen}
        onClose={() => setBulkOpen(false)}
        onApply={handleBulkApply}
        result={bulkResult}
      />
    </div>
  );
}
