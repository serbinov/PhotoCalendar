'use client';

import type { ReactNode } from 'react';
import { ChevronDown } from 'lucide-react';

export function PanelSection({
  title,
  children,
  defaultOpen = true,
  testId,
  sectionId,
}: {
  title: string;
  children: ReactNode;
  defaultOpen?: boolean;
  testId?: string;
  sectionId?: string;
}) {
  return (
    <details
      className="group/section border-b border-[var(--border)] last:border-b-0"
      open={defaultOpen}
      data-testid={testId}
      data-section={sectionId}
    >
      <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 px-3 text-[11px] font-bold uppercase tracking-wide text-[var(--muted)] transition-colors hover:text-[var(--text)] [&::-webkit-details-marker]:hidden">
        <span className="mr-auto">{title}</span>
        <ChevronDown
          size={14}
          aria-hidden="true"
          className="transition-transform group-open/section:rotate-180"
        />
      </summary>
      <div className="space-y-3 px-3 pb-3.5">{children}</div>
    </details>
  );
}
