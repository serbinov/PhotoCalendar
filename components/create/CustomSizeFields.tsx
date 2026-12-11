'use client';

import { useState } from 'react';
import { ArrowLeftRight } from 'lucide-react';
import { useT } from '@/components/ui/I18nProvider';
import { CUSTOM_LIMITS, clampCustomSize, isCustomSizeValid } from '@/core/print/customProfile';
import { cn } from '@/lib/utils';
import type { PrintFamily, SizeMm } from '@/types/print';

export function CustomSizeFields({
  family,
  size,
  onChange,
  idPrefix = 'custom',
}: {
  family: PrintFamily;
  size: SizeMm;
  onChange: (size: SizeMm) => void;
  idPrefix?: string;
}) {
  const { t } = useT();
  const limits = CUSTOM_LIMITS[family];
  const [draft, setDraft] = useState<{ w: string; h: string } | null>(null);
  const shownW = draft?.w ?? String(size.w);
  const shownH = draft?.h ?? String(size.h);
  const parsed = { w: Number(shownW), h: Number(shownH) };
  const invalid = !isCustomSizeValid(family, parsed);

  const update = (axis: 'w' | 'h', value: string) => {
    const next = { w: shownW, h: shownH, [axis]: value };
    setDraft(next);
    const candidate = { w: Number(next.w), h: Number(next.h) };
    if (next.w !== '' && next.h !== '' && isCustomSizeValid(family, candidate)) onChange(candidate);
  };

  const settle = () => {
    if (draft === null) return;
    const clamped = clampCustomSize(family, { w: Number(draft.w), h: Number(draft.h) });
    setDraft(null);
    onChange(clamped);
  };

  const field = (axis: 'w' | 'h', label: string, min: number, max: number, value: string) => (
    <label className="block min-w-0 flex-1 text-xs font-semibold text-[var(--muted)]">
      {label}
      <input
        id={`${idPrefix}-${axis}`}
        data-testid={`custom-${axis === 'w' ? 'width' : 'height'}`}
        type="number"
        inputMode="numeric"
        min={min}
        max={max}
        step={1}
        value={value}
        onChange={(event) => update(axis, event.target.value)}
        onBlur={settle}
        aria-invalid={invalid}
        className={cn(
          'mt-1 h-11 w-full rounded-xl border bg-[var(--surface)] px-3 text-base font-bold tabular-nums text-[var(--text)] outline-none transition focus:border-[var(--primary)] focus:ring-2 focus:ring-[var(--primary)]/25',
          invalid ? 'border-red-400' : 'border-[var(--border)]',
        )}
      />
    </label>
  );

  return (
    <div data-testid="custom-size">
      <div className="flex items-end gap-2">
        {field('w', t('format.width'), limits.minW, limits.maxW, shownW)}
        <button
          type="button"
          className="pcs-btn pcs-btn--icon mb-0.5 shrink-0"
          aria-label={t('format.swap')}
          title={t('format.swap')}
          onClick={() => {
            setDraft(null);
            onChange(clampCustomSize(family, { w: parsed.h || size.h, h: parsed.w || size.w }));
          }}
        >
          <ArrowLeftRight size={16} />
        </button>
        {field('h', t('format.height'), limits.minH, limits.maxH, shownH)}
      </div>
      <p
        role={invalid ? 'alert' : undefined}
        className={cn(
          'mt-2 text-xs leading-snug',
          invalid ? 'text-red-600' : 'text-[var(--muted)]',
        )}
      >
        {t(invalid ? 'format.limitsError' : 'format.limits', {
          minW: limits.minW,
          maxW: limits.maxW,
          minH: limits.minH,
          maxH: limits.maxH,
        })}
      </p>
    </div>
  );
}
