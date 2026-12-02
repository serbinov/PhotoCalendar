/* eslint-disable @next/next/no-img-element */
'use client';

import { useEffect, useState } from 'react';
import { Trash2 } from 'lucide-react';
import type { PhotoRef } from '@/types';
import type { FocusPoint } from '@/core/photo-analysis/photoAnalyzer';
import { photoManager } from '@/core/photos/photoManager';
import { cn } from '@/lib/utils';

export interface PhotoManagerProps {
  photos: PhotoRef[];
  focusById: Record<string, FocusPoint>;
  onFocus: (id: string, focus: FocusPoint) => void;
  onRemove: (id: string) => void;
  focusHint: string;
  removeLabel: string;
}

function focusFromClick(
  event: React.MouseEvent<HTMLButtonElement>,
  aspect: number,
): FocusPoint | null {
  const rect = event.currentTarget.getBoundingClientRect();
  const containerAspect = rect.width / rect.height;
  const drawnW = aspect > containerAspect ? rect.width : rect.height * aspect;
  const drawnH = aspect > containerAspect ? rect.width / aspect : rect.height;
  const offsetX = (rect.width - drawnW) / 2;
  const offsetY = (rect.height - drawnH) / 2;
  const x = (event.clientX - rect.left - offsetX) / drawnW;
  const y = (event.clientY - rect.top - offsetY) / drawnH;
  if (x < 0 || x > 1 || y < 0 || y > 1) return null;
  return { x, y };
}

export function PhotoManager({
  photos,
  focusById,
  onFocus,
  onRemove,
  focusHint,
  removeLabel,
}: PhotoManagerProps) {
  const [urls, setUrls] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!photos.length) return;
    let cancelled = false;
    void (async () => {
      const entries: Array<[string, string]> = [];
      for (const photo of photos) {
        const url =
          (await photoManager.getThumbnailUrl(photo.id)) ??
          (await photoManager.getPhotoUrl(photo.id));
        if (url) entries.push([photo.id, url]);
      }
      if (!cancelled && entries.length) setUrls(Object.fromEntries(entries));
    })();
    return () => {
      cancelled = true;
    };
  }, [photos]);

  if (!photos.length) return null;

  return (
    <div>
      <p className="mb-2 text-xs text-[var(--muted)]">{focusHint}</p>
      <ul className="grid grid-cols-4 gap-2 sm:grid-cols-6 md:grid-cols-8">
        {photos.map((photo) => {
          const aspect = photo.width && photo.height ? photo.width / photo.height : 1;
          const focus = focusById[photo.id] ?? { x: 0.5, y: 0.5 };
          const drawnW = aspect >= 1 ? 100 : aspect * 100;
          const drawnH = aspect >= 1 ? 100 / aspect : 100;
          const left = (100 - drawnW) / 2 + focus.x * drawnW;
          const top = (100 - drawnH) / 2 + focus.y * drawnH;
          return (
            <li key={photo.id} className="group relative">
              <button
                type="button"
                className="relative block aspect-square w-full overflow-hidden rounded-lg bg-[var(--surface-2)]"
                onClick={(event) => {
                  const next = focusFromClick(event, aspect);
                  if (next) onFocus(photo.id, next);
                }}
              >
                {urls[photo.id] ? (
                  <img
                    src={urls[photo.id]}
                    alt=""
                    className="h-full w-full object-contain"
                    loading="lazy"
                  />
                ) : null}
                <span
                  className="absolute h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border border-white bg-[var(--primary)] shadow"
                  style={{ left: `${left}%`, top: `${top}%` }}
                  aria-hidden
                />
              </button>
              <button
                type="button"
                onClick={() => onRemove(photo.id)}
                aria-label={removeLabel}
                className={cn(
                  'absolute right-1 top-1 inline-flex h-5 w-5 items-center justify-center rounded-full bg-black/55 text-white',
                  'opacity-0 transition-opacity group-hover:opacity-100 focus-visible:opacity-100',
                )}
              >
                <Trash2 size={11} />
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
