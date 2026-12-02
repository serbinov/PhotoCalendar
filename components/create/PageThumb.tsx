/* eslint-disable @next/next/no-img-element */
'use client';

import { useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import type { Locale } from '@/lib/locales';
import type { ProjectDoc } from '@/types';
import { getProfile } from '@/core/print/printProfiles';
import { renderPageToBlob } from '@/core/export/renderPages';
import { loadPhotoImage } from '@/lib/photoImages';
import { cn } from '@/lib/utils';

export interface PageThumbProps {
  doc: ProjectDoc;
  pageIndex: number;
  widthPx?: number;
  className?: string;
  /** Fit the whole page inside the parent box instead of keeping the page aspect. */
  contain?: boolean;
}

let renderQueue: Promise<unknown> = Promise.resolve();

/** Renders one thumbnail at a time so a grid of pages does not exhaust canvas memory. */
function enqueue<T>(task: () => Promise<T>): Promise<T> {
  const result = renderQueue.then(task, task);
  renderQueue = result.catch(() => undefined);
  return result;
}

export function PageThumb({
  doc,
  pageIndex,
  widthPx = 380,
  className,
  contain = false,
}: PageThumbProps) {
  const profile = getProfile(doc.printProfileId);
  const page = doc.pages[pageIndex];
  const key = `${doc.id}:${page?.id ?? pageIndex}:${widthPx}`;
  const [entry, setEntry] = useState<{ key: string; url: string } | null>(null);

  useEffect(() => {
    if (!page) return;
    let cancelled = false;
    let created: string | null = null;

    const run = async () => {
      const dpi = Math.max(16, Math.min(180, widthPx / (profile.pageTrimMm.w / 25.4)));
      for (let attempt = 0; attempt < 2; attempt += 1) {
        try {
          const rendered = await enqueue(() =>
            renderPageToBlob(page, profile, doc.calendar.year, doc.meta.locale as Locale, {
              dpi,
              loadImage: loadPhotoImage,
            }),
          );
          if (cancelled) return;
          created = URL.createObjectURL(rendered.blob);
          setEntry({ key, url: created });
          return;
        } catch {
          if (attempt === 0) await new Promise((resolve) => setTimeout(resolve, 200));
        }
      }
    };

    void run();
    return () => {
      cancelled = true;
      if (created) URL.revokeObjectURL(created);
    };
  }, [doc, page, pageIndex, profile, widthPx, key]);

  const url = entry && entry.key === key ? entry.url : null;

  return (
    <div
      className={cn('relative overflow-hidden rounded-lg bg-[var(--surface-2)]', className)}
      style={
        contain ? undefined : { aspectRatio: `${profile.pageTrimMm.w} / ${profile.pageTrimMm.h}` }
      }
    >
      {url ? (
        <img src={url} alt="" className="h-full w-full object-contain" loading="lazy" />
      ) : (
        <div className="flex h-full w-full items-center justify-center">
          <Loader2 size={16} className="animate-spin text-[var(--muted)]" />
        </div>
      )}
    </div>
  );
}
