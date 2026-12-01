'use client';

import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useT } from '@/components/ui/I18nProvider';
import { useHydrated } from './useHydrated';

export interface ImportSummary {
  added: number;
  skipped: string[];
}

interface EventBulkImportProps {
  open: boolean;
  onClose: () => void;
  onApply: (text: string) => void;
  result: ImportSummary | null;
}

export function EventBulkImport({ open, onClose, onApply, result }: EventBulkImportProps) {
  const { t } = useT();
  const [text, setText] = useState('');
  const mounted = useHydrated();

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open || !mounted) return null;

  const apply = () => {
    onApply(text);
    setText('');
  };

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/40 p-4 sm:items-center">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="events-bulk-title"
        className="pcs-card w-full max-w-xl p-5"
      >
        <div className="mb-3 flex items-center justify-between gap-3">
          <h2 id="events-bulk-title" className="text-base font-semibold">
            {t('events.bulk')}
          </h2>
          <button
            type="button"
            className="pcs-btn pcs-btn--ghost px-2 py-1 text-sm"
            onClick={onClose}
            aria-label={t('common.close')}
          >
            {t('common.close')}
          </button>
        </div>
        <label htmlFor="events-bulk-text" className="pcs-label">
          {t('events.bulkHint')}
        </label>
        <textarea
          id="events-bulk-text"
          className="pcs-input min-h-[9rem] font-mono"
          value={text}
          onChange={(e) => setText(e.target.value)}
          spellCheck={false}
          autoFocus
        />
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <button
            type="button"
            className="pcs-btn pcs-btn--primary"
            onClick={apply}
            disabled={text.trim().length === 0}
          >
            {t('events.bulkApply')}
          </button>
          <button type="button" className="pcs-btn" onClick={onClose}>
            {t('common.cancel')}
          </button>
        </div>
        <ImportSummaryBox result={result} />
      </div>
    </div>,
    document.body,
  );
}

export function ImportSummaryBox({ result }: { result: ImportSummary | null }) {
  const { t } = useT();
  if (!result) return null;
  return (
    <div className="mt-4 rounded-lg border border-[var(--border)] bg-[var(--surface-2)] p-3 text-sm">
      <p className="font-medium" role="status" aria-live="polite">
        {t('events.importResult', { added: result.added, skipped: result.skipped.length })}
      </p>
      {result.skipped.length > 0 ? (
        <ul className="mt-2 list-inside list-disc font-mono text-xs text-[var(--danger)]">
          {result.skipped.map((line, index) => (
            <li key={`${index}-${line}`}>{line}</li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
