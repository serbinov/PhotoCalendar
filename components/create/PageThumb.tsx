/* eslint-disable @next/next/no-img-element */
'use client';

import { useEffect, useRef, useState } from 'react';
import { Loader2 } from 'lucide-react';
import type { Locale } from '@/lib/locales';
import type { ProjectDoc } from '@/types';
import { componentTrimMm, getProfile } from '@/core/print/printProfiles';
import { renderPageToBlob } from '@/core/export/renderPages';
import { loadPhotoImage, loadThumbPhotoImage } from '@/lib/photoImages';
import { cn } from '@/lib/utils';

export interface PageThumbProps {
  doc: ProjectDoc;
  pageIndex: number;
  widthPx?: number;
  className?: string;
  /** Fit the whole page inside the parent box instead of keeping the page aspect. */
  contain?: boolean;
}

const MAX_PARALLEL_RENDERS = 3;
let activeRenders = 0;
const waitingRenders: Array<() => void> = [];

/**
 * Renders thumbnails in small parallel batches: serializing every page made
 * grids slow, while unbounded parallelism exhausts canvas memory.
 */
async function enqueue<T>(task: () => Promise<T>): Promise<T> {
  while (activeRenders >= MAX_PARALLEL_RENDERS) {
    await new Promise<void>((resolve) => waitingRenders.push(resolve));
  }
  activeRenders += 1;
  try {
    return await task();
  } finally {
    activeRenders -= 1;
    waitingRenders.shift()?.();
  }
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
  const pageSize = page ? componentTrimMm(profile, page.components.kind) : profile.pageTrimMm;
  const key = `${doc.id}:${page?.id ?? pageIndex}:${widthPx}`;
  const [entry, setEntry] = useState<{ key: string; url: string } | null>(null);
  const [visible, setVisible] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const urlRef = useRef<string | null>(null);

  useEffect(() => {
    const element = rootRef.current;
    if (!element) return;
    if (typeof IntersectionObserver === 'undefined') {
      const frame = requestAnimationFrame(() => setVisible(true));
      return () => cancelAnimationFrame(frame);
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((item) => item.isIntersecting)) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { rootMargin: '240px' },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!page || !visible) return;
    let cancelled = false;

    const run = async () => {
      const dpi = Math.max(16, Math.min(180, widthPx / (pageSize.w / 25.4)));
      const useThumbAssets = widthPx <= 480;
      for (let attempt = 0; attempt < 2; attempt += 1) {
        try {
          const rendered = await enqueue(() =>
            renderPageToBlob(page, profile, doc.calendar.year, doc.meta.locale as Locale, {
              dpi,
              loadImage: useThumbAssets ? loadThumbPhotoImage : loadPhotoImage,
              skipEmoji: useThumbAssets,
              trimMm: pageSize,
              bleedMm: 0,
            }),
          );
          if (cancelled) return;
          const created = URL.createObjectURL(rendered.blob);
          if (urlRef.current) URL.revokeObjectURL(urlRef.current);
          urlRef.current = created;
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
    };
  }, [doc, page, pageIndex, profile, pageSize, widthPx, key, visible]);

  useEffect(
    () => () => {
      if (urlRef.current) {
        URL.revokeObjectURL(urlRef.current);
        urlRef.current = null;
      }
    },
    [],
  );

  const url = entry?.url ?? null;

  return (
    <div
      ref={rootRef}
      className={cn(
        'relative touch-manipulation select-none overflow-hidden rounded-none bg-[var(--surface-2)]',
        className,
      )}
      style={contain ? undefined : { aspectRatio: `${pageSize.w} / ${pageSize.h}` }}
    >
      {url ? (
        <img
          src={url}
          alt=""
          className="h-full w-full touch-manipulation object-contain"
          draggable={false}
          loading="lazy"
        />
      ) : (
        <div className="flex h-full w-full items-center justify-center">
          <Loader2 size={16} className="animate-spin text-[var(--muted)]" />
        </div>
      )}
    </div>
  );
}
