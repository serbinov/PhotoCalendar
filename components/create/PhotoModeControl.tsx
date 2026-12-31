'use client';

import { Maximize, MoveHorizontal, Shrink } from 'lucide-react';
import type { PhotoNode } from '@/types';
import { useT } from '@/components/ui/I18nProvider';
import { cn } from '@/lib/utils';

export type PhotoMode = PhotoNode['crop'];

const MODES: Array<{ id: PhotoMode; labelKey: string; hintKey: string; icon: typeof Maximize }> = [
  { id: 'cover', labelKey: 'photoMode.cover', hintKey: 'photoMode.coverHint', icon: Maximize },
  { id: 'contain', labelKey: 'photoMode.contain', hintKey: 'photoMode.containHint', icon: Shrink },
  {
    id: 'stretch',
    labelKey: 'photoMode.stretch',
    hintKey: 'photoMode.stretchHint',
    icon: MoveHorizontal,
  },
];

export function PhotoModeControl({
  value,
  onChange,
  compact = false,
}: {
  value: PhotoMode;
  onChange: (mode: PhotoMode) => void;
  compact?: boolean;
}) {
  const { t } = useT();
  const active = MODES.find((mode) => mode.id === value);
  return (
    <div>
      <div
        role="group"
        aria-label={t('photoMode.title')}
        className={cn(
          compact
            ? 'flex shrink-0 gap-0.5'
            : 'grid grid-cols-3 gap-1 rounded-[var(--radius-lg)] bg-[var(--surface-2)] p-1',
        )}
      >
        {MODES.map((mode) => {
          const Icon = mode.icon;
          const on = mode.id === value;
          return (
            <button
              key={mode.id}
              type="button"
              aria-pressed={on}
              aria-label={t(mode.labelKey)}
              title={`${t(mode.labelKey)} — ${t(mode.hintKey)}`}
              onClick={() => onChange(mode.id)}
              className={cn(
                'flex items-center justify-center rounded-[var(--radius)] font-semibold transition',
                compact
                  ? 'h-10 w-10 shrink-0 rounded-full'
                  : 'min-h-14 flex-col gap-1 px-1 text-xs',
                on
                  ? 'bg-[var(--surface)] text-[var(--primary)] shadow-[var(--shadow)]'
                  : 'text-[var(--muted)] hover:text-[var(--text)]',
                on && compact && 'bg-[var(--surface-2)] shadow-none',
              )}
            >
              <Icon size={16} />
              {compact ? null : <span>{t(mode.labelKey)}</span>}
            </button>
          );
        })}
      </div>
      {!compact && active ? (
        <p className="mt-1.5 text-xs leading-snug text-[var(--muted)]">{t(active.hintKey)}</p>
      ) : null}
    </div>
  );
}
