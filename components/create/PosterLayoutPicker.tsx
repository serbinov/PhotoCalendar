'use client';

import { useT } from '@/components/ui/I18nProvider';
import { cn } from '@/lib/utils';
import type { ProjectDoc } from '@/types';
import type { CalendarLayout } from '@/types/calendar';
import { PageThumb } from './PageThumb';

type PosterLayout = NonNullable<CalendarLayout['posterLayout']>;

const OPTIONS: { id: PosterLayout; key: string }[] = [
  { id: 'single', key: 'create.posterSingle' },
  { id: 'months', key: 'create.posterMonths' },
];

/** Year poster with a photo above every month, or with one large photo. */
export function PosterLayoutPicker({
  value,
  previews,
  onChange,
}: {
  value: PosterLayout;
  previews: Record<PosterLayout, ProjectDoc>;
  onChange: (value: PosterLayout) => void;
}) {
  const { t } = useT();
  return (
    <section>
      <h3 className="mb-2 text-sm font-semibold">{t('create.posterLayout')}</h3>
      <div
        role="group"
        aria-label={t('create.posterLayout')}
        className="grid grid-cols-[repeat(auto-fill,minmax(max(7.5rem,22%),1fr))] gap-2"
      >
        {OPTIONS.map(({ id, key }) => (
          <button
            key={id}
            type="button"
            data-testid={`poster-layout-${id}`}
            aria-pressed={value === id}
            onClick={() => onChange(id)}
            className={cn(
              'pcs-choice flex min-w-0 flex-col gap-1.5 rounded-[var(--radius-lg)] p-1.5 text-left text-[0.8125rem] font-semibold',
              value === id && 'pcs-choice--on',
            )}
          >
            <span className="block w-full overflow-hidden rounded-md ring-1 ring-black/5">
              <PageThumb doc={previews[id]} pageIndex={0} widthPx={140} />
            </span>
            <span className="px-0.5 leading-tight">{t(key)}</span>
          </button>
        ))}
      </div>
      <h3 className="mt-4 text-sm font-semibold">{t('create.tabStyles')}</h3>
    </section>
  );
}
