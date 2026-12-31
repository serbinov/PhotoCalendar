'use client';

import { useT } from '@/components/ui/I18nProvider';
import type { StyleDef } from '@/core/templates/styles';
import { cn } from '@/lib/utils';
import type { ProjectDoc } from '@/types';
import { PageThumb } from './PageThumb';

export type StylePreviews = Record<string, ProjectDoc>;

/** Every style shown on a real sheet of the chosen format. */
export function StylePicker({
  styles,
  styleId,
  previews,
  sheet,
  widthPx,
  className,
  onStyle,
}: {
  styles: StyleDef[];
  styleId: string;
  previews: StylePreviews | null;
  sheet: 'cover' | 'month';
  widthPx: number;
  className?: string;
  onStyle: (style: StyleDef) => void;
}) {
  const { t } = useT();
  return (
    <div role="group" aria-label={t('format.lookTitle')} className={cn('grid gap-2', className)}>
      {styles.map((item) => {
        const doc = previews?.[item.id];
        const pageIndex = doc?.pages.findIndex(({ role }) => role === sheet || role === 'poster');
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => onStyle(item)}
            aria-pressed={styleId === item.id}
            className={cn(
              'pcs-choice flex min-w-0 flex-col gap-1.5 rounded-[var(--radius-lg)] p-1.5 text-left text-[0.8125rem] font-semibold',
              styleId === item.id && 'pcs-choice--on',
            )}
          >
            <span className="block w-full overflow-hidden rounded-md ring-1 ring-black/5">
              {doc ? (
                <PageThumb doc={doc} pageIndex={Math.max(0, pageIndex ?? 0)} widthPx={widthPx} />
              ) : null}
            </span>
            <span className="px-0.5 leading-tight">{t(item.nameKey)}</span>
          </button>
        );
      })}
    </div>
  );
}
