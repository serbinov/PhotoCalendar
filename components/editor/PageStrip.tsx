'use client';

import type { Page } from '@/types';
import type { Locale } from '@/lib/locales';
import { useT } from '@/components/ui/I18nProvider';
import { monthNameCapitalized } from '@/lib/dateFormat';
import { cn } from '@/lib/utils';

export interface PageStripProps {
  pages: Page[];
  pageIndex: number;
  locale: Locale;
  onSelect: (index: number) => void;
  onDuplicate: () => void;
}

function pageLabel(page: Page, locale: Locale, t: (key: string, params?: Record<string, string | number>) => string): string {
  switch (page.role) {
    case 'cover':
      return t('editor.cover');
    case 'final':
      return t('editor.final');
    case 'backing':
      return t('editor.backing');
    case 'base':
      return t('editor.base');
    case 'ribbon':
      return page.month !== undefined ? monthNameCapitalized(page.month, locale) : t('editor.ribbon');
    case 'poster':
      return t('calendar.yearAtGlance');
    case 'month':
    default:
      return page.month !== undefined ? monthNameCapitalized(page.month, locale) : t('editor.monthTab', { month: '' });
  }
}

export function PageStrip({ pages, pageIndex, locale, onSelect, onDuplicate }: PageStripProps) {
  const { t } = useT();
  return (
    <div className="pcs-no-print flex h-24 shrink-0 items-center gap-2 overflow-x-auto border-t border-[var(--border)] bg-[var(--surface)] px-3">
      {pages.map((page, index) => (
        <div key={page.id} className="flex shrink-0 flex-col items-center gap-1">
          <button
            type="button"
            onClick={() => onSelect(index)}
            className={cn(
              'flex h-14 w-12 items-center justify-center rounded-md border text-[10px] transition-colors',
              index === pageIndex
                ? 'border-[var(--primary)] bg-[var(--primary)]/10 text-[var(--primary)]'
                : 'border-[var(--border)] bg-[var(--surface-2)] text-[var(--muted)] hover:border-[var(--primary)]/50',
            )}
            aria-pressed={index === pageIndex}
            aria-label={pageLabel(page, locale, t)}
          >
            {pageLabel(page, locale, t)}
          </button>
        </div>
      ))}
      <button type="button" className="pcs-btn pcs-btn--ghost shrink-0 text-xs" onClick={onDuplicate}>
        {t('editor.copyPage')}
      </button>
    </div>
  );
}
