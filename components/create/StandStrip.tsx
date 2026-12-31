'use client';

import { useT } from '@/components/ui/I18nProvider';
import { unfoldedStand } from '@/core/print/deskTentSpecs';
import { getProfile } from '@/core/print/printProfiles';
import { cn } from '@/lib/utils';
import type { ProjectDoc } from '@/types';
import type { PrintComponent } from '@/types/print';
import { PageThumb } from './PageThumb';

/** Fold lines over the flat stand; the parent must be the strip itself. */
export function StandCreases({ component }: { component: PrintComponent }) {
  const flat = unfoldedStand(component);
  return flat?.creasesMm.map((crease) => (
    <span
      key={crease}
      aria-hidden
      data-testid="stand-crease"
      className="pointer-events-none absolute inset-x-0 border-t border-dashed border-[#8c8283]"
      style={{ top: `${(crease / flat.trimMm.h) * 100}%` }}
    />
  ));
}

/** Names and sizes of the stand panels, each beside its part of the strip. */
export function StandPanels({
  component,
  className,
}: {
  component: PrintComponent;
  className?: string;
}) {
  const { t } = useT();
  const { w, h } = component.trimMm;
  const panels = [
    { key: 'front', size: h },
    { key: 'bottom', size: component.foldBottomMm ?? 0 },
    { key: 'back', size: h },
  ];
  return (
    <ul className={cn('flex min-w-0 flex-col text-sm', className)}>
      {panels.map((panel) => (
        <li
          key={panel.key}
          className="flex min-h-0 flex-col justify-center border-l border-[var(--border)] pl-3"
          style={{ flex: `${panel.size} 1 0%` }}
        >
          <span className="font-semibold">{t(`create.stand.${panel.key}`)}</span>
          <span className="font-mono text-[0.8125rem] tabular-nums text-[var(--muted)]">
            {w} × {panel.size} {t('common.mm')}
          </span>
        </li>
      ))}
    </ul>
  );
}

/** The whole flat stand inside a box the size of the other page thumbnails. */
export function StandThumb({
  doc,
  pageIndex,
  widthPx,
}: {
  doc: ProjectDoc;
  pageIndex: number;
  widthPx: number;
}) {
  const { w, h } = getProfile(doc.printProfileId).pageTrimMm;
  return (
    <span className="block bg-[var(--surface-3)]" style={{ aspectRatio: `${w} / ${h}` }}>
      <PageThumb
        doc={doc}
        pageIndex={pageIndex}
        widthPx={widthPx}
        flat
        contain
        className="h-full w-full bg-transparent"
      />
    </span>
  );
}
