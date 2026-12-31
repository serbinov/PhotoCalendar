'use client';

import { useT } from '@/components/ui/I18nProvider';
import type { SizeMm } from '@/types/print';

const LINE = 'flex-1 bg-[var(--muted)] opacity-60';
const TICK = 'shrink-0 bg-[var(--muted)] opacity-60';

/** Width above the sheet and height on its right; the parent must be the sheet itself. */
export function SheetDimensions({ size }: { size: SizeMm }) {
  const { t } = useT();
  const text =
    'shrink-0 whitespace-nowrap font-mono text-[0.8125rem] leading-none tabular-nums text-[var(--muted)]';
  return (
    <div className="pointer-events-none" data-testid="sheet-dimensions">
      <div className="absolute inset-x-0 bottom-full mb-1.5 flex h-4 items-center">
        <span className={`${TICK} h-2 w-px`} />
        <span className={`${LINE} h-px`} />
        <span className={`${text} px-2`}>
          {size.w} {t('common.mm')}
        </span>
        <span className={`${LINE} h-px`} />
        <span className={`${TICK} h-2 w-px`} />
      </div>
      <div className="absolute inset-y-0 left-full ml-1 flex w-4 flex-col items-center">
        <span className={`${TICK} h-px w-2`} />
        <span className={`${LINE} w-px`} />
        <span className={`${text} py-2 [writing-mode:vertical-rl]`}>
          {size.h} {t('common.mm')}
        </span>
        <span className={`${LINE} w-px`} />
        <span className={`${TICK} h-px w-2`} />
      </div>
    </div>
  );
}
