import type { PhotoRef, ProjectDoc } from '@/types';
import type { StyleDef } from '@/core/templates/styles';
import { cn } from '@/lib/utils';
import { Trash2 } from 'lucide-react';
import { PageThumb } from './PageThumb';

export interface SlotBoardProps {
  doc: ProjectDoc;
  style: StyleDef;
  photos: PhotoRef[];
  coverLabel: string;
  removeLabel: string;
  onRemovePhoto: (id: string) => void;
}

/** Final-look pages scaled down: exact page proportions of the chosen size. */
export function SlotBoard({
  doc,
  style,
  photos,
  coverLabel,
  removeLabel,
  onRemovePhoto,
}: SlotBoardProps) {
  const { palette } = style;
  const coverPhoto = photos[12] ?? photos[photos.length - 1];

  const items = doc.pages
    .map((page, index) => ({ page, index }))
    .filter(({ page }) => ['cover', 'month', 'poster', 'ribbon', 'base'].includes(page.role));

  const single = items.length <= 1;

  return (
    <ul
      className={cn(
        'grid gap-3',
        single ? 'mx-auto max-w-2xl grid-cols-1' : 'grid-cols-2 lg:grid-cols-3',
      )}
    >
      {items.map(({ page, index }) => {
        let photo: PhotoRef | undefined;
        if (page.role === 'cover') {
          photo = coverPhoto;
        } else if (page.role === 'month' && photos.length) {
          const position = doc.pages.slice(0, index).filter((item) => item.role === 'month').length;
          photo = photos[position % photos.length];
        }

        return (
          <li key={page.id} className="relative">
            <PageThumb
              doc={doc}
              pageIndex={index}
              widthPx={single ? 720 : 480}
              className="border border-[var(--border)]"
            />
            {page.role === 'cover' ? (
              <span
                className="absolute left-2 top-2 rounded-full px-2 py-0.5 text-[11px] font-bold shadow-sm"
                style={{ background: palette.accent, color: palette.onAccent }}
              >
                {style.emoji} {coverLabel}
              </span>
            ) : null}
            {photo ? (
              <button
                type="button"
                aria-label={removeLabel}
                onClick={() => onRemovePhoto(photo.id)}
                className="absolute right-2 top-2 inline-flex h-6 w-6 items-center justify-center rounded-full bg-black/55 text-white"
              >
                <Trash2 size={12} />
              </button>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}
