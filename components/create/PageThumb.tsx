/* eslint-disable @next/next/no-img-element */
'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { Loader2 } from 'lucide-react';
import type { Locale } from '@/lib/locales';
import type { ProjectDoc } from '@/types';
import { unfoldedStand } from '@/core/print/deskTentSpecs';
import { componentTrimMm, getProfile } from '@/core/print/printProfiles';
import { renderPageToBlob } from '@/core/export/renderPages';
import { loadPhotoImage, loadThumbPhotoImage } from '@/lib/photoImages';
import { cn } from '@/lib/utils';

export interface PageThumbProps {
  doc: ProjectDoc;
  pageIndex: number;
  /** Smallest drawing width; a larger place on the screen gets a larger drawing. */
  widthPx?: number;
  className?: string;
  /** Fit the whole page inside the parent box instead of keeping the page aspect. */
  contain?: boolean;
  /** Show a folded stand as the flat strip that goes to print. */
  flat?: boolean;
  /** Render right away: a sideways row would show its spinners while swiping. */
  eager?: boolean;
}

const MAX_PARALLEL_RENDERS = 3;
const MAX_RENDER_PX = 900;
const RENDER_STEP_PX = 40;

/** Screen dots under an element, rounded up so that small resizes do not draw again. */
function screenDots(cssPx: number): number {
  const dots = cssPx * Math.min(2, window.devicePixelRatio || 1);
  return Math.min(MAX_RENDER_PX, Math.ceil(dots / RENDER_STEP_PX) * RENDER_STEP_PX);
}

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
  widthPx: minWidthPx = 380,
  className,
  contain = false,
  flat = false,
  eager = false,
}: PageThumbProps) {
  const [shownPx, setShownPx] = useState(0);
  const widthPx = contain ? minWidthPx : Math.max(minWidthPx, shownPx);
  const profile = getProfile(doc.printProfileId);
  const page = doc.pages[pageIndex];
  const pageSize = page ? componentTrimMm(profile, page.components.kind) : profile.pageTrimMm;
  const component = flat
    ? profile.components.find((item) => item.kind === page?.components.kind)
    : undefined;
  const foldBottomMm = component?.foldBottomMm;
  const shownSize = unfoldedStand(component)?.trimMm ?? pageSize;
  const signature = useMemo(
    () =>
      JSON.stringify(
        {
          page,
          year: doc.calendar.year,
          locale: doc.meta.locale,
          profile: doc.printProfileId,
          widthPx,
          foldBottomMm,
        },
        (name, value: unknown) => (name === 'id' ? undefined : value),
      ),
    [page, doc.calendar.year, doc.meta.locale, doc.printProfileId, widthPx, foldBottomMm],
  );
  const latest = useRef({ doc, page });
  useEffect(() => {
    latest.current = { doc, page };
  });
  const [entry, setEntry] = useState<{ key: string; url: string } | null>(null);
  const [visible, setVisible] = useState(eager);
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
        const shown = entries.find((item) => item.isIntersecting);
        if (shown) {
          setShownPx((current) => Math.max(current, screenDots(shown.boundingClientRect.width)));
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
    const element = rootRef.current;
    if (!element || !visible || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(([entry]) => {
      const dots = screenDots(entry?.contentRect.width ?? 0);
      setShownPx((current) => Math.max(current, dots));
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [visible]);

  useEffect(() => {
    if (!visible) return;
    let cancelled = false;

    const run = async () => {
      const { doc, page } = latest.current;
      if (!page) return;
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
              foldBottomMm,
            }),
          );
          if (cancelled) return;
          const created = URL.createObjectURL(rendered.blob);
          if (urlRef.current) URL.revokeObjectURL(urlRef.current);
          urlRef.current = created;
          setEntry({ key: signature, url: created });
          return;
        } catch {
          if (attempt === 0) await new Promise((resolve) => setTimeout(resolve, 200));
        }
      }
    };

    const timer = window.setTimeout(() => void run(), urlRef.current ? 350 : 0);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [signature, profile, pageSize, widthPx, visible, foldBottomMm]);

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
      style={contain ? undefined : { aspectRatio: `${shownSize.w} / ${shownSize.h}` }}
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
