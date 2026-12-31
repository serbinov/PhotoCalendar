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
      className="group/section border-b border-[var(--hairline)] last:border-b-0"
      open={defaultOpen}
      data-testid={testId}
      data-section={sectionId}
    >
      <summary className="flex min-h-12 cursor-pointer list-none items-center gap-2 px-3 text-[0.9375rem] font-bold text-[var(--text)] transition-colors hover:text-[var(--primary)] xl:px-4 [&::-webkit-details-marker]:hidden">
        <span className="mr-auto">{title}</span>
        <ChevronDown
          size={18}
          aria-hidden="true"
          className="mr-2.5 text-[var(--muted)] transition-transform group-open/section:rotate-180"
        />
      </summary>
      <div className="space-y-3 px-3 pb-4 xl:px-4">{children}</div>
    </details>
  );
}
